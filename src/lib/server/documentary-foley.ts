import type { DirectedShot } from '../documentary-direction';

// Sample positions are relative to the narration, after the opening. Schedule
// from the frozen direction so splitting the audio into scenes cannot reset a cue.
const rate = 24000;
const tau = 2 * Math.PI;
type Cue = { start: number; sound: Int16Array };
type Effect = 'wood' | 'paper' | 'water' | 'tick' | 'tap';

function synth(effect: Effect, duration: number, seed: number) {
  const samples = new Int16Array(Math.ceil(rate * duration));
  const noise = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
  let low = 0,
    high = 0,
    bubble = 0,
    frequency = 0,
    age = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate,
      u = t / duration,
      white = noise();
    low += 0.118 * (white - low);
    high += 0.64 * (white - high);
    const tone = (hz: number, decay: number) => Math.sin(tau * hz * t) * Math.exp(-decay * t);
    let v = 0;
    switch (effect) {
      case 'wood':
        v = 1200 * tone(193, 22) + 1150 * tone(367, 28) + 720 * tone(694, 44) + 2400 * high * Math.exp(-123 * t);
        break;
      case 'tap':
        v = 580 * tone(490, 44) + 320 * tone(890, 68) + 1200 * high * Math.exp(-150 * t);
        break;
      case 'tick':
        v = 580 * tone(1540, 148) + 380 * tone(961, 75) + 720 * white * Math.exp(-130 * t);
        break;
      case 'paper':
        v = (high - low) * (820 * Math.sin(Math.PI * u) ** 2 + 480 * Math.sin(3 * Math.PI * u) ** 2);
        break;
      case 'water':
        // Successive bubbles resonate higher as the liquid rises.
        if (i === 0 || (age > 0.012 && noise() > 0.996)) {
          age = 0;
          frequency = (390 + 290 * u) * (1 + 0.56 * noise());
          bubble = 0;
        }
        age += 1 / rate;
        bubble += (tau * frequency * (1 + 3 * age)) / rate;
        v =
          (Math.sin(bubble) * Math.exp(-64 * age) * 610 + 920 * low + 260 * high) *
          (1 + 0.19 * Math.sin(23 * t)) *
          Math.min(1, t * 10, (duration - t) * 9);
        break;
    }
    samples[i] = v * Math.min(1, i / 22, (samples.length - i) / 128);
  }
  return samples;
}

export function documentaryFoley(plan: DirectedShot[][]) {
  const cues: Cue[] = [];
  let offset = 0;
  for (const block of plan) {
    for (const shot of block) {
      const frames = shot.end - shot.start - 1;
      const add = (effect: Effect, phase: number, seconds: number) => {
        const start = (offset + shot.start + Math.round(phase * frames)) * (rate / 25);
        const duration = Math.min(seconds, (offset + shot.end) / 25 - start / rate);
        if (duration > 0) cues.push({ start, sound: synth(effect, duration, shot.seed + start) });
      };
      if (shot.forest === 'spring' || shot.forest === 'spawn' || shot.forest === 'tadpoles' || shot.forest === 'rain' || shot.forest === 'watering') add('water', .04, .83*frames/25);
      switch (shot.insert?.kind) {
        case 'pour':
          for (const phase of [0.16, 0.55]) add('water', phase, (0.263 * frames) / 25);
          break;
        case 'mail':
          add('paper', 0.276, 0.34);
          add('wood', 0.53, 0.31);
          break;
        case 'clock':
          for (let j = 1; j < 8; j++) add('tick', j / 8, 0.09);
          break;
        case 'price':
          add('tap', 0.704, 0.19);
          break;
        case 'stock':
          for (let j = 0; j < 3; j++) add('tap', 0.62 + j * 0.063, 0.14);
          break;
        case 'cases':
          add('wood', 0.41, 0.28);
          break;
        case undefined:
          if (shot.action === 'detail' && shot.motif === 'auction') add('wood', 0.484, 0.36);
          if (shot.portrait && shot.action === 'file') add('paper', 0.33, 0.37);
      }
    }
    offset += block.at(-1)?.end ?? 0;
  }
  let cursor = 0;
  return (pcm: Buffer) => {
    const end = cursor + pcm.length / 2;
    const out = Buffer.from(pcm);
    for (const { start, sound } of cues) {
      if (start >= end) break;
      for (let n = Math.max(start, cursor); n < Math.min(end, start + sound.length); n++) {
        const index = 2 * (n - cursor),
          voice = out.readInt16LE(index);
        const gain = Math.min(1, (32767 - Math.abs(voice)) / 4096);
        out.writeInt16LE(voice + Math.round(Math.max(0, gain) * sound[n - start]), index);
      }
    }
    cursor = end;
    return out;
  };
}
