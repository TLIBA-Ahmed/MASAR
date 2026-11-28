"""Audited, time-bound consultation rights for non-confidential form documents."""
from alembic import op

revision = '025_form_access_requests'
down_revision = '024_stage_recommendations'
branch_labels = None
depends_on = None


def upgrade():
    connection=op.get_bind()
    connection.connection.driver_connection.execute('''
    CREATE TABLE public.form_access_requests (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        requester_id text NOT NULL REFERENCES public.employees(id),
        case_id text NOT NULL REFERENCES public.cases(id),
        document_id text NOT NULL REFERENCES public.documents(id),
        requested_hours integer NOT NULL CHECK (requested_hours BETWEEN 1 AND 168),
        purpose text NOT NULL CHECK (length(trim(purpose)) BETWEEN 3 AND 800),
        requested_at timestamptz NOT NULL DEFAULT now(),
        status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','revoked')),
        approver_id text REFERENCES public.employees(id),
        decided_at timestamptz,
        expires_at timestamptz,
        revoked_at timestamptz,
        audit_reference uuid REFERENCES public.audit_events(id),
        CHECK (approver_id IS DISTINCT FROM requester_id)
    );
    CREATE UNIQUE INDEX pending_form_access_request
        ON public.form_access_requests(requester_id,document_id) WHERE status='pending';
    CREATE INDEX form_access_request_document ON public.form_access_requests(document_id,requester_id) WHERE status='approved';
    ALTER TABLE public.form_access_requests ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.form_access_requests FORCE ROW LEVEL SECURITY;

    CREATE FUNCTION authz.form_requestable(case_key text, document_key text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
        SELECT authz.case_allowed(case_key) AND EXISTS (
            SELECT 1 FROM public.documents d JOIN public.form_definitions f ON document_key=case_key||'-'||f.id
            WHERE d.case_id=case_key AND d.id=document_key AND d.category=f.category
              AND d.category IN ('social','educational','assessment','administrative','roadmap')
              AND d.sensitivity=1 AND EXISTS(SELECT 1 FROM public.document_versions v WHERE v.document_id=d.id)
        );
    $$;
    CREATE FUNCTION authz.form_request_approver(case_key text, document_key text, requester_key text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
        SELECT authz.employee_id() IS DISTINCT FROM requester_key AND authz.form_requestable(case_key,document_key)
            AND authz.has_scope(case_key,'form.access.share') AND EXISTS (
                SELECT 1 FROM public.documents d WHERE d.id=document_key
                AND authz.case_allowed(case_key,d.category,'read') AND authz.case_allowed(case_key,d.category,'write')
            );
    $$;
    CREATE FUNCTION authz.form_request_access(case_key text, category_key text, sensitivity_level integer, document_key text)
    RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
        SELECT current_setting('masar.purpose',true) IN ('case.read','forms.read') AND sensitivity_level=1
            AND EXISTS(SELECT 1 FROM public.form_access_requests r JOIN public.documents d ON d.id=r.document_id
                WHERE r.requester_id=authz.employee_id() AND r.case_id=case_key AND r.document_id=document_key
                    AND d.category=category_key AND r.status='approved' AND r.expires_at>now());
    $$;
    CREATE FUNCTION authz.may_request_form_access(case_key text, form_key text) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
        SELECT current_setting('masar.purpose',true)='forms.read'
            AND authz.capability('form.access.request') AND authz.has_scope(case_key,'form.access.request')
            AND authz.form_requestable(case_key,case_key||'-'||form_key)
            AND NOT authz.document_allowed(case_key||'-'||form_key);
    $$;
    CREATE FUNCTION authz.create_form_access_request(case_key text, form_key text, reason text, hours integer) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
    DECLARE request_key uuid; document_key text := case_key||'-'||form_key;
    BEGIN
        IF NOT authz.may_request_form_access(case_key,form_key) THEN RETURN NULL; END IF;
        INSERT INTO public.form_access_requests(requester_id,case_id,document_id,requested_hours,purpose)
            VALUES(authz.employee_id(),case_key,document_key,hours,reason)
            ON CONFLICT(requester_id,document_id) WHERE status='pending' DO NOTHING RETURNING id INTO request_key;
        IF request_key IS NULL THEN
            SELECT id INTO request_key FROM public.form_access_requests
                WHERE requester_id=authz.employee_id() AND document_id=document_key AND status='pending';
        ELSE
            INSERT INTO public.audit_events(employee_id,action,resource_type,resource_id,success,metadata)
                VALUES(authz.employee_id(),'form.access.request','form_access_request',request_key::text,true,'{}');
        END IF;
        RETURN request_key;
    END $$;
    CREATE FUNCTION authz.form_access_review(request_key uuid, decision text) RETURNS boolean
    LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
    DECLARE item public.form_access_requests%ROWTYPE; event_key uuid;
    BEGIN
        IF current_setting('masar.purpose',true) IS DISTINCT FROM 'forms.write' THEN RETURN false; END IF;
        SELECT * INTO item FROM public.form_access_requests WHERE id=request_key FOR UPDATE;
        IF NOT FOUND OR NOT authz.form_request_approver(item.case_id,item.document_id,item.requester_id) THEN RETURN false; END IF;
        IF (item.status='pending' AND decision IN ('approved','rejected'))
            OR (item.status='approved' AND item.expires_at>now() AND decision='revoked') THEN
            INSERT INTO public.audit_events(employee_id,action,resource_type,resource_id,success,metadata)
                VALUES(authz.employee_id(),'form.access.'||decision,'form_access_request',request_key::text,true,'{}')
                RETURNING id INTO event_key;
            UPDATE public.form_access_requests SET status=decision,audit_reference=event_key,
                approver_id=CASE WHEN decision='revoked' THEN approver_id ELSE authz.employee_id() END,
                decided_at=CASE WHEN decision='revoked' THEN decided_at ELSE now() END,
                expires_at=CASE WHEN decision='approved' THEN now()+make_interval(hours => requested_hours) ELSE expires_at END,
                revoked_at=CASE WHEN decision='revoked' THEN now() ELSE NULL END WHERE id=request_key;
            RETURN true;
        END IF;
        RETURN false;
    END $$;
    CREATE FUNCTION authz.visible_form_access_requests() RETURNS TABLE(
        id uuid, child_code text, case_id text, form_id text, purpose text, requested_hours integer,
        requested_at timestamptz, status text, expires_at timestamptz, can_decide boolean
    ) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public,authz AS $$
        SELECT r.id,ch.child_code,r.case_id,substring(r.document_id FROM length(r.case_id)+2),
               r.purpose,r.requested_hours,r.requested_at,
               CASE WHEN r.status='approved' AND r.expires_at<=now() THEN 'expired' ELSE r.status END,
               r.expires_at,authz.form_request_approver(r.case_id,r.document_id,r.requester_id)
        FROM public.form_access_requests r JOIN public.cases c ON c.id=r.case_id
        JOIN public.children ch ON ch.id=c.child_id WHERE current_setting('masar.purpose',true)='forms.read'
            AND (r.requester_id=authz.employee_id() AND authz.case_allowed(r.case_id)
                OR authz.form_request_approver(r.case_id,r.document_id,r.requester_id))
        ORDER BY (r.status='pending') DESC,r.requested_at DESC,r.id LIMIT 100;
    $$;
    REVOKE ALL ON FUNCTION authz.form_requestable(text,text),authz.form_request_approver(text,text,text),
        authz.form_request_access(text,text,integer,text),authz.may_request_form_access(text,text),authz.create_form_access_request(text,text,text,integer),
        authz.form_access_review(uuid,text),authz.visible_form_access_requests() FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION authz.may_request_form_access(text,text),authz.create_form_access_request(text,text,text,integer),
        authz.form_access_review(uuid,text),authz.visible_form_access_requests() TO masar_app;
    INSERT INTO public.role_permissions(role_id,permission)
        SELECT id,'form.access.request' FROM public.roles WHERE id IN ('social','educator','psychologist') ON CONFLICT DO NOTHING;
    INSERT INTO public.assignment_scopes(case_assignment_id,scope_code,granted_by)
        SELECT a.id,k.scope,a.assigned_by FROM public.case_assignments a
        JOIN public.assignment_scopes s ON s.case_assignment_id=a.id AND s.revoked_at IS NULL
        CROSS JOIN (VALUES ('form.access.request','general.read'),('form.access.share','general.write')) k(scope,gate)
        WHERE s.scope_code=k.gate AND a.role_id IN ('social','educator','psychologist') ON CONFLICT DO NOTHING;
    INSERT INTO public.group_assignment_scopes(group_assignment_id,scope_code,granted_by)
        SELECT a.id,k.scope,a.assigned_by FROM public.group_assignments a
        JOIN public.group_assignment_scopes s ON s.group_assignment_id=a.id AND s.revoked_at IS NULL
        CROSS JOIN (VALUES ('form.access.request','general.read'),('form.access.share','general.write'),('form.access.share','psychological.write')) k(scope,gate)
        WHERE s.scope_code=k.gate AND a.role_id IN ('social','educator','psychologist') ON CONFLICT DO NOTHING;
    ''')
    definition=connection.exec_driver_sql(
        "SELECT pg_get_functiondef('authz.record_allowed(text,text,integer,text,text)'::regprocedure)"
    ).scalar_one()
    marker='AND (authz.case_allowed(case_key,category_key,operation) OR'
    if definition.count(marker)!=1:
        raise RuntimeError('Review record authorization before enabling temporary form consultation.')
    connection.connection.driver_connection.execute(definition.replace(
        marker,marker+" (operation='read' AND authz.form_request_access(case_key,category_key,sensitivity_level,resource_key)) OR",1
    ))


def downgrade():
    raise RuntimeError('Access decisions are historical records. Restore the explicit pre-migration backup.')
