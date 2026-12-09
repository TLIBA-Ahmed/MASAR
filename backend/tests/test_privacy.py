import json,re
import uuid
import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError
from backend.db import transaction,one,rows
from backend.privacy import ChildPrivacyService,PrivacyAccessLogFilter,omit_privacy_marker
from .conftest import login


def test_projection_and_permanent_codes():
    with transaction('p3','case.read') as c:
        assert ChildPrivacyService(c).project({'safe':'CDIS-024'})=={'safe':'CDIS-024'}
        codes=[r['child_code'] for r in rows(c,'SELECT child_code FROM children')]
        assert len(codes)==len(set(codes))
    with transaction(principal='admin') as c:
        private=one(c,"SELECT personal_information FROM child_identities WHERE child_id=(SELECT child_id FROM cases WHERE id='CDIS-024')")['personal_information']
    with transaction('p3','case.read') as c:
        for name in private['name'].values():
            assert name not in ChildPrivacyService(c).text('Observation '+name)
        from datetime import date
        born=date.fromisoformat(private['birthDate'])
        for value in (born.strftime('%d/%m/%Y'),born.strftime('%d-%m-%Y'),born.strftime('%Y/%m/%d'),'22 123 456'):
            assert value not in ChildPrivacyService(c).text('Note '+value)
        assert ChildPrivacyService(c).project({'mode':'demo','generation_method':'manual','validation_status':'approved'})=={'mode':'demo','generation_method':'manual','validation_status':'approved'}
        staff=one(c,"SELECT payload FROM employees WHERE id='p3'")['payload']
        assert ChildPrivacyService(c).project(staff)==staff
        forged={'id':'p3','role':'educator','name':private['name']}
        assert ChildPrivacyService(c).project(forged)['name']!=private['name']
        projected=ChildPrivacyService(c).project({'label':'Contact exemple@example.test à confirmer'})
        assert projected=={'label':'Contact [•••] à confirmer'}
        assert omit_privacy_marker(projected)=={'label':'Contact à confirmer'}


def test_public_form_titles_survive_name_collision_without_exposing_case_text(client):
    login(client,'p1')
    name='Parcours '+uuid.uuid4().hex
    original_source='Source Parcours fictive, contact exemple@example.test'
    created=client.post('/api/v1/cases',json={
        'name':{'ar':name,'fr':name},'birthDate':'2013-05-01','gender':'female',
        'source':original_source,
    })
    assert created.status_code==200,created.text
    workspace=client.get('/api/v1/workspace')
    assert workspace.status_code==200,workspace.text
    data=workspace.json()
    f15=next(item['definition'] for item in data['backend']['formCatalogue'] if item['definition']['id']=='F15' and item['definition']['version']==1)
    assert any(section['title']['fr']=='D. Parcours scolaire' for section in f15['sections'])
    assert any(section['title']['fr']=='E. Parcours professionnel' for section in f15['sections'])
    case=next(item for item in data['cases'] if item['id']==created.json()['id'])
    assert 'Parcours' not in case['source']
    assert 'exemple@example.test' not in case['source']
    assert '[•••]' not in workspace.text
    assert name not in workspace.text
    journey=client.get(f"/api/v1/cases/{case['id']}/journey")
    assert journey.status_code==200
    assert journey.json()['checkpoints'][3]['title']['fr']=='Évaluation du parcours'
    with transaction(principal='admin') as c:
        assert one(c,"SELECT payload->>'source' AS source FROM cases WHERE id=:id",id=case['id'])['source']==original_source


def test_identity_is_explicit_and_scoped(client):
    login(client,'p3')
    display=client.get('/api/v1/cases/CDIS-024/identity',params={'view':'display'})
    assert display.status_code==200 and set(display.json())=={'child_code','name'}
    assert client.get('/api/v1/cases/CDIS-024/identity').status_code==404
    payload=client.get('/api/v1/workspace').json()
    assert payload['children']
    assert payload['backend']['access']['CDIS-024']['identity']=={'display':True,'read':False,'write':False}
    assert all(ch['name']=={'ar':ch['child_code'],'fr':ch['child_code']} for ch in payload['children'])
    assert 'first_name' not in json.dumps(payload) and 'last_name' not in json.dumps(payload)
    login(client,'p1')
    identity=client.get('/api/v1/cases/CDIS-024/identity')
    assert identity.status_code==200,identity.text
    assert identity.json()['birth_date']
    assert client.get('/api/v1/cases/CDIS-033/identity').status_code==404


