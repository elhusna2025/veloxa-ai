import type { Cut } from './director';
import { score, sampleRate } from './music';

// Only the first message carries the scene list. Keep generated audio bounded
// even for feature-length timelines, and transfer each block without copying it.
let timeline: Cut[] = [];
self.onmessage = ({ data }: MessageEvent<{ cuts?: Cut[]; first: number; frames: number }>) => {
  if (data.cuts) timeline = data.cuts;
  const { first, frames } = data;
  const [left, right] = score(timeline, first / sampleRate, frames / sampleRate);
  self.postMessage({ first, left, right }, { transfer: [left.buffer, right.buffer] });
};
