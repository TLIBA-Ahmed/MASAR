"""Install the pinned public KEV checkpoint for an offline CPU evaluation."""
import argparse
import hashlib
import json
import os
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import Request, urlopen

from backend.config import settings
from backend.model_gateway.activity_models import KEV_BASE, KEV_CODE, KEV_SOURCE

REPO = 'jaredpalmer/kev-0.8b'
BASE = 'Qwen/Qwen3.5-0.8B-Base'
CODE_REPO = 'jaredpalmer/kev'
SNAPSHOT = Path('hf/hub/models--Qwen--Qwen3.5-0.8B-Base/snapshots') / KEV_BASE
ADAPTER_FILES = ('README.md', 'adapter_config.json', 'adapter_model.safetensors', 'head.pt',
                 'provenance.json', 'result.json', 'tokenizer.json', 'tokenizer_config.json',
                 'training_config.json', 'training_metrics.json')
BASE_FILES = ('LICENSE', 'README.md', 'config.json', 'merges.txt',
              'model.safetensors-00001-of-00001.safetensors', 'model.safetensors.index.json',
              'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json',
              'video_preprocessor_config.json', 'vocab.json')


def sha256(path):
    with path.open('rb') as file:
        return hashlib.file_digest(file, 'sha256').hexdigest()


def valid(path, item):
    if not path.is_file() or path.stat().st_size != item['size']:
        return False
    if 'lfs' in item:
        return sha256(path) == item['lfs']['oid']
    blob = hashlib.sha1(f"blob {item['size']}\0".encode(), usedforsecurity=False)
    blob.update(path.read_bytes())
    return blob.hexdigest() == item['oid']


def retrieve(repo, revision, folder, names):
    with urlopen(f'https://huggingface.co/api/models/{repo}/tree/{revision}', timeout=30) as response:
        tree = {entry['path']: entry for entry in json.load(response)}
    folder.mkdir(parents=True, exist_ok=True)

    def download(name):
        item = tree[name]
        destination = folder / name
        if valid(destination, item):
            return
        partial = destination.with_suffix(destination.suffix + '.part')
        if not valid(partial, item):
            if partial.exists() and partial.stat().st_size >= item['size']:
                raise RuntimeError(f'Corrupt partial file: {partial}')
            url = f'https://huggingface.co/{repo}/resolve/{revision}/{name}?download=true'
            offset = partial.stat().st_size if partial.exists() else 0
            subprocess.run(['curl.exe' if os.name == 'nt' else 'curl', '--fail', '--location',
                            '--silent', '--show-error', '--connect-timeout', '20', '--speed-limit', '10240',
                            '--speed-time', '90', '--continue-at', '-', '--output', str(partial),
                            f'{url}&masar_offset={offset}'], check=True)
        if not valid(partial, item):
            raise RuntimeError(f'Checksum mismatch: {name}')
        partial.replace(destination)
        print(f'Verified {repo}/{name}', flush=True)

    with ThreadPoolExecutor(max_workers=5) as pool:
        list(pool.map(download, names))


def install_code(root):
    code = root / 'code'

    def git_tree(ref):
        api = Request(f'https://api.github.com/repos/{CODE_REPO}/git/trees/{ref}',
                      headers={'User-Agent': 'MASAR model qualification'})
        with urlopen(api, timeout=25) as response:
            tree = json.load(response)
        if tree.get('truncated'):
            raise RuntimeError('Incomplete upstream KEV source inventory')
        return tree['tree']

    top = git_tree(KEV_CODE)
    package = next(item['sha'] for item in top if item['path']=='kev' and item['type']=='tree')
    entries = [item for item in top if item['type']=='blob' and item['path'] in ('pyproject.toml','LICENSE','README.md')]
    entries.extend({**item,'path':'kev/'+item['path']} for item in git_tree(package) if item['type']=='blob')

    def source(item):
        name = item['path']
        destination = code / name
        record = {'size': item['size'], 'oid': item['sha']}
        if not valid(destination, record):
            destination.parent.mkdir(parents=True, exist_ok=True)
            temporary = destination.with_suffix(destination.suffix + '.part')
            with urlopen(f'https://raw.githubusercontent.com/{CODE_REPO}/{KEV_CODE}/{name}', timeout=20) as response:
                temporary.write_bytes(response.read())
            if not valid(temporary, record):
                raise RuntimeError(f'Upstream Git blob mismatch: {name}')
            temporary.replace(destination)
        return destination

    with ThreadPoolExecutor(max_workers=8) as pool:
        return list(pool.map(source, entries))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--assets-only', action='store_true', help='Download small files while a transfer is running')
    parser.add_argument('--code-only', action='store_true', help='Fetch the verified upstream code only')
    args = parser.parse_args()
    root = settings.models_path / 'kev'
    if args.code_only:
        print(f'Verified {len(install_code(root))} upstream KEV files')
        return
    large = 'model.safetensors-00001-of-00001.safetensors'
    with ThreadPoolExecutor(max_workers=2) as pool:
        adapter = pool.submit(retrieve, REPO, KEV_SOURCE, root / 'adapter', ADAPTER_FILES)
        retrieve(BASE, KEV_BASE, root / SNAPSHOT, (name for name in BASE_FILES if not args.assets_only or name != large))
        adapter.result()
    if args.assets_only:
        return
    code_files = install_code(root)
    files = code_files + [root / 'adapter' / name for name in ADAPTER_FILES] + [root / SNAPSHOT / name for name in BASE_FILES]
    entry = {'repo': REPO, 'revision': KEV_SOURCE, 'code_revision': KEV_CODE, 'base_revision': KEV_BASE,
             'path': 'kev', 'status': 'pilot', 'licence': 'Apache-2.0', 'runtime': 'pytorch-cpu',
             'files': {path.relative_to(root).as_posix(): {'sha256': sha256(path)} for path in sorted(files)}}
    registry = settings.models_path / 'registry.json'
    entries = json.loads(registry.read_text(encoding='utf-8'))
    if entries.get('kev', {}).get('adapter_revision'):
        raise RuntimeError('The current registry already declares an adapted KEV checkpoint')
    entries['kev'] = entry
    temporary = registry.with_suffix('.json.tmp')
    temporary.write_text(json.dumps(entries, indent=2) + '\n', encoding='utf-8')
    temporary.replace(registry)
    print('KEV artifacts verified. The bilingual professional validation gate remains closed.')


if __name__ == '__main__':
    main()
