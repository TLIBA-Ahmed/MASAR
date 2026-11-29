from uuid import uuid4

from backend.authorization import Purpose
from backend.db import one, transaction
from backend.tests.conftest import login


def stage_path(stage, case_id='CDIS-024'):
    return f'/api/v1/cases/{case_id}/recommendations/stages/{stage}'


def test_five_stages_use_role_scoped_evidence_and_no_identity(client):
    login(client)
    payloads = []
    for stage in range(1, 6):
        response = client.get(stage_path(stage))
        assert response.status_code == 200, response.text
        payload = response.json()
        assert payload['stage'] == stage and payload['mode'] == 'deterministic'
        assert payload['historyOnly'] == (stage >= 4)
        assert payload['runId'] is None
        assert 'first_name' not in response.text and 'last_name' not in response.text
        assert 'birth_date' not in response.text
        assert all(s['stage'] == stage for s in payload['suggestions'] + payload['resources'])
        payloads.append(payload)
    assert 'educational-resources' in payloads[2]['contextIds']
    assert 'educational-resources' not in payloads[1]['contextIds']
    assert all(s['action'] in ('historical_form','consult_history') for p in payloads[3:] for s in p['suggestions'])
    assert payloads[2]['resources'] and all(s['sources'] and s['goals'] for s in payloads[2]['resources'])
    evaluation = client.get(stage_path(4, 'CDIS-014')).json()
    assert any(s['action']=='consult_history' for s in evaluation['suggestions'])
    assert client.get(stage_path(3, 'CDIS-033')).status_code == 404
    login(client, 'p2')
    psychologist = client.get(stage_path(2)).json()
    assert 'professional-resources' in psychologist['contextIds']
    assert psychologist['suggestions'] != payloads[1]['suggestions']
    orientation = client.get(stage_path(5, 'CDIS-006')).json()
    assert any(s['action']=='consult_history' for s in orientation['suggestions'])


def test_documentary_review_reuses_runs_and_does_not_change_the_plan(client):
    login(client)
    stage = stage_path(3)
    preview = client.get(stage).json()
    assert preview['suggestions']
    snapshot = {'fingerprint': preview['fingerprint']}
    first = client.post(stage, json=snapshot)
    assert first.status_code == 200, first.text
    saved = first.json()
    assert saved['runId'] and client.post(stage, json=snapshot).json()['runId'] == saved['runId']
    candidate = saved['suggestions'][0]
    with transaction(principal='admin') as db:
        planned = one(db, 'SELECT count(*) AS n FROM planned_interventions')['n']
        workflow = one(db, "SELECT payload->>'stage' AS stage FROM cases WHERE id='CDIS-024'")['stage']
    result = client.post('/api/v1/recommendations/'+candidate['id']+'/feedback', json={
        'status':'DEFERRED', 'reason':'Revue documentaire synthétique.'})
    assert result.status_code == 200, result.text
    assert result.json()['official_plan_changed'] is False
    assert client.get(stage).json()['suggestions'][0]['review'] == 'DEFERRED'
    with transaction(principal='admin') as db:
        assert one(db, 'SELECT count(*) AS n FROM planned_interventions')['n'] == planned
        assert one(db, "SELECT payload->>'stage' AS stage FROM cases WHERE id='CDIS-024'")['stage'] == workflow
    assert not any(r['id']==candidate['id'] for r in client.get('/api/v1/workspace').json()['recommendations'])


def test_new_form_invalidates_the_review_snapshot(client):
    login(client)
    stage = stage_path(3)
    preview = client.get(stage).json()
    check = next(s for s in preview['suggestions'] if s['action']=='check_document')
    old = client.post(stage, json={'fingerprint':preview['fingerprint']}).json()
    old_card = next(s for s in old['suggestions'] if s['key']==check['key'])
    form_id = check['sources'][0]['id']
    form = client.post('/api/v1/forms', json={
        'id':'test-stage-recommendation-'+uuid4().hex,'caseId':'CDIS-024','formId':form_id,
        'values':{},'status':'draft','language':'fr',
    })
    assert form.status_code == 200, form.text
    refreshed = client.get(stage).json()
    assert refreshed['fingerprint'] != old['fingerprint']
    assert not any(s['key']==check['key'] for s in refreshed['suggestions'])
    feedback = client.post('/api/v1/recommendations/'+old_card['id']+'/feedback', json={
        'status':'ACCEPTED','reason':'Revue documentaire synthétique.',
    })
    assert feedback.status_code == 409 and feedback.json()['detail']['code']=='STALE_RECOMMENDATION'


def test_stage_context_filters_templates_without_changing_normal_callers(client):
    login(client)
    request = {'caseId':'CDIS-024','contextId':'educational-resources','language':'fr'}
    assert client.post('/api/v1/recommendations/generate', json={**request,'stageId':2}).status_code == 404
    for payload in (request, {**request, 'stageId':3}):
        response = client.post('/api/v1/recommendations/generate', json=payload)
        assert response.status_code == 200 and response.json()['status']=='abstained'
        assert 'PROFESSIONAL_OBJECTIVES_REQUIRED' in response.json()['limitations']


def test_documentary_candidate_is_not_visible_after_case_access_revocation(client):
    login(client)
    stage = stage_path(3)
    preview = client.get(stage).json()
    saved = client.post(stage, json={'fingerprint':preview['fingerprint']}).json()
    candidate = saved['suggestions'][0]['id']
    undo = []
    with transaction(principal='admin') as db:
        for table in ('group_assignments', 'case_assignments'):
            active = db.exec_driver_sql(f"SELECT id FROM {table} WHERE employee_id='p3' AND assignment_status='ACTIVE'").scalars().all()
            undo.append((table, active))
            db.exec_driver_sql(f"UPDATE {table} SET assignment_status='EXPIRED' WHERE id=ANY(%s)", (active,))
    try:
        assert client.get(stage).status_code == 404
        with transaction('p3',Purpose.FEEDBACK) as db:
            assert one(db,'SELECT id FROM recommendation_candidates WHERE id=:id',id=candidate) is None
    finally:
        with transaction(principal='admin') as db:
            for table, ids in undo:
                db.exec_driver_sql(f"UPDATE {table} SET assignment_status='ACTIVE' WHERE id=ANY(%s)", (ids,))
