"""Create or verify a sealed MASAR mono-VM bundle with local OCI images and models."""
import argparse
import hashlib
import json
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
IMAGES = {'masar-api:offline': 'masar-api:latest', 'masar-model-gateway:offline': 'masar-model-gateway:latest',
          'masar-frontend:offline': 'masar-frontend:latest', 'pgvector/pgvector:pg18-trixie': 'pgvector/pgvector:pg18-trixie'}


def sha256(path):
    with path.open('rb') as source:
        return hashlib.file_digest(source, 'sha256').hexdigest()


def docker(*arguments):
    return subprocess.check_output(['docker', *arguments], encoding='utf-8').strip()


def image_identity(tag):
    return docker('image', 'inspect', '--format', '{{.Id}} {{.Os}} {{.Architecture}}', tag)


def assemble(destination, *, kev=False, source_tag='latest'):
    from backend.model_gateway.activity_models import GEMMA_ARTIFACT

    destination.mkdir(parents=True, exist_ok=False)
    images = {}
    for tag, source in IMAGES.items():
        if source.endswith(':latest'):
            source = source.removesuffix(':latest')+':'+source_tag
        identity = image_identity(source)
        if not identity.endswith(' linux amd64'):
            raise ValueError(f'Unexpected target platform for {source}')
        if tag != source:
            docker('image', 'tag', identity.split()[0], tag)
        images[tag] = identity
    docker('image', 'save', '--output', str(destination / 'images.tar'), *images)
    for component in ('api','model-gateway'):
        packages = docker('run','--pull','never','--network','none','--rm','--entrypoint','python',
                          f'masar-{component}:offline','-m','pip','list','--disable-pip-version-check','--format=json')
        (destination / f'{component}-python-packages.json').write_text(
            json.dumps(json.loads(packages), indent=2)+'\n', encoding='utf-8')
    files = ['docker-compose.yml', 'infrastructure/compose.offline.yml', '.env.example',
             'scripts/offline_activity_bundle.py', 'docs/ACTIVITY_CPU_DEPLOYMENT.md']
    models = ROOT / 'infrastructure/model_artifacts'
    entries = json.loads((models / 'registry.json').read_text(encoding='utf-8'))
    if not kev:
        entries.pop('kev', None)
    elif 'kev' not in entries:
        raise ValueError('The KEV registry is missing')
    else:
        files.append('infrastructure/kev-requirements-cp313.lock')
    registry = destination / 'infrastructure/model_artifacts/registry.json'
    registry.parent.mkdir(parents=True, exist_ok=True)
    registry.write_text(json.dumps(entries, indent=2) + '\n', encoding='utf-8')
    for entry in [*entries.values(), GEMMA_ARTIFACT]:
        if entry.get('status') == 'disabled':
            continue
        for name, record in entry.get('files', {}).items():
            source = (models / entry['path'] / name).resolve()
            if not source.is_relative_to(models) or sha256(source) != record.get('runtime_sha256', record['sha256']):
                raise ValueError(f'Artifact verification failed: {name}')
            files.append(source.relative_to(ROOT).as_posix())
    for name in files:
        target = destination / name
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT / name, target)
    manifest = {'images': images, 'scope': 'local-synthetic-recipe', 'includes_kev_pilot_artifacts': kev,
                'sha256': {path.relative_to(destination).as_posix(): sha256(path)
                           for path in sorted(destination.rglob('*')) if path.is_file()}}
    (destination / 'bundle-manifest.json').write_text(json.dumps(manifest, indent=2) + '\n', encoding='utf-8')
    print(f"Bundle manifest SHA-256: {sha256(destination/'bundle-manifest.json')}")


def verify(destination, digest, *, load=False):
    manifest = destination / 'bundle-manifest.json'
    if sha256(manifest) != digest.lower():
        raise ValueError('Bundle manifest differs from the approved SHA-256')
    inventory = json.loads(manifest.read_text(encoding='utf-8'))
    for name, expected in inventory['sha256'].items():
        path = (destination / name).resolve()
        if not path.is_relative_to(destination) or sha256(path) != expected:
            raise ValueError(f'SHA-256 mismatch: {name}')
    if load:
        print(docker('image', 'load', '--input', str(destination / 'images.tar')))
        for image, identity in inventory['images'].items():
            if image_identity(image) != identity:
                raise ValueError(f'Image differs from the approved bundle: {image}')
    print(f"Verified {len(inventory['sha256'])} files")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=('assemble', 'verify', 'load'))
    parser.add_argument('destination', type=Path)
    parser.add_argument('--approved-sha256')
    parser.add_argument('--include-kev-pilot', action='store_true')
    parser.add_argument('--source-tag', default='latest', help='Use locally qualified MASAR image tags during assembly')
    args = parser.parse_args()
    if args.action == 'assemble':
        assemble(args.destination.resolve(), kev=args.include_kev_pilot, source_tag=args.source_tag)
    elif args.approved_sha256:
        verify(args.destination.resolve(), args.approved_sha256, load=args.action == 'load')
    else:
        parser.error('--approved-sha256 is required for verification and import')


if __name__ == '__main__':
    main()
