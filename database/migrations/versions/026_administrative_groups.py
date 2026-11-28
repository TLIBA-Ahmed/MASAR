"""Manage centre groups and delegate bounded professional group scopes."""
from alembic import op

revision = '026_administrative_groups'
down_revision = '025_form_access_requests'
branch_labels = None
depends_on = None


def upgrade():
    op.get_bind().connection.driver_connection.execute('''
    INSERT INTO public.roles(id) VALUES ('social'),('educator'),('psychologist') ON CONFLICT DO NOTHING;
    CREATE TABLE public.administrative_group_scopes (
        role_id text NOT NULL REFERENCES public.roles(id),
        scope_code text NOT NULL,
        PRIMARY KEY (role_id,scope_code)
    );
    ALTER TABLE public.administrative_group_scopes ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.administrative_group_scopes FORCE ROW LEVEL SECURITY;
    REVOKE ALL ON public.administrative_group_scopes FROM PUBLIC;
    INSERT INTO public.administrative_group_scopes(role_id,scope_code)
        SELECT r.id,s.scope FROM public.roles r
          CROSS JOIN (VALUES ('general.read'),('administrative.read'),('roadmap.read')) s(scope)
        WHERE r.id IN ('social','educator','psychologist');
    INSERT INTO public.administrative_group_scopes VALUES
        ('social','social.read'),('social','social.write'),('social','general.write'),
        ('educator','educational.read'),('educator','educational.write'),('educator','general.write'),
        ('psychologist','assessment.read'),('psychologist','assessment.write');

    CREATE FUNCTION authz.admin_group_catalogue(session_key uuid, centre_key text DEFAULT NULL)
    RETURNS TABLE(id text,code text,name jsonb,centre_id text,status text)
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
        SELECT g.id,g.group_code,g.name,g.centre_id,g.status FROM public.child_groups g
        JOIN authz.admin_centres(session_key) ac ON ac.id=g.centre_id
        WHERE centre_key IS NULL OR g.centre_id=centre_key
        ORDER BY g.centre_id,g.group_code,g.id;
    $$;
    CREATE FUNCTION authz.admin_save_group(session_key uuid, group_key text, centre_key text, code text,
                                        label jsonb, operation text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
    DECLARE previous public.child_groups%ROWTYPE;
    BEGIN
        IF current_setting('masar.purpose',true) IS DISTINCT FROM 'administration.write'
            OR NOT authz.capability('platform.admin.write') THEN RETURN false; END IF;
        IF operation='create' THEN
            IF NOT EXISTS(SELECT 1 FROM authz.admin_centres(session_key) ac WHERE ac.id=centre_key) THEN RETURN false; END IF;
            INSERT INTO public.child_groups(id,centre_id,group_code,name,status)
                VALUES(group_key,centre_key,code,label,'ACTIVE');
        ELSE
            SELECT * INTO previous FROM public.child_groups g WHERE g.id=group_key FOR UPDATE;
            IF NOT FOUND OR previous.status<>'ACTIVE' OR NOT EXISTS(
                SELECT 1 FROM authz.admin_centres(session_key) ac WHERE ac.id=previous.centre_id
            ) THEN RETURN false; END IF;
            IF operation='update' THEN
                UPDATE public.child_groups SET name=label WHERE id=group_key;
            ELSIF operation='archive' THEN
                UPDATE public.child_groups SET status='INACTIVE' WHERE id=group_key;
            ELSE
                RETURN false;
            END IF;
        END IF;
        INSERT INTO public.audit_events(employee_id,action,resource_type,resource_id,success,metadata)
            VALUES(authz.employee_id(),'administration.group.'||operation,'group',group_key,true,'{}');
        RETURN true;
    END $$;
    CREATE FUNCTION authz.admin_staff_group_context(session_key uuid, staff_key text) RETURNS jsonb
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
        SELECT jsonb_build_object(
            'allowed_scopes',coalesce((SELECT jsonb_agg(DISTINCT d.scope_code ORDER BY d.scope_code)
                FROM public.administrative_group_scopes d JOIN public.employee_roles er ON er.role_id=d.role_id
                WHERE er.employee_id=staff_key AND er.active),'[]'),
            'groups',coalesce((SELECT jsonb_agg(to_jsonb(g)) FROM authz.admin_group_catalogue(session_key) g
                JOIN public.employee_centres ec ON ec.centre_id=g.centre_id AND ec.employee_id=staff_key AND ec.active
                WHERE g.status='ACTIVE'),'[]'),
            'assignments',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'group_id',g.id,'group_name',g.name,'status',a.assignment_status,
                    'valid_from',a.valid_from,'valid_to',a.valid_to,'scopes',coalesce((
                    SELECT jsonb_agg(s.scope_code ORDER BY s.scope_code) FROM public.group_assignment_scopes s
                    WHERE s.group_assignment_id=a.id AND s.revoked_at IS NULL),'[]'),
                    'can_edit',g.status='ACTIVE' AND a.assignment_status='ACTIVE' AND a.valid_from<=now()
                    AND (a.valid_to IS NULL OR a.valid_to>now()) AND NOT EXISTS(
                       SELECT 1 FROM public.group_assignment_scopes s WHERE s.group_assignment_id=a.id AND s.revoked_at IS NULL
                        AND s.scope_code<>'form.access.request' AND NOT EXISTS(SELECT 1 FROM public.administrative_group_scopes d
                            WHERE d.role_id=a.role_id AND d.scope_code=s.scope_code)))
                    ORDER BY a.valid_from DESC,a.id)
                FROM public.group_assignments a JOIN authz.admin_group_catalogue(session_key) g ON g.id=a.group_id
                WHERE a.employee_id=staff_key),'[]'))
        WHERE authz.admin_can_edit_employee(session_key,staff_key);
    $$;
    CREATE FUNCTION authz.admin_save_group_assignment(session_key uuid, staff_key text, group_key text,
                                                     requested_scopes text[], operation text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
    DECLARE active_role text; assignment_key text; centre_key text;
    BEGIN
        IF current_setting('masar.purpose',true) IS DISTINCT FROM 'administration.write'
            OR NOT authz.capability('platform.admin.write') OR NOT authz.admin_can_edit_employee(session_key,staff_key)
            OR operation NOT IN ('assign','revoke') THEN RETURN false; END IF;
        SELECT g.centre_id INTO centre_key FROM public.child_groups g
            JOIN authz.admin_centres(session_key) ac ON ac.id=g.centre_id WHERE g.id=group_key AND g.status='ACTIVE' FOR UPDATE OF g;
        IF centre_key IS NULL THEN RETURN false; END IF;
        PERFORM 1 FROM public.employees WHERE id=staff_key AND active FOR UPDATE;
        IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.employee_centres ec WHERE ec.employee_id=staff_key
            AND ec.centre_id=centre_key AND ec.active) THEN RETURN false; END IF;
        SELECT min(er.role_id) INTO active_role FROM public.employee_roles er WHERE er.employee_id=staff_key AND er.active
            AND er.role_id IN ('social','educator','psychologist') HAVING count(*)=1;
        IF active_role IS NULL THEN RETURN false; END IF;
        SELECT a.id INTO assignment_key FROM public.group_assignments a WHERE a.group_id=group_key
            AND a.employee_id=staff_key AND a.role_id=active_role AND a.assignment_status='ACTIVE'
            AND a.valid_from<=now() AND (a.valid_to IS NULL OR a.valid_to>now()) ORDER BY a.valid_from DESC,a.id LIMIT 1 FOR UPDATE;
        IF assignment_key IS NOT NULL AND EXISTS (
            SELECT 1 FROM public.group_assignment_scopes s WHERE s.group_assignment_id=assignment_key AND s.revoked_at IS NULL
            AND s.scope_code<>'form.access.request' AND NOT EXISTS(SELECT 1 FROM public.administrative_group_scopes d
                WHERE d.role_id=active_role AND d.scope_code=s.scope_code)
        ) THEN RETURN false; END IF;
        IF operation='revoke' THEN
            IF assignment_key IS NULL THEN RETURN false; END IF;
            UPDATE public.group_assignments SET assignment_status='REVOKED',valid_to=now() WHERE id=assignment_key;
        ELSE
            IF NOT coalesce('general.read'=ANY(requested_scopes),false) OR EXISTS(
                SELECT 1 FROM unnest(requested_scopes) requested(scope) WHERE NOT EXISTS(
                    SELECT 1 FROM public.administrative_group_scopes d
                    WHERE d.role_id=active_role AND d.scope_code=requested.scope)
            ) THEN RETURN false; END IF;
            IF assignment_key IS NULL THEN
                assignment_key='assignment-'||replace(gen_random_uuid()::text,'-','');
                INSERT INTO public.group_assignments(id,group_id,employee_id,role_id,assignment_status,assigned_by)
                    VALUES(assignment_key,group_key,staff_key,active_role,'ACTIVE',authz.employee_id());
            END IF;
            requested_scopes=array_append(requested_scopes,'form.access.request');
            UPDATE public.group_assignment_scopes SET revoked_at=now() WHERE group_assignment_id=assignment_key
                AND revoked_at IS NULL AND NOT (scope_code=ANY(requested_scopes));
            INSERT INTO public.group_assignment_scopes(group_assignment_id,scope_code,granted_by)
                SELECT assignment_key,scope,authz.employee_id() FROM (SELECT DISTINCT unnest(requested_scopes) scope) s
                ON CONFLICT(group_assignment_id,scope_code) DO UPDATE SET revoked_at=NULL,granted_at=now(),granted_by=excluded.granted_by
                WHERE group_assignment_scopes.revoked_at IS NOT NULL;
        END IF;
        INSERT INTO public.audit_events(employee_id,action,resource_type,resource_id,success,metadata)
            VALUES(authz.employee_id(),'administration.group_assignment.'||operation,'group_assignment',assignment_key,true,
                jsonb_build_object('staff',staff_key,'group',group_key,'scopes',requested_scopes));
        RETURN true;
    END $$;
    CREATE FUNCTION authz.admin_saturated_child_codes(session_key uuid) RETURNS TABLE(governorate_id text,sex_code integer)
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz,privacy AS $$
        SELECT r.governorate_id,s.sex_code FROM privacy.child_code_sequences s
        JOIN privacy.child_code_regions r ON r.region_code=s.region_code WHERE s.last_number=9999 AND EXISTS(
            SELECT 1 FROM authz.admin_centres(session_key) c WHERE c.governorate_id=r.governorate_id
        ) ORDER BY r.governorate_id,s.sex_code;
    $$;
    REVOKE ALL ON FUNCTION authz.admin_group_catalogue(uuid,text),authz.admin_save_group(uuid,text,text,text,jsonb,text),
        authz.admin_staff_group_context(uuid,text),authz.admin_save_group_assignment(uuid,text,text,text[],text),
        authz.admin_saturated_child_codes(uuid) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION authz.admin_group_catalogue(uuid,text),authz.admin_save_group(uuid,text,text,text,jsonb,text),
        authz.admin_staff_group_context(uuid,text),authz.admin_save_group_assignment(uuid,text,text,text[],text),
        authz.admin_saturated_child_codes(uuid) TO masar_app;
    ''')


def downgrade():
    raise RuntimeError('Preserve audited group delegation and restore a pre-migration backup if required.')
