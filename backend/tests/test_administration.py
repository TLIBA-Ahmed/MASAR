from pprint import pformat

from fastapi.testclient import TestClient

from backend.api.app import app
from backend.db import one, transaction
from .conftest import login


def make_account(*, role='educator', centre='siliana'):
    return {
        'name':{'ar':'حساب إدارة اختباري','fr':'Compte de validation fictif'},
        'specialty':{'ar':'اختبار','fr':'Démonstration'},
        'role_id':role,'centre_ids':[centre],
    }


def test_administrative_cases_and_stats_cannot_exceed_authenticated_scope(client):
    assert client.get('/api/v1/admin/scope').status_code == 401
    login(client,'p3')
    assert client.get('/api/v1/admin/scope').status_code == 403
    login(client,'demo-regional-admin')
    scope = client.get('/api/v1/admin/scope')
    assert scope.status_code == 200,scope.text
    assert scope.json()['level'] == 'regional'
    assert [row['id'] for row in scope.json()['centres']] == ['siliana']
    assert client.get('/api/v1/admin/users?centre_id=gabes').status_code == 404
    assert client.get('/api/v1/admin/users/p5').status_code == 404
    assert client.get('/api/v1/admin/cases?centre_id=gabes').status_code == 404
    assert client.get('/api/v1/admin/stats?centre_id=gabes').status_code == 404
    case_response = client.get('/api/v1/admin/cases?limit=25')
    assert case_response.status_code == 200,case_response.text
    cases = case_response.json()['cases']
    assert cases and all(case['centre_id'] == 'siliana' for case in cases)
    assert all(set(case) == {'child_code','centre_id','governorate_id','stage','status','opened_at'} for case in cases)
    code = cases[0]['child_code']
    assert code and all(case['child_code'] == code for case in client.get('/api/v1/admin/cases',params={'q':code}).json()['cases'])
    for endpoint in ('cases/CDIS-003','cases/CDIS-003/identity?purpose=professional.review'):
        assert client.get(f'/api/v1/{endpoint}').status_code in (403,404,422)
    stats = client.get('/api/v1/admin/stats?period=weekly')
    assert stats.status_code == 200,stats.text
    dashboard = stats.json()
    assert dashboard['totals']['centres'] == 1
    assert dashboard['period']['kind'] == 'weekly'
    assert [r['stage'] for r in dashboard['stages']] == [1,2,3,4,5]
    assert dashboard['methods']['assessments'] == 'initial_assessment_records_by_creation_date'
    assert client.get('/api/v1/admin/stats?period=custom&start=2026-03-05&end=2026-03-04').status_code == 422
    login(client,'demo-national-admin')
    scope = client.get('/api/v1/admin/scope').json()
    assert scope['level'] == 'national'
    assert {row['id'] for row in scope['centres']} >= {'siliana','gabes'}
    result = client.get('/api/v1/admin/stats?centre_id=gabes&start=2026-01-01&end=2026-12-31&period=custom')
    assert result.status_code == 200,result.text
    assert result.json()['totals']['centres'] == 1
    assert 'child_code' not in pformat(result.json())
    assert client.get('/api/v1/cases/CDIS-003').status_code == 404


def test_administrative_account_lifecycle_and_history(client):
    login(client,'demo-regional-admin')
    assert client.post('/api/v1/admin/users',json=make_account(centre='gabes')).status_code == 404
    for role in ('national_admin','regional_admin'):
        assert client.post('/api/v1/admin/users',json=make_account(role=role)).status_code == 404
    assert client.patch('/api/v1/admin/users/demo-regional-admin',json={'expected_version':1,'role_id':'national_admin'}).status_code == 404
    created = client.post('/api/v1/admin/users',json=make_account())
    assert created.status_code == 201,created.text
    result = created.json()
    employee_id = result['user']['id']
    assert result['user']['version'] == 1 and result['user']['roles'] == ['educator']
    assert result['history'][0]['action'] == 'created'
    assert result['user']['is_demo_identity'] is False
    denied = client.patch(f'/api/v1/admin/users/{employee_id}',json={'expected_version':1,'centre_ids':['gabes']})
    assert denied.status_code == 404,denied.text
    changed = client.patch(f'/api/v1/admin/users/{employee_id}',json={'expected_version':1,'role_id':'social','active':False})
    assert changed.status_code == 200,changed.text
    assert changed.json()['user']['active'] is False
    assert changed.json()['user']['roles'] == ['social']
    assert changed.json()['user']['version'] == 2
    assert changed.json()['history'][0]['changes'] == ['roles','active']
    assert client.patch(f'/api/v1/admin/users/{employee_id}',json={'expected_version':1,'active':True}).status_code == 409
    reactivated = client.patch(f'/api/v1/admin/users/{employee_id}',json={'expected_version':2,'active':True})
    assert reactivated.status_code == 200,reactivated.text
    assert reactivated.json()['user']['active'] is True
    assert [e['action'] for e in reactivated.json()['history']] == ['reactivated','deactivated','created']
    with transaction(employee_id,'case.read') as connection:
        assert one(connection,"SELECT authz.has_role('educator') AS educator,authz.has_role('social') AS social") == {'educator':False,'social':True}


def test_national_admin_can_revoke_and_restore_a_regional_account(client):
    login(client,'demo-national-admin')
    target = client.get('/api/v1/admin/users/demo-regional-admin').json()['user']
    with TestClient(app) as regional:
        regional.headers['X-Masar-CSRF'] = regional.get('/api/v1/bootstrap').json()['csrf_token']
        login(regional,'demo-regional-admin')
        assert regional.get('/api/v1/admin/scope').status_code == 200
        disabled = client.patch('/api/v1/admin/users/demo-regional-admin',json={'expected_version':target['version'],'active':False})
        assert disabled.status_code == 200,disabled.text
        try:
            assert regional.get('/api/v1/admin/scope').status_code == 401
        finally:
            enabled = client.patch('/api/v1/admin/users/demo-regional-admin',json={'expected_version':disabled.json()['user']['version'],'active':True})
            assert enabled.status_code == 200,enabled.text
