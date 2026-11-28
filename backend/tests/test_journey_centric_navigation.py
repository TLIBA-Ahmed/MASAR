from uuid import uuid4

from .conftest import login


SEARCH = '/api/v1/journeys/assigned/search'
CASE = '/api/v1/cases/CDIS-024'


def test_private_name_search_rechecks_identity_scope_and_groups(client):
    login(client, 'p3')
    identity = client.get(CASE+'/identity', params={'view':'display'}).json()
    for name in identity['name'].values():
        response = client.post(SEARCH, json={'q':name,'group_id':'group-a'})
        assert response.status_code == 200
        assert name not in response.text
        assert any(item['id']=='CDIS-024' for item in response.json()['children'])
        assert all('group-a' in item['groupIds'] for item in response.json()['children'])
    assert client.post(SEARCH, json={'group_id':'group-b'}).status_code == 404
    login(client, 'p6')
    assert client.post(SEARCH, json={'q':identity['name']['fr']}).json()['children'] == []
    assert any(item['id']=='CDIS-024' for item in client.post(SEARCH, json={'q':identity['child_code']}).json()['children'])
    login(client, 'p5')
    assert client.post(SEARCH, json={'q':identity['child_code']}).json()['children'] == []
    login(client, 'demo-regional-admin')
    result = client.get('/api/v1/admin/journeys/cases', params={'q':identity['child_code'],'group_id':'group-a'})
    assert result.status_code == 200
    assert result.json()['total'] == 1 and identity['name']['fr'] not in result.text
    detail = client.get('/api/v1/admin/cases/'+identity['child_code'])
    assert detail.status_code == 200 and detail.json()['cases'][0]['child_code'] == identity['child_code']
    assert client.get('/api/v1/admin/journeys/cases', params={'group_id':'group-d'}).status_code == 404
    assert client.get(CASE+'/journey/stages/3').status_code == 404


def test_validation_and_reopening_persist_for_current_stage_and_cycle(client):
    login(client, 'p1')
    name = 'Stage review synthetic '+uuid4().hex
    created = client.post('/api/v1/cases', json={'name':{'ar':name,'fr':name},'birthDate':'2013-04-12','gender':'female'})
    assert created.status_code == 200
    url = '/api/v1/cases/'+created.json()['id']+'/journey'
    stage = url+'/stages/1'
    assert client.get(stage).json()['canReview']
    assert client.post(url+'/stages/4/review', json={'action':'validate','reason':'Evidence reviewed'}).status_code == 404
    assert client.post(stage+'/review', json={'action':'validate','reason':'Evidence reviewed'}).status_code == 200
    assert client.post(stage+'/review', json={'action':'validate','reason':'Repeated review'}).status_code == 409
    journey = client.get(url).json()
    assert journey['stage'] == 1 and journey['checkpoints'][0]['status'] == 'completed'
    assert journey['checkpoints'][3]['future']
    assert client.post(stage+'/review', json={'action':'reopen','reason':'Document update required'}).status_code == 200
    reopened = client.get(stage).json()
    assert reopened['checkpoint']['status'] in ('current','pending')
    assert sum(event['type']=='decision' for event in reopened['checkpoint']['events']) == 2
    login(client, 'p6')
    assert client.post(stage+'/review', json={'action':'validate','reason':'Not allowed'}).status_code == 404


def test_form_drafts_and_history_stay_in_their_stage_and_cycle(client):
    login(client, 'p3')
    case_id = 'CDIS-014'
    journey = f'/api/v1/cases/{case_id}/journey'
    base = {'caseId':case_id, 'formId':'F17', 'cycle':2, 'values':{}, 'status':'draft', 'language':'fr'}

    def save(**changes):
        return client.post('/api/v1/forms', json={**base, **changes})

    def stage(n):
        response = client.get(f'{journey}/stages/{n}')
        assert response.status_code == 200, response.text
        return response.json()

    assessment = save(stage=2)
    rehabilitation = save(stage=3)
    assert assessment.status_code == rehabilitation.status_code == 200
    first, second = assessment.json(), rehabilitation.json()
    assert first['id'] != second['id'] and second['version'] == first['version'] + 1
    approval = client.post(f"/api/v1/document-versions/{first['id']}/approve", json={'reason':'Synthetic review'})
    assert approval.json()['detail']['code'] == 'USE_FORM_VALIDATION'
    assert save(stage=2, id=first['id']).json() == first
    assert save(stage=2, id=second['id']).json()['detail']['code'] == 'FORM_CONTEXT_CONFLICT'
    assert save(stage=3, cycle=1).status_code == 409
    assert save(stage=4).json()['detail']['code'] == 'FORM_STAGE_READ_ONLY'
    assert save(formId='F09').json()['detail']['code'] == 'FORM_STAGE_READ_ONLY'

    for number, saved in [(2, first), (3, second)]:
        details = stage(number)
        document = next(form['latest'] for form in details['forms'] if form['id']=='F17')
        assert (document['id'], document['stage'], document['cycle']) == (saved['id'], number, 2)
        assert {d['id'] for d in details['checkpoint']['documents'] if d['formId']=='F17'} == {saved['id']}
    assert not any(d['formId']=='F17' for d in stage(4)['checkpoint']['documents'])
    assert all(not f['canWrite'] for f in stage(4)['forms'])
    assert client.get(f"{journey}/documents/{first['id']}/open").json()['path'].endswith('&view=1')
    suggestions = client.get(f'/api/v1/cases/{case_id}/recommendations/stages/2').json()['suggestions']
    assert next(item for item in suggestions if item['key']=='review_document-F17')['versionId'] == first['id']

    legacy = next(d for d in stage(3)['checkpoint']['documents'] if d['formId']=='F13')
    assert legacy['cycle'] == 1
    assert client.get(f"{journey}/documents/{legacy['id']}/open").status_code == 200


def test_stage_restricted_forms_expose_only_catalogue_and_allowed_requests(client):
    login(client, 'p3')
    details = client.get(CASE+'/journey/stages/2').json()
    clinical = next(f for f in details['restrictedForms'] if f['id']=='F22')
    assert set(clinical) == {'id','title','path','canRequest'}
    assert not clinical['canRequest']
    assert clinical['path'].endswith('/F22?fromStage=2')
    login(client, 'p2')
    assert any(f['id']=='F22' for f in client.get(CASE+'/journey/stages/2').json()['forms'])


def test_interview_due_date_uses_authorized_appointment(client):
    login(client, 'p1')
    details = client.get(CASE+'/journey/stages/1').json()
    interview = next(s for s in details['checkpoint']['substeps'] if s['key']=='interview')
    assert interview['dueDate'] == '2026-11-15'
    assert all(s['dueDate'] is None for s in details['checkpoint']['substeps'] if s['key']!='interview')
