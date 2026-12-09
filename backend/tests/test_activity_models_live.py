"""Opt-in synthetic end-to-end test against a real loopback CPU gateway."""
import os
from dataclasses import replace

import pytest

from backend import ai_client
from backend.model_gateway.activity_models import GUIDANCE_FIELDS, GUIDANCE_MIN_WORDS, text_language
from backend.tests.conftest import login
from backend.tests.test_activity_proposals import CASE, LIST, drain, enable, generate


@pytest.mark.skipif(not os.getenv('MASAR_REAL_ACTIVITY_GATEWAY'), reason='Opt-in real CPU model gateway')
@pytest.mark.parametrize(('language', 'decision', 'notes'), [
    ('fr', 'approved', 'Privilégier un court temps de réflexion.'),
    ('ar', 'rejected', 'تُراجع الخطوات مع الفريق التربوي.'),
])
def test_local_gemma_stage_and_persisted_review(client, monkeypatch, language, decision, notes):
    enable(monkeypatch, ai='local', draft='gemma4')
    monkeypatch.setattr(ai_client, 'settings', replace(ai_client.settings, gateway_url=os.environ['MASAR_REAL_ACTIVITY_GATEWAY']))
    login(client)
    stage = client.get(f'/api/v1/cases/{CASE}/journey/stages/3')
    assert stage.status_code == 200
    result = generate(client, 'fr', contextId='educational-project', projectLanguageHint=language)
    assert result['status'] == 'completed', result['limitations']
    assert len(result['recommendations']) == len(result['draftJobs']) == 3
    assert {job['status'] for job in client.get(LIST).json()['jobs'] if job['id'] in result['draftJobs']} == {'queued'}
    drain()
    jobs = [client.get(f'{LIST}/{job_id}').json() for job_id in result['draftJobs']]
    assert {job['status'] for job in jobs} == {'ready'}, [(job['activityId'], job['status'], job['errorCode']) for job in jobs]
    assert len({job['activityId'] for job in jobs}) == 3
    for job in jobs:
        payload = job['versions'][0]['payload']
        assert job['mode'] == 'gemma4' and payload['language'] == language
        assert payload['activity_id'] == job['activityId'] and payload['steps'] and payload['goal_skills']
        assert payload['source']['path'].endswith(job['activityId'])
        assert payload['related_activity']['source']['path'] != payload['source']['path']
        assert payload['related_activity']['step']
        assert set(payload['guidance']) == set(GUIDANCE_FIELDS)
        assert sum(len(section.split()) for section in payload['guidance'].values()) >= GUIDANCE_MIN_WORDS
        assert all(text_language(line) == language for line in payload['guidance'].values())
    selected = jobs[0]
    url = f'{LIST}/{selected["id"]}'
    steps = [*selected['versions'][0]['payload']['steps'], notes]
    assert client.post(url + '/review', json={'version': 1, 'status': 'draft', 'steps': steps}).status_code == 200
    reason = 'Revue professionnelle fictive.' if language == 'fr' else 'مراجعة مهنية لملف افتراضي.'
    assert client.post(url + '/review', json={'version': 2, 'status': decision, 'reason': reason}).status_code == 200
    login(client)
    persisted = client.get(url).json()['versions']
    assert [(item['version'], item['status']) for item in persisted] == [(3, decision), (2, 'draft'), (1, 'draft')]
    assert persisted[0]['payload']['steps'][-1] == notes
    login(client, 'p5')
    assert client.get(url).status_code == 404
