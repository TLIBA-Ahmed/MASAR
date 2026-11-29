"""Allocate permanent regional child codes and enforce professional identity scope."""
from alembic import op

revision = '023_child_codes_identity'
down_revision = '022'
branch_labels = None
depends_on = None


def upgrade():
    op.get_bind().connection.driver_connection.execute('''
    CREATE TABLE privacy.child_code_regions (
        governorate_id text PRIMARY KEY REFERENCES public.governorates(id),
        region_code integer NOT NULL UNIQUE CHECK (region_code BETWEEN 1 AND 24)
    );
    INSERT INTO privacy.child_code_regions VALUES
        ('TN-11',1),('TN-12',2),('TN-13',3),('TN-14',4),('TN-21',5),('TN-22',6),
        ('TN-23',7),('TN-31',8),('TN-32',9),('TN-33',10),('TN-34',11),('TN-51',12),
        ('TN-52',13),('TN-53',14),('TN-61',15),('TN-41',16),('TN-42',17),('TN-43',18),
        ('TN-81',19),('TN-82',20),('TN-83',21),('TN-71',22),('TN-72',23),('TN-73',24);
    CREATE TABLE privacy.child_code_sequences (
        region_code integer NOT NULL REFERENCES privacy.child_code_regions(region_code),
        sex_code integer NOT NULL CHECK (sex_code IN (1,2)),
        last_number integer NOT NULL CHECK (last_number BETWEEN 1 AND 9999),
        PRIMARY KEY (region_code,sex_code)
    );
    CREATE TABLE privacy.child_code_aliases (
        alias text PRIMARY KEY,
        child_id text NOT NULL REFERENCES public.children(id),
        replaced_at timestamptz NOT NULL DEFAULT now()
    );
    ALTER TABLE public.children DROP CONSTRAINT child_code_format;
    ALTER TABLE public.children ADD CONSTRAINT child_code_format CHECK (
        child_code ~ '^((0[1-9]|1[0-9]|2[0-4])0[12][0-9]{4}|CDIS-[0-9]{3,8}|CH-[A-F0-9]{24})$'
    );

    DROP TRIGGER child_identity_capture ON public.children;
    CREATE TRIGGER child_identity_capture BEFORE INSERT ON public.children
        FOR EACH ROW EXECUTE FUNCTION privacy.capture_identity();
    CREATE FUNCTION privacy.protect_child_code_update() RETURNS trigger LANGUAGE plpgsql
    SET search_path=pg_catalog,public AS $$
    BEGIN
        IF NEW.id IS DISTINCT FROM OLD.id OR NEW.payload IS DISTINCT FROM OLD.payload THEN
            RAISE EXCEPTION 'IDENTITY_REQUIRES_DEDICATED_SERVICE' USING ERRCODE='23514';
        END IF;
        IF NEW.child_code IS DISTINCT FROM OLD.child_code THEN
            IF current_user <> pg_get_userbyid((SELECT relowner FROM pg_class WHERE oid=TG_RELID))
                OR (OLD.child_code ~ '^[0-9]{8}$' AND current_setting('masar.code_correction',true) IS DISTINCT FROM NEW.id)
                OR NEW.child_code !~ '^[0-9]{8}$' THEN
                RAISE EXCEPTION 'PERMANENT_CHILD_CODE' USING ERRCODE='23514';
            END IF;
            NEW.payload=jsonb_build_object('id',NEW.id,'child_code',NEW.child_code,
                'name',jsonb_build_object('ar',NEW.child_code,'fr',NEW.child_code));
        END IF;
        RETURN NEW;
    END $$;
    CREATE TRIGGER child_code_update BEFORE UPDATE ON public.children
        FOR EACH ROW EXECUTE FUNCTION privacy.protect_child_code_update();

    CREATE FUNCTION privacy.next_regional_child_code(region_number integer, sex_number integer) RETURNS text
    LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,public,privacy AS $$
    DECLARE sequence_number integer;
    BEGIN
        INSERT INTO privacy.child_code_sequences AS s (region_code,sex_code,last_number)
            VALUES (region_number,sex_number,1)
            ON CONFLICT (region_code,sex_code) DO UPDATE SET last_number=s.last_number+1
                WHERE s.last_number<9999 RETURNING last_number INTO sequence_number;
        RETURN lpad(region_number::text,2,'0')||lpad(sex_number::text,2,'0')||lpad(sequence_number::text,4,'0');
    END $$;
    CREATE FUNCTION privacy.allocate_child_code(child_key text, centre_key text) RETURNS void
    LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,public,privacy AS $$
    DECLARE old_code text; new_code text; region_number integer; sex_number integer;
    BEGIN
        SELECT child_code INTO old_code FROM public.children WHERE id=child_key FOR UPDATE;
        IF old_code IS NULL OR old_code ~ '^[0-9]{8}$' THEN RETURN; END IF;
        SELECT r.region_code INTO region_number FROM public.centres c
            JOIN privacy.child_code_regions r ON r.governorate_id=c.governorate_id
            WHERE c.id=centre_key;
        SELECT CASE personal_information->>'gender' WHEN 'male' THEN 1 WHEN 'female' THEN 2 END
            INTO sex_number FROM public.child_identities WHERE child_id=child_key;
        IF region_number IS NULL OR sex_number IS NULL THEN RETURN; END IF;
        new_code=privacy.next_regional_child_code(region_number,sex_number);
        IF new_code IS NULL THEN RETURN; END IF;
        INSERT INTO privacy.child_code_aliases (alias,child_id) VALUES (old_code,child_key);
        UPDATE public.children SET child_code=new_code WHERE id=child_key;
    END $$;
    CREATE FUNCTION privacy.allocate_child_code_for_case() RETURNS trigger LANGUAGE plpgsql
    SECURITY DEFINER SET search_path=pg_catalog,public,privacy AS $$
    BEGIN
        PERFORM privacy.allocate_child_code(NEW.child_id,NEW.centre_id);
        RETURN NEW;
    END $$;
    CREATE TRIGGER case_child_code AFTER INSERT ON public.cases
        FOR EACH ROW EXECUTE FUNCTION privacy.allocate_child_code_for_case();
    CREATE FUNCTION privacy.allocate_child_code_from_identity() RETURNS trigger LANGUAGE plpgsql
    SECURITY DEFINER SET search_path=pg_catalog,public,privacy AS $$
    BEGIN
        PERFORM privacy.allocate_child_code(NEW.child_id, (
            SELECT centre_id FROM public.cases WHERE child_id=NEW.child_id ORDER BY created_at,id LIMIT 1
        ));
        RETURN NEW;
    END $$;
    CREATE TRIGGER identity_child_code AFTER UPDATE OF personal_information ON public.child_identities
        FOR EACH ROW WHEN (OLD.personal_information->>'gender' IS DISTINCT FROM NEW.personal_information->>'gender')
        EXECUTE FUNCTION privacy.allocate_child_code_from_identity();

    DO $$ DECLARE target record;
    BEGIN
        FOR target IN SELECT DISTINCT ON (child_id) child_id,centre_id FROM public.cases ORDER BY child_id,created_at,id LOOP
            PERFORM privacy.allocate_child_code(target.child_id,target.centre_id);
        END LOOP;
    END $$;
    REVOKE ALL ON FUNCTION privacy.protect_child_code_update(),privacy.next_regional_child_code(integer,integer),privacy.allocate_child_code(text,text),
        privacy.allocate_child_code_for_case(),privacy.allocate_child_code_from_identity() FROM PUBLIC;

    CREATE FUNCTION authz.identity_permitted(case_key text, operation text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
        SELECT operation IN ('read','write')
           AND NOT (authz.has_role('national_admin') OR authz.has_role('regional_admin') OR authz.has_role('administration'))
           AND (authz.has_role('social') OR authz.has_role('psychologist') OR authz.has_role('educator'))
           AND authz.case_allowed(case_key) AND authz.capability('child.identity.'||operation)
           AND authz.has_scope(case_key,'child.identity.'||operation);
    $$;
    REVOKE ALL ON FUNCTION authz.identity_permitted(text,text) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION authz.identity_permitted(text,text) TO masar_app;
    CREATE OR REPLACE FUNCTION authz.identity_allowed(case_key text, operation text DEFAULT 'read') RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
        SELECT current_setting('masar.purpose',true)='child.identity.'||operation
            AND authz.identity_permitted(case_key,operation);
    $$;
    INSERT INTO public.role_permissions(role_id,permission)
        SELECT id,'child.identity.read' FROM public.roles WHERE id IN ('social','educator','psychologist')
        ON CONFLICT DO NOTHING;
    INSERT INTO public.assignment_scopes(case_assignment_id,scope_code,granted_by)
        SELECT a.id,'child.identity.read',a.assigned_by FROM public.case_assignments a
        JOIN public.assignment_scopes s ON s.case_assignment_id=a.id AND s.revoked_at IS NULL
        WHERE (a.role_id,s.scope_code) IN (('social','social.read'),('educator','educational.read'),('psychologist','psychological.read'))
        ON CONFLICT DO NOTHING;
    INSERT INTO public.group_assignment_scopes(group_assignment_id,scope_code,granted_by)
        SELECT a.id,'child.identity.read',a.assigned_by FROM public.group_assignments a
        JOIN public.group_assignment_scopes s ON s.group_assignment_id=a.id AND s.revoked_at IS NULL
        WHERE (a.role_id,s.scope_code) IN (('social','social.read'),('educator','educational.read'),('psychologist','psychological.read'))
        ON CONFLICT DO NOTHING;

    CREATE FUNCTION authz.shared_form_view(case_key text, category_key text, sensitivity_level integer, resource_key text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
        SELECT current_setting('masar.purpose',true) IN ('case.read','forms.read')
            AND sensitivity_level=1 AND authz.has_scope(case_key,'form.cross.read')
            AND EXISTS(SELECT 1 FROM public.form_definitions f
                WHERE resource_key=case_key||'-'||f.id AND f.category=category_key)
            AND (authz.has_role('psychologist')
                OR category_key='educational' AND authz.has_role('social')
                OR category_key='social' AND authz.has_role('educator'));
    $$;
    REVOKE ALL ON FUNCTION authz.shared_form_view(text,text,integer,text) FROM PUBLIC;
    INSERT INTO public.assignment_scopes(case_assignment_id,scope_code,granted_by)
        SELECT a.id,'form.cross.read',a.assigned_by FROM public.case_assignments a
        JOIN public.assignment_scopes s ON s.case_assignment_id=a.id AND s.revoked_at IS NULL
        WHERE (a.role_id,s.scope_code) IN (('social','social.read'),('educator','educational.read'),('psychologist','psychological.read'))
        ON CONFLICT DO NOTHING;
    INSERT INTO public.group_assignment_scopes(group_assignment_id,scope_code,granted_by)
        SELECT a.id,'form.cross.read',a.assigned_by FROM public.group_assignments a
        JOIN public.group_assignment_scopes s ON s.group_assignment_id=a.id AND s.revoked_at IS NULL
        WHERE (a.role_id,s.scope_code) IN (('social','social.read'),('educator','educational.read'),('psychologist','psychological.read'))
        ON CONFLICT DO NOTHING;

    CREATE FUNCTION authz.group_position_allowed(case_key text, group_key text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
        SELECT authz.case_allowed(case_key) AND EXISTS (
            SELECT 1 FROM public.cases c JOIN public.child_groups g ON g.centre_id=c.centre_id
            WHERE c.id=case_key AND g.id=group_key AND c.payload->>'status'='active'
                AND g.status='ACTIVE' AND authz.group_allowed(g.id)
                AND (authz.capability('assignments.manage') OR (
                    authz.has_role('educator') AND authz.case_allowed(case_key,'educational','write')
                    AND EXISTS(SELECT 1 FROM public.group_assignments ga JOIN public.group_assignment_scopes s ON s.group_assignment_id=ga.id
                        WHERE ga.group_id=g.id AND ga.employee_id=authz.employee_id() AND ga.role_id='educator'
                            AND ga.assignment_status='ACTIVE' AND ga.valid_from<=now() AND (ga.valid_to IS NULL OR ga.valid_to>now())
                            AND s.scope_code='educational.write' AND s.revoked_at IS NULL)
                ))
        );
    $$;
    CREATE FUNCTION authz.move_group_position(case_key text, source_group text, target_group text, decision_reason text)
    RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
    DECLARE membership_key uuid;
    BEGIN
        IF current_setting('masar.purpose',true) IS DISTINCT FROM 'group.manage'
            OR source_group IS NOT DISTINCT FROM target_group OR length(trim(decision_reason)) NOT BETWEEN 3 AND 1000
            OR (source_group IS NOT NULL AND NOT authz.group_position_allowed(case_key,source_group))
            OR (target_group IS NOT NULL AND NOT authz.group_position_allowed(case_key,target_group)) THEN RETURN false; END IF;
        PERFORM pg_advisory_xact_lock(hashtextextended('case-groups:'||case_key,0));
        IF source_group IS NULL AND EXISTS(SELECT 1 FROM public.child_group_memberships m
            WHERE m.case_id=case_key AND m.membership_status='ACTIVE' AND m.valid_from<=now()
                AND (m.valid_to IS NULL OR m.valid_to>now())) THEN RETURN false; END IF;
        IF target_group IS NOT NULL AND EXISTS(SELECT 1 FROM public.child_group_memberships m
            WHERE m.case_id=case_key AND m.group_id=target_group AND m.membership_status='ACTIVE') THEN RETURN false; END IF;
        IF source_group IS NOT NULL THEN
            UPDATE public.child_group_memberships SET membership_status=CASE WHEN target_group IS NULL THEN 'ENDED' ELSE 'TRANSFERRED' END,
                valid_to=now(),removed_by=authz.employee_id()
                WHERE case_id=case_key AND group_id=source_group AND membership_status='ACTIVE' AND valid_from<=now()
                    AND (valid_to IS NULL OR valid_to>now()) RETURNING id INTO membership_key;
            IF NOT FOUND THEN RETURN false; END IF;
        END IF;
        IF target_group IS NOT NULL THEN
            INSERT INTO public.child_group_memberships(group_id,case_id,membership_status,added_by)
                VALUES(target_group,case_key,'ACTIVE',authz.employee_id()) RETURNING id INTO membership_key;
        END IF;
        INSERT INTO public.access_review_events(employee_id,actor_id,action,resource_id,reason)
            VALUES(authz.employee_id(),authz.employee_id(),'GROUP_POSITION_CHANGED',membership_key::text,decision_reason);
        RETURN true;
    END $$;
    REVOKE ALL ON FUNCTION authz.group_position_allowed(text,text),authz.move_group_position(text,text,text,text) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION authz.group_position_allowed(text,text),authz.move_group_position(text,text,text,text) TO masar_app;
    ''')
    connection=op.get_bind()
    definition=connection.exec_driver_sql(
        "SELECT pg_get_functiondef('authz.record_allowed(text,text,integer,text,text)'::regprocedure)"
    ).scalar_one()
    marker='AND (authz.case_allowed(case_key,category_key,operation) OR'
    if definition.count(marker)!=1:
        raise RuntimeError('Review record authorization before enabling shared form consultation.')
    connection.connection.driver_connection.execute(definition.replace(
        marker,marker+" (operation='read' AND authz.shared_form_view(case_key,category_key,sensitivity_level,resource_key)) OR",1
    ))
    definition=connection.exec_driver_sql(
        "SELECT pg_get_functiondef('privacy.apply(jsonb,text[],text[])'::regprocedure)"
    ).scalar_one()
    marker="   IF pair.key IN ('first_name','last_name','birth_date','personal_information')"
    structured_code="""   IF (pair.key IN ('child_code','childCode') AND jsonb_typeof(pair.value)='string'
     AND EXISTS(SELECT 1 FROM public.children c WHERE c.child_code=pair.value#>>'{}'))
     OR (pair.key IN ('name','title') AND pair.value=jsonb_build_object('ar',value->>'child_code','fr',value->>'child_code')
     AND EXISTS(SELECT 1 FROM public.children c WHERE c.child_code=value->>'child_code')) THEN
    result=result||jsonb_build_object(pair.key,pair.value); CONTINUE;
   END IF;
"""
    if definition.count(marker)!=1:
        raise RuntimeError('Review structured identity projection before preserving canonical codes.')
    connection.connection.driver_connection.execute(definition.replace(marker,structured_code+marker,1))


def downgrade():
    raise RuntimeError('Permanent child codes require restoring an explicit pre-migration backup.')
