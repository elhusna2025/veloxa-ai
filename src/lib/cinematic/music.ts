import type { Cut } from './director';
import { ease } from './paint';
export const sampleRate = 48000;
const chords = {
  tense: [38, 45, 53, 60, 64, 65],
  sad: [34, 41, 53, 57, 60, 65],
  still: [41, 48, 57, 60, 64, 69],
  light: [36, 43, 52, 55, 62, 67],
  bright: [41, 48, 53, 57, 60, 65],
};
// One bounded block per cut. The previous harmony resolves underneath the next attack.
export function score(cut: Cut, previous?: Cut, last = false) {
  const { seconds: d, index, mood, style, action } = cut;
  const n = d * sampleRate,
    a = new Float32Array(n),
    b = new Float32Array(n),
    tau = 2 * Math.PI;
  let seed = index + 11;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }
  function note(
    at: number,
    key: number,
    volume: number,
    span: number,
    pan: number,
    voice: 'strings' | 'piano' | 'glass' | 'beat' = 'piano',
  ) {
    const start = Math.round(at * sampleRate),
      stop = Math.min(n, start + Math.round(span * sampleRate)),
      omega = tau * 440 * 2 ** ((key - 69) / 12);
    for (let i = Math.max(start, 0); i < stop; i++) {
      const t = (i - start) / sampleRate,
        x = t * omega;
      let q: number;
      if (voice === 'strings')
        q =
          (Math.sin(x + 0.13 * Math.sin(31 * t)) +
            0.51 * Math.sin(1.003 * x) +
            0.24 * Math.sin(x * 1.997) +
            0.13 * Math.sin(x * 2.999)) *
          Math.sin((Math.PI * t) / span) ** 1.8;
      else if (voice === 'beat') q = Math.sin(x + 6 * (1 - Math.exp(-38 * t))) * Math.exp(-6 * t);
      else if (voice === 'glass')
        q = (Math.sin(x) + 0.4 * Math.sin(2.68 * x) + 0.24 * Math.sin(x * 4.1)) * Math.exp(-t * 6.3);
      else
        q =
          (0.65 * Math.sin(x) +
            0.37 * Math.sin(x * 1.0019) +
            Math.exp(-t * 0.93) *
              (0.43 * Math.sin(x * 2.0003) + 0.18 * Math.sin(3.002 * x) + 0.06 * Math.sin(5.01 * x)) +
            0.045 * random() * Math.exp(-t * 67)) *
          Math.exp(-t * 0.84);
      q *= volume * Math.min(1, t * 172, (span - t) * 4);
      a[i] += q * (1 - pan);
      b[i] += q * (1 + pan);
    }
  }
  const chord = chords[mood],
    soft = mood === 'sad' || mood === 'tense';
  if (previous)
    chords[previous.mood].slice(1, 4).forEach((key, i) => note(-1.5, key, 0.039, 2.94, (i - 1) * 0.41, 'strings'));
  const touch = style === 'acting' && action === 'touch',
    give = style === 'acting' && action === 'give';
  const delay = touch ? d * 0.43 : 0;
  for (let bar = 0; bar < d - delay; bar += 6) {
    const at = delay + bar;
    chord
      .slice(0, 5)
      .forEach((key, i) =>
        note(at + i * 0.062, key, soft ? 0.048 : 0.059, Math.min(6.8, d - at + 0.7), (i - 2) * 0.26, 'strings'),
      );
    note(at + 0.03, chord[0], 0.146, 4, 0.06);
    const phrase = last
      ? [5, 4, 3, 2]
      : soft
        ? [
            [4, 3, 2, 1, 3],
            [1, 2, 4, 3],
            [5, 4, 3, 2, 1],
            [3, 2, 1, 3, 2],
          ][index % 4]
        : mood === 'bright'
          ? [2, 3, 4, 5, 4, 3]
          : [2, 4, 3, 5, 4];
    phrase.forEach((key, i) => {
      if ((i === 3 && mood === 'sad') || (index === 2 && i === 1)) return;
      note(
        at + [0.11, 0.91, 1.69, 3.03, 3.81, 4.6][i],
        chord[key] + ((i === 4 && !soft) || (i === 0 && index % 3 === 2) ? 12 : 0),
        0.128 - i * 0.009,
        4,
        ((i % 3) - 1) * 0.22,
      );
    });
    if (mood === 'tense') for (let i = 0; i < 4; i++) note(at + i * 1.5, 33, 0.116, 1, 0.02, 'beat');
  }
  if (give || style === 'product' || (style === 'shop' && mood === 'bright')) {
    const at = give ? d * 0.57 : d * 0.29;
    note(at, 87, 0.056, 0.93, 0.27, 'glass');
    note(at + 0.096, 81, 0.026, 0.8, -0.15, 'glass');
  }
  if (style === 'map') note(d * 0.87, 79, 0.053, 1, 0.36, 'glass');
  if (last) note(d * 0.66, chord[0] + 24, 0.11, d * 0.34, -0.16);
  if (touch) note(d * 0.437, 81, 0.085, 3.5, 0.23);
  let air = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate,
      v = t / d;
    air = 0.94 * air + 0.06 * random();
    const rustle = touch || give ? Math.exp(-(((v - (touch ? 0.36 : 0.49)) * 19) ** 2)) : 0;
    const wash = style === 'city' || style === 'map' ? Math.sin(v * Math.PI) ** 6 : 0;
    const noise = air * (0.026 + rustle * 0.18 + wash * 0.21 + (style === 'rain' ? 0.2 : 0));
    if (i > 12761) {
      a[i] += 0.19 * b[i - 11033] + 0.11 * a[i - 5119];
      b[i] += 0.2 * a[i - 12761] + 0.1 * b[i - 4871];
    }
    const env = ease(t / 0.012) * ease((d - t) / (last ? 1.68 : 0.09));
    a[i] = 0.89 * env * Math.tanh((a[i] + noise) * 1.69);
    b[i] = 0.89 * env * Math.tanh((b[i] + noise) * 1.69);
  }
  return [a, b];
}
export function soundtrack(cut: Cut, previous?: Cut, last = false) {
  const buffer = new AudioBuffer({ length: cut.seconds * sampleRate, sampleRate, numberOfChannels: 2 });
  score(cut, previous, last).forEach((data, i) => buffer.copyToChannel(data, i));
  return buffer;
}
