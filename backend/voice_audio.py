import asyncio
from contextlib import suppress
import struct
from sys import byteorder
from array import array

from starlette.requests import ClientDisconnect

from .config import settings

SAMPLE_RATE = 16000
HEADER_BYTES = 44


class AudioError(Exception):
    def __init__(self, status, code):
        self.status = status
        self.code = code
        super().__init__(code)


def validate_wav(audio):
    # Accept only the canonical PCM layout produced by our recorder.
    if len(audio) < HEADER_BYTES:
        raise AudioError(415, 'VOICE_AUDIO_FORMAT')
    header = struct.unpack_from('<4sI4s4sIHHIIHH4sI', audio)
    frames = len(audio) - HEADER_BYTES
    if header != (b'RIFF', len(audio) - 8, b'WAVE', b'fmt ', 16, 1, 1, SAMPLE_RATE,
                  SAMPLE_RATE * 2, 2, 16, b'data', frames) or frames % 2:
        raise AudioError(415, 'VOICE_AUDIO_FORMAT')
    if frames > settings.voice_max_seconds * SAMPLE_RATE * 2:
        raise AudioError(413, 'VOICE_AUDIO_TOO_LONG')
    samples = array('h')
    samples.frombytes(audio[HEADER_BYTES:])
    if byteorder != 'little':
        samples.byteswap()
    if frames < SAMPLE_RATE // 2 or not any(abs(sample) >= 100 for sample in samples):
        raise AudioError(422, 'VOICE_NO_SPEECH')


async def read_audio(request):
    if request.headers.get('content-type', '').lower() != 'audio/wav':
        raise AudioError(415, 'VOICE_AUDIO_FORMAT')
    maximum = HEADER_BYTES + settings.voice_max_seconds * SAMPLE_RATE * 2
    audio = bytearray()
    try:
        async for packet in request.stream():
            if len(audio) + len(packet) > maximum:
                raise AudioError(413, 'VOICE_AUDIO_TOO_LONG')
            audio.extend(packet)
    except ClientDisconnect:
        raise AudioError(499, 'VOICE_CANCELLED') from None
    validate_wav(audio)
    return bytes(audio)


async def stop_on_disconnect(request, operation):
    task = asyncio.create_task(operation)
    try:
        while not task.done():
            await asyncio.wait({task}, timeout=0.2)
            if not task.done() and await request.is_disconnected():
                raise AudioError(499, 'VOICE_CANCELLED')
        return task.result()
    finally:
        if not task.done():
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task