@pytest.mark.parametrize('registrar',['p3','p2'])
def test_professional_registrar_reads_only_own_live_case_identity(client,registrar):
    login(client,registrar)
    label='Synthetic registrar '+uuid.uuid4().hex
    created=client.post('/api/v1/cases',json={
        'name':{'ar':label,'fr':label},'birthDate':'2013-05-01','gender':'female',
        'father':'Synthetic family field',
    })
    assert created.status_code==200,created.text
    case_id=created.json()['id']
    path='/api/v1/cases/'+case_id
    assert client.get(path+'/access').status_code==200
    assert client.get(path).status_code==200
    assert client.get(path+'/journey').status_code==200
    identity=client.get(path+'/identity')
    assert identity.status_code==200,identity.text
    assert identity.json()['personal_information']['name']['fr']==label
    assert identity.json()['personal_information']['father']=='Synthetic family field'
    workspace=client.get('/api/v1/workspace').json()
    assert workspace['backend']['access'][case_id]['identity']=={'display':True,'read':True,'write':False}
    assert label not in json.dumps(workspace)
    assert client.get('/api/v1/cases/CDIS-024/identity').status_code==404

    login(client,'p4')
    assert client.get(path+'/identity').status_code==404
    login(client,'p5')
    assert client.get(path+'/access').status_code==404
    assert client.get(path+'/identity').status_code==404

    login(client,registrar)
    with transaction(principal='admin') as c:
        c.execute(text("""UPDATE assignment_scopes SET revoked_at=now()
            WHERE scope_code='child.identity.read' AND case_assignment_id IN
            (SELECT id FROM case_assignments WHERE case_id=:case AND employee_id=:actor)"""),
            {'case':case_id,'actor':registrar})
    assert client.get(path+'/access').status_code==200
    assert client.get(path+'/identity').status_code==404
    assert client.get(path+'/identity',params={'view':'display'}).status_code==404
    assert client.get('/api/v1/workspace').json()['backend']['access'][case_id]['identity']['read'] is False
    with transaction(principal='admin') as c:
        c.execute(text("""UPDATE case_assignments SET assignment_status='REVOKED'
            WHERE case_id=:case AND employee_id=:actor"""),{'case':case_id,'actor':registrar})
    assert client.get(path+'/access').status_code==404
    assert client.get(path+'/identity').status_code==404


def test_new_child_codes_are_regional_stable_and_reused_by_successive_cases(client):
    login(client,'p1')
    body={'name':{'ar':'هوية اصطناعية '+uuid.uuid4().hex,'fr':'Synthetic identity '+uuid.uuid4().hex},'birthDate':'2013-05-01','gender':'female','source':'Admission fictive de test'}
    result=client.post('/api/v1/cases',json=body)
    assert result.status_code==200,result.text
    value=result.json();code=value['child_code'];case_id=value['id']
    assert re.fullmatch('1102[0-9]{4}',code)
    assert code not in case_id and not value['child_code_pending']
    child=client.get('/api/v1/cases/'+case_id).json()['child']
    assert child['child_code']==code and child['birthDate']==''
    assert client.post('/api/v1/cases/'+case_id+'/successor',json={'reason':'Nouvel accompagnement'}).status_code==409
    with transaction(principal='admin') as c:
        c.execute(text("UPDATE cases SET payload=jsonb_set(payload,'{status}','\"closed\"') WHERE id=:id"),{'id':case_id})
        child_id=one(c,'SELECT child_id FROM cases WHERE id=:id',id=case_id)['child_id']
    try:
        successor=client.post('/api/v1/cases/'+case_id+'/successor',json={'reason':'Nouvel accompagnement successif autorisé'})
        assert successor.status_code==200,successor.text
        assert successor.json()['child_code']==code and successor.json()['id']!=case_id
        with transaction(principal='admin') as c:
            assert one(c,'SELECT count(*) AS n FROM cases WHERE child_id=:id',id=child_id)['n']==2
        assert sum(ch['id']==child_id for ch in client.get('/api/v1/workspace').json()['children'])==1
        with pytest.raises(DBAPIError):
            with transaction(principal='admin') as c:c.execute(text("UPDATE children SET child_code='CDIS-999999' WHERE id=:id"),{'id':child_id})
    finally:
        pass # Test database is isolated and removed by conftest; no live record is reset.


def test_identity_rls_enforces_purpose_and_dedicated_scope(client):
    login(client,'p1')
    for actor,purpose,expected in [('p3','child.identity.read',1),('p1','case.read',0),('p1','child.identity.read',1),('p5','child.identity.read',0),('p6','child.identity.read',0),('p4','child.identity.read',0)]:
        with transaction(actor,purpose) as c:
            assert one(c,"SELECT count(*) AS n FROM child_identities WHERE child_id=(SELECT child_id FROM cases WHERE id='CDIS-024')")['n']==expected
            assert one(c,'SELECT count(*) AS n FROM child_identity_aliases')['n']==0
    login(client,'p3')
    assert client.patch('/api/v1/cases/CDIS-024/identity',json={'changes':{'name':{'ar':'ممنوع','fr':'Forbidden'}}}).status_code==404


