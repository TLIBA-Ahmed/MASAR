import hashlib
import json
from io import BytesIO
from uuid import uuid4

import pytest

from backend.db import one, transaction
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


@pytest.mark.parametrize(('employee','role','centre','prefix'), [
    ('p1','social','siliana','1102'), ('p2','psychologist','siliana','1102'),
    ('p3','educator','siliana','1102'), ('p4','administration','siliana','1102'),
    ('p5','educator','gabes','1902'), ('p6','educator','siliana','1102'),
    ('demo-regional-admin','regional_admin','siliana','1102'),
])
def test_registration_is_scoped_to_the_registrar_and_verified_centre(client, employee, role, centre, prefix):
    login(client, employee)
    assert 'cases.create' in client.get('/api/v1/me').json()['capabilities']
    label = 'Synthetic admission '+uuid4().hex
    result = client.post('/api/v1/cases', json={
        'name':{'ar':label,'fr':label},'birthDate':'2013-05-01','gender':'female',
    })
    assert result.status_code == 200, result.text
    registration = result.json()
    path = '/api/v1/cases/'+registration['id']
    code = registration['child_code']
    assert code.startswith(prefix) and not registration['child_code_pending'] and label not in result.text
    if role == 'regional_admin':
        details = client.get('/api/v1/admin/cases/'+code)
        assert details.status_code == 200 and label not in details.text
        assert details.json()['cases'][0]['centre_id'] == centre
        assert client.get(path+'/access').status_code == 404
    else:
        assert client.get(path+'/access').status_code == 200
    identity = client.get(path+'/identity', params={'view':'display'})
    assert identity.status_code == (404 if 'admin' in role else 200)
    if role != 'social':
        assert client.post(path+'/successor', json={'reason':'Test synthétique'}).status_code == 404
    with transaction(principal='admin') as connection:
        record = one(connection, '''SELECT ca.centre_id,a.role_id FROM cases ca
            LEFT JOIN case_assignments a ON a.case_id=ca.id AND a.employee_id=:actor WHERE ca.id=:id''',
            id=registration['id'],actor=employee)
        assert record['centre_id'] == centre
        assert record['role_id'] == (None if role == 'regional_admin' else role)
        assert one(connection, "SELECT 1 FROM audit_events WHERE action='case.create' AND resource_id=:id", id=registration['id'])


@pytest.mark.parametrize('media_type', ['text/plain','application/pdf'])
def test_registration_attachment_is_optional_private_and_visible_in_stage_one(client, media_type):
    from pypdf import PdfWriter
    from backend.documents import private_file

    if media_type=='application/pdf':
        pdf=PdfWriter()
        pdf.add_blank_page(width=200,height=200)
        stream=BytesIO()
        pdf.write(stream)
        filename,raw='synthetic.pdf',stream.getvalue()
    else:
        filename,raw='synthetic.txt',b'Document fictif pour tester le parcours.'

    path='/api/v1/cases/with-document'
    label='Synthetic attachment '+uuid4().hex
    form={'registration':json.dumps({'name':{'ar':label,'fr':label},'birthDate':'2013-05-01'}),'language':'fr'}
    login(client,'p3')
    with transaction(principal='admin') as c:
        count=one(c,'SELECT count(*) AS total FROM cases')['total']
    bad=client.post(path,data=form,files={'file':(filename,b'\xff\x00unreadable',media_type)})
    assert bad.status_code==422
    with transaction(principal='admin') as c:
        assert one(c,'SELECT count(*) AS total FROM cases')['total']==count
    result=client.post(path,data=form,files={'file':(filename,raw,media_type)})
    assert result.status_code==200,result.text
    assert label not in result.text and filename not in result.text
    case=result.json()
    assert case['child_code_pending'] and case['child_code'].startswith('CH-')
    version=case['attachment']['version_id']
    assert case['attachment']['status']=='draft'
    case_path='/api/v1/cases/'+case['id']
    with transaction(principal='admin') as c:
        original=one(c,'SELECT storage_reference,sha256 FROM protected_originals WHERE version_id=:id',id=version)
    assert original['sha256']==hashlib.sha256(raw).hexdigest()
    assert private_file(original['storage_reference']).read_bytes()==raw
    stage=client.get(case_path+'/journey/stages/1').json()['checkpoint']
    doc=next(item for item in stage['documents'] if item['id']==version)
    assert doc['title']['fr']=='Document joint à l’enregistrement' and doc['formId'] is None
    opened=client.get(f'{case_path}/journey/documents/{version}/open')
    assert opened.status_code==200,opened.text
    original_path=opened.json()['path']
    assert client.get(original_path).status_code==200
    login(client,'p5')
    assert client.get(original_path).status_code==404
    login(client,'demo-regional-admin')
    assert client.post(path,data=form,files={'file':(filename,raw,media_type)}).status_code==404
    assert client.get(original_path).status_code==404


def test_national_role_denies_registration_even_with_another_active_role(client):
    employee = 'demo-national-admin'
    login(client, employee)
    body = {'name':{'ar':'تسجيل اصطناعي','fr':'Inscription synthétique'},'birthDate':'2013-05-01','gender':None}
    assert 'cases.create' not in client.get('/api/v1/me').json()['capabilities']
    assert client.post('/api/v1/cases', json=body).status_code == 404
    with transaction(principal='admin') as connection:
        connection.exec_driver_sql("INSERT INTO employee_roles(employee_id,role_id) VALUES (%s,'educator')", (employee,))
    try:
        assert 'cases.create' not in client.get('/api/v1/me').json()['capabilities']
        assert client.post('/api/v1/cases', json=body).status_code == 404
    finally:
        with transaction(principal='admin') as connection:
            connection.exec_driver_sql("DELETE FROM employee_roles WHERE employee_id=%s AND role_id='educator'", (employee,))
