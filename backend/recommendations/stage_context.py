"""Build documentary stage guidance from authorized metadata and the CDIS catalogue."""
from hashlib import sha256
import json

from ..authorization import AuthorizationService
from ..case_management import bi
from ..db import one, rows
from ..journey.catalogue import APPOINTMENT_TYPES, STAGES


RULES_VERSION = 'documentary-stage-v1'
PROFESSIONAL_ROLES = ('social', 'educator', 'psychologist')
STAGE_FORMS = {
    1: ('F01', 'F03', 'F15'),
    2: ('F02', 'F04', 'F08', 'F12', 'F17'),
    3: ('F13', 'F14', 'F05', 'F06', 'F16'),
    4: ('F09', 'F02', 'F13'),
    5: ('F16', 'F15'),
}
STAGE_RESOURCE_CONTEXTS = {
    1: ('social-coordination', 'administrative-followup', 'deadlines'),
    2: ('professional-resources', 'social-coordination', 'deadlines'),
    3: ('educational-resources', 'educational-project', 'workshops', 'training-project',
        'professional-resources', 'support-activities', 'social-intervention', 'family-support',
        'social-coordination', 'administrative-followup', 'deadlines', 'administrative-coordination'),
    4: (),
    5: ('orientation-integration',),
}


def source_allowed(c, case_id, kind, source_id):
    return bool(one(c, 'SELECT authz.journey_source_allowed(:case,:kind,:source) AS allowed',
                    case=case_id, kind=kind, source=source_id)['allowed'])


def eligible_stage_template(c, case_id, stage, template_id):
    if template_id not in STAGE_RESOURCE_CONTEXTS[stage]:
        return False
    if stage != 5:
        return True
    # The existing orientation catalogue can support a documented stage-5 context only.
    return bool(_historical_records(c, case_id, 5))


def _form_rules(c, policy, case_id, stage, cycle, professional_roles, history_only):
    form_ids = STAGE_FORMS[stage]
    definitions = {r['id']: r for r in rows(c, """SELECT id,version,category,active,payload->>'role' AS role,
        payload->'title' AS title FROM form_definitions
        WHERE id=ANY(:ids) AND payload->'stages' @> jsonb_build_array(CAST(:stage AS integer))""",
        ids=list(form_ids), stage=stage)}
    versions = rows(c, """SELECT DISTINCT ON (v.form_id) v.id,v.form_id,v.status,v.version,v.sha256
        FROM document_versions v JOIN form_definitions f ON f.id=v.form_id
        WHERE v.case_id=:case AND v.form_id=ANY(:ids)
        AND COALESCE(v.payload->>'stage', f.payload->'stages'->>0)=:stage_text
        AND ((:history AND v.status='validated') OR (NOT :history AND COALESCE(v.payload->>'cycle','1')=:cycle))
        ORDER BY v.form_id,v.version DESC,v.created_at DESC""",
        case=case_id, ids=list(form_ids), history=history_only, stage_text=str(stage), cycle=cycle)
    versions = {v['form_id']: v for v in versions}
    for form_id in form_ids:
        definition, version = definitions.get(form_id), versions.get(form_id)
        if not definition or definition['role'] not in professional_roles:
            continue
        scope = dict(id=f'{case_id}-{form_id}', case_id=case_id, category=definition['category'],
                     sensitivity=3 if definition['category'] == 'psychological' else 1)
        if not policy.can_access_record(scope):
            continue
        if version and not source_allowed(c, case_id, 'document_versions', version['id']):
            continue
        if history_only:
            if not version:
                continue
            reason = bi('نسخة مصادق عليها متاحة للقراءة في هذه المرحلة.',
                        'Une version validée est consultable pour cette étape.')
            rule = 'historical_form'
        elif version and version['status'] != 'validated':
            reason = bi('توجد نسخة متاحة تتطلب مراجعة مهنية قبل اعتمادها.',
                        'Une version accessible reste à examiner avant validation professionnelle.')
            rule = 'review_document'
        elif not version and definition['active'] and policy.can_access_record(scope, 'write'):
            reason = bi('هذه الاستمارة مرتبطة بالمرحلة ولم تظهر نسخة ضمن نطاق وصولك.',
                        'Ce formulaire est associé à l’étape. Aucune version ne figure dans votre périmètre d’accès.')
            rule = 'check_document'
        else:
            continue
        path = f'/documents/{case_id}/{form_id}?fromStage={stage}'
        refs = [dict(kind='form_definition', id=form_id, version=definition['version'])]
        if version:
            path += f"&version={version['id']}&view=1"
            refs.append(dict(kind='document_versions', id=version['id'], version=version['version'], sha256=version['sha256']))
        yield dict(key=f'{rule}-{form_id}', role=definition['role'], category='documentary', action=rule,
                   title=definition['title'], summary=reason, path=path, versionId=version['id'] if version else None,
                   sources=[dict(id=form_id, label=definition['title'], path=path,
                                 version=version['version'] if version else definition['version'])], refs=refs)


