INSERT INTO roles(id) VALUES ('regional_admin'),('national_admin') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission) VALUES
 ('regional_admin','platform.admin.read'),('regional_admin','platform.admin.write'),
 ('national_admin','platform.admin.read'),('national_admin','platform.admin.write'),
 ('national_admin','platform.admin.publish') ON CONFLICT DO NOTHING;

ALTER TABLE employee_centres ADD COLUMN administrative_entry boolean NOT NULL DEFAULT false;
-- Administrative affiliations permit authentication only. Case access still requires a live case/group assignment.
CREATE OR REPLACE FUNCTION authz.entry_centre_allowed(employee_key text,centre_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
 SELECT EXISTS(SELECT 1 FROM public.employees e JOIN public.employee_centres ec ON ec.employee_id=e.id
 JOIN public.centres c ON c.id=ec.centre_id
 WHERE e.id=employee_key AND e.active AND ec.centre_id=centre_key AND ec.active AND c.active
 AND (ec.administrative_entry AND EXISTS(SELECT 1 FROM public.employee_roles ar WHERE ar.employee_id=e.id AND ar.active)
   OR EXISTS(SELECT 1 FROM public.employee_roles ar WHERE ar.employee_id=e.id AND ar.active AND ar.role_id IN ('regional_admin','national_admin'))
   OR (EXISTS(SELECT 1 FROM public.employee_roles er JOIN public.role_permissions rp ON rp.role_id=er.role_id
             WHERE er.employee_id=e.id AND er.active AND rp.permission='general.read')
    AND (EXISTS(SELECT 1 FROM public.group_assignments a JOIN public.child_groups g ON g.id=a.group_id
         JOIN public.group_assignment_scopes s ON s.group_assignment_id=a.id
         JOIN public.employee_roles er ON er.employee_id=a.employee_id AND er.role_id=a.role_id AND er.active
         WHERE a.employee_id=e.id AND g.centre_id=c.id AND g.status='ACTIVE' AND a.assignment_status='ACTIVE'
         AND a.valid_from<=now() AND (a.valid_to IS NULL OR a.valid_to>now()) AND s.scope_code='general.read' AND s.revoked_at IS NULL)
     OR EXISTS(SELECT 1 FROM public.case_assignments a JOIN public.cases ca ON ca.id=a.case_id
         JOIN public.assignment_scopes s ON s.case_assignment_id=a.id
         JOIN public.employee_roles er ON er.employee_id=a.employee_id AND er.role_id=a.role_id AND er.active
         WHERE a.employee_id=e.id AND ca.centre_id=c.id AND a.assignment_status='ACTIVE'
         AND a.valid_from<=now() AND (a.valid_to IS NULL OR a.valid_to>now()) AND s.scope_code='general.read' AND s.revoked_at IS NULL)))))
$$;

CREATE TABLE administrative_user_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 employee_id text NOT NULL REFERENCES employees,
 actor_id text NOT NULL REFERENCES employees,
 action text NOT NULL CHECK(action IN ('created','updated','deactivated','reactivated')),
 changes text[] NOT NULL,
 centre_ids text[] NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX administrative_user_events_employee ON administrative_user_events(employee_id,created_at DESC);
ALTER TABLE administrative_user_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE administrative_user_events FORCE ROW LEVEL SECURITY;
REVOKE ALL ON administrative_user_events FROM PUBLIC;

CREATE FUNCTION authz.admin_level(session_key uuid) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
 SELECT CASE WHEN authz.has_role('national_admin') THEN 'national'
             WHEN authz.has_role('regional_admin') THEN 'regional' END
 WHERE current_setting('masar.purpose',true) IN ('administration.read','administration.write')
 AND authz.session_active(session_key,authz.employee_id())
 AND authz.capability('platform.admin.read')
 AND EXISTS(SELECT 1 FROM public.employee_centres ec JOIN public.centres c ON c.id=ec.centre_id
            WHERE ec.employee_id=authz.employee_id() AND ec.active AND c.active)
$$;

CREATE FUNCTION authz.admin_centres(session_key uuid) RETURNS TABLE(id text, governorate_id text, name jsonb, governorate_name jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
 WITH scope AS (SELECT authz.admin_level(session_key) AS level)
 SELECT c.id,c.governorate_id,c.payload->'name',g.name
 FROM public.centres c JOIN public.governorates g ON g.id=c.governorate_id CROSS JOIN scope
 WHERE c.active AND (scope.level='national' OR (scope.level='regional' AND EXISTS(
  SELECT 1 FROM public.employee_centres ec JOIN public.centres assigned ON assigned.id=ec.centre_id
  WHERE ec.employee_id=authz.employee_id() AND ec.active AND assigned.active AND assigned.governorate_id=c.governorate_id
 )))
$$;

CREATE FUNCTION authz.admin_can_edit_employee(session_key uuid, employee_key text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
 WITH scope AS (SELECT authz.admin_level(session_key) AS level)
 SELECT coalesce((SELECT employee_key<>authz.employee_id()
   AND NOT EXISTS(SELECT 1 FROM public.employee_roles r WHERE r.employee_id=employee_key AND r.role_id='national_admin')
   AND (scope.level='national' OR (scope.level='regional'
    AND NOT EXISTS(SELECT 1 FROM public.employee_roles r WHERE r.employee_id=employee_key AND r.role_id='regional_admin')
    AND EXISTS(SELECT 1 FROM public.employee_centres ec WHERE ec.employee_id=employee_key AND ec.active)
    AND NOT EXISTS(SELECT 1 FROM public.employee_centres ec WHERE ec.employee_id=employee_key AND ec.active
                   AND NOT EXISTS(SELECT 1 FROM authz.admin_centres(session_key) ac WHERE ac.id=ec.centre_id)))) FROM scope),false)
$$;

CREATE FUNCTION authz.admin_users(session_key uuid, governorate_key text, centre_key text, role_key text,
                                  active_filter boolean, search_term text, employee_key text,
                                  row_limit integer, row_offset integer)
RETURNS TABLE(id text, name jsonb, specialty jsonb, roles text[], centre_ids text[], active boolean,
              version integer, is_demo_identity boolean, editable boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
 WITH scope AS (SELECT authz.admin_level(session_key) AS level),
 centres AS MATERIALIZED (SELECT * FROM authz.admin_centres(session_key))
 SELECT e.id,e.payload->'name',coalesce(e.payload->'specialty','{"ar":"","fr":""}'::jsonb),
   ARRAY(SELECT r.role_id FROM public.employee_roles r WHERE r.employee_id=e.id AND r.active ORDER BY r.role_id),
   ARRAY(SELECT ec.centre_id FROM public.employee_centres ec JOIN centres ac ON ac.id=ec.centre_id
         WHERE ec.employee_id=e.id AND ec.active ORDER BY ec.centre_id),
   e.active,e.authz_version,e.is_demo_identity,authz.admin_can_edit_employee(session_key,e.id)
 FROM public.employees e CROSS JOIN scope
 WHERE scope.level IS NOT NULL AND (employee_key IS NULL OR e.id=employee_key)
   AND (active_filter IS NULL OR e.active=active_filter)
   AND (role_key IS NULL OR EXISTS(SELECT 1 FROM public.employee_roles r WHERE r.employee_id=e.id AND r.active AND r.role_id=role_key))
   AND (search_term IS NULL OR strpos(lower(e.id),lower(search_term))>0
     OR strpos(lower(e.payload->'name'->>'ar'),lower(search_term))>0
     OR strpos(lower(e.payload->'name'->>'fr'),lower(search_term))>0)
   AND (scope.level='national' AND governorate_key IS NULL AND centre_key IS NULL OR EXISTS(
     SELECT 1 FROM public.employee_centres ec JOIN centres ac ON ac.id=ec.centre_id
     WHERE ec.employee_id=e.id AND ec.active AND (governorate_key IS NULL OR ac.governorate_id=governorate_key)
     AND (centre_key IS NULL OR ac.id=centre_key)))
 ORDER BY e.id LIMIT greatest(1,least(row_limit,500)) OFFSET greatest(row_offset,0)
$$;

CREATE FUNCTION authz.admin_user_history(session_key uuid, employee_key text)
RETURNS TABLE(id uuid,actor_id text,action text,created_at timestamptz,changes text[])
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
 SELECT ev.id,ev.actor_id,ev.action,ev.created_at,ev.changes
 FROM public.administrative_user_events ev
 WHERE ev.employee_id=employee_key AND EXISTS(SELECT 1 FROM authz.admin_users(session_key,NULL,NULL,NULL,NULL,NULL,employee_key,1,0))
 AND (authz.admin_level(session_key)='national' OR NOT EXISTS(
  SELECT 1 FROM unnest(ev.centre_ids) AS historical(centre_id)
  WHERE NOT EXISTS(SELECT 1 FROM authz.admin_centres(session_key) ac WHERE ac.id=historical.centre_id)
 )) ORDER BY ev.created_at DESC,ev.id DESC LIMIT 200
$$;

CREATE FUNCTION authz.admin_save_user(session_key uuid, employee_key text, expected_version integer,
                                     profile_name jsonb, specialty_value jsonb, role_key text, centre_keys text[],
                                     active_value boolean, synthetic_value boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
 DECLARE level text; previous public.employees%ROWTYPE; old_centres text[]; new_centres text[];
  old_roles text[]; event_centres text[]; primary_centre text; role_value text; new_profile jsonb;
  changes text[] := '{}'; event_action text; new_active boolean; new_synthetic boolean;
 BEGIN
  IF current_setting('masar.purpose',true) IS DISTINCT FROM 'administration.write' THEN RETURN 'unavailable'; END IF;
  -- Serialize changes to either account and revalidate the administrative role and session after the lock.
  PERFORM 1 FROM public.employees e WHERE e.id IN (authz.employee_id(),employee_key) ORDER BY e.id FOR UPDATE;
  level:=authz.admin_level(session_key);
  IF level IS NULL OR NOT authz.capability('platform.admin.write') THEN RETURN 'unavailable'; END IF;
  SELECT * INTO previous FROM public.employees WHERE id=employee_key;
  IF expected_version IS NULL THEN
   IF previous.id IS NOT NULL OR employee_key !~ '^staff-[0-9a-f]{32}$' THEN RETURN 'conflict'; END IF;
   IF profile_name IS NULL OR specialty_value IS NULL OR role_key IS NULL OR centre_keys IS NULL OR active_value IS NOT NULL THEN RETURN 'invalid'; END IF;
  ELSE
   IF previous.id IS NULL OR NOT authz.admin_can_edit_employee(session_key,employee_key) THEN RETURN 'unavailable'; END IF;
   IF previous.authz_version<>expected_version THEN RETURN 'conflict'; END IF;
  END IF;
  IF role_key IS NOT NULL AND NOT (role_key IN ('social','psychologist','educator') OR (level='national' AND role_key='regional_admin')) THEN RETURN 'unavailable'; END IF;
  IF centre_keys IS NOT NULL AND (cardinality(centre_keys) NOT BETWEEN 1 AND 24 OR EXISTS(
   SELECT 1 FROM unnest(centre_keys) c(id) WHERE NOT EXISTS(SELECT 1 FROM authz.admin_centres(session_key) ac WHERE ac.id=c.id)
  )) THEN RETURN 'unavailable'; END IF;
  SELECT coalesce(array_agg(centre_id ORDER BY centre_id),'{}') INTO old_centres FROM public.employee_centres WHERE employee_id=employee_key AND active;
  SELECT coalesce(array_agg(role_id ORDER BY role_id),'{}') INTO old_roles FROM public.employee_roles WHERE employee_id=employee_key AND active;
  new_centres:=coalesce(ARRAY(SELECT DISTINCT x FROM unnest(centre_keys) x ORDER BY x),old_centres);
  IF centre_keys IS NULL THEN new_centres:=old_centres; END IF;
  new_active:=coalesce(active_value,previous.active,true);
  new_synthetic:=coalesce(synthetic_value,previous.is_demo_identity,false);
  IF new_synthetic AND EXISTS(SELECT 1 FROM unnest(new_centres) ac(id)
                             WHERE NOT EXISTS(SELECT 1 FROM public.centres c WHERE c.id=ac.id AND c.is_demo)) THEN RETURN 'invalid'; END IF;
  primary_centre:=CASE WHEN previous.payload->>'centerId'=ANY(new_centres) THEN previous.payload->>'centerId' ELSE new_centres[1] END;
  role_value:=coalesce(role_key,previous.payload->>'role');
  new_profile:=coalesce(previous.payload,'{}'::jsonb)||jsonb_build_object('id',employee_key,
   'name',coalesce(profile_name,previous.payload->'name'),'specialty',coalesce(specialty_value,previous.payload->'specialty'),
   'role',role_value,'centerId',primary_centre);
  IF previous.id IS NULL THEN
   INSERT INTO public.employees(id,active,payload,is_demo_identity) VALUES(employee_key,true,new_profile,new_synthetic);
   changes:=ARRAY['name','specialty','roles','centres','synthetic'];
   event_action:='created';
  ELSE
   IF profile_name IS DISTINCT FROM previous.payload->'name' AND profile_name IS NOT NULL THEN changes:=array_append(changes,'name'); END IF;
   IF specialty_value IS DISTINCT FROM previous.payload->'specialty' AND specialty_value IS NOT NULL THEN changes:=array_append(changes,'specialty'); END IF;
   IF role_key IS NOT NULL AND ARRAY[role_key]<>old_roles THEN changes:=array_append(changes,'roles'); END IF;
   IF new_centres<>old_centres THEN changes:=array_append(changes,'centres'); END IF;
   IF new_active<>previous.active THEN changes:=array_append(changes,'active'); END IF;
   IF new_synthetic<>previous.is_demo_identity THEN changes:=array_append(changes,'synthetic'); END IF;
   IF cardinality(changes)=0 THEN RETURN 'ok'; END IF;
   UPDATE public.employees SET payload=new_profile,active=new_active,is_demo_identity=new_synthetic,
    authz_version=authz_version+1 WHERE id=employee_key;
   event_action:=CASE WHEN new_active<>previous.active THEN CASE WHEN new_active THEN 'reactivated' ELSE 'deactivated' END ELSE 'updated' END;
  END IF;
  IF role_key IS NOT NULL THEN
   UPDATE public.employee_roles SET active=false WHERE employee_id=employee_key AND role_id<>role_key AND active;
   INSERT INTO public.employee_roles(employee_id,role_id,active) VALUES(employee_key,role_key,true)
    ON CONFLICT(employee_id,role_id) DO UPDATE SET active=true;
  END IF;
  IF centre_keys IS NOT NULL THEN
   UPDATE public.employee_centres SET active=false WHERE employee_id=employee_key AND NOT centre_id=ANY(new_centres) AND active;
   INSERT INTO public.employee_centres(employee_id,centre_id,active,administrative_entry)
   SELECT employee_key,x,true,NOT x=ANY(old_centres) FROM unnest(new_centres) x
    ON CONFLICT(employee_id,centre_id) DO UPDATE SET active=true,
     administrative_entry=employee_centres.administrative_entry OR excluded.administrative_entry;
  END IF;
  IF changes && ARRAY['roles','centres','active','synthetic'] THEN
   UPDATE public.sessions SET revoked_at=now() WHERE employee_id=employee_key AND revoked_at IS NULL;
  END IF;
  IF changes && ARRAY['roles','centres'] THEN
   UPDATE public.case_assignments a SET assignment_status='REVOKED',valid_to=greatest(now(),a.valid_from)
   FROM public.cases ca WHERE a.employee_id=employee_key AND a.case_id=ca.id AND a.assignment_status='ACTIVE'
    AND (NOT ca.centre_id=ANY(new_centres) OR role_key IS NOT NULL AND a.role_id<>role_key);
   UPDATE public.group_assignments a SET assignment_status='REVOKED',valid_to=greatest(now(),a.valid_from)
   FROM public.child_groups g WHERE a.employee_id=employee_key AND a.group_id=g.id AND a.assignment_status='ACTIVE'
    AND (NOT g.centre_id=ANY(new_centres) OR role_key IS NOT NULL AND a.role_id<>role_key);
  END IF;
  IF changes && ARRAY['roles','centres','active'] THEN
   UPDATE public.record_grants SET revoked_at=now() WHERE employee_id=employee_key AND revoked_at IS NULL;
  END IF;
  SELECT ARRAY(SELECT DISTINCT x FROM unnest(old_centres||new_centres) x ORDER BY x) INTO event_centres;
  INSERT INTO public.administrative_user_events(employee_id,actor_id,action,changes,centre_ids)
  VALUES(employee_key,authz.employee_id(),event_action,changes,event_centres);
  INSERT INTO public.audit_events(employee_id,action,resource_type,resource_id,success,metadata)
  VALUES(authz.employee_id(),'administration.user.'||event_action,'employee',employee_key,true,jsonb_build_object('changes',changes));
  RETURN 'ok';
 END $$;

REVOKE ALL ON FUNCTION authz.admin_level(uuid),authz.admin_centres(uuid),authz.admin_can_edit_employee(uuid,text),
 authz.admin_users(uuid,text,text,text,boolean,text,text,integer,integer),authz.admin_user_history(uuid,text),
 authz.admin_save_user(uuid,text,integer,jsonb,jsonb,text,text[],boolean,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION authz.admin_level(uuid),authz.admin_centres(uuid),authz.admin_can_edit_employee(uuid,text),
 authz.admin_users(uuid,text,text,text,boolean,text,text,integer,integer),authz.admin_user_history(uuid,text),
 authz.admin_save_user(uuid,text,integer,jsonb,jsonb,text,text[],boolean,boolean) TO masar_app;

CREATE FUNCTION authz.admin_opened_date(payload jsonb, created timestamptz) RETURNS date
LANGUAGE sql STABLE AS $$
 SELECT CASE WHEN payload->>'openedAt' ~ '^\d{4}-\d{2}-\d{2}$' AND pg_input_is_valid(payload->>'openedAt','date')
             THEN (payload->>'openedAt')::date ELSE (created AT TIME ZONE 'UTC')::date END
$$;

CREATE FUNCTION authz.admin_cases(session_key uuid, governorate_key text, centre_key text, code_prefix text,
                                  stage_filter integer, row_limit integer, row_offset integer)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
 WITH matches AS MATERIALIZED (
  SELECT ch.child_code,ac.id AS centre_id,ac.governorate_id,
   CASE WHEN ca.payload->>'stage' ~ '^[1-5]$' THEN (ca.payload->>'stage')::integer END AS stage,
   CASE WHEN ca.payload->>'status' IN ('active','closed','archived','transferred','onHold') THEN ca.payload->>'status' END AS status,
   authz.admin_opened_date(ca.payload,ca.created_at) AS opened_at
  FROM authz.admin_centres(session_key) ac JOIN public.cases ca ON ca.centre_id=ac.id
  JOIN public.children ch ON ch.id=ca.child_id
  WHERE (governorate_key IS NULL OR ac.governorate_id=governorate_key) AND (centre_key IS NULL OR ac.id=centre_key)
   AND (code_prefix IS NULL OR starts_with(ch.child_code,upper(code_prefix)))
   AND (stage_filter IS NULL OR ca.payload->>'stage'=stage_filter::text)
 ), page AS (
  SELECT * FROM matches ORDER BY child_code,opened_at DESC,centre_id,stage,status
  LIMIT greatest(1,least(row_limit,500)) OFFSET greatest(0,row_offset)
 )
 SELECT jsonb_build_object('total',(SELECT count(*) FROM matches),'cases',coalesce((SELECT jsonb_agg(to_jsonb(page)
  ORDER BY child_code,opened_at DESC,centre_id,stage,status) FROM page),'[]'))
 WHERE authz.admin_level(session_key) IS NOT NULL
$$;

CREATE FUNCTION authz.admin_stats(session_key uuid, governorate_key text, centre_key text,
                                 first_day date, last_day date, date_unit text) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
 WITH scope AS MATERIALIZED (
  SELECT * FROM authz.admin_centres(session_key)
  WHERE (governorate_key IS NULL OR governorate_id=governorate_key) AND (centre_key IS NULL OR id=centre_key)
   AND last_day>=first_day AND last_day-first_day<=366 AND date_unit IN ('day','week','month')
 ), scoped_cases AS MATERIALIZED (
  SELECT ca.id,ca.centre_id,authz.admin_opened_date(ca.payload,ca.created_at) AS opened_at,
   CASE WHEN ca.payload->>'stage' ~ '^[1-5]$' THEN (ca.payload->>'stage')::integer END AS stage,
   coalesce(ca.payload->>'status'='active',false) AS active,
   CASE WHEN ca.payload->>'nextDue' ~ '^\d{4}-\d{2}-\d{2}$' AND pg_input_is_valid(ca.payload->>'nextDue','date')
        THEN (ca.payload->>'nextDue')::date END AS next_due
  FROM public.cases ca JOIN scope sc ON sc.id=ca.centre_id
 ), completed_sessions AS MATERIALIZED (
  SELECT a.id,a.centre_id,
   CASE WHEN a.payload->>'date' ~ '^\d{4}-\d{2}-\d{2}$' AND pg_input_is_valid(a.payload->>'date','date')
        THEN (a.payload->>'date')::date END AS date
  FROM public.activity_sessions a JOIN scope sc ON sc.id=a.centre_id WHERE a.status='completed'
 ), attendance AS (
  SELECT p.payload->>'attendance' AS status,count(*) AS count
  FROM completed_sessions a JOIN public.session_participants p ON p.session_id=a.id
  JOIN scoped_cases ca ON ca.id=p.case_id AND ca.centre_id=a.centre_id
  WHERE a.date BETWEEN first_day AND last_day GROUP BY p.payload->>'attendance'
 ), latest_documents AS (
  SELECT DISTINCT ON (dv.document_id) dv.document_id,dv.status
  FROM public.document_versions dv JOIN scoped_cases ca ON ca.id=dv.case_id
  WHERE dv.form_id IS NOT NULL AND (dv.created_at AT TIME ZONE 'UTC')::date BETWEEN first_day AND last_day
  ORDER BY dv.document_id,dv.version DESC
 ), centre_counts AS (
  SELECT sc.id AS centre_id,sc.governorate_id,
   count(ca.id) FILTER(WHERE ca.opened_at BETWEEN first_day AND last_day) AS registered,
   count(ca.id) FILTER(WHERE ca.active AND ca.opened_at<=last_day) AS active
  FROM scope sc LEFT JOIN scoped_cases ca ON ca.centre_id=sc.id GROUP BY sc.id,sc.governorate_id
 ), region_counts AS (
  SELECT governorate_id,sum(registered) AS registered,sum(active) AS active FROM centre_counts GROUP BY governorate_id
 ), dates AS (
  SELECT value::date AS date FROM generate_series(
   date_trunc(date_unit,first_day::timestamp),date_trunc(date_unit,last_day::timestamp),
   CASE date_unit WHEN 'day' THEN interval '1 day' WHEN 'week' THEN interval '1 week' ELSE interval '1 month' END) value
  WHERE last_day>=first_day AND last_day-first_day<=366 AND date_unit IN ('day','week','month')
 ), case_trend AS (
  SELECT date_trunc(date_unit,opened_at::timestamp)::date AS date,count(*) AS count
  FROM scoped_cases WHERE opened_at BETWEEN first_day AND last_day GROUP BY 1
 ), activity_trend AS (
  SELECT date_trunc(date_unit,date::timestamp)::date AS date,count(*) AS count
  FROM completed_sessions WHERE date BETWEEN first_day AND last_day GROUP BY 1
 )
 SELECT jsonb_build_object(
  'totals',jsonb_build_object(
   'centres',(SELECT count(*) FROM scope),
   'registered',(SELECT count(*) FROM scoped_cases WHERE opened_at BETWEEN first_day AND last_day),
   'active',(SELECT count(*) FROM scoped_cases WHERE active AND opened_at<=last_day),
   'activities',(SELECT count(*) FROM completed_sessions WHERE date BETWEEN first_day AND last_day),
   'assessments',(SELECT count(*) FROM public.initial_assessments a JOIN scoped_cases ca ON ca.id=a.case_id
      WHERE (a.created_at AT TIME ZONE 'UTC')::date BETWEEN first_day AND last_day),
   'pending_actions',(SELECT count(*) FROM scoped_cases ca WHERE active AND opened_at<=last_day AND
      (next_due<=last_day OR EXISTS(SELECT 1 FROM public.tasks t WHERE t.case_id=ca.id
        AND t.payload->>'completed' IS DISTINCT FROM 'true' AND (t.created_at AT TIME ZONE 'UTC')::date<=last_day))),
   'present',coalesce((SELECT count FROM attendance WHERE status='present'),0),
   'absent',coalesce((SELECT count FROM attendance WHERE status='absent'),0),
   'excused',coalesce((SELECT count FROM attendance WHERE status='excused'),0),
   'complete_documents',(SELECT count(*) FROM latest_documents WHERE lower(status) IN ('completed','validated','approved')),
   'recorded_documents',(SELECT count(*) FROM latest_documents)),
  'stages',(SELECT jsonb_agg(jsonb_build_object('stage',st.stage,'count',st.count) ORDER BY st.stage)
    FROM (SELECT stages.stage,count(ca.id) AS count FROM generate_series(1,5) stages(stage)
          LEFT JOIN scoped_cases ca ON ca.stage=stages.stage AND ca.opened_at<=last_day GROUP BY stages.stage) st),
  'centres',coalesce((SELECT jsonb_agg(to_jsonb(cc) ORDER BY cc.centre_id) FROM centre_counts cc),'[]'),
  'regions',coalesce((SELECT jsonb_agg(to_jsonb(rc) ORDER BY rc.governorate_id) FROM region_counts rc),'[]'),
  'trend',coalesce((SELECT jsonb_agg(jsonb_build_object('date',d.date,'registered',coalesce(ct.count,0),'activities',coalesce(at.count,0)) ORDER BY d.date)
     FROM dates d LEFT JOIN case_trend ct USING(date) LEFT JOIN activity_trend at USING(date)),'[]')
 ) WHERE authz.admin_level(session_key) IS NOT NULL
$$;

REVOKE ALL ON FUNCTION authz.admin_cases(uuid,text,text,text,integer,integer,integer),authz.admin_stats(uuid,text,text,date,date,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION authz.admin_cases(uuid,text,text,text,integer,integer,integer),authz.admin_stats(uuid,text,text,date,date,text) TO masar_app;
