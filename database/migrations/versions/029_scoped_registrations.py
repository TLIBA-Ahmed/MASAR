"""Grant registration independently of access to existing case contents."""

from alembic import op

revision = '029_scoped_registrations'
down_revision = '028_admin_journey_cases'
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
    INSERT INTO roles(id) VALUES ('social'),('educator'),('psychologist'),('administration') ON CONFLICT DO NOTHING;
    INSERT INTO role_permissions(role_id,permission)
      SELECT id,'cases.create' FROM roles WHERE id IN ('social','educator','psychologist','administration','regional_admin')
      ON CONFLICT DO NOTHING;

    CREATE OR REPLACE FUNCTION authz.capability(code text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
        SELECT authz.active_employee() AND (code<>'cases.create' OR NOT authz.has_role('national_admin'))
          AND EXISTS(SELECT 1 FROM public.employee_roles er JOIN public.role_permissions rp ON rp.role_id=er.role_id
          WHERE er.employee_id=authz.employee_id() AND rp.permission=code AND er.active);
    $$;

    -- The new capability alone does not confer direct writes to the registration tables.
    ALTER POLICY child_insert ON children WITH CHECK(authz.capability('cases.create') AND authz.has_role('social'));
    ALTER POLICY case_insert ON cases WITH CHECK(authz.capability('cases.create') AND authz.has_role('social') AND authz.in_centre(centre_id));
    ALTER POLICY family_create ON families WITH CHECK(author_id=authz.employee_id() AND authz.capability('cases.create')
        AND authz.has_role('social') AND authz.in_centre(centre_id));
    ALTER POLICY own_case_assignment ON case_assignments WITH CHECK(employee_id=authz.employee_id() AND assigned_by=authz.employee_id()
        AND authz.capability('cases.create') AND authz.has_role('social') AND role_id='social');
    ALTER POLICY case_scope_create ON assignment_scopes WITH CHECK(authz.capability('cases.create') AND authz.has_role('social')
        AND EXISTS(SELECT 1 FROM case_assignments a WHERE a.id=case_assignment_id AND a.employee_id=authz.employee_id()));

    CREATE FUNCTION authz.register_case(session_key uuid, admission jsonb, previous_key text, opened_on date)
    RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
    DECLARE
        actor text := authz.employee_id();
        centre_key text;
        child_key text;
        case_key text;
        family_key text := nullif(admission->>'familyId','');
        family_fields jsonb := jsonb_build_object('address',coalesce(admission->>'address',''),
            'father',coalesce(admission->>'father',''),'mother',coalesce(admission->>'mother',''));
        prior_status text;
        assigned_role text;
        assignment_key text;
        registration_event text := 'event-'||gen_random_uuid();
        child_code_value text;
    BEGIN
        IF current_setting('masar.purpose',true) IS DISTINCT FROM 'case.write'
           OR NOT authz.session_active(session_key,actor) OR NOT authz.capability('cases.create') THEN
            RETURN NULL;
        END IF;
        IF previous_key IS NOT NULL THEN
            IF NOT authz.has_role('social') OR NOT authz.case_allowed(previous_key)
               OR NOT authz.capability('child.identity.write') OR NOT authz.has_scope(previous_key,'child.identity.write') THEN
                RETURN NULL;
            END IF;
            SELECT ca.child_id,ca.centre_id,ca.payload->>'status' INTO child_key,centre_key,prior_status
            FROM public.cases ca WHERE ca.id=previous_key FOR UPDATE;
            IF NOT FOUND THEN RETURN NULL; END IF;
            IF prior_status='active' THEN RETURN jsonb_build_object('error','SUCCESSIVE_CASE_REQUIRES_CLOSED_CASE'); END IF;
            IF EXISTS(SELECT 1 FROM public.cases ca WHERE ca.child_id=child_key AND ca.payload->>'status'='active') THEN
                RETURN jsonb_build_object('error','ACTIVE_CASE_EXISTS');
            END IF;
            SELECT link.family_id INTO family_key FROM public.case_family_links link WHERE link.case_id=previous_key;
        ELSE
            centre_key := authz.session_entry_centre(session_key);
            child_key := 'child-'||gen_random_uuid();
        END IF;
        IF centre_key IS NULL OR NOT authz.entry_centre_allowed(actor,centre_key) THEN RETURN NULL; END IF;

        case_key := nextval('public.case_number')::text;
        case_key := 'CDIS-'||repeat('0',greatest(0,3-length(case_key)))||case_key;
        IF family_key IS NULL THEN
            family_key := 'family-'||gen_random_uuid();
            INSERT INTO public.families(id,centre_id,author_id,payload) VALUES(family_key,centre_key,actor,
                jsonb_build_object('id',family_key,'label',jsonb_build_object('ar','أسرة اصطناعية — '||case_key,
                'fr','Famille synthétique — '||case_key),'members','[]'::jsonb,'notes',''));
        ELSIF NOT authz.family_allowed(family_key) OR NOT EXISTS(
            SELECT 1 FROM public.families f WHERE f.id=family_key AND f.centre_id=centre_key) THEN
            RETURN NULL;
        END IF;

        IF previous_key IS NULL THEN
            INSERT INTO public.children(id,payload) VALUES(child_key, family_fields||jsonb_build_object(
                'id',child_key,'name',admission->'name','birthDate',admission->>'birthDate','birthplace','',
                'gender',admission->'gender','familyId',family_key));
        END IF;
        INSERT INTO public.cases(id,child_id,centre_id,payload) VALUES(case_key,child_key,centre_key,jsonb_build_object(
            'id',case_key,'childId',child_key,'centerId',centre_key,'referentId',actor,'openedAt',opened_on,
            'stage',1,'status','active','nextDue',opened_on+30,'source',coalesce(admission->>'source',''),
            'cycle',1,'subStages','{}'::jsonb,'supervised',false));

        -- Regional administrators use their code-only projection. Other registrars receive their case role.
        IF NOT authz.has_role('regional_admin') THEN
            SELECT r.role_id INTO assigned_role FROM public.employee_roles r
            WHERE r.employee_id=actor AND r.active AND r.role_id IN ('social','psychologist','educator','administration')
            ORDER BY array_position(ARRAY['social','psychologist','educator','administration'],r.role_id) LIMIT 1;
            IF assigned_role IS NOT NULL THEN
                assignment_key := 'assignment-'||gen_random_uuid();
                INSERT INTO public.case_assignments(id,case_id,employee_id,role_id,assignment_status,assigned_by)
                VALUES(assignment_key,case_key,actor,assigned_role,'ACTIVE',actor);
                INSERT INTO public.assignment_scopes(case_assignment_id,scope_code,granted_by)
                SELECT assignment_key,scope,actor FROM unnest(CASE assigned_role
                    WHEN 'social' THEN ARRAY['general.read','general.write','social.read','social.write','educational.read',
                        'assessment.read','assessment.write','roadmap.read','roadmap.write','administrative.read',
                        'child.identity.read','child.identity.write','form.cross.read','form.access.request','form.access.share',
                        'journey.summary.generate','journey.summary.review']
                    WHEN 'psychologist' THEN ARRAY['general.read','psychological.read','psychological.write','confidential.read',
                        'confidential.write','educational.read','assessment.read','assessment.write','roadmap.read','roadmap.write',
                        'administrative.read','child.identity.read','form.cross.read','form.access.request','form.access.share',
                        'journey.summary.generate','journey.summary.review']
                    WHEN 'educator' THEN ARRAY['general.read','general.write','educational.read','educational.write',
                        'assessment.read','assessment.write','roadmap.read','roadmap.write','administrative.read',
                        'child.identity.read','form.cross.read','form.access.request','form.access.share',
                        'journey.summary.generate','journey.summary.review']
                    ELSE ARRAY['general.read','administrative.read','administrative.write','roadmap.metadata',
                        'documents.metadata','assessment.metadata'] END) AS scope;
            END IF;
        END IF;

        INSERT INTO public.case_family_links(case_id,family_id,confirmed_by) VALUES(case_key,family_key,actor);
        INSERT INTO public.case_profiles(id,case_id,author_id,category,payload) VALUES('social-'||case_key,case_key,actor,
            'social',family_fields||jsonb_build_object('familyId',family_key));
        INSERT INTO public.roadmaps(id,case_id,author_id,category,payload) VALUES('roadmap-'||case_key,case_key,actor,'roadmap','{"notes":""}');
        INSERT INTO public.intervention_events(id,case_id,author_id,category,payload) VALUES(registration_event,case_key,actor,
            'general',jsonb_build_object('id',registration_event,'caseId',case_key,'date',now(),'type','registration',
                'title',jsonb_build_object('ar','إنشاء الملف المركزي','fr','Création du dossier central'),
                'note','','professionalId',actor,'stage',1,'sourceId',NULL));
        SELECT ch.child_code INTO STRICT child_code_value FROM public.children ch WHERE ch.id=child_key;
        RETURN jsonb_build_object('id',case_key,'child_code',child_code_value);
    END $$;

    REVOKE ALL ON FUNCTION authz.register_case(uuid,jsonb,text,date) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION authz.register_case(uuid,jsonb,text,date) TO masar_app;
    """)


def downgrade():
    raise RuntimeError('Retain registered cases and their assignment history. Apply a reviewed forward migration.')
