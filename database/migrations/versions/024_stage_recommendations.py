"""Persist stage evidence and professional feedback in the existing recommendation engine."""
from alembic import op

revision = '024_stage_recommendations'
down_revision = '023_child_codes_identity'
branch_labels = None
depends_on = None


def upgrade():
    # Avoid shadowing the function's record variable when checking catalogue roles.
    connection = op.get_bind()
    definition = connection.exec_driver_sql(
        "SELECT pg_get_functiondef('authz.journey_source_allowed(text,text,text,text[])'::regprocedure)"
    ).scalar_one()
    previous = 'unnest(i.required_roles) r WHERE authz.has_role(r)'
    if definition.count(previous) != 1:
        raise RuntimeError('Review journey catalogue role aliases before installing stage recommendations')
    connection.connection.driver_connection.execute(
        definition.replace(previous, 'unnest(i.required_roles) AS role_id WHERE authz.has_role(role_id)')
    )
    op.execute("""
        ALTER TABLE recommendation_runs ALTER COLUMN template_id DROP NOT NULL;
        ALTER TABLE recommendation_runs ADD CONSTRAINT recommendation_run_kind CHECK (
            template_id IS NOT NULL OR (
                input_payload->>'kind' = 'documentary' AND input_payload->>'stageId' IN ('1','2','3','4','5')
            ) IS TRUE
        );
        ALTER TABLE recommendation_candidates ALTER COLUMN intervention_id DROP NOT NULL;
        ALTER TABLE recommendation_candidates ADD COLUMN evidence_references jsonb NOT NULL DEFAULT '[]';
        ALTER TABLE recommendation_candidates ADD COLUMN professional_role text REFERENCES roles;
        ALTER TABLE recommendation_candidates ADD CONSTRAINT recommendation_candidate_kind CHECK (
            (intervention_id IS NOT NULL AND evidence_references = '[]' AND professional_role IS NULL)
            OR (intervention_id IS NULL AND professional_role IS NOT NULL
                AND jsonb_typeof(evidence_references) = 'array' AND jsonb_array_length(evidence_references) BETWEEN 1 AND 3)
        );

        CREATE FUNCTION authz.recommendation_evidence_allowed(run_key text, role_key text, refs jsonb)
        RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
            SELECT authz.capability('recommendation.use') AND authz.has_role(role_key) AND EXISTS (
                SELECT 1 FROM public.recommendation_runs r
                WHERE r.id=run_key AND r.template_id IS NULL AND authz.run_allowed(r.id)
                AND NOT EXISTS (
                    SELECT 1 FROM jsonb_array_elements(refs) ref
                    WHERE NOT coalesce(CASE WHEN ref->>'kind'='form_definition' THEN EXISTS (
                        SELECT 1 FROM public.form_definitions f
                        WHERE f.id=ref->>'id' AND f.payload->>'role'=role_key
                        AND f.payload->'stages' @> jsonb_build_array((r.input_payload->>'stageId')::integer)
                        AND authz.record_allowed(r.case_id,f.category,
                            CASE WHEN f.category='psychological' THEN 3 ELSE 1 END,r.case_id||'-'||f.id)
                    ) ELSE authz.journey_source_allowed(r.case_id,ref->>'kind',ref->>'id') END, false)
                )
            );
        $$;
        REVOKE ALL ON FUNCTION authz.recommendation_evidence_allowed(text,text,jsonb) FROM PUBLIC;
        GRANT EXECUTE ON FUNCTION authz.recommendation_evidence_allowed(text,text,jsonb) TO masar_app;

        CREATE FUNCTION authz.recommendation_catalogue_allowed(run_key text, intervention_key text)
        RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
            SELECT authz.capability('recommendation.use') AND EXISTS (
                SELECT 1 FROM public.recommendation_runs r
                JOIN public.recommendation_templates t ON t.id=r.template_id
                WHERE r.id=run_key AND authz.run_allowed(r.id)
                AND EXISTS (SELECT 1 FROM public.template_roles tr WHERE tr.template_id=t.id AND authz.has_role(tr.role_id))
                AND NOT EXISTS (
                    SELECT 1 FROM unnest(t.required_scopes) scope
                    WHERE NOT authz.case_allowed(r.case_id,split_part(scope,'.',1),split_part(scope,'.',2))
                )
                AND authz.journey_source_allowed(r.case_id,'interventions',intervention_key)
                AND NOT EXISTS (
                    SELECT 1 FROM jsonb_array_elements_text(coalesce(r.input_payload->'goalIds','[]')) goal_id
                    WHERE NOT authz.journey_source_allowed(r.case_id,'roadmap_objectives',goal_id)
                )
                AND (r.input_payload->>'stageId' IS DISTINCT FROM '5' OR EXISTS (
                    SELECT 1 FROM public.intervention_events ev WHERE ev.case_id=r.case_id
                    AND ev.payload->>'stage'='5' AND ev.payload->>'type'='integration'
                    AND authz.journey_source_allowed(r.case_id,'intervention_events',ev.id)
                ))
            );
        $$;
        REVOKE ALL ON FUNCTION authz.recommendation_catalogue_allowed(text,text) FROM PUBLIC;
        GRANT EXECUTE ON FUNCTION authz.recommendation_catalogue_allowed(text,text) TO masar_app;

        CREATE POLICY recommendation_candidate_live_evidence ON recommendation_candidates AS RESTRICTIVE
        FOR ALL USING (CASE WHEN intervention_id IS NULL THEN authz.recommendation_evidence_allowed(run_id,professional_role,evidence_references)
            ELSE authz.recommendation_catalogue_allowed(run_id,intervention_id) END)
        WITH CHECK (CASE WHEN intervention_id IS NULL THEN authz.recommendation_evidence_allowed(run_id,professional_role,evidence_references)
            ELSE authz.recommendation_catalogue_allowed(run_id,intervention_id) END);
    """)


def downgrade():
    if op.get_bind().exec_driver_sql('SELECT EXISTS(SELECT 1 FROM recommendation_runs WHERE template_id IS NULL)').scalar_one():
        raise RuntimeError('Keep recorded documentary recommendations and their professional reviews')
    op.execute("""
        DROP POLICY recommendation_candidate_live_evidence ON recommendation_candidates;
        DROP FUNCTION authz.recommendation_evidence_allowed(text,text,jsonb);
        DROP FUNCTION authz.recommendation_catalogue_allowed(text,text);
        ALTER TABLE recommendation_candidates DROP CONSTRAINT recommendation_candidate_kind,
            DROP COLUMN evidence_references, DROP COLUMN professional_role, ALTER COLUMN intervention_id SET NOT NULL;
        ALTER TABLE recommendation_runs DROP CONSTRAINT recommendation_run_kind, ALTER COLUMN template_id SET NOT NULL;
    """)
