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
// Render any window on one continuous sample clock. Include the dry signal
// needed by the longest stereo delay, even after seeking into the film.
const echoFrames = 12761;
const barSeconds = 6;
export function score(cuts: readonly Cut[], startSecond: number, seconds: number) {
  const endCut = cuts[cuts.length - 1];
  const total = endCut.start + endCut.seconds;
  const first = Math.round(startSecond * sampleRate) - echoFrames;
  const n = Math.round(seconds * sampleRate) + echoFrames;
  const a = new Float32Array(n),
    b = new Float32Array(n);
  const tau = 2 * Math.PI;
  // Indexed noise keeps overlapping note attacks identical in adjacent windows.
  function noise(i: number) {
    let x = Math.imul(i ^ (i >>> 16), 0x45d9f3b);
    x = Math.imul(x ^ (x >>> 16), 0x45d9f3b);
    return (x ^ (x >>> 16)) / 2147483648;
  }
  function note(
    at: number,
    key: number,
    volume: number,
    span: number,
    pan: number,
    voice: 'strings' | 'piano' | 'glass' | 'beat' = 'piano',
  ) {
    const start = Math.round(at * sampleRate) - first,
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
            0.045 * noise(i + first) * Math.exp(-t * 67)) *
          Math.exp(-t * 0.84);
      q *= volume * Math.min(1, t * (voice === 'piano' ? 80 : 172), (span - t) * 4);
      a[i] += q * (1 - pan);
      b[i] += q * (1 + pan);
    }
  }
  // Phrases stay in tempo even across short or irregularly timed shots.
  // The outgoing strings sustain under the next chord for over three seconds.
  const end = startSecond + seconds;
  const firstBar = Math.max(0, Math.floor((first / sampleRate - 10) / barSeconds));
  let scene = 0;
  for (let index = firstBar; index * barSeconds < end; index++) {
    const at = index * barSeconds;
    while (scene + 1 < cuts.length && cuts[scene + 1].start <= at) scene++;
    const cut = cuts[scene];
    const mood = cut.mood,
      chord = chords[mood];
    const soft = mood === 'sad' || mood === 'tense';
    const touch = cut.style === 'acting' && cut.action === 'touch';
    const last = at + barSeconds >= total;
    chord
      .slice(0, 5)
      .forEach((key, i) =>
        note(at + i * 0.062, key, (soft ? 0.043 : 0.052) * (touch ? 0.7 : 1), 9.6, (i - 2) * 0.26, 'strings'),
      );
    if (!touch) note(at + 0.03, chord[0], 0.125, 4.8, 0.06);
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
      if ((touch && i < 3) || (i === 3 && mood === 'sad') || (index === 2 && i === 1)) return;
      note(
        at + [0.11, 0.91, 1.69, 3.03, 3.81, 4.6][i],
        chord[key] + ((i === 4 && !soft) || (i === 0 && index % 3 === 2) ? 12 : 0),
        0.121 - i * 0.008,
        4.7,
        ((i % 3) - 1) * 0.22,
      );
    });
    if (mood === 'tense') for (let i = 0; i < 4; i++) note(at + i * 1.5, 33, 0.116, 1, 0.02, 'beat');
  }
  // Foley stays locked to the actual gesture, independently of the score.
  for (const cut of cuts) {
    const { seconds: d, start, style, action, mood } = cut;
    if (start >= end) break;
    if (start + d + 3.5 <= first / sampleRate) continue;
    const give = style === 'acting' && action === 'give';
    if (give || style === 'product' || (style === 'shop' && mood === 'bright')) {
      const at = start + (give ? d * 0.57 : d * 0.29);
      note(at, 87, 0.056, 0.93, 0.27, 'glass');
      note(at + 0.096, 81, 0.026, 0.8, -0.15, 'glass');
    }
    if (style === 'map') note(start + d * 0.87, 79, 0.053, 1, 0.36, 'glass');
    if (style === 'acting' && action === 'touch') note(start + d * 0.437, 81, 0.085, 3.5, 0.23);
  }
  const closing = Math.min(2.04, total * 0.34);
  note(total - closing, chords[endCut.mood][0] + 24, 0.11, closing, -0.16);

  // Read the unprocessed taps in reverse to avoid feeding the output back
  // into itself. A window boundary therefore cannot reset the reverb.
  for (let i = n - 1; i >= echoFrames; i--) {
    a[i] += 0.23 * b[i - 11033] + 0.13 * a[i - 5119];
    b[i] += 0.24 * a[i - echoFrames] + 0.12 * b[i - 4871];
  }
  let air = 0;
  scene = 0;
  for (let i = 0; i < n; i++) {
    air = 0.94 * air + 0.06 * noise(first + i);
    if (i < echoFrames) continue;
    const t = (first + i) / sampleRate;
    while (scene + 1 < cuts.length && cuts[scene + 1].start <= t) scene++;
    const { start, seconds: d, style, action } = cuts[scene];
    const local = t - start,
      v = local / d;
    const touch = style === 'acting' && action === 'touch';
    const give = style === 'acting' && action === 'give';
    const rustle = touch || give ? Math.exp(-(((v - (touch ? 0.36 : 0.49)) * 19) ** 2)) : 0;
    const wash = style === 'city' || style === 'map' ? Math.sin(v * Math.PI) ** 6 : 0;
    const rain = style === 'rain' ? ease(Math.min(local, d - local) / 0.65) : 0;
    const room = air * (0.026 + rustle * 0.18 + wash * 0.21 + rain * 0.2);
    const env = 0.89 * ease(t / 0.012) * ease((total - t) / 1.68);
    a[i] = env * Math.tanh((a[i] + room) * 1.69);
    b[i] = env * Math.tanh((b[i] + room) * 1.69);
  }
  return [a.subarray(echoFrames), b.subarray(echoFrames)];
}

export function soundtrack(cuts: readonly Cut[], start: number, seconds: number) {
  const buffer = new AudioBuffer({
    length: Math.round(seconds * sampleRate),
    sampleRate,
    numberOfChannels: 2,
  });
  score(cuts, start, seconds).forEach((data, i) => buffer.copyToChannel(data, i));
  return buffer;
}
