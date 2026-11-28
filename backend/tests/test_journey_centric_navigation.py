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
