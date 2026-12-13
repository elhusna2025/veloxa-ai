import { adMusic, type MusicStyle } from '../cinematic-ads/music';
import { sampleRate } from '../cinematic/music';
import type { Cut } from '../cinematic/director';

// Keep a continuous stereo score on the output clock. The narration is already
// levelled by the voice service. Follow its envelope with a fast attack and
// slower release, including the case where a long take is sped up by FFmpeg.
export function reelsSoundtrack(style: MusicStyle, seconds: number, weights: number[], voice: Buffer) {
  const total = weights.reduce((a, b) => a + b, 0);
  let start = 0;
  const cuts = weights.map((w, index) => {
    const span = (seconds * w) / total;
    const cut: Cut = {
      index,
      start,
      seconds: span,
      style: 'type',
      mood: index === 0 ? 'light' : 'bright',
      action: 'notice',
      text: '',
      headline: '',
      detail: '',
      values: [],
      place: 'store',
      prop: 'letter',
    };
    start += span;
    return cut;
  });
  const channels = adMusic(style, cuts, 0, seconds);
  const output = Buffer.alloc(channels[0].length * 4);
  const step = Math.max(0.5, voice.length / 4 / channels[0].length);
  let gain = 0.4;
  for (let i = 0; i < channels[0].length; i++) {
    const at = Math.floor(i * step) * 2;
    const active = at < voice.length && Math.abs(voice.readInt16LE(at)) > 480;
    gain += ((active ? 0.115 : 0.4) - gain) / (sampleRate * (active ? 0.008 : 0.29));
    for (let channel = 0; channel < 2; channel++) {
      output.writeInt16LE(Math.round(channels[channel][i] * gain * 32767), i * 4 + channel * 2);
    }
  }
  return output;
}
