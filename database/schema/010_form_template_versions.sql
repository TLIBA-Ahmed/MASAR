ALTER TABLE form_definitions ADD COLUMN active boolean NOT NULL DEFAULT true;

CREATE TABLE form_definition_versions (
 form_id text NOT NULL CHECK(form_id ~ '^F(0[1-9]|[1-9][0-9])$'),
 version integer NOT NULL CHECK(version>0),
 category text NOT NULL CHECK(category IN ('administrative','assessment','educational','psychological','roadmap','social')),
 status text NOT NULL CHECK(status IN ('draft','published','archived')),
 definition jsonb NOT NULL CHECK(jsonb_typeof(definition)='object'),
 created_by text REFERENCES employees,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(form_id,version)
);

INSERT INTO form_definition_versions(form_id,version,category,status,definition)
 SELECT id,version,category,'published',payload FROM form_definitions;

CREATE FUNCTION authz.remember_form_template_seed() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
 BEGIN
  INSERT INTO public.form_definition_versions(form_id,version,category,status,definition)
  VALUES(NEW.id,NEW.version,NEW.category,'published',NEW.payload) ON CONFLICT DO NOTHING;
  RETURN NEW;
 END $$;
CREATE TRIGGER remember_form_template_seed AFTER INSERT ON form_definitions
 FOR EACH ROW EXECUTE FUNCTION authz.remember_form_template_seed();

CREATE FUNCTION authz.protect_form_template_history() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,public,authz AS $$
 BEGIN
  IF TG_OP='DELETE' OR (OLD.status IN ('published','archived') AND (
   OLD.definition IS DISTINCT FROM NEW.definition OR OLD.form_id IS DISTINCT FROM NEW.form_id
   OR OLD.version IS DISTINCT FROM NEW.version OR OLD.category IS DISTINCT FROM NEW.category
   OR NEW.status='draft' OR OLD.status='archived' AND NEW.status<>'archived'
  )) THEN RAISE EXCEPTION 'IMMUTABLE_FORM_TEMPLATE' USING ERRCODE='42501'; END IF;
  RETURN NEW;
 END $$;
CREATE TRIGGER protect_form_template_history BEFORE UPDATE OR DELETE ON form_definition_versions
 FOR EACH ROW EXECUTE FUNCTION authz.protect_form_template_history();

CREATE TABLE form_template_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 form_id text NOT NULL,
 version integer NOT NULL,
 actor_id text NOT NULL REFERENCES employees,
 action text NOT NULL CHECK(action IN ('create','update','publish','archive','restore')),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 3 AND 1000),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(form_id,version) REFERENCES form_definition_versions(form_id,version)
);
ALTER TABLE form_template_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE form_template_events FORCE ROW LEVEL SECURITY;
REVOKE ALL ON form_template_events FROM PUBLIC;

ALTER TABLE form_definition_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE form_definition_versions FORCE ROW LEVEL SECURITY;
CREATE POLICY historical_form_template_read ON form_definition_versions FOR SELECT TO masar_app USING(
 status IN ('published','archived') AND authz.active_employee()
 AND current_setting('masar.purpose',true) IN ('case.read','forms.read','forms.write','administration.read','administration.write')
);
GRANT SELECT ON form_definition_versions TO masar_app;

