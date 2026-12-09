"""Explicitly install the pinned, public Gemma text artifact into MASAR."""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
from urllib.request import urlopen

from backend.config import settings
from backend.model_gateway.activity_models import GEMMA_ARTIFACT, GEMMA_FILE, GEMMA_SIZE
from scripts.download_model_ranges import download


def main():
    parser=argparse.ArgumentParser()
    methods=parser.add_mutually_exclusive_group()
    methods.add_argument('--resume-http',action='store_true',help='Resume the public GGUF download using curl')
    methods.add_argument('--range-workers',type=int,choices=range(1,17),help='Use persistent, parallel HTTPS ranges')
    args=parser.parse_args()
    target=settings.models_path/GEMMA_ARTIFACT['path']/GEMMA_FILE
    target.parent.mkdir(parents=True,exist_ok=True)
    upstream=f"https://huggingface.co/{GEMMA_ARTIFACT['repo']}/resolve/{GEMMA_ARTIFACT['revision']}"
    card=target.with_name('README.md')
    if not card.is_file() or not verified(card,'README.md'):
        with urlopen(upstream+'/README.md',timeout=30) as response:
            card_data=response.read(64*1024)
        if hashlib.sha256(card_data).hexdigest()!=GEMMA_ARTIFACT['files']['README.md']['sha256']:
            raise RuntimeError('MODEL_CARD_CHECKSUM_MISMATCH')
        card.write_bytes(card_data)
    if target.is_file() and verified(target):
        print('Gemma 4 artifact SHA-256 verified.')
        return
    if args.range_workers:
        prefix=target.with_suffix('.gguf.part')
        download(upstream+'/'+GEMMA_FILE+'?download=true',target,GEMMA_SIZE,
                 GEMMA_ARTIFACT['files'][GEMMA_FILE]['sha256'],prefix=prefix if prefix.is_file() else None,
                 workers=args.range_workers)
        return
    if args.resume_http:
        artifact=target.with_suffix('.gguf.part')
        offset=artifact.stat().st_size if artifact.is_file() else 0
        url=f'{upstream}/{GEMMA_FILE}?download=true&masar_offset={offset}'
        subprocess.run(['curl.exe' if os.name=='nt' else 'curl','--fail','--location','--continue-at','-',
                        '--silent','--show-error','--connect-timeout','20','--speed-limit','10240','--speed-time','90',
                        '--output',str(artifact),url],check=True)
    else:
        from huggingface_hub import hf_hub_download
        artifact=Path(hf_hub_download(GEMMA_ARTIFACT['repo'],GEMMA_FILE,
                      revision=GEMMA_ARTIFACT['revision'],cache_dir=str(settings.models_path/'gemma-download'),
                      token=False))
    if not verified(artifact):
        raise RuntimeError('ARTIFACT_CHECKSUM_MISMATCH')
    if args.resume_http:
        os.replace(artifact,target)
    else:
        temporary=target.with_suffix('.gguf.verified')
        shutil.copyfile(artifact,temporary)
        os.replace(temporary,target)
    print('Gemma 4 artifact SHA-256 verified. Run the local CPU smoke test.')


def verified(path,name=GEMMA_FILE):
    with path.open('rb') as file:
        digest=hashlib.file_digest(file,'sha256').hexdigest()
    return digest==GEMMA_ARTIFACT['files'][name]['sha256']


if __name__=='__main__':
    main()