def test_old_identity_values_remain_redacted_after_canonical_change(client):
    login(client,'p1')
    path='/api/v1/cases/CDIS-025/identity'
    old=client.get(path).json()['personal_information']['name']
    new={'ar':'هوية معدلة اصطناعية','fr':'Revised synthetic identity'}
    assert client.patch(path,json={'changes':{'name':new}}).status_code==200
    try:
        for name in [*old.values(),*new.values()]:
            with transaction('p1','case.read') as c:assert name not in ChildPrivacyService(c).text('Observation: '+name)
        workspace=client.get('/api/v1/workspace')
        assert all(name not in workspace.text for name in [*old.values(),*new.values()])
        assert client.get('/api/v1/search',params={'q':old['fr']}).json()['results']==[]
        with transaction(principal='admin') as c:
            audit=json.dumps([dict(r) for r in rows(c,'SELECT action,resource_id,metadata FROM audit_events')],default=str)
            assert all(name not in audit for name in [*old.values(),*new.values()])
    finally:
        assert client.patch(path,json={'changes':{'name':old}}).status_code==200


def test_general_sources_exports_and_indexes_contain_no_known_full_names(client):
    login(client,'p2')
    with transaction(principal='admin') as c:
        names=one(c,"SELECT personal_information->'name' AS name FROM child_identities WHERE child_id=(SELECT child_id FROM cases WHERE id='CDIS-024')")['name']
    for path in ['/api/v1/workspace','/api/v1/exports/workspace','/api/v1/cases/CDIS-024','/api/v1/cases/CDIS-024/journey','/api/v1/cases/CDIS-024/journey/stages/2','/api/v1/cases/CDIS-024/journey/summaries','/api/v1/groups/group-a/children','/api/v1/search?q=CDIS-024','/api/v1/forum']:
        result=client.get(path)
        assert result.status_code==200,(path,result.text)
        assert all(name not in result.text for name in names.values()),path
        assert result.headers['cache-control']=='no-store'
    from backend.workers.indexer import process_one
    while process_one():pass
    with transaction(principal='worker') as c:
        chunks=' '.join(r['chunk_text'] for r in rows(c,"SELECT chunk_text FROM document_chunks WHERE case_id='CDIS-024'"))
        assert chunks and all(name not in chunks for name in names.values())
    with transaction('p2','forms.read') as c:
        version=one(c,"SELECT v.id FROM document_versions v JOIN protected_originals o ON o.version_id=v.id WHERE case_id='CDIS-024' LIMIT 1")['id']
    source=client.get('/api/v1/document-versions/'+version+'/original')
    assert source.status_code==200 and 'text/plain' in source.headers['content-type']
    assert all(name not in source.text for name in names.values())


def test_exports_print_and_cached_case_urls_recheck_current_rights(client):
    login(client)
    code=client.get('/api/v1/cases/CDIS-024/identity',params={'view':'display'}).json()['child_code']
    assert client.post('/api/v1/exports/cases',json={'case_ids':['CDIS-024']}).json()['cases'][0]['child_code']==code
    assert client.post('/api/v1/exports/cases',json={'case_ids':['CDIS-033']}).status_code==404
    assert client.get('/api/v1/cases/CDIS-024/forms/F12/access').status_code==404
    assert client.get('/api/v1/cases/CDIS-024/forms/F02/access').status_code==200
    with transaction(principal='admin') as c:c.execute(text("UPDATE group_assignments SET assignment_status='REVOKED' WHERE id='p3-group-a'"))
    try:
        assert client.post('/api/v1/exports/cases',json={'case_ids':['CDIS-024']}).status_code==404
        exported={case['id'] for case in client.get('/api/v1/exports/workspace').json()['cases']}
        assert 'CDIS-024' not in exported
        assert 'CDIS-1001' in exported
        assert client.get('/api/v1/cases/CDIS-024/forms/F02/access').status_code==404
        assert client.get('/api/v1/cases/CDIS-024/access').status_code==404
        assert client.get('/api/v1/cases/CDIS-024/journey/summaries').status_code==404
    finally:
        with transaction(principal='admin') as c:c.execute(text("UPDATE group_assignments SET assignment_status='ACTIVE' WHERE id='p3-group-a'"))


def test_search_body_and_access_logs_do_not_expose_identity_urls(client):
    import logging
    login(client)
    result=client.post('/api/v1/search',json={'q':'CDIS-024','category':'case'})
    assert result.status_code==200 and result.json()['results']
    log=logging.LogRecord('uvicorn.access',20,'',0,'%s - "%s %s HTTP/%s" %s',('local','GET','/search?q=confidential-name','1.1',200),None)
    assert PrivacyAccessLogFilter().filter(log)
    assert 'confidential-name' not in log.getMessage() and '/search?' not in log.getMessage()
