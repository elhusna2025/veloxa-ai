import { type FilmPlan, type FilmStyle, shotSeconds } from '../dawnwritten-story';

const rate = 44100,
  tau = 2 * Math.PI;
const score = {
  grief: [47, 54, 62, 66],
  worry: [45, 52, 59, 62],
  calm: [43, 50, 59, 62],
  joy: [50, 57, 66, 69],
  hope: [43, 54, 59, 62],
};

// Seeded synthesis keeps the soundtrack identical across worker retries.
// A shared motif is reharmonized at each turn in the story.
export function composeFilm(plan: FilmPlan, style: FilmStyle) {
  const count = rate * shotSeconds * plan.shots.length;
  const left = new Float32Array(count),
    right = new Float32Array(count);
  let seed = 37;
  function noise() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }
  const key = style === 'amber' ? 2 : style === 'blue' ? -2 : 0;
  function play(at: number, note: number, vol: number, duration: number, pan: number, bowed = false) {
    const begin = Math.round(at * rate),
      end = Math.min(count, begin + Math.round(rate * duration));
    const omega = tau * 440 * 2 ** ((note + key - 69) / 12);
    for (let i = begin; i < end; i++) {
      const t = (i - begin) / rate,
        w = omega * t;
      const sample =
        vol *
        (bowed
          ? Math.sin((Math.PI * t) / duration) ** 1.7 *
            (Math.sin(w + 0.15 * Math.sin(31 * t)) +
              0.49 * Math.sin(w * 1.003) +
              0.22 * Math.sin(w * 2.001 + 0.21 * Math.sin(32 * t)) +
              0.09 * Math.sin(3 * w))
          : Math.min(1, t * 160, (duration - t) * 3) *
            Math.exp(-t * (0.69 + omega / 17000)) *
            (0.67 * Math.sin(w) +
              0.33 * Math.sin(w * 1.0016) +
              Math.exp(-t * 0.58) *
                (0.36 * Math.sin(w * 2.00042) + 0.16 * Math.sin(w * 3.0014) + 0.08 * Math.sin(w * 4.008)) +
              0.04 * noise() * Math.exp(-t * 69)));
      left[i] += sample * (1 - pan);
      right[i] += sample * (1 + pan);
    }
  }
  plan.shots.forEach(({ mood, action, prop }, i) => {
    const start = i * shotSeconds,
      chord = score[mood],
      soft = mood === 'grief' || mood === 'worry';
    const change = plan.shots[i - 1]?.mood !== mood;
    const sustain = mood === 'joy' ? 0.077 : soft ? 0.045 : 0.058;
    chord.forEach((n, j) =>
      play(start + 0.032 * j, n, sustain * (1 - j * 0.11), 7.1, [-0.21, 0.31, -0.42, 0.5][j], true),
    );
    const phrase = soft ? [2, 1, 3, 2, 1] : [1, 2, 3, 2, 3];
    play(start + 0.05, chord[0], 0.148, 5.2, -0.15);
    phrase.forEach((j, k) => {
      if (soft && k === 3) return;
      play(
        start + [0.16, 0.97, 1.68, 3.44, 4.37][k],
        chord[j] + (k === 4 && change ? 12 : 0),
        0.126 - k * 0.011,
        4.25,
        0.14 * ((k % 3) - 1),
      );
    });
    if (change && !soft) play(start + 2.18, chord[3] + 12, 0.056, 3, 0.36);
    if (['offer', 'embrace', 'lift'].includes(action)) {
      const startSample = Math.round((start + 1.15) * rate);
      let rustle = 0;
      for (let j = 0; j < rate * 1.32; j++) {
        rustle = rustle * 0.81 + 0.19 * noise();
        const sound = 0.038 * rustle * Math.sin((Math.PI * j) / (rate * 1.32)) ** 2;
        left[j + startSample] += sound;
        right[j + startSample] += sound * 0.86;
      }
      if (prop === 'cup') play(start + 3.81, 86, 0.053, 0.74, 0.25);
    }
  });
  const wav = Buffer.alloc(44 + count * 4);
  wav.write('RIFF');
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 4, 28);
  wav.writeUInt16LE(4, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(count * 4, 40);
  let ambience = 0;
  for (let i = 0; i < count; i++) {
    ambience = 0.92 * ambience + 0.08 * noise();
    const air = style === 'rain' ? 0.046 * ambience + 0.007 * noise() : 0.015 * ambience;
    const fade = Math.min(1, i / 1800, (count - i) / (rate * 2.25));
    if (i > 9733) {
      left[i] += 0.17 * right[i - 9733] + 0.09 * left[i - 3529];
      right[i] += 0.18 * left[i - 8011] + 0.08 * right[i - 4273];
    }
    wav.writeInt16LE(Math.round(28200 * fade * Math.tanh((left[i] + air) * 1.83)), 44 + i * 4);
    wav.writeInt16LE(Math.round(28200 * fade * Math.tanh((right[i] + air) * 1.83)), 46 + i * 4);
  }
  return wav;
}
