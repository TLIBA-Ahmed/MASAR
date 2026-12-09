"""Collect local CPU, memory and disk diagnostics without collecting case data."""
import argparse
import ctypes
import json
import os
import platform
import re
import subprocess
from pathlib import Path

import psutil


def features():
    if os.name == 'nt':
        present = ctypes.windll.kernel32.IsProcessorFeaturePresent
        return {name: bool(present(flag)) for name, flag in (('sse4.2', 38), ('avx', 39), ('avx2', 40), ('avx512f', 41))}
    proc = Path('/proc/cpuinfo')
    if proc.is_file():
        flags = re.search(r'^flags\s*:\s*(.*?)$', proc.read_text(), re.MULTILINE)
        if flags:
            available = set(flags[1].split())
            return {name: name in available for name in ('sse4_2', 'avx', 'avx2', 'avx512f', 'fma', 'avx_vnni')}
    return {}


def process_memory(bindings):
    matches = {'fastapi': ('backend.api.app',), 'model_gateway': ('backend.model_gateway.app',),
               'inference_workers': ('backend.model_gateway.worker',), 'indexer': ('backend.workers.indexer',),
               'activity_worker': ('backend.workers.activity_drafts',), 'postgresql': ('postgres', 'postgres.exe'),
               'frontend': ('nginx', 'nginx.exe', 'vite'), 'llama_cpp': ('llama-completion', 'llama-completion.exe')}
    groups = {name: {'process_count': 0, 'rss_mib': 0.0} for name in matches}
    listeners = {}
    try:
        listeners = {connection.laddr.port: connection.pid for connection in psutil.net_connections(kind='tcp')
                     if connection.status == psutil.CONN_LISTEN and connection.laddr.ip in ('127.0.0.1', '::1', '0.0.0.0', '::')}
    except psutil.Error:
        pass
    for process in psutil.process_iter(['name', 'cmdline', 'memory_info']):
        fields = process.info
        args = {Path(arg).name for arg in fields['cmdline'] or () if len(arg) < 300}
        args.add(fields['name'])
        for name, markers in matches.items():
            if (args.intersection(markers) or process.pid==listeners.get(bindings.get(name))) and fields['memory_info']:
                groups[name]['process_count'] += 1
                groups[name]['rss_mib'] += fields['memory_info'].rss / 2**20
    for group in groups.values():
        group['rss_mib'] = round(group['rss_mib'], 1)
    return groups


def docker_measurement():
    try:
        stats = subprocess.check_output(['docker', 'stats', '--no-stream', '--format', '{{.Name}}|{{.MemUsage}}'],
                                        encoding='utf-8', timeout=15, stderr=subprocess.DEVNULL)
        host = subprocess.check_output(['docker', 'info', '--format', '{{.OSType}} {{.Architecture}} {{.MemTotal}}'],
                                       encoding='utf-8', timeout=15, stderr=subprocess.DEVNULL)
    except (OSError, subprocess.SubprocessError):
        return None
    return {'engine': host.strip(), 'masar_containers': [line for line in stats.splitlines() if line.startswith('masar')]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--api-port', type=int, default=8000)
    parser.add_argument('--gateway-port', type=int, default=8001)
    parser.add_argument('--frontend-port', type=int, default=5173)
    args = parser.parse_args()
    memory = psutil.virtual_memory()
    report = {'os': platform.platform(), 'architecture': platform.machine(),
              'cpu_model': os.getenv('PROCESSOR_IDENTIFIER') or platform.processor(),
              'physical_cores': psutil.cpu_count(logical=False), 'threads': psutil.cpu_count(),
              'cpu_features': features(), 'memory_gib': {'total': round(memory.total/2**30, 2),
                  'available': round(memory.available/2**30, 2)},
              'free_workspace_gib': round(psutil.disk_usage(str(Path.cwd())).free/2**30, 2),
              'host_rss': process_memory({'fastapi': args.api_port, 'model_gateway': args.gateway_port,
                                          'frontend': args.frontend_port}), 'docker': docker_measurement()}
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(report, indent=2)+'\n', encoding='utf-8')


if __name__ == '__main__':
    main()
