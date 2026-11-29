from uuid import uuid4

from .conftest import login
from backend.db import one, transaction


def test_administrative_group_lifecycle_and_delegation_are_scoped(client):
    login(client,'demo-regional-admin')
    label={'ar':'مجموعة تجريبية','fr':'Groupe synthétique'}
    number='TEST-'+uuid4().hex[:10]
    assert client.post('/api/v1/admin/groups',json={
        'centre_id':'gabes','code':number,'name':label,
    }).status_code==404
    created=client.post('/api/v1/admin/groups',json={'centre_id':'siliana','code':number,'name':label})
    assert created.status_code==201,created.text
    group_id=created.json()['id']
    label['fr']='Groupe synthétique modifié'
    assert client.patch(f'/api/v1/admin/groups/{group_id}',json={'name':label}).status_code==200
    user=client.post('/api/v1/admin/users',json={
        'name':{'ar':'موظف اصطناعي','fr':'Employé synthétique'},
        'specialty':{'ar':'تربية','fr':'Éducation'},
        'role_id':'educator','centre_ids':['siliana'],
    })
    assert user.status_code==201,user.text
    staff=user.json()['user']['id']
    path=f'/api/v1/admin/users/{staff}/group-assignments'
    assert client.post(path,json={
        'group_id':group_id,'operation':'assign','scopes':['general.read','confidential.read'],
    }).status_code==404
    assigned=client.post(path,json={
        'group_id':group_id,'operation':'assign','scopes':['general.read','educational.read'],
    })
    assert assigned.status_code==200,assigned.text
    row=assigned.json()['assignments'][0]
    assert row['can_edit'] and set(row['scopes'])=={'general.read','educational.read','form.access.request'}
    with transaction(staff,'group.read') as c:
        assert one(c,'SELECT authz.group_allowed(:id) AS ok',id=group_id)['ok']
    revoked=client.post(path,json={'group_id':group_id,'operation':'revoke'})
    assert revoked.status_code==200 and revoked.json()['assignments'][0]['status']=='REVOKED'
    with transaction(staff,'group.read') as c:
        assert not one(c,'SELECT authz.group_allowed(:id) AS ok',id=group_id)['ok']
    assert client.post(f'/api/v1/admin/groups/{group_id}/archive',json={}).status_code==200
    groups=client.get('/api/v1/admin/groups').json()['groups']
    assert next(item for item in groups if item['id']==group_id)['status']=='INACTIVE'
