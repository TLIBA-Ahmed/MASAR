"""Durable CPU job queue and append-only reviewed activity proposals."""
from alembic import op

revision = '030_activity_proposals'
down_revision = '029_scoped_registrations'
branch_labels = None
depends_on = None


def upgrade():
    op.get_bind().connection.driver_connection.execute("""
    CREATE FUNCTION authz.activity_proposal_allowed(candidate_key text) RETURNS boolean
    LANGUAGE sql STABLE SET search_path=pg_catalog,public,authz AS $$
      SELECT current_setting('masar.purpose',true)='recommendation.generate' AND EXISTS (
        SELECT 1 FROM recommendation_candidates rc
        JOIN recommendation_runs r ON r.id=rc.run_id
        JOIN interventions i ON i.id=rc.intervention_id
        WHERE rc.id=candidate_key AND i.kind='activity' AND r.input_payload->>'stageId'='3'
          AND r.input_payload->>'activityV2'='true' AND r.employee_id=authz.employee_id()
          AND authz.case_allowed(r.case_id,'educational','read')
          AND authz.case_allowed(r.case_id,'roadmap','read')
          AND authz.capability('recommendation.use')
          AND (authz.has_role('educator') OR authz.has_role('social') OR authz.has_role('psychologist'))
          AND NOT (authz.has_role('administration') OR authz.has_role('regional_admin') OR authz.has_role('national_admin'))
          AND EXISTS (SELECT 1 FROM recommendation_templates t WHERE t.id=r.template_id)
      )
    $$;
    REVOKE ALL ON FUNCTION authz.activity_proposal_allowed(text) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION authz.activity_proposal_allowed(text) TO masar_app;

    CREATE TABLE activity_draft_jobs (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      candidate_id text NOT NULL REFERENCES recommendation_candidates(id),
      employee_id text NOT NULL REFERENCES employees(id),
      session_id uuid NOT NULL REFERENCES sessions(id),
      fingerprint text NOT NULL,
      snapshot jsonb NOT NULL,
      mode text NOT NULL CHECK(mode IN ('gemma4','demo','manual')),
      priority smallint NOT NULL CHECK(priority IN (0,1)),
      status text NOT NULL DEFAULT 'queued' CHECK(status IN
        ('queued','running','ready','stale','failed','model_unavailable')),
      attempts smallint NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 3),
      error_code text,
      lease uuid,
      leased_until timestamptz,
      available_at timestamptz NOT NULL DEFAULT now(),
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE(employee_id,fingerprint,mode)
    );
    CREATE INDEX activity_draft_queue ON activity_draft_jobs(priority DESC,available_at,created_at)
      WHERE status IN ('queued','running');
    ALTER TABLE activity_draft_jobs ENABLE ROW LEVEL SECURITY;
    ALTER TABLE activity_draft_jobs FORCE ROW LEVEL SECURITY;
    CREATE POLICY activity_job_read ON activity_draft_jobs FOR SELECT TO masar_app
      USING(employee_id=authz.employee_id() AND authz.activity_proposal_allowed(candidate_id)
        AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(snapshot->'documents') d
          WHERE NOT authz.journey_source_allowed(snapshot->>'case','document_versions',d->>'id'))
        AND (snapshot->>'project' IS NULL OR authz.journey_source_allowed(snapshot->>'case','document_versions',snapshot->>'project'))
        AND (snapshot->>'workshop' IS NULL OR authz.journey_source_allowed(snapshot->>'case','activity_sessions',snapshot->>'workshop'))
        AND (snapshot->>'group' IS NULL OR authz.group_allowed(snapshot->>'group')));
    CREATE POLICY activity_job_write ON activity_draft_jobs FOR INSERT TO masar_app WITH CHECK(
      employee_id=authz.employee_id() AND authz.session_active(session_id,employee_id)
      AND authz.activity_proposal_allowed(candidate_id) AND status='queued'
      AND attempts=0 AND lease IS NULL AND leased_until IS NULL AND error_code IS NULL);
    CREATE POLICY activity_job_finish ON activity_draft_jobs FOR UPDATE TO masar_app
      USING(employee_id=authz.employee_id() AND authz.activity_proposal_allowed(candidate_id))
      WITH CHECK(employee_id=authz.employee_id() AND authz.activity_proposal_allowed(candidate_id));
    GRANT SELECT,INSERT ON activity_draft_jobs TO masar_app;
    GRANT UPDATE(status,error_code,priority,available_at,session_id) ON activity_draft_jobs TO masar_app;

    CREATE TABLE activity_proposal_versions (
      job_id uuid REFERENCES activity_draft_jobs(id),
      version integer NOT NULL CHECK(version>0),
      status text NOT NULL CHECK(status IN ('draft','approved','rejected')),
      payload jsonb NOT NULL,
      author_id text NOT NULL REFERENCES employees(id),
      reason text,
      created_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY(job_id,version),
      CHECK (status='draft' OR length(trim(reason))>=3)
    );
    ALTER TABLE activity_proposal_versions ENABLE ROW LEVEL SECURITY;
    ALTER TABLE activity_proposal_versions FORCE ROW LEVEL SECURITY;
    CREATE POLICY activity_version_read ON activity_proposal_versions FOR SELECT TO masar_app
      USING(EXISTS(SELECT 1 FROM activity_draft_jobs j WHERE j.id=job_id));
    CREATE POLICY activity_version_append ON activity_proposal_versions FOR INSERT TO masar_app
      WITH CHECK(author_id=authz.employee_id() AND EXISTS(SELECT 1 FROM activity_draft_jobs j
        JOIN recommendation_candidates rc ON rc.id=j.candidate_id
        JOIN recommendation_runs r ON r.id=rc.run_id
        WHERE j.id=job_id AND (activity_proposal_versions.status='draft'
          OR authz.case_allowed(r.case_id,'educational','write'))));
    GRANT SELECT,INSERT ON activity_proposal_versions TO masar_app;

    CREATE SCHEMA activity_queue;
    REVOKE ALL ON SCHEMA activity_queue FROM PUBLIC;
    CREATE FUNCTION activity_queue.pending_count() RETURNS integer
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
      SELECT count(*)::integer FROM activity_draft_jobs WHERE status IN ('queued','running')
    $$;
    REVOKE ALL ON FUNCTION activity_queue.pending_count() FROM PUBLIC;
    GRANT USAGE ON SCHEMA activity_queue TO masar_app;
    GRANT EXECUTE ON FUNCTION activity_queue.pending_count() TO masar_app;

    CREATE FUNCTION activity_queue.claim(include_off_peak boolean)
    RETURNS TABLE(id uuid,employee_id text,session_id uuid,lease uuid)
    LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
    BEGIN
      IF current_setting('masar.purpose',true) IS DISTINCT FROM 'activity.queue.worker'
        OR authz.employee_id() IS NOT NULL THEN
        RETURN;
      END IF;
      PERFORM pg_advisory_xact_lock(hashtext('masar.activity_draft_claim')::bigint);
      UPDATE activity_draft_jobs j SET status='failed',error_code='JOB_LEASE_EXHAUSTED'
        WHERE j.status='running' AND j.leased_until<=now() AND j.attempts>=3;
      IF EXISTS(SELECT 1 FROM activity_draft_jobs j WHERE j.status='running' AND j.leased_until>now()) THEN
        RETURN;
      END IF;
      RETURN QUERY UPDATE activity_draft_jobs j
        SET status='running',lease=gen_random_uuid(),leased_until=now()+interval '3 minutes',attempts=j.attempts+1
        WHERE j.id=(SELECT q.id FROM activity_draft_jobs q WHERE q.mode<>'manual'
          AND q.available_at<=now() AND q.attempts<3 AND (q.priority=1 OR include_off_peak)
          AND (q.status='queued' OR (q.status='running' AND q.leased_until<=now()))
          ORDER BY q.priority DESC,q.created_at,q.id FOR UPDATE SKIP LOCKED LIMIT 1)
        RETURNING j.id,j.employee_id,j.session_id,j.lease;
    END
    $$;
    CREATE FUNCTION activity_queue.fail(job_key uuid, lease_key uuid, outcome text, code text)
    RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
      UPDATE activity_draft_jobs SET status=CASE WHEN outcome='queued' AND attempts>=3 THEN 'failed' ELSE outcome END,
          error_code=code,available_at=CASE WHEN outcome='queued' THEN now()+interval '10 seconds' ELSE available_at END
      WHERE id=job_key AND lease=lease_key AND status='running'
        AND current_setting('masar.purpose',true)='activity.queue.worker' AND authz.employee_id() IS NULL
        AND outcome IN ('failed','model_unavailable','stale','queued') AND code ~ '^[A-Z_]{3,60}$'
    $$;
    REVOKE ALL ON FUNCTION activity_queue.claim(boolean),activity_queue.fail(uuid,uuid,text,text) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION activity_queue.claim(boolean),activity_queue.fail(uuid,uuid,text,text) TO masar_app;
    """)


def downgrade():
    raise RuntimeError('Disable the activity proposal feature to preserve its history.')
