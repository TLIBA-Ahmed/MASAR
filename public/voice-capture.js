class MasarPcmCapture extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.remaining = options.processorOptions.maxFrames;
    this.buffer = new Int16Array(2048);
    this.offset = 0;
    this.stopped = false;
    this.port.onmessage = () => this.stop();
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    this.flush();
    this.port.postMessage('done');
  }

  flush() {
    if (!this.offset) return;
    const chunk = this.buffer.slice(0, this.offset);
    this.port.postMessage(chunk, [chunk.buffer]);
    this.offset = 0;
  }

  process(inputs) {
    if (this.stopped) return false;
    for (const sample of inputs[0]?.[0] ?? []) {
      this.buffer[this.offset++] = Math.round(Math.max(-1, Math.min(1, sample)) * 32767);
      if (this.offset === this.buffer.length) this.flush();
      if (--this.remaining === 0) {
        this.stop();
        return false;
      }
    }
    return true;
  }
}

registerProcessor('masar-pcm-capture', MasarPcmCapture);
