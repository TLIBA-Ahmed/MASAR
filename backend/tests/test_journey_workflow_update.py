from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from uuid import uuid4

from pypdf import PdfReader

from backend.db import one, transaction
from .conftest import login


def new_child(client, gender):
    label = uuid4().hex
    response = client.post('/api/v1/cases', json={
        'name': {'ar':'طفل اصطناعي '+label, 'fr':'Enfant synthétique '+label},
        'birthDate':'2013-06-01', 'gender':gender,
    })
    assert response.status_code == 200, response.text
    return response.json()


def test_child_codes_allocate_concurrently_and_pending_can_be_confirmed(client):
    login(client,'p1')
    with ThreadPoolExecutor(max_workers=4) as pool:
        records = list(pool.map(lambda _: new_child(client,'female'),range(4)))
    codes = {item['child_code'] for item in records}
    assert len(codes)==4 and all(code.startswith('1102') and len(code)==8 for code in codes)
    pending = new_child(client,None)
    assert pending['child_code_pending'] and pending['child_code'].startswith('CH-')
    path = f"/api/v1/cases/{pending['id']}/identity"
    assert client.patch(path,json={'changes':{'gender':'male'}}).status_code==200
    assigned = client.get(path,params={'view':'display'}).json()['child_code']
    assert assigned.startswith('1101') and len(assigned)==8
    with transaction(principal='admin') as c:
        alias=one(c,'''SELECT alias FROM privacy.child_code_aliases a JOIN cases c ON c.child_id=a.child_id
            WHERE c.id=:id AND a.alias=:alias''',id=pending['id'],alias=pending['child_code'])
        assert alias['alias']==pending['child_code']
    assert client.patch(path,json={'changes':{'gender':'female'}}).status_code==200
    assert client.get(path,params={'view':'display'}).json()['child_code']==assigned
    assert client.get('/api/v1/search',params={'q':assigned}).json()['results'][0]['child_code']==assigned
    login(client,'p5')
    assert client.get('/api/v1/search',params={'q':assigned}).json()['results']==[]


def test_scope_rechecked_and_admin_reports_exclude_identity(client):
    login(client,'p2')
    profile = client.get('/api/v1/cases/CDIS-024/identity',params={'view':'display'}).json()
    assert profile['name']['fr']
    assert client.get('/api/v1/cases/CDIS-033/identity',params={'view':'display'}).status_code==404
    assert client.get('/api/v1/admin/reports/statistics.pdf').status_code==403
    login(client,'demo-regional-admin')
    assert client.get('/api/v1/cases/CDIS-024/identity',params={'view':'display'}).status_code==404
    assert client.get('/api/v1/admin/reports/statistics.pdf',params={'governorate_id':'TN-81'}).status_code==404
    for language in ('fr','ar'):
        report=client.get('/api/v1/admin/reports/statistics.pdf',params={'language':language,'period':'annual'})
        assert report.status_code==200 and report.headers['content-type']=='application/pdf'
        reader=PdfReader(BytesIO(report.content))
        extracted=' '.join(page.extract_text() for page in reader.pages)
        assert 'MASAR' in extracted and profile['name']['fr'] not in extracted and profile['name']['ar'] not in extracted
        assert ('Rapport statistique' in extracted if language=='fr' else any('\u0600'<=letter<='\u06ff' for letter in extracted))
    with transaction(principal='admin') as c:
        assert one(c,"SELECT count(*) AS n FROM audit_events WHERE action='administration.report.export'")['n']>=2


def test_only_national_correction_can_change_canonical_code(client):
    login(client,'p1')
    case=new_child(client,'female')
    path=f"/api/v1/admin/codes/{case['child_code']}/correction"
    command={'reference_centre_id':'gabes','reason':'Correction synthétique documentée'}
    login(client,'demo-regional-admin')
    assert client.post(path,json=command).status_code==404
    login(client,'demo-national-admin')
    changed=client.post(path,json=command)
    assert changed.status_code==200,changed.text
    assert changed.json()['child_code'].startswith('1902')
    assert client.post(path,json=command).status_code==404
    login(client,'p1')
    assert client.get(f"/api/v1/cases/{case['id']}/identity",params={'view':'display'}).json()['child_code']==changed.json()['child_code']
    with transaction(principal='admin') as c:
        alias=one(c,'''SELECT alias FROM privacy.child_code_aliases a JOIN cases c ON c.child_id=a.child_id
            WHERE c.id=:id AND a.alias=:alias''',id=case['id'],alias=case['child_code'])
        assert alias and alias['alias']==case['child_code']


def test_form_request_grants_only_read_and_revocation_is_immediate(client):
    case_id='CDIS-024'
    form_id='F02'
    login(client,'p3')
    command={'caseId':case_id,'formId':form_id,'values':{},'status':'draft','language':'ar'}
    saved=client.post('/api/v1/forms',json=command)
    assert saved.status_code==200,saved.text
    access=f'/api/v1/cases/{case_id}/forms/{form_id}/access'
    login(client,'p6')
    assert client.get(access,params={'intent':'open'}).status_code==404
    stage_path=f'/api/v1/cases/{case_id}/journey/stages/3'
    restricted=next(f for f in client.get(stage_path).json()['restrictedForms'] if f['id']==form_id)
    assert restricted['canRequest']
    path=f'/api/v1/cases/{case_id}/forms/{form_id}/access-requests'
    request=client.post(path,json={'purpose':'Suivi éducatif synthétique','hours':24})
    assert request.status_code==201,request.text
    request_id=request.json()['id']
    assert client.post(path,json={'purpose':'Nouvelle tentative','hours':24}).json()['id']==request_id
    review=f'/api/v1/form-access-requests/{request_id}/review'
    assert client.post(review,json={'decision':'approved'}).status_code==404
    assert client.get(access,params={'intent':'open'}).status_code==404
    login(client,'p3')
    assert client.get('/api/v1/form-access-requests').json()['pending_review']>=1
    assert client.post(review,json={'decision':'approved'}).status_code==200
    login(client,'p6')
    assert client.get(access,params={'intent':'open'}).status_code==200
    shared=next(f for f in client.get(stage_path).json()['forms'] if f['id']==form_id)
    assert shared['latest'] and not shared['canWrite']
    assert client.get(access).status_code==404
    assert client.post('/api/v1/forms',json=command).status_code==404
    with transaction(principal='admin') as c:
        c.exec_driver_sql("UPDATE form_access_requests SET expires_at=now()-interval '1 second' WHERE id=%s",(request_id,))
    assert client.get(access,params={'intent':'open'}).status_code==404
    assert client.get('/api/v1/form-access-requests').json()['requests'][0]['status']=='expired'
    second=client.post(path,json={'purpose':'Nouvelle demande de suivi','hours':1}).json()['id']
    login(client,'p3')
    second_review=f'/api/v1/form-access-requests/{second}/review'
    assert client.post(second_review,json={'decision':'approved'}).status_code==200
    assert client.post(second_review,json={'decision':'revoked'}).status_code==200
    login(client,'p6')
    assert client.get(access,params={'intent':'open'}).status_code==404


def test_cross_form_view_does_not_allow_write_or_export(client):
    login(client,'p3')
    url='/api/v1/cases/CDIS-024/forms/F15/access'
    assert client.get(url,params={'intent':'open'}).status_code==200
    assert client.get(url).status_code==404
    assert client.post('/api/v1/forms',json={
        'caseId':'CDIS-024','formId':'F15','values':{},'status':'draft','language':'ar',
    }).status_code==404
    assert client.get('/api/v1/cases/CDIS-033/forms/F15/access',params={'intent':'open'}).status_code==404
