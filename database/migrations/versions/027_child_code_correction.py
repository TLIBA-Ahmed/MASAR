"""Provide a national-only, explicitly audited correction of a permanent code."""
from alembic import op

revision = '027_child_code_correction'
down_revision = '026_administrative_groups'
branch_labels = None
depends_on = None


def upgrade():
    op.get_bind().connection.driver_connection.execute('''
    CREATE FUNCTION authz.admin_correct_child_code(session_key uuid, expected_code text, centre_key text, reason text)
    RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public,authz,privacy AS $$
    DECLARE child_key text; region_number integer; sex_number integer; corrected text; previous_context text;
    BEGIN
        IF current_setting('masar.purpose',true) IS DISTINCT FROM 'administration.write'
            OR authz.admin_level(session_key) IS DISTINCT FROM 'national'
            OR NOT authz.capability('platform.admin.write')
            OR expected_code !~ '^[0-9]{8}$' OR coalesce(length(trim(reason)),0) NOT BETWEEN 8 AND 800 THEN RETURN NULL; END IF;
        SELECT r.region_code INTO region_number FROM authz.admin_centres(session_key) c
            JOIN privacy.child_code_regions r ON r.governorate_id=c.governorate_id WHERE c.id=centre_key;
        IF region_number IS NULL THEN RETURN NULL; END IF;
        SELECT ch.id INTO child_key FROM public.children ch WHERE ch.child_code=expected_code FOR UPDATE;
        IF child_key IS NULL OR NOT EXISTS(SELECT 1 FROM public.cases c JOIN authz.admin_centres(session_key) ac
            ON ac.id=c.centre_id WHERE c.child_id=child_key) THEN RETURN NULL; END IF;
        SELECT CASE personal_information->>'gender' WHEN 'male' THEN 1 WHEN 'female' THEN 2 END INTO sex_number
            FROM public.child_identities WHERE child_id=child_key;
        IF sex_number IS NULL THEN RETURN jsonb_build_object('error','CHILD_CODE_INFORMATION_REQUIRED'); END IF;
        IF left(expected_code,4)=lpad(region_number::text,2,'0')||lpad(sex_number::text,2,'0') THEN
            RETURN jsonb_build_object('error','CHILD_CODE_ALREADY_CONSISTENT');
        END IF;
        corrected=privacy.next_regional_child_code(region_number,sex_number);
        IF corrected IS NULL THEN RETURN jsonb_build_object('error','CHILD_CODE_SEQUENCE_SATURATED'); END IF;
        INSERT INTO privacy.child_code_aliases(alias,child_id) VALUES(expected_code,child_key);
        previous_context=coalesce(current_setting('masar.code_correction',true),'');
        PERFORM set_config('masar.code_correction',child_key,true);
        UPDATE public.children SET child_code=corrected WHERE id=child_key;
        PERFORM set_config('masar.code_correction',previous_context,true);
        INSERT INTO public.access_review_events(employee_id,actor_id,action,resource_id,reason)
            VALUES(authz.employee_id(),authz.employee_id(),'CHILD_CODE_CORRECTED',child_key,reason);
        INSERT INTO public.audit_events(employee_id,action,resource_type,resource_id,success,metadata)
            VALUES(authz.employee_id(),'administration.child_code.correct','child',child_key,true,
                jsonb_build_object('reference_centre',centre_key,'previous_code',expected_code,'new_code',corrected));
        RETURN jsonb_build_object('child_code',corrected);
    END $$;
    REVOKE ALL ON FUNCTION authz.admin_correct_child_code(uuid,text,text,text) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION authz.admin_correct_child_code(uuid,text,text,text) TO masar_app;
    ''')


def downgrade():
    raise RuntimeError('Corrected codes have external references. Restore the explicit pre-migration backup.')
