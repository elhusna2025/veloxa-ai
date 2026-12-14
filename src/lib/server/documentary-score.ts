// Original instrumental underscore. All positions are absolute mono 24 kHz PCM
// samples, so a scene boundary does not restart the music or cut a ringing note.
const rate = 24000;
const samplesPerFrame = 960;
const beat = 18000; // 80 bpm
const bar = beat * 4;
const harmony = {
  D: [38, 50, 57, 64, 66],
  G: [43, 50, 59, 62, 66],
  A: [45, 52, 57, 61, 64],
  Bm: [35, 47, 54, 62, 69],
  Em: [40, 52, 59, 62, 66],
  Asus: [45, 52, 57, 62, 64],
};
const movements = [
  ['Bm', 'G', 'D', 'Asus', 'Em', 'G', 'Asus', 'A'],
  ['D', 'G', 'D', 'A', 'Bm', 'G', 'Em', 'A'],
  ['G', 'D', 'Em', 'Asus', 'G', 'Bm', 'A', 'D'],
  ['Em', 'Bm', 'G', 'Asus', 'Bm', 'Em', 'Asus', 'A'],
  ['G', 'Asus', 'D', 'D', 'G', 'Em', 'A', 'D'],
] as const;

type Note = { at: number; sound: Float32Array; level: number };
type Part = 'strings' | 'felt' | 'pulse';

// A small per-mix instrument bank keeps synthesis time independent of film length.
function instrument(part: Part, midi: number) {
  const samples = new Float32Array(part === 'strings' ? bar * 1.65 : part === 'felt' ? bar * 1.3 : beat);
  const step = (2 * Math.PI * 440 * 2 ** ((midi - 69) / 12)) / rate;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate,
      a = i * step;
    if (part === 'strings') {
      const bow = a + 0.07 * Math.sin(28 * t);
      samples[i] =
        Math.sin((Math.PI * i) / samples.length) ** 1.35 *
        (0.56 * Math.sin(bow) + 0.29 * Math.sin(a * 1.003) + 0.15 * Math.sin(bow * 2.001));
    } else {
      const pulse = part === 'pulse';
      const gain = Math.min(1, t * 125, (samples.length - i) / 2400) * Math.exp(-t * (pulse ? 6 : 1.24));
      samples[i] =
        gain *
        (0.68 * Math.sin(a) +
          0.15 * Math.sin(a * 1.0018) +
          Math.exp(-t * 2) * (0.21 * Math.sin(a * 2.001) + 0.09 * Math.sin(a * 3.005) + 0.035 * Math.sin(a * 4.014)));
    }
  }
  return samples;
}

export function documentaryScore(
  chapters: string[],
  counts: number[],
  frames: number[],
  closingFrames: number,
  introTail: number,
) {
  if (counts.reduce((a, b) => a + b, 0) !== frames.length || frames.some((f) => !Number.isSafeInteger(f) || f <= 0))
    throw new Error('Waktu musik dokumenter belum lengkap.');
  const changes: number[] = [0];
  let position = 0,
    index = 0;
  counts.forEach((count, i) => {
    if (i && chapters[i] !== chapters[i - 1]) changes.push(position);
    for (let j = 0; j < count; j++) position += frames[index++] * samplesPerFrame;
  });
  const end = position + closingFrames * samplesPerFrame;
  const first = Math.max(0, introTail - rate * 1.5);
  const notes: Note[] = [],
    bank = new Map<string, Float32Array>();
  function play(at: number, part: Part, pitch: number, level: number) {
    const key = part + pitch;
    let sound = bank.get(key);
    if (!sound) {
      sound = instrument(part, pitch);
      bank.set(key, sound);
    }
    notes.push({ at: Math.round(at), sound, level });
  }
  // A common theme moves between investigation, reflection, momentum and release.
  let chapter = 0,
    localBar = 0;
  for (let at = first, b = 0; at < end; at += bar, b++, localBar++) {
    while (chapter + 1 < changes.length && changes[chapter + 1] <= at) {
      chapter++;
      localBar = 0;
    }
    const closing = end - at <= bar * 2;
    const movement = closing || at > 0.94 * end ? 4 : changes.length === 1 ? Math.floor(b / 12) % 5 : chapter % 5;
    const chords = movements[movement];
    const chord = harmony[closing ? 'D' : chords[localBar % chords.length]];
    const driving = movement === 0 || movement === 3;
    const quiet = localBar % 8 === 7 || closing;
    play(at, 'strings', chord[1], 1040);
    play(at + 0.14 * rate, 'strings', chord[2], 720);
    play(at + 0.24 * rate, 'strings', chord[3], 480);
    play(at, 'felt', chord[0], 1550);
    if (driving && !quiet) {
      for (const step of [0, 1.5, 2, 3.5]) play(at + beat * step, 'pulse', chord[1], step === 0 ? 970 : 710);
    }
    const pattern = b % 3 === 0 ? [2, 4, 3, 2] : b % 3 === 1 ? [3, 2, 4, 3] : [4, 3, 2, 1];
    const rhythm = driving ? [0.5, 1.5, 2.5, 3] : [0, 1, 1.5, 3.5];
    pattern.forEach((n, i) => {
      if ((quiet && i) || (i === 2 && b % 2) || (i === 3 && movement === 1)) return;
      play(at + rhythm[i] * beat, 'felt', chord[n] + (i === 1 && b % 4 === 2 ? 12 : 0), 1200 - i * 135);
    });
  }
  notes.sort((a, b) => a.at - b.at);
  const echo = new Float32Array(Math.round(rate * 0.357));
  let cursor = 0,
    voiceLevel = 0,
    earliest = 0;
  return function mix(pcm: Buffer) {
    if (pcm.length % 2 || cursor + pcm.length / 2 > end) throw new Error('Durasi audio dokumenter tidak valid.');
    const backing = new Float32Array(pcm.length / 2),
      output = Buffer.allocUnsafe(pcm.length);
    while (earliest < notes.length && notes[earliest].at + notes[earliest].sound.length <= cursor) earliest++;
    for (let i = earliest; i < notes.length && notes[i].at < cursor + backing.length; i++) {
      const { at, sound, level } = notes[i],
        offset = at - cursor;
      const limit = Math.min(backing.length, offset + sound.length);
      for (let j = Math.max(0, offset); j < limit; j++) backing[j] += level * sound[j - offset];
    }
    for (let i = 0; i < backing.length; i++, cursor++) {
      const voice = pcm.readInt16LE(i * 2);
      const active = Math.abs(voice) > 540 ? 1 : 0;
      voiceLevel += (active - voiceLevel) * (active ? 0.003 : 0.000085);
      const fade = Math.max(0, Math.min(1, (cursor - first) / (rate * 2), (end - cursor - 1) / (rate * 3)));
      const slot = cursor % echo.length,
        delayed = echo[slot];
      echo[slot] = 0.22 * backing[i] + 0.31 * delayed;
      const bed = (backing[i] + delayed) * fade * (1 - 0.55 * voiceLevel);
      output.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(voice + bed))), i * 2);
    }
    return output;
  };
}
