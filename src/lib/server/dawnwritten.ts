import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { renderYouTubeOpening } from './youtube-production-renderer';
import { synthesizeAchird } from './youtube-indonesian-voice';

const bytesPerFrame = 1920; // 24 kHz PCM16 at 25 fps
const openingBytes = 150 * bytesPerFrame;

// Select from the approved first scene, never from the channel or the previous film.
// All facts printed on a bespoke card must also appear in the narration.
export function dawnwrittenTitleAsset(narration: string) {
  const text = narration.replace(/\s+/g, ' ');
  if (/\bwine\b/i.test(text) && /\b(?:bids?|bidding|auction)\b/i.test(text) &&
      /\bDecember 2010\b/i.test(text) && /\bVirginia\b/i.test(text) &&
      /(?:\btwo dollars|\$2) a case\b/i.test(text)) return 'wine-auction.mpegts';
  if (/\bstadium\b/i.test(text) && /\b(?:soccer|football|world cup)\b/i.test(text)) return 'opening.mpegts';
  return null;
}

export async function dawnwrittenOpening(narration: string) {
  const dir = join(process.cwd(), 'src/lib/server/dawnwritten');
  const asset = dawnwrittenTitleAsset(narration);
  const [ts, score] = await Promise.all([
    asset ? readFile(join(dir, asset)) : renderYouTubeOpening('en-US', 150).then(card => card.ts),
    readFile(join(dir, 'score.pcm')),
  ]);
  if (score.length !== 11 * 48000 || !ts.length || ts.length % 188) throw new Error('Pembuka Dawnwritten tidak lengkap.');
  if (asset === 'wine-auction.mpegts') {
    // Short wooden impact at frame 72, then a quieter rebound. The score buffer
    // belongs to this read only, and the crossfade into speech stays untouched.
    for (const [frame, gain] of [[72, 1], [82, 0.24]]) {
      let seed = 91;
      for (let i = 0; i < 9600; i++) {
        const t = i / 24000, angle = t * 2 * Math.PI;
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        const knock = 7000 * Math.sin(218 * angle) * Math.exp(-28 * t)
          + 5600 * Math.sin(593 * angle) * Math.exp(-51 * t)
          + 4300 * (seed / 2147483648 - 1) * Math.exp(-126 * t);
        const offset = frame * bytesPerFrame + i * 2;
        score.writeInt16LE(Math.round(Math.max(-31000, Math.min(31000, score.readInt16LE(offset) + gain * knock))), offset);
      }
    }
  }
  return { ts, audio: score.subarray(0, openingBytes), tail: score.subarray(openingBytes) };
}

export function mixScore(pcm: Buffer, tail: Buffer) {
  const audio = Buffer.from(pcm);
  for (let i = 0; i < Math.min(audio.length, tail.length); i += 2) {
    const sample = audio.readInt16LE(i) + tail.readInt16LE(i);
    audio.writeInt16LE(Math.max(-31000, Math.min(31000, sample)), i);
  }
  return audio;
}

export async function dawnwrittenNarration(lines: string[], chapterEnd: boolean, speak = synthesizeAchird) {
  const takes: Buffer[] = [];
  for (const line of lines) {
    const words = line.trim().split(/\s+/).length;
    let raw = await speak(line, undefined, .96, 'en-US');
    const wpm = words * 60 * 48000 / raw.length;
    if (wpm >= 202) {
      const rate = Math.max(.85, Math.min(.93, .96 * 186 / wpm));
      const retry = await speak(line, undefined, rate, 'en-US');
      const next = words * 60 * 48000 / retry.length;
      if (next >= 145 && next < wpm - 6) raw = retry;
    }
    let a = 0, b = raw.length;
    while (a < b && Math.abs(raw.readInt16LE(a)) < 35) a += 2;
    while (b > a && Math.abs(raw.readInt16LE(b - 2)) < 35) b -= 2;
    if (a === b) throw new Error('Rekaman narator kosong.');
    const last = takes.length === lines.length - 1;
    const pause = last ? (chapterEnd ? 1.35 : .89) : line.trim().endsWith('?') ? .84 : .61;
    const length = 4800 + b - a + Math.round(pause * 48000);
    const take = Buffer.alloc(Math.ceil(length / bytesPerFrame) * bytesPerFrame);
    raw.copy(take, 4800, a, b);
    takes.push(take);
  }
  return { pcm: Buffer.concat(takes), sceneDurations: takes.map(take => take.length / 48000), continuousNarration: true };
}
