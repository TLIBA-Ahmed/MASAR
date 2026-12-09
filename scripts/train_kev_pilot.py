"""Warm-start official KEV LoRA/pointer training on synthetic MASAR records."""
import argparse
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

from backend.model_gateway.activity_models import KEV_BASE, KEV_CODE, KEV_SOURCE, kev_assets
from scripts.evaluate_activity_models import measure
from scripts.install_kev_pilot import sha256


# The Windows path runs direct JSONL training. The upstream suite lock remains POSIX-only.
WINDOWS_TRAINING = '''
import runpy, sys
from types import ModuleType, SimpleNamespace
import psutil
resource = ModuleType('resource')
resource.RUSAGE_SELF = 0
resource.getrusage = lambda who: SimpleNamespace(ru_maxrss=psutil.Process().memory_info().peak_wset // 1024)
sys.modules['resource'] = resource
fcntl = ModuleType('fcntl')
fcntl.LOCK_EX, fcntl.LOCK_NB = 2, 4
def unsupported_suite_lock(*args):
    raise RuntimeError('KEV suite creation requires POSIX file locking')
fcntl.flock = unsupported_suite_lock
sys.modules['fcntl'] = fcntl
runpy.run_module('kev.train', run_name='__main__')
'''


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--annotations', type=Path, help='Reviewed or synthetic labels for fictional cases only')
    parser.add_argument('--max-steps', type=int, default=6)
    args = parser.parse_args()
    _, root = kev_assets(evaluation=True)
    output = args.output.resolve()
    if output.exists():
        parser.error('Use a new output directory for each experiment')
    output.parent.mkdir(parents=True, exist_ok=True)
    dataset = output.with_suffix('.training.jsonl')
    export = [sys.executable, '-m', 'scripts.evaluate_activity_models', 'export-kev', '--output', str(dataset)]
    if args.annotations:
        export.extend(['--annotations', str(args.annotations.resolve())])
    subprocess.run(export, check=True)
    threads = os.getenv('MODEL_THREADS', '4')
    env = {key: value for key, value in os.environ.items() if key.upper() in {
        'PATH', 'SYSTEMROOT', 'WINDIR', 'TEMP', 'TMP', 'USERPROFILE', 'LOCALAPPDATA', 'HOME', 'LANG', 'LC_ALL'}}
    env.update(PYTHONPATH=str(root / 'code'), HF_HOME=str(root / 'hf'), HF_HUB_OFFLINE='1',
               TRANSFORMERS_OFFLINE='1', CUDA_VISIBLE_DEVICES='', OMP_NUM_THREADS=threads, MKL_NUM_THREADS=threads,
               PYTHONNOUSERSITE='1', TOKENIZERS_PARALLELISM='false', HF_HUB_DISABLE_TELEMETRY='1')
    entry = ['-c', WINDOWS_TRAINING] if os.name == 'nt' else ['-m', 'kev.train']
    command = [sys.executable, *entry, '--base', 'Qwen/Qwen3.5-0.8B-Base', '--base_revision', KEV_BASE,
               '--device', 'cpu', '--data', str(dataset), '--init_from', str(root / 'adapter'), '--out', str(output),
               '--epochs', '2', '--max_steps', str(args.max_steps), '--seed', '17', '--lora', '16', '--head_dim', '256',
               '--lora_targets', 'all', '--full_ft', '0', '--checkpointing', '1', '--batch', '1', '--accum', '1',
               '--lr', '2e-5', '--p_none', '0', '--p_none_pair', '0', '--p_none_distract', '0', '--p_distract', '0']
    _, metrics = measure(lambda: subprocess.run(command, env=env, check=True))
    artifacts = {name: sha256(output / name) for name in ('adapter_model.safetensors', 'head.pt')}
    revision = hashlib.sha256(''.join(artifacts.values()).encode()).hexdigest()
    (output / 'masar-experiment.json').write_text(json.dumps({
        'scope': 'fictional_case_experiment', 'data_origin': 'provided' if args.annotations else 'synthetic_rules',
        'professional_validation': False, 'adapter_revision': revision,
        'base_revision': KEV_BASE, 'upstream_checkpoint': KEV_SOURCE, 'code_revision': KEV_CODE,
        'data_sha256': sha256(dataset), 'artifact_sha256': artifacts, 'training_steps_limit': args.max_steps,
        **metrics,
    }, indent=2) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
