import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { join } from 'node:path';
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
  if (/\bKarura Forest\b/i.test(text) && /\bNairobi\b/i.test(text) &&
      /\b(?:entrance|gates?)\b/i.test(text)) return 'karura.mpegts';
  return null;
}

// Reuse the approved animation before subtitle burn-in. This keeps the opener
// on-topic without another generation request, a still card, or a looping clip.
type OpeningClip = () => Promise<{ animation: Buffer; sourceFrames: number }>;

async function sceneTitle(dir: string, load: OpeningClip) {
  const { animation, sourceFrames } = await load();
  if (!Number.isSafeInteger(sourceFrames) || sourceFrames <= 0) throw Error('Durasi klip pembuka tidak valid.');
  const cwd = await mkdtemp(join(tmpdir(), 'dawnwritten-title-'));
  try {
    await writeFile(join(cwd, 'source.mp4'), animation);
    // The first 3D scene can be shorter than the 150-frame opening. Resample
    // just the title copy. The first narrated shot retains its original speed.
    const speed = Math.max(1, 150 / sourceFrames);
    const graph = [
      '[0:v]settb=AVTB,setpts=(PTS-STARTPTS)*' + speed + ',fps=25,tpad=stop_mode=clone:stop_duration=6,' +
        'scale=1280:720,setsar=1,crop=1010:720:0:0,pad=1280:720:270:0:color=0x040c16,' +
        'eq=contrast=1.08:brightness=-0.06:saturation=0.87[scene]',
      '[scene][1:v]overlay=0:0:format=yuv420,fade=in:0:8,fade=out:139:10[title]',
    ].join(';');
    await promisify(execFile)(ffmpeg.path, [
      '-v', 'error', '-nostdin', '-i', 'source.mp4', '-i', join(dir, 'title-overlay.png'),
      '-filter_complex_threads', '1', '-filter_complex', graph, '-map', '[title]', '-an', '-frames:v', '150',
      '-c:v', 'libx264', '-threads', '2', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p',
      '-r', '25', '-g', '50', '-bf', '0', '-muxdelay', '0', '-mpegts_copyts', '1', '-f', 'mpegts', 'opening.ts',
    ], { cwd, timeout: 40000 });
    return await readFile(join(cwd, 'opening.ts'));
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

export async function dawnwrittenOpening(narration: string, load: OpeningClip) {
  const dir = join(process.cwd(), 'src/lib/server/dawnwritten');
  const asset = dawnwrittenTitleAsset(narration);
  const [ts, score] = await Promise.all([
    asset ? readFile(join(dir, asset)) : sceneTitle(dir, load),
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
