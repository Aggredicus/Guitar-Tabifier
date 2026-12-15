// SPDX-License-Identifier: GPL-3.0-only
// Use the audio clock even if the page does not receive animation frames.
class WindowTap extends AudioWorkletProcessor {
  constructor({ processorOptions: { size, hop } }) {
    super();
    this.buf = new Float32Array(size);
    this.hop = hop;
    this.at = 0;
    this.total = 0;
  }
  process(inputs) {
    const samples = inputs[0]?.[0];
    if (!samples) return true;
    for (let v of samples) {
      this.buf[this.at++] = v;
      this.total++;
      if (this.at === this.buf.length) {
        this.port.postMessage({
          x: this.buf,
          t: (this.total - this.at / 2) / sampleRate,
        });
        this.buf.copyWithin(0, this.hop);
        this.at -= this.hop;
      }
    }
    return true;
  }
}
registerProcessor("window-tap", WindowTap);
