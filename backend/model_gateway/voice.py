"""CPU Whisper runtime using pipes only. It never receives case or employee metadata."""

import asyncio
import hashlib
import os
from pathlib import Path
import re
import shutil
import subprocess
from functools import lru_cache

from ..config import ROOT, settings
from ..voice_audio import AudioError

MODEL = 'ggml-small-q5_1.bin'
SHA256 = 'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb'


@lru_cache(maxsize=4)
def _valid_model(path, size, modified_ns):
    with path.open('rb') as source:
        return hashlib.file_digest(source, 'sha256').hexdigest() == SHA256


def voice_assets():
    model = settings.models_path / 'voice' / MODEL
    executable = (settings.models_path / 'voice' / 'runtime' / 'whisper-cli.exe'
                  if os.name == 'nt' else Path(shutil.which('whisper-cli') or '/usr/local/bin/whisper-cli'))
    try:
        if executable.is_file():
            stat = model.stat()
            if _valid_model(model, stat.st_size, stat.st_mtime_ns):
                return executable, model
    except OSError:
        pass
    raise AudioError(503, 'VOICE_MODEL_UNAVAILABLE')


async def speech_to_text(audio, language, assets):
    executable, model = assets
    threads = str(max(1, min(4, int(os.getenv('MODEL_THREADS', '4')))))
    env = {k: v for k, v in os.environ.items()
           if k.upper() in {'SYSTEMROOT', 'WINDIR', 'PATH', 'TEMP', 'TMP'}}
    env['OMP_NUM_THREADS'] = threads
    options = {'creationflags': subprocess.CREATE_NO_WINDOW} if os.name == 'nt' else {}
    try:
        process = await asyncio.create_subprocess_exec(
            # A basename enables the stdout callback for stdin input.
            # No output file format is selected, so the basename is never written.
            str(executable), '-m', str(model), '-f', '-', '-of', 'masar', '-l', language,
            '-t', threads, '-ng', '-nt', '-np',
            stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL, cwd=ROOT, env=env, **options,
        )
    except OSError:
        raise AudioError(503, 'VOICE_MODEL_UNAVAILABLE') from None
    try:
        stdout, _ = await asyncio.wait_for(process.communicate(audio), timeout=100)
    except TimeoutError:
        raise AudioError(504, 'VOICE_TIMEOUT') from None
    finally:
        if process.returncode is None:
            try:
                process.kill()
            except ProcessLookupError:
                pass
            await process.wait()
    text = stdout.decode('utf-8', errors='replace').strip()
    if process.returncode != 0 or len(text) > 16000:
        raise AudioError(503, 'VOICE_MODEL_UNAVAILABLE')
    if not any(char.isalnum() for char in text) or re.fullmatch(r'\[(?:BLANK_AUDIO|SILENCE)\]', text, re.I):
        raise AudioError(422, 'VOICE_NO_SPEECH')
    letters = [char for char in text if char.isalpha()]
    arabic = sum(bool(re.match(r'[\u0600-\u06ff\u0750-\u077f\u08a0-\u08ff]', char)) for char in letters)
    mismatch = len(letters) >= 8 and (arabic == 0 if language == 'ar' else arabic == len(letters))
    return {'text': text, 'language_mismatch': mismatch}
