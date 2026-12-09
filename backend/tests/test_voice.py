import asyncio
import io
import os
from pathlib import Path
from types import SimpleNamespace
import wave

import pytest
from fastapi.testclient import TestClient

from backend.documents import voice
from backend.model_gateway import app as gateway_app
from backend.model_gateway.voice import voice_assets
from backend.voice_audio import AudioError, validate_wav
from .conftest import login

ROUTE = '/api/v1/cases/CDIS-024/forms'
CONTEXT = {'stage': 3, 'cycle': 1, 'definition_version': 1, 'language': 'fr'}


def pcm(sample=900, frames=8000):
    output = io.BytesIO()
    with wave.open(output, 'wb') as wav:
        wav.setparams((1, 2, 16000, 0, 'NONE', 'not compressed'))
        wav.writeframes(sample.to_bytes(2, 'little', signed=True) * frames)
    return output.getvalue()


def post(client, form, field, audio=None, **meta):
    return client.post(
        f'{ROUTE}/{form}/fields/{field}/transcription', params={**CONTEXT, **meta},
        headers={'Content-Type': 'audio/wav'}, content=pcm() if audio is None else audio,
    )


def test_transcription_reuses_form_editing_scope_and_validates_audio(client, monkeypatch):
    monkeypatch.setattr(voice, 'settings', SimpleNamespace(ai_mode='local'))
    calls = []

    async def transcribe(audio, language):
        calls.append((len(audio), language))
        return {'text': 'Atelier de lecture.', 'language_mismatch': False}

    monkeypatch.setattr(voice.gateway, 'transcribe', transcribe)
    assert post(client, 'F18', 'interviews').status_code == 401
    login(client, 'p3')
    assert post(client, 'F18', 'interviews').status_code == 404
    login(client, 'p2')
    assert post(client, 'F18', 'childCode').status_code == 404
    assert post(client, 'F18', 'interviews', cycle=999).status_code == 409
    assert post(client, 'F18', 'interviews', stage=4).status_code == 409
    assert post(client, 'F18', 'interviews', draft_id='invented').status_code == 404
    assert post(client, 'F18', 'interviews', audio=b'not audio').status_code == 415
    assert post(client, 'F18', 'interviews', audio=pcm(0)).status_code == 422
    assert post(client, 'F18', 'interviews', audio=pcm(frames=16000 * 61)).status_code == 413
    assert calls == []
    before = client.get('/api/v1/workspace').json()['submissions']
    response = post(client, 'F18', 'interviews')
    assert response.status_code == 200, response.text
    assert response.json() == {'text': 'Atelier de lecture.', 'language_mismatch': False}
    assert calls == [(len(pcm()), 'fr')]
    assert client.get('/api/v1/workspace').json()['submissions'] == before


def test_rights_are_checked_again_after_inference(client, monkeypatch):
    login(client, 'p2')
    monkeypatch.setattr(voice, 'settings', SimpleNamespace(ai_mode='local'))
    require = voice.require_voice_write
    revoked = False

    def recheck(*args):
        if revoked:
            from fastapi import HTTPException
            raise HTTPException(404, 'Form unavailable')
        require(*args)

    async def transcribe(audio, language):
        nonlocal revoked
        revoked = True
        return {'text': 'Texte masqué après révocation.', 'language_mismatch': False}

    monkeypatch.setattr(voice, 'require_voice_write', recheck)
    monkeypatch.setattr(voice.gateway, 'transcribe', transcribe)
    response = post(client, 'F18', 'interviews')
    assert response.status_code == 404
    assert 'révocation' not in response.text


def test_demo_returns_unavailable_without_contacting_inference(client):
    login(client, 'p2')
    assert client.get('/api/v1/forms/voice/status').json() == {'available': False}
    assert post(client, 'F18', 'interviews').json()['detail'] == 'VOICE_MODEL_UNAVAILABLE'


@pytest.mark.parametrize('language,variable', [('ar', 'MASAR_TEST_VOICE_AR'), ('fr', 'MASAR_TEST_VOICE_FR')])
def test_private_gateway_runs_real_cpu_whisper(language, variable):
    sample = os.getenv(variable)
    if not sample:
        pytest.skip(f'Set {variable} to a synthetic PCM WAV file')
    try:
        voice_assets()
    except AudioError:
        pytest.skip('Local Whisper artifacts not installed')
    audio = Path(sample).read_bytes()
    validate_wav(audio)
    gateway_app.gate = asyncio.Semaphore(1)
    with TestClient(gateway_app.app) as client:
        assert client.post('/internal/models/voice', params={'language': language}, content=audio,
                           headers={'Content-Type': 'audio/wav'}).status_code == 403
        response = client.post('/internal/models/voice', params={'language': language}, content=audio,
                               headers={'X-Model-Key': gateway_app.settings.gateway_token, 'Content-Type': 'audio/wav'})
    assert response.status_code == 200, response.text
    result = response.json()
    assert not result['language_mismatch']
    assert len(result['text'].split()) >= 3
