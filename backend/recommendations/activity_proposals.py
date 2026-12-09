"""Stage 3 activity proposals, built from the central engine's authorized candidates."""
import hashlib
import json
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import text

from ..authorization import AuthorizationService
from ..config import settings
from ..db import one, rows
from ..events import audit
from ..model_gateway.activity_models import GEMMA_ARTIFACT, PROMPT_VERSION, SCHEMA_VERSION
from ..privacy import ChildPrivacyService
from ..seed import insert
from .stage_context import source_allowed

DOCUMENT_TEMPLATE = 'masar-activity-proposal-v1'


def mode():
    if settings.activity_draft_model == 'demo' and settings.ai_mode == 'demo':
        return 'demo'
    if settings.activity_draft_model == 'gemma4' and settings.ai_mode == 'local':
        return 'gemma4'
    return 'manual' if settings.activity_draft_model == 'manual' else None


def fingerprint(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def failure(code, status=409):
    raise HTTPException(status, detail={'code': code})


def active_rehabilitation(c, employee, case_id):
    return bool(one(c,"""SELECT id FROM cases WHERE id=:id AND payload->>'stage'='3'
        AND payload->>'status'='active' AND centre_id=authz.session_entry_centre(CAST(:session AS uuid))""",
        id=case_id,session=employee.session_id))


def scope(c, employee, candidate_id, case_id, *, write=False):
    policy = AuthorizationService(c, employee)
    policy.require_active_session()
    allowed = one(c, 'SELECT authz.activity_proposal_allowed(:id) AS allowed', id=candidate_id)
    if not allowed['allowed']:
        policy.deny('activity_proposal')
    row = one(c, """SELECT rc.id,r.input_payload,r.case_id,r.model_versions,r.template_id,r.authz_fingerprint,
                    rc.intervention_id,ca.payload AS current_case,ca.centre_id
        FROM recommendation_candidates rc JOIN recommendation_runs r ON r.id=rc.run_id
        JOIN cases ca ON ca.id=r.case_id WHERE rc.id=:id AND r.case_id=:case""", id=candidate_id, case=case_id)
    centre = one(c, 'SELECT authz.session_entry_centre(CAST(:id AS uuid)) AS centre', id=employee.session_id)
    if not row or row['centre_id'] != centre['centre']:
        policy.deny('activity_proposal')
    template = one(c, 'SELECT * FROM recommendation_templates WHERE id=:id', id=row['template_id'])
    if not template or not policy.can_use_recommendation_template(case_id, template):
        policy.deny('activity_proposal')
    if write:
        policy.require_case(case_id, 'educational', 'write')
    return policy, row, template


def catalogue_version(item):
    return {'version': item['version'], 'hash': fingerprint(item['payload'])}


def catalogue_excerpts(item, language, limit):
    return [value[language][:320] for value in item['payload'].get('instructions', [])
            if value.get(language)][:limit]


def current_context(c, employee, candidate_id, case_id, draft_mode, *, render=True):
    from . import eligibility

    policy, row, template = scope(c, employee, candidate_id, case_id)
    if row['current_case'].get('stage') != 3 or row['current_case'].get('status') != 'active':
        failure('ACTIVITY_PROPOSAL_STALE')
    body = row['input_payload']
    if body.get('groupId'):
        policy.require_group(body['groupId'])
        if not one(c, """SELECT id FROM child_group_memberships WHERE group_id=:group_id AND case_id=:case_id
            AND membership_status='ACTIVE' AND valid_from<=now() AND (valid_to IS NULL OR valid_to>now())""",
            group_id=body['groupId'], case_id=case_id):
            policy.deny('activity_proposal')
    for field, kind in [('projectId','document_versions'), ('workshopId','activity_sessions')]:
        if body.get(field) and not source_allowed(c,case_id,kind,body[field]):
            policy.deny('activity_proposal')
    goals = [g['payload'] for g in rows(c,'SELECT id,payload FROM roadmap_objectives WHERE case_id=:id ORDER BY id',id=case_id)
             if g['id'] in body['goalIds'] and all(g['payload'].get(k) for k in ('confirmed','confirmedBy','confirmedAt'))]
    if not goals or {g['id'] for g in goals} != set(body['goalIds']):
        failure('ACTIVITY_PROPOSAL_STALE')
    current_goals_hash = hashlib.sha256(json.dumps(
        [employee.employee_id,case_id,template['id'],goals],sort_keys=True).encode()).hexdigest()
    if current_goals_hash != row['authz_fingerprint']:
        failure('ACTIVITY_PROPOSAL_STALE')
    item = one(c, 'SELECT * FROM interventions WHERE id=:id', id=row['intervention_id'])
    age = one(c, 'SELECT authz.child_age(:id) AS age', id=case_id)['age']
    if age is None or not item or not eligibility(item, goals, age, body['constraints'], template):
        failure('ACTIVITY_PROPOSAL_STALE')
    joined = sorted({g['skill'] for g in goals}.intersection(item['payload']['skills']))
    lang = body['language']
    rank_sources = body.get('activitySources', {})
    if rank_sources.get(item['id']) != catalogue_version(item):
        failure('ACTIVITY_PROPOSAL_STALE')
    related = None
    if draft_mode == 'gemma4':
        options = [option for option in rows(c,"SELECT * FROM interventions WHERE id=ANY(:ids) AND kind='activity'",
                   ids=sorted(rank_sources.keys()-{item['id']}))
                   if rank_sources[option['id']] == catalogue_version(option)
                   and eligibility(option, goals, age, body['constraints'], template)
                   and catalogue_excerpts(option, lang, 1)]
        if options:
            related = min(options, key=lambda option: (
                -len(set(joined).intersection(option['payload']['skills'])), option['id']))
    cycle = row['current_case'].get('cycle', 1)
    documents = [dict(doc) for doc in rows(c, """SELECT DISTINCT ON(form_id) id,form_id,version
        FROM document_versions WHERE case_id=:case AND form_id IN ('F13','F14','F16')
          AND status='validated' AND coalesce(payload->>'cycle','1')=:cycle
        ORDER BY form_id,version DESC""", case=case_id, cycle=str(cycle))
        if source_allowed(c,case_id,'document_versions',doc['id'])]
    roadmap = one(c,'SELECT version FROM roadmaps WHERE case_id=:id ORDER BY version DESC LIMIT 1',id=case_id)
    snapshot = {
        'case': case_id, 'employee': employee.employee_id, 'stage': 3, 'cycle': cycle,
        'goals': [{'id': g['id'], 'fingerprint': fingerprint(g)} for g in goals],
        'activity': item['id'], 'activity_version': item['version'], 'catalogue_hash': fingerprint(item['payload']),
        'related_activity': {'id': related['id'], **catalogue_version(related)} if related else None,
        'documents': documents, 'roadmap_version': roadmap['version'] if roadmap else None,
        'ranking': body.get('activityRanker'), 'ranking_versions': row['model_versions'],
        'configured_ranker': settings.recommendation_ranker, 'context_template': template['id'],
        'context_version': template['version'],
        'language': body['language'], 'constraints': body['constraints'],
        'group': body.get('groupId'), 'project': body.get('projectId'), 'workshop': body.get('workshopId'),
        'prompt': PROMPT_VERSION, 'schema': SCHEMA_VERSION, 'template': DOCUMENT_TEMPLATE,
        'draft_revision': GEMMA_ARTIFACT['revision'] if draft_mode == 'gemma4' else draft_mode,
    }
    p = item['payload']
    if not render:
        return snapshot, None
    private_projection = ChildPrivacyService(c)
    safe = private_projection.project({
        'excerpts': catalogue_excerpts(item, lang, 8), 'title': p['title'][lang], 'source': p['source'][lang],
        'conditions': p.get('conditions',{}).get(lang,''), 'adaptations': p.get('adaptations',{}).get(lang,''),
        'category': p.get('category',''),
    })
    draft = {
        'activity_id': item['id'], 'language': lang, 'title': safe['title'], 'category': safe['category'],
        'goal_skills': joined, 'materials': p['materials'], 'duration': p['duration'],
        'format': p['format'], 'participants': body['constraints']['participants'],
        'source': {'label': safe['source'], 'version': item['version'], 'path': '/library?activity='+item['id']},
        'conditions': safe['conditions'], 'adaptations': safe['adaptations'],
        'steps': safe['excerpts'], 'professional_notes': '',
        'missing_information': [key for key,value in {'steps':safe['excerpts'],
            'conditions':safe['conditions'],'adaptations':safe['adaptations']}.items() if not value],
    }
    if related:
        related_payload = related['payload']
        draft['related_activity'] = private_projection.project({
            'title': related_payload['title'][lang],
            'source': {'label': related_payload['source'][lang], 'version': related['version'],
                       'path': '/library?activity='+related['id']},
            'excerpts': catalogue_excerpts(related, lang, 2),
        })
    return snapshot, draft


def enqueue(c, employee, case_id, candidate_id, *, manual=False, off_peak=False, retry=False):
    selected_mode = 'manual' if manual else mode()
    if not mode() or not selected_mode or (off_peak and (not settings.activity_pregeneration or manual
                                                        or selected_mode == 'manual')):
        failure('ACTIVITY_DRAFT_DISABLED')
    snapshot, draft = current_context(c, employee, candidate_id, case_id, selected_mode,
                                      render=selected_mode=='manual')
    key = fingerprint(snapshot)
    c.execute(text("SELECT pg_advisory_xact_lock(hashtext('masar.activity_draft_enqueue')::bigint)"))
    prior = one(c,"SELECT id,status,attempts FROM activity_draft_jobs WHERE employee_id=:actor AND fingerprint=:key AND mode=:mode",
                actor=employee.employee_id,key=key,mode=selected_mode)
    if prior:
        if retry and prior['status'] in ('failed','model_unavailable','stale') and prior['attempts']<3:
            if one(c,'SELECT activity_queue.pending_count() AS pending')['pending']>=24:
                failure('ACTIVITY_DRAFT_QUEUE_FULL',429)
            c.execute(text("""UPDATE activity_draft_jobs SET status='queued',priority=1,available_at=now(),
                session_id=CAST(:session AS uuid),error_code=NULL WHERE id=:id"""),
                {'id':prior['id'],'session':employee.session_id})
            audit(c,employee.employee_id,'activity_proposal.retry','activity_draft_job',str(prior['id']))
        if not off_peak and prior['status']=='queued':
            c.execute(text("""UPDATE activity_draft_jobs SET priority=1,available_at=now(),
                session_id=CAST(:session AS uuid) WHERE id=:id AND status='queued'"""),
                {'id':prior['id'],'session':employee.session_id})
        return str(prior['id'])
    if selected_mode!='manual' and one(c,'SELECT activity_queue.pending_count() AS pending')['pending']>=24:
        failure('ACTIVITY_DRAFT_QUEUE_FULL',429)
    job_id = uuid4()
    c.execute(text("""INSERT INTO activity_draft_jobs(id,candidate_id,employee_id,session_id,fingerprint,snapshot,mode,priority,created_at,available_at)
        VALUES(:id,:candidate,:actor,CAST(:session AS uuid),:key,CAST(:snapshot AS jsonb),:mode,:priority,
            clock_timestamp(),CASE WHEN :priority=1 THEN now() ELSE now()+interval '10 minutes' END)"""),
        {'id':job_id,'candidate':candidate_id,'actor':employee.employee_id,'session':employee.session_id,
         'key':key,'snapshot':json.dumps(snapshot),'mode':selected_mode,'priority':0 if off_peak else 1})
    audit(c,employee.employee_id,'activity_proposal.enqueue','activity_draft_job',str(job_id),mode=selected_mode,priority=0 if off_peak else 1)
    if selected_mode == 'manual':
        append(c,employee,job_id,1,'draft',draft)
        finish(c,job_id)
    return str(job_id)


def append(c, employee, job_id, version, status, payload, reason=None):
    insert(c,'activity_proposal_versions',dict(job_id=job_id,version=version,status=status,payload=payload,
           reason=reason,author_id=employee.employee_id),ignore_conflicts=False)
    audit(c,employee.employee_id,'activity_proposal.'+status,'activity_draft_job',str(job_id),version=version)


def finish(c, job_id):
    c.execute(text("UPDATE activity_draft_jobs SET status='ready',error_code=NULL WHERE id=:id"), {'id':job_id})


def read_job(c, employee, case_id, job_id):
    job=one(c,'SELECT * FROM activity_draft_jobs WHERE id=CAST(:id AS uuid)',id=job_id)
    if not job:
        AuthorizationService(c,employee).deny('activity_proposal')
    scope(c,employee,job['candidate_id'],case_id)
    source_refs=job['snapshot']
    if source_refs.get('related_activity') and not one(c,'SELECT id FROM interventions WHERE id=:id',
                                                     id=source_refs['related_activity']['id']):
        AuthorizationService(c,employee).deny('activity_proposal')
    if any(not source_allowed(c,case_id,'document_versions',d['id']) for d in source_refs['documents']):
        AuthorizationService(c,employee).deny('activity_proposal')
    if any(source_refs.get(key) and not source_allowed(c,case_id,kind,source_refs[key])
           for key,kind in [('project','document_versions'),('workshop','activity_sessions')]):
        AuthorizationService(c,employee).deny('activity_proposal')
    if source_refs.get('group'):
        AuthorizationService(c,employee).require_group(source_refs['group'])
    return job


def stale(c, employee, case_id, job):
    if job['snapshot'].get('prompt') != PROMPT_VERSION:
        return True
    try:
        current, _ = current_context(c,employee,job['candidate_id'],case_id,job['mode'],render=False)
        return fingerprint(current)!=job['fingerprint']
    except HTTPException as error:
        if error.status_code==409:
            return True
        raise


def job_view(c, employee, case_id, job, can_review):
    state='stale' if stale(c,employee,case_id,job) else job['status']
    versions=[dict(r) for r in rows(c,'''SELECT version,status,payload,author_id,reason,created_at FROM activity_proposal_versions
        WHERE job_id=:id ORDER BY version DESC LIMIT 20''',id=job['id'])]
    activity=one(c,"SELECT payload->'title' AS title FROM interventions WHERE id=:id",id=job['snapshot']['activity'])
    return {'id':str(job['id']),'candidateId':job['candidate_id'],'activityId':job['snapshot']['activity'],
            'activityTitle':activity['title'] if activity else None,'canReview':can_review,
            'mode':job['mode'],'status':state,'errorCode':job['error_code'],'versions':versions}


def open_job(c, employee, case_id, job_id):
    job=read_job(c,employee,case_id,job_id)
    can_review=AuthorizationService(c,employee).can_access_case(case_id,'educational','write')
    view=job_view(c,employee,case_id,job,can_review)
    audit(c,employee.employee_id,'activity_proposal.open','activity_draft_job',str(job_id))
    return view


def list_jobs(c, employee, case_id, *, job_ids=()):
    policy=AuthorizationService(c,employee)
    policy.require_active_session()
    policy.require_case(case_id,'educational')
    can_review=policy.can_access_case(case_id,'educational','write')
    result=[]
    # RLS rechecks the saved source references before any job row is visible.
    for job in rows(c,"""SELECT j.* FROM activity_draft_jobs j JOIN recommendation_candidates rc ON rc.id=j.candidate_id
        JOIN recommendation_runs r ON r.id=rc.run_id WHERE r.case_id=:case
          AND (NOT :filtered OR j.candidate_id IN (
            SELECT candidate_id FROM activity_draft_jobs WHERE id=ANY(CAST(:ids AS uuid[]))))
        ORDER BY j.created_at DESC,j.id LIMIT 24""",case=case_id,filtered=bool(job_ids),ids=list(job_ids)):
        try:
            if job['snapshot'].get('related_activity') and not one(c,'SELECT id FROM interventions WHERE id=:id',
                                                                  id=job['snapshot']['related_activity']['id']):
                continue
            result.append(job_view(c,employee,case_id,job,can_review))
        except HTTPException as error:
            if error.status_code==404:
                continue
            raise
    audit(c,employee.employee_id,'activity_proposal.read','case',case_id,count=len(result))
    return {'jobs':result,'mode':mode()}


def review(c, employee, case_id, job_id, expected_version, status, notes, reason, steps):
    c.execute(text('SELECT pg_advisory_xact_lock(hashtextextended(CAST(:id AS text),0))'), {'id':job_id})
    job=read_job(c,employee,case_id,job_id)
    scope(c,employee,job['candidate_id'],case_id,write=True)
    if stale(c,employee,case_id,job):
        failure('ACTIVITY_PROPOSAL_STALE')
    latest=one(c,'SELECT version,status,payload FROM activity_proposal_versions WHERE job_id=:id ORDER BY version DESC LIMIT 1',id=job_id)
    if not latest or latest['version']!=expected_version or latest['status']!='draft' or job['status']!='ready':
        failure('ACTIVITY_PROPOSAL_VERSION_CONFLICT')
    if status != 'draft' and len(reason.strip())<3:
        failure('ACTIVITY_PROPOSAL_REASON_REQUIRED',422)
    original=dict(latest['payload'])
    if notes is not None:
        original['professional_notes']=notes
    if steps is not None:
        if any(not step.strip() or len(step)>600 for step in steps):
            failure('INVALID_ACTIVITY_STEPS',422)
        original.update(steps=steps,professionally_edited=True)
    # Narrative is preserved privately. The existing response privacy projection applies on reads.
    append(c,employee,job_id,expected_version+1,status,original,reason)
    return {'version':expected_version+1,'status':status}
