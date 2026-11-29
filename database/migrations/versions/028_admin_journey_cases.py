"""Scoped code-only administrative journey and group filter."""
from alembic import op

revision = '028_admin_journey_cases'
down_revision = '027_child_code_correction'
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
    CREATE FUNCTION authz.admin_journey_cases(session_key uuid, group_key text, code_query text,
        stage_filter integer, exact_code boolean, row_limit integer, row_offset integer)
    RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path=pg_catalog,public,authz AS $$
        WITH scope AS MATERIALIZED (
            SELECT * FROM authz.admin_centres(session_key)
        ), permitted AS MATERIALIZED (
            SELECT ch.child_code, ac.id AS centre_id,
                CASE WHEN ca.payload->>'stage' ~ '^[1-5]$' THEN (ca.payload->>'stage')::integer END AS stage,
                CASE WHEN ca.payload->>'status' IN ('active','closed','archived','transferred','onHold')
                     THEN ca.payload->>'status' END AS status,
                authz.admin_opened_date(ca.payload,ca.created_at) AS opened_at
            FROM scope ac JOIN public.cases ca ON ca.centre_id=ac.id
            JOIN public.children ch ON ch.id=ca.child_id
            WHERE (code_query IS NULL OR CASE WHEN exact_code THEN ch.child_code=upper(code_query)
                    ELSE starts_with(ch.child_code,upper(code_query)) END)
              AND (group_key IS NULL OR EXISTS (
                SELECT 1 FROM public.child_group_memberships m
                WHERE m.case_id=ca.id AND m.group_id=group_key AND m.membership_status='ACTIVE'
                  AND m.valid_from<=now() AND (m.valid_to IS NULL OR m.valid_to>now())
              ))
        ), child_cases AS (
            SELECT DISTINCT ON(child_code) * FROM permitted
            ORDER BY child_code,(status='active') DESC NULLS LAST,opened_at DESC,centre_id,stage,status
        ), matches AS MATERIALIZED (
            SELECT * FROM (SELECT * FROM child_cases WHERE NOT exact_code
                           UNION ALL SELECT * FROM permitted WHERE exact_code) AS result
            WHERE stage_filter IS NULL OR stage=stage_filter
        ), page AS (
            SELECT * FROM matches ORDER BY child_code,(status='active') DESC NULLS LAST,opened_at DESC,centre_id,stage,status
            LIMIT greatest(1,least(row_limit,500)) OFFSET greatest(0,row_offset)
        )
        SELECT jsonb_build_object(
            'total',(SELECT count(*) FROM matches),
            'stages',(SELECT coalesce(jsonb_agg(to_jsonb(counts)),'[]') FROM
                (SELECT stage,count(*) AS count FROM matches WHERE stage IS NOT NULL GROUP BY stage) AS counts),
            'cases',(SELECT coalesce(jsonb_agg(to_jsonb(page) ORDER BY child_code,(status='active') DESC NULLS LAST,
                opened_at DESC,centre_id,stage,status),'[]') FROM page)
        )
        WHERE authz.admin_level(session_key) IS NOT NULL
          AND (group_key IS NULL OR EXISTS (
            SELECT 1 FROM public.child_groups g JOIN scope ac ON ac.id=g.centre_id
            WHERE g.id=group_key AND g.status='ACTIVE'
          ));
    $$;
    REVOKE ALL ON FUNCTION authz.admin_journey_cases(uuid,text,text,integer,boolean,integer,integer) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION authz.admin_journey_cases(uuid,text,text,integer,boolean,integer,integer) TO masar_app;
    """)


def downgrade():
    op.execute('DROP FUNCTION authz.admin_journey_cases(uuid,text,text,integer,boolean,integer,integer)')
