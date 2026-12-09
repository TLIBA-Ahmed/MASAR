"""Resume an approved large public artifact using bounded HTTPS range requests."""
import argparse
import hashlib
import os
import shutil
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit


def download(url, path, size, expected, *, prefix=None, workers=8):
    if urlsplit(url).scheme != 'https':
        raise ValueError('HTTPS is required')
    path.parent.mkdir(parents=True, exist_ok=True)
    staging = path.with_suffix(path.suffix + '.ranges')
    staging.mkdir(exist_ok=True)
    start = prefix.stat().st_size if prefix else 0
    if start > size:
        raise ValueError('Partial artifact exceeds advertised length')
    stride = 16 * 2**20

    def segment(first):
        last = min(first + stride, size) - 1
        part = staging / f'{first}-{last}'
        required = last + 1 - first
        if part.is_file() and part.stat().st_size == required:
            return part
        progress = part.with_suffix('.partial')
        with TemporaryDirectory(dir=staging) as temporary:
            piece = Path(temporary) / 'bytes'
            headers = Path(temporary) / 'headers'
            for attempt in range(6):
                offset = progress.stat().st_size if progress.exists() else 0
                if offset == required:
                    progress.replace(part)
                    return part
                # Distinct URLs avoid cached CDN responses for a different Range header.
                separator = '&' if '?' in url else '?'
                begin = first + offset
                ranged_url = f'{url}{separator}masar_range={begin}-{last}&attempt={attempt}'
                result = subprocess.run(['curl.exe' if os.name == 'nt' else 'curl', '--fail', '--location',
                                         '--silent', '--show-error', '--connect-timeout', '20', '--max-time', '110',
                                         '--range', f'{begin}-{last}', '--max-filesize', str(required-offset),
                                         '--dump-header', str(headers),
                                         '--write-out', '%{http_code}', '--output', str(piece), ranged_url],
                                        capture_output=True, text=True)
                if (result.stdout == '206' and piece.is_file() and 0 < piece.stat().st_size <= required-offset
                        and f'content-range: bytes {begin}-{last}/{size}' in headers.read_text(errors='replace').lower()):
                    with progress.open('ab') as destination, piece.open('rb') as source:
                        shutil.copyfileobj(source, destination)
                    if progress.stat().st_size == required:
                        progress.replace(part)
                        return part
                print(f'Range {first}-{last}: retry {attempt + 1}, HTTP {result.stdout}, curl {result.returncode}', flush=True)
        raise RuntimeError(f'Incomplete range {first}-{last}')

    with ThreadPoolExecutor(max_workers=workers) as executor:
        pieces = list(executor.map(segment, range(start, size, stride)))
    merged = staging / 'assembled'
    with merged.open('wb') as destination:
        for piece in ([prefix] if prefix else []) + pieces:
            with piece.open('rb') as source:
                shutil.copyfileobj(source, destination, length=4 * 2**20)
    with merged.open('rb') as source:
        if hashlib.file_digest(source, 'sha256').hexdigest() != expected:
            raise RuntimeError('Missing or incorrect bytes in assembled artifact')
    merged.replace(path)
    print(f'SHA-256 verified: {path.name}')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('path', type=Path)
    parser.add_argument('size', type=int)
    parser.add_argument('expected')
    parser.add_argument('--prefix', type=Path)
    parser.add_argument('--workers', type=int, choices=range(1, 17), default=8)
    args = parser.parse_args()
    download(args.url, args.path, args.size, args.expected, prefix=args.prefix, workers=args.workers)


if __name__ == '__main__':
    main()
