import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { synthesizeAchird } from './youtube-indonesian-voice';

const bytesPerFrame = 1920; // 24 kHz PCM16 at 25 fps
const openingBytes = 150 * bytesPerFrame;

export async function dawnwrittenOpening() {
  const dir = join(process.cwd(), 'src/lib/server/dawnwritten');
  const [ts, score] = await Promise.all([readFile(join(dir, 'opening.mpegts')), readFile(join(dir, 'score.pcm'))]);
  if (score.length !== 11 * 48000 || !ts.length || ts.length % 188) throw new Error('Pembuka Dawnwritten tidak lengkap.');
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
