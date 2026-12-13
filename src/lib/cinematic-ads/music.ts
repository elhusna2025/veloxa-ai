import { sampleRate, score } from '../cinematic/music';
import type { Cut } from '../cinematic/director';

export const musicStyles = {
  pop: 'Pop Ceria',
  funk: 'Funk Santai',
  electro: 'Elektro Semangat',
  cinematic: 'Sinematik Emosional',
};
export type MusicStyle = keyof typeof musicStyles;
export const defaultMusic: MusicStyle = 'pop';

type Voice = 'bass' | 'pluck' | 'keys' | 'bell' | 'synth' | 'kick' | 'snap' | 'hat';
const tau = 2 * Math.PI;
const songs = {
  // Bass note followed by close voicings above middle C.
  pop: {
    bpm: 112,
    chords: [
      [38, 62, 66, 69, 76],
      [43, 62, 67, 71, 74],
      [38, 64, 66, 69, 74],
      [45, 64, 69, 71, 73],
    ],
    melody: [
      [78, 81, 83, 81],
      [79, 78, 76, 74],
      [76, 78, 81, 78],
      [76, 73, 76, 81],
    ],
  },
  funk: {
    bpm: 98,
    chords: [
      [39, 55, 58, 62, 65],
      [41, 56, 60, 63, 67],
      [44, 55, 60, 63, 70],
      [46, 56, 60, 62, 67],
    ],
    melody: [
      [74, 77, 79, 82],
      [80, 79, 77, 75],
      [72, 75, 79, 82],
      [79, 77, 74, 72],
    ],
  },
  electro: {
    bpm: 126,
    chords: [
      [43, 59, 62, 67, 69],
      [38, 57, 62, 66, 69],
      [40, 59, 62, 64, 67],
      [36, 55, 60, 64, 67],
    ],
    melody: [
      [79, 83, 86, 83],
      [81, 78, 74, 78],
      [76, 79, 83, 86],
      [84, 83, 79, 76],
    ],
  },
};

// Source samples are indexed from each note's attack, including when a new shot
// begins halfway through a note. Noise is reproducible across preview and export.
function noise(i: number) {
  let x = Math.imul(i ^ (i >>> 16), 0x45d9f3b);
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
  return (x ^ (x >>> 16)) / 2147483648;
}
function instrument(voice: Voice, t: number, x: number, index: number) {
  switch (voice) {
    case 'kick':
      return Math.sin(x + 12 * (1 - Math.exp(-38 * t))) * Math.exp(-11 * t);
    case 'hat':
      return (noise(index) - noise(index - 1)) * Math.exp(-47 * t);
    case 'snap': {
      const rattle = (noise(index) + noise(index - 1)) * 0.5;
      return (rattle * (1 + 0.48 * Math.cos(450 * t)) + 0.28 * Math.sin(x)) * Math.exp(-21 * t);
    }
    case 'bass':
      return (Math.sin(x) + 0.38 * Math.sin(2 * x) + 0.17 * Math.sin(3 * x)) * Math.exp(-2.9 * t);
    case 'keys':
      return (
        (Math.sin(x + 1.45 * Math.sin(2 * x) * Math.exp(-12 * t)) + 0.3 * Math.sin(x * 1.003)) *
        Math.exp(-3 * t)
      );
    case 'pluck':
      return (
        (Math.sin(x) +
          0.48 * Math.sin(2.002 * x) +
          0.24 * Math.sin(3 * x) +
          0.16 * Math.sin(5 * x) +
          0.25 * noise(index) * Math.exp(-90 * t)) *
        Math.exp(-7 * t)
      );
    case 'bell':
      return (Math.sin(x) + 0.4 * Math.sin(4.01 * x) * Math.exp(-21 * t)) * Math.exp(-8 * t);
    case 'synth':
      return (
        (Math.sin(x) +
          0.45 * Math.sin(x * 1.008) +
          0.36 * Math.sin(x * 1.99) +
          0.31 * Math.sin(x * 3) +
          0.16 * Math.sin(x * 4) +
          0.12 * Math.sin(x * 5)) *
        Math.exp(-3.4 * t)
      );
  }
}