def _historical_records(c, case_id, stage):
    # Only fixed, existing record types contribute. No narrative reaches the cards.
    if stage == 4:
        kind, condition = 'initial_assessments', "payload->>'phase'='final'"
    else:
        kind, condition = 'intervention_events', "payload->>'type'='integration'"
    return [(kind, r) for r in rows(c, f"""SELECT id,payload->>'historicalDemo'='true' AS synthetic
        FROM {kind} WHERE case_id=:case AND payload->>'stage'=:stage AND {condition}
        ORDER BY created_at DESC,id LIMIT 8""", case=case_id, stage=str(stage))
            if source_allowed(c, case_id, kind, r['id'])]


def _historical_rules(c, case_id, stage, role):
    title = (bi('مراجعة التقييم النهائي الموثّق', 'Consulter l’évaluation finale documentée') if stage == 4
             else bi('مراجعة التوجيه الموثّق', 'Consulter l’orientation documentée'))
    for kind, row in _historical_records(c, case_id, stage):
        label = bi('سجل تاريخي اصطناعي', 'Élément historique synthétique') if row['synthetic'] else title
        source_id = row['id']
        path = f'/cases/{case_id}?tab=history&event={source_id}'
        yield dict(key=f'{kind}-{source_id}', role=role, category='history', action='consult_history',
                   title=title, path=path,
                   summary=bi('سجل مصرح به للمراجعة المهنية.', 'Un enregistrement autorisé est disponible pour la revue professionnelle.'),
                   sources=[dict(id=source_id, label=label, path=path)],
                   refs=[dict(id=source_id, kind=kind)])


def _appointments(c, employee_id, case_id, stage, role):
    for row in rows(c, """SELECT id,payload->>'date' AS date FROM appointments
        WHERE case_id=:case AND payload->>'professionalId'=:employee
        AND payload->>'type'=ANY(:types) AND payload->>'completed'='false'
        AND payload->>'date'>=current_date::text ORDER BY payload->>'date',id LIMIT 3""",
        case=case_id, employee=employee_id, types=list(APPOINTMENT_TYPES[stage])):
        source_id = row['id']
        if not source_allowed(c, case_id, 'appointments', source_id):
            continue
        title = bi('مراجعة موعد مبرمج', 'Vérifier un rendez-vous programmé')
        path = f'/calendar?appointment={source_id}'
        yield dict(key=f'appointment-{source_id}', role=role, category='schedule', action='consult_schedule',
                   title=title, path=path, date=row['date'],
                   summary=bi('يوجد موعد غير منجز في جدول أعمالك لهذا الملف.',
                              'Un rendez-vous à venir figure dans votre agenda pour ce dossier.'),
                   sources=[dict(id=source_id, label=title, path=path)],
                   refs=[dict(id=source_id, kind='appointments', date=row['date'])])


def stage_context(c, employee, case_id, stage, templates):
    policy = AuthorizationService(c, employee)
    policy.require_active_session()
    policy.require_case(case_id)
    case = one(c, "SELECT payload->>'status' AS status,payload->>'cycle' AS cycle FROM cases WHERE id=:case", case=case_id)
    roles = [r['id'] for r in rows(c, 'SELECT id FROM roles WHERE id=ANY(:roles) AND authz.has_role(id) ORDER BY id',
                                    roles=list(PROFESSIONAL_ROLES))] if policy.capability('recommendation.use') else []
    history_only = stage >= 4 or case['status'] != 'active'
    rules = list(_form_rules(c, policy, case_id, stage, case['cycle'] or '1', roles, history_only)) if roles else []
    if roles and stage >= 4:
        rules.extend(_historical_rules(c, case_id, stage, roles[0]))
    if roles and not history_only:
        rules.extend(_appointments(c, employee.employee_id, case_id, stage, roles[0]))
    available_ids = {t['id'] for t in templates}
    context_ids = [template_id for template_id in STAGE_RESOURCE_CONTEXTS[stage]
                   if template_id in available_ids and eligible_stage_template(c, case_id, stage, template_id)]
    fingerprint = sha256(json.dumps([RULES_VERSION, employee.employee_id, case_id, stage, case['status'],
                                    case['cycle'], rules, context_ids], sort_keys=True).encode()).hexdigest()
    return dict(stage=stage, title=STAGES[stage-1]['title'], rules=rules, fingerprint=fingerprint,
                contextIds=context_ids, mode='deterministic', historyOnly=history_only)
