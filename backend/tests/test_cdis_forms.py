import pytest
from sqlalchemy import text
from backend.db import engine
from backend.seed import seed
from .conftest import login


CASE_ID = 'CDIS-024'
SPECIALIST_FORMS = ('F18', 'F19', 'F20', 'F21', 'F22')


def form_access(client, form_id, case_id=CASE_ID, **params):
    return client.get(f'/api/v1/cases/{case_id}/forms/{form_id}/access', params={'intent': 'open', **params})


def save(client, form_id, values, *, status='draft', case_id=CASE_ID, version_id=None):
    payload = {'caseId': case_id, 'formId': form_id, 'values': values, 'status': status, 'language': 'fr'}
    if version_id:
        payload['id'] = version_id
    return client.post('/api/v1/forms', json=payload)


def test_catalogue_additive_on_an_existing_demo():
    connection = engine('admin')
    with connection.connect() as conn:
        original = conn.execute(text('SELECT id,payload FROM form_definitions ORDER BY id LIMIT 15')).all()
    seed()
    with connection.connect() as conn:
        assert conn.execute(text('SELECT id,payload FROM form_definitions ORDER BY id LIMIT 15')).all() == original
        assert conn.execute(text("SELECT id,category FROM form_definitions WHERE id BETWEEN 'F16' AND 'F22' ORDER BY id")).all() == [
            ('F16', 'roadmap'), ('F17', 'assessment'), *((form, 'psychological') for form in SPECIALIST_FORMS)
        ]


@pytest.mark.parametrize('form_id', SPECIALIST_FORMS)
def test_specialist_scope_applies_to_open_and_save(client, form_id):
    login(client, 'p3')
    assert form_access(client, form_id).status_code == 404
    assert save(client, form_id, {}).status_code == 404
    login(client, 'p2')
    assert form_access(client, form_id).status_code == 200
    assert form_access(client, form_id, 'CDIS-035').status_code == 404
    assert save(client, form_id, {}, case_id='CDIS-035').status_code == 404


def test_draft_validation_history_projection_and_no_browser_note(client):
    login(client, 'p2')
    assert save(client, 'F18', {}, status='validated').status_code == 422
    assert save(client, 'F22', {'abcEvents': [{'unlisted': 'synthetic'}]}).status_code == 422
    assert save(client, 'F16', {'preferences': ['unlisted']}).status_code == 422
    assert save(client, 'F23', {}).status_code == 404
    marker = 'ConfidentialMarkerCdis22Example'
    values = {'abcEvents': [{'date': '2026-11-16', 'behavior': marker}], 'childCode': 'synthetic-input-not-canonical'}
    draft = save(client, 'F22', values)
    assert draft.status_code == 200, draft.text
    archived = draft.json()['id']
    validated = save(client, 'F22', values, status='validated', version_id=archived)
    assert validated.status_code == 200, validated.text
    assert validated.json() == draft.json()
    next_version = save(client, 'F22', {'observations': [{'behavior': 'Version suivante'}]})
    assert next_version.status_code == 200, next_version.text
    assert next_version.json()['version'] == validated.json()['version'] + 1
    assert next_version.json()['id'] != archived
    assert form_access(client, 'F22', version_id=archived).status_code == 200
    assert form_access(client, 'F18', version_id=archived).status_code == 404
    workspace = client.get('/api/v1/workspace').json()
    saved = next(item for item in workspace['submissions'] if item['id'] == archived)
    child_id = next(case['childId'] for case in workspace['cases'] if case['id'] == CASE_ID)
    code = next(child['child_code'] for child in workspace['children'] if child['id'] == child_id)
    assert saved['status'] == 'validated' and saved['values']['childCode'] == code
    assert saved['values']['abcEvents'][0]['behavior'] == marker
    search = client.get('/api/v1/search', params={'q': marker})
    assert search.status_code == 200 and archived not in search.text and marker not in search.text
    login(client, 'p3')
    assert form_access(client, 'F22', version_id=archived).status_code == 404
    assert client.get(f'/api/v1/cases/{CASE_ID}/journey/documents/{archived}/open').status_code == 404
    assert archived not in client.get('/api/v1/workspace').text