export function adMusic(style: MusicStyle, cuts: readonly Cut[], start: number, duration: number) {
  if (style === 'cinematic') return score(cuts, start, duration);
  const last = cuts[cuts.length - 1];
  const total = last.start + last.seconds;
  const first = Math.round(start * sampleRate);
  const length = Math.round(duration * sampleRate);
  const left = new Float32Array(length),
    right = new Float32Array(length);
  const song = songs[style];
  const beat = 60 / song.bpm;
  const swing = style === 'funk' ? 0.045 : 0;
  function note(voice: Voice, at: number, key: number, span: number, volume: number, pan = 0) {
    const offset = Math.round((at + (at % 0.5 === 0.25 ? swing : 0)) * beat * sampleRate) - first;
    const frames = Math.round(span * beat * sampleRate);
    if (offset >= length || offset + frames <= 0) return;
    const frequency = tau * 440 * 2 ** ((key - 69) / 12);
    const attack = voice === 'keys' ? 0.009 : 0.002;
    for (let i = Math.max(offset, 0); i < Math.min(length, offset + frames); i++) {
      const t = (i - offset) / sampleRate;
      const env = Math.min(1, t / attack, (offset + frames - i) / (0.032 * sampleRate));
      const signal = instrument(voice, t, t * frequency, first + i) * env * volume;
      left[i] += signal * (1 - pan);
      right[i] += signal * (1 + pan);
    }
  }

  // Reserve the last 1–2 beats for a tonic chord and a short tail.
  const finish = Math.floor(total / beat) - 1;
  const pop = style === 'pop',
    funk = style === 'funk';
  const lead = pop ? 'bell' : funk ? 'keys' : 'synth';
  const rhythm = pop ? 'pluck' : funk ? 'keys' : 'synth';
  const beginBar = Math.max(0, Math.floor(start / (beat * 4)) - 1);
  for (let bar = beginBar; bar * 4 < Math.min(finish, (start + duration) / beat); bar++) {
    const at = bar * 4;
    const [root, ...chord] = song.chords[bar % 4];
    const phrase = song.melody[bar % 4];
    const fill = bar % 4 === 3;
    const light = bar % 8 === 4;
    const kicks = pop ? [0, 2, 2.5] : funk ? [0, 1.75, 2.5] : [0, 1, 2, 3];
    const bass = pop ? [0, 1.5, 2, 3.5] : funk ? [0, 0.75, 1.5, 2.5, 3.25, 3.75] : [0.5, 1.5, 2.5, 3.5];
    const strums = pop ? [0, 1, 1.5, 2.5, 3, 3.5] : funk ? [0.25, 1.5, 2.75] : [0, 0.75, 1.5, 2.5, 3.25];
    for (const t of kicks)
      if (at + t < finish && (!light || t === 0)) note('kick', at + t, 35, 0.72, pop || funk ? 0.25 : 0.345);
    for (const t of [1, 3])
      if (at + t < finish && !light) {
        note('snap', at + t, 55, 0.42, funk ? 0.1 : 0.125, -0.18);
        note('snap', at + t + 0.024, 56, 0.38, 0.085, 0.36);
      }
    for (let i = 0; i < 8 && at + i / 2 < finish; i++) {
      note('hat', at + i / 2, 0, 0.23, i % 2 ? 0.059 : 0.025, i % 2 ? -0.39 : 0.39);
      if (fill && i >= 6) note('hat', at + i / 2 + 0.25, 0, 0.16, 0.042, 0.32);
    }
    bass.forEach((t, i) => {
      if (at + t >= finish) return;
      const step = pop ? [0, 7, 0, 12][i] : funk ? [0, 12, 7, 0, 7, 12][i] : i === 3 ? 12 : 0;
      note('bass', at + t, root + step, pop ? 0.84 : 0.44, pop || funk ? 0.15 : 0.195);
    });
    strums.forEach((t, i) => {
      if (at + t >= finish) return;
      chord.forEach((key, j) => {
        const delay = pop ? (i % 2 ? 3 - j : j) * 0.019 : 0;
        note(
          rhythm,
          at + t + delay,
          key,
          pop ? 0.54 : funk ? 0.68 : 0.56,
          (pop ? 0.052 : funk ? 0.066 : 0.039) * (i % 2 ? 0.8 : 1),
          (j - 1.5) * 0.26,
        );
      });
    });
    // Leave space for speech with shorter answers to the opening motif.
    const melody = pop ? [0, 0.75, 1.5, 2.5] : funk ? [0.75, 1.25, 2.5, 3.5] : [0, 0.5, 1.5, 2.75];
    melody.forEach((t, i) => {
      if (at + t >= finish || (bar % 2 && !fill && i < 2) || (bar % 8 >= 4 && i % 2)) return;
      const key = phrase[i];
      note(lead, at + t, key, 0.78, funk ? 0.073 : pop ? 0.093 : 0.072, 0.12);
      note(lead, at + t + 0.375, key, 0.6, 0.021, -0.54);
    });
  }
  const [home, ...ending] = song.chords[0];
  note('kick', finish, 35, 0.7, 0.2);
  note('bass', finish, home, 2, 0.15);
  ending.forEach((key, j) => note(rhythm, finish + j * 0.035, key, 2, 0.062, (j - 1.5) * 0.26));
  note(lead, finish + 0.13, home + 36, 1.6, 0.09);
  for (let i = 0; i < length; i++) {
    const t = (first + i) / sampleRate;
    const fade = Math.max(0, Math.min(1, t / 0.012, (total - t) / 0.32));
    left[i] = Math.tanh(left[i] * 1.6) * fade;
    right[i] = Math.tanh(right[i] * 1.6) * fade;
  }
  return [left, right];
}
