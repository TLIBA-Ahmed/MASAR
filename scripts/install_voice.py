"""Install public, pinned Whisper artifacts for the local demonstration."""

import hashlib
import os
from pathlib import Path
import shutil
import sys
import tempfile
from urllib.request import urlopen
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from backend.model_gateway.voice import MODEL, SHA256
from backend.config import ROOT, settings

RELEASE = 'v1.8.3'
MODEL_REVISION = '5359861c739e955e79d9a303bcbc70fb988958b1'
WINDOWS_ARCHIVE = 'whisper-bin-x64.zip'
WINDOWS_SHA = 'd824b1e37599f882b396e73f1ee0bfd5d0529f700314c48311dcbd00b803321d'


def digest(path):
    with path.open('rb') as source:
        return hashlib.file_digest(source, 'sha256').hexdigest()


def artifact(url, filename, expected, cache):
    path = cache / filename
    if path.is_file() and digest(path) == expected:
        return path
    with tempfile.NamedTemporaryFile(dir=cache, delete=False) as output:
        temporary = Path(output.name)
    try:
        with urlopen(url, timeout=60) as remote, temporary.open('wb') as output:
            shutil.copyfileobj(remote, output)
        if digest(temporary) != expected:
            raise RuntimeError(f'Unexpected checksum for {filename}')
        temporary.replace(path)
        return path
    finally:
        temporary.unlink(missing_ok=True)


def main():
    cache = ROOT / '.cache' / 'voice'
    cache.mkdir(parents=True, exist_ok=True)
    destination = settings.models_path / 'voice'
    destination.mkdir(parents=True, exist_ok=True)
    model = destination / MODEL
    if not model.is_file() or digest(model) != SHA256:
        source = artifact(f'https://huggingface.co/ggerganov/whisper.cpp/resolve/{MODEL_REVISION}/{MODEL}',
                          MODEL, SHA256, cache)
        partial = destination / (MODEL + '.partial')
        shutil.copyfile(source, partial)
        partial.replace(model)
    if os.name == 'nt':
        archive = artifact(f'https://github.com/ggml-org/whisper.cpp/releases/download/{RELEASE}/{WINDOWS_ARCHIVE}',
                           WINDOWS_ARCHIVE, WINDOWS_SHA, cache)
        runtime = destination / 'runtime'
        runtime.mkdir(exist_ok=True)
        with ZipFile(archive) as package:
            for name in package.namelist():
                filename = Path(name).name
                if filename == 'whisper-cli.exe' or filename.endswith('.dll'):
                    with package.open(name) as source, (runtime / filename).open('wb') as output:
                        shutil.copyfileobj(source, output)
    print(f'Whisper {RELEASE} / {MODEL} installed. Restart the local model gateway if needed.')


if __name__ == '__main__':
    main()