CREATE FUNCTION authz.admin_template_versions(session_key uuid, form_key text DEFAULT NULL)
RETURNS TABLE(form_id text,version integer,status text,category text,definition jsonb,created_at timestamptz,
              updated_at timestamptz,created_by text,editable boolean,is_current boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
 WITH scope AS (SELECT authz.admin_level(session_key) AS level)
 SELECT v.form_id,v.version,v.status,v.category,v.definition,v.created_at,v.updated_at,v.created_by,
  v.status='draft' AND (scope.level='national' OR v.created_by=authz.employee_id()),
  coalesce(f.version=v.version AND f.active,false)
 FROM public.form_definition_versions v LEFT JOIN public.form_definitions f ON f.id=v.form_id CROSS JOIN scope
 WHERE scope.level IS NOT NULL AND (form_key IS NULL OR v.form_id=form_key)
  AND (v.status<>'draft' OR scope.level='national' OR v.created_by=authz.employee_id())
 ORDER BY v.form_id,v.version DESC
$$;

CREATE FUNCTION authz.admin_change_form_template(session_key uuid, form_key text, template_version integer,
 operation text, expected_updated_at timestamptz, category_key text, definition_value jsonb, reason_value text)
RETURNS TABLE(result text,changed_version integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
 DECLARE level text; previous public.form_definition_versions%ROWTYPE; published public.form_definitions%ROWTYPE;
  actor text:=authz.employee_id(); next_version integer;
 BEGIN
  IF current_setting('masar.purpose',true) IS DISTINCT FROM 'administration.write' THEN RETURN QUERY SELECT 'unavailable',NULL::integer; RETURN; END IF;
  PERFORM 1 FROM public.employees WHERE id=actor FOR UPDATE;
  level:=authz.admin_level(session_key);
  IF level IS NULL OR NOT authz.capability('platform.admin.write') OR form_key !~ '^F(0[1-9]|[1-9][0-9])$'
   OR operation NOT IN ('create','update','publish','archive','restore') THEN RETURN QUERY SELECT 'unavailable',NULL::integer; RETURN; END IF;
  IF reason_value IS NULL OR length(btrim(reason_value)) NOT BETWEEN 3 AND 1000 THEN RETURN QUERY SELECT 'invalid',NULL::integer; RETURN; END IF;
  IF operation IN ('publish','archive') AND (level<>'national' OR NOT authz.capability('platform.admin.publish'))
   THEN RETURN QUERY SELECT 'unavailable',NULL::integer; RETURN; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('template:'||form_key,0));
  SELECT * INTO published FROM public.form_definitions f WHERE f.id=form_key;
  IF operation<>'create' THEN
   SELECT * INTO previous FROM public.form_definition_versions v WHERE v.form_id=form_key AND v.version=template_version;
   IF previous.form_id IS NULL OR (previous.status='draft' AND level='regional' AND previous.created_by IS DISTINCT FROM actor)
    THEN RETURN QUERY SELECT 'unavailable',NULL::integer; RETURN; END IF;
  END IF;
  IF operation='restore' THEN
   IF previous.status='draft' THEN RETURN QUERY SELECT 'conflict',NULL::integer; RETURN; END IF;
   definition_value:=previous.definition;
   category_key:=previous.category;
  END IF;
  IF operation IN ('create','update','restore') AND (definition_value IS NULL OR jsonb_typeof(definition_value)<>'object'
    OR jsonb_typeof(definition_value->'reference') IS DISTINCT FROM 'array'
    OR jsonb_typeof(definition_value->'sections') IS DISTINCT FROM 'array')
   THEN RETURN QUERY SELECT 'invalid',NULL::integer; RETURN; END IF;
  IF operation IN ('create','restore') THEN
   SELECT coalesce(max(v.version),0)+1 INTO next_version FROM public.form_definition_versions v WHERE v.form_id=form_key;
   SELECT coalesce(published.category,(SELECT v.category FROM public.form_definition_versions v WHERE v.form_id=form_key ORDER BY v.version LIMIT 1),category_key) INTO category_key;
   IF category_key IS NULL OR category_key NOT IN ('administrative','assessment','educational','psychological','roadmap','social')
    THEN RETURN QUERY SELECT 'invalid',NULL::integer; RETURN; END IF;
   INSERT INTO public.form_definition_versions(form_id,version,category,status,definition,created_by)
    VALUES(form_key,next_version,category_key,'draft',definition_value||jsonb_build_object('id',form_key,'version',next_version),actor);
  ELSIF operation='update' THEN
   IF previous.status<>'draft' OR previous.updated_at IS DISTINCT FROM expected_updated_at THEN RETURN QUERY SELECT 'conflict',NULL::integer; RETURN; END IF;
   UPDATE public.form_definition_versions v SET updated_at=clock_timestamp(),definition=definition_value||jsonb_build_object('id',form_key,'version',template_version)
    WHERE v.form_id=form_key AND v.version=template_version;
  ELSIF operation='publish' THEN
   IF previous.status<>'draft' OR coalesce(published.version>=template_version,false) THEN RETURN QUERY SELECT 'conflict',NULL::integer; RETURN; END IF;
   UPDATE public.form_definition_versions v SET status='published',updated_at=clock_timestamp() WHERE v.form_id=form_key AND v.version=template_version;
   INSERT INTO public.form_definitions(id,version,category,payload,active) VALUES(form_key,template_version,previous.category,previous.definition,true)
    ON CONFLICT(id) DO UPDATE SET version=excluded.version,payload=excluded.payload,active=true;
  ELSE
   IF previous.status<>'published' THEN RETURN QUERY SELECT 'conflict',NULL::integer; RETURN; END IF;
   UPDATE public.form_definition_versions v SET status='archived',updated_at=clock_timestamp() WHERE v.form_id=form_key AND v.version=template_version;
   UPDATE public.form_definitions f SET active=false WHERE f.id=form_key AND f.version=template_version;
  END IF;
  next_version:=coalesce(next_version,template_version);
  INSERT INTO public.form_template_events(form_id,version,actor_id,action,reason)
   VALUES(form_key,next_version,actor,operation,reason_value);
  INSERT INTO public.audit_events(employee_id,action,resource_type,resource_id,success,metadata)
   VALUES(actor,'administration.template.'||operation,'form_template',form_key,true,jsonb_build_object('version',next_version));
  RETURN QUERY SELECT 'ok',next_version;
 END $$;

REVOKE ALL ON FUNCTION authz.remember_form_template_seed(),authz.protect_form_template_history(),authz.admin_template_versions(uuid,text),
 authz.admin_change_form_template(uuid,text,integer,text,timestamptz,text,jsonb,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION authz.admin_template_versions(uuid,text),
 authz.admin_change_form_template(uuid,text,integer,text,timestamptz,text,jsonb,text) TO masar_app;
