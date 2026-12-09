import { api, csrfHeader } from './api';
import type { Language, Stage } from '../types';

export interface VoiceTarget {
  caseId: string;
  formId: string;
  stage: Stage;
  cycle: number;
  definitionVersion: number;
  draftId?: string;
}

export function voiceStatus(signal: AbortSignal) {
  return api<{ available: boolean; max_seconds?: number }>('/forms/voice/status', undefined, {
    signal,
  });
}

export function transcribeVoice(
  target: VoiceTarget,
  field: string,
  language: Language,
  audio: Blob,
  signal: AbortSignal,
  conditionValue?: string,
) {
  const { caseId, formId, stage, cycle, definitionVersion, draftId } = target;
  const params = new URLSearchParams({
    stage: String(stage),
    cycle: String(cycle),
    definition_version: String(definitionVersion),
    language,
  });
  if (draftId) params.set('draft_id', draftId);
  if (conditionValue !== undefined) params.set('condition_value', conditionValue);
  const path = `/cases/${encodeURIComponent(caseId)}/forms/${encodeURIComponent(formId)}/fields/${encodeURIComponent(field)}/transcription`;
  return api<{ text: string; language_mismatch: boolean }>(`${path}?${params}`, undefined, {
    method: 'POST',
    body: audio,
    signal,
    headers: { 'Content-Type': 'audio/wav', 'X-Masar-CSRF': csrfHeader() },
  });
}

const sampleRate = 16000;

function encodeWave(chunks: Int16Array[], frames: number) {
  const data = new ArrayBuffer(44 + frames * 2);
  const view = new DataView(data);
  const ascii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  ascii(0, 'RIFF');
  view.setUint32(4, data.byteLength - 8, true);
  ascii(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  ascii(36, 'data');
  view.setUint32(40, frames * 2, true);
  let offset = 44;
  for (const chunk of chunks) {
    for (const sample of chunk) {
      view.setInt16(offset, sample, true);
      offset += 2;
    }
  }
  return new Blob([data], { type: 'audio/wav' });
}

export async function captureVoice(seconds: number, signal: AbortSignal) {
  if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode || !window.AudioContext)
    throw Error('VOICE_MIC_UNAVAILABLE');
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } });
  let context: AudioContext | undefined;
  let node: AudioWorkletNode | undefined;
  let chunks: Int16Array[] = [];
  let frames = 0;
  let closed = false;
  let finished = false;
  let flush: (() => void) | undefined;
  const close = () => {
    if (closed) return;
    closed = true;
    stream.getTracks().forEach((track) => track.stop());
    node?.port.close();
    if (context) void context.close().catch(() => undefined);
    chunks = [];
    flush?.();
    signal.removeEventListener('abort', close);
  };
  try {
    signal.throwIfAborted();
    signal.addEventListener('abort', close, { once: true });
    context = new AudioContext({ sampleRate });
    if (context.sampleRate !== sampleRate) throw Error('VOICE_MIC_UNAVAILABLE');
    await context.audioWorklet.addModule('/voice-capture.js');
    signal.throwIfAborted();
    const limit = seconds * sampleRate;
    node = new AudioWorkletNode(context, 'masar-pcm-capture', {
      channelCount: 1,
      channelCountMode: 'explicit',
      processorOptions: { maxFrames: limit },
    });
    const worklet = node;
    worklet.port.onmessage = ({ data }: MessageEvent<Int16Array | 'done'>) => {
      if (data === 'done') {
        finished = true;
        stream.getTracks().forEach((track) => track.stop());
        flush?.();
        return;
      }
      const chunk = data.subarray(0, limit - frames);
      if (chunk.length) chunks.push(chunk);
      frames += chunk.length;
    };
    context.createMediaStreamSource(stream).connect(worklet).connect(context.destination);
    await context.resume();
    signal.throwIfAborted();
    return {
      stop: async () => {
        if (!finished) {
          await new Promise<void>((resolve) => {
            const timer = window.setTimeout(() => flush?.(), 250);
            flush = () => {
              window.clearTimeout(timer);
              resolve();
            };
            worklet.port.postMessage('stop');
          });
        }
        signal.throwIfAborted();
        const wave = encodeWave(chunks, frames);
        close();
        return wave;
      },
    };
  } catch (error) {
    close();
    throw error;
  }
}
