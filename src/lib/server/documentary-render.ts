import { promisify } from 'node:util';
import { execFile, spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import type { DirectedShot } from '../documentary-direction';
import { theatre } from './documentary-theatre';
import { documentaryShots } from '../documentary-shots';
import type { YouTubeScriptBlock } from '../youtube-production';
import { documentaryStage, width, height } from './documentary-stage';

// One worker lease renders at most 20 seconds of animation.
export const partFrames = 25 * 20;
// Keep the original lease boundaries for jobs already in progress.
export const directedPartFrames = 25 * 7;
export async function joinDocumentaryParts(parts: Buffer[]) {
  const dir = await mkdtemp(join(tmpdir(), 'veloxa-parts-'));
  try {
    await Promise.all(parts.map((part, i) => writeFile(join(dir, i + '.mp4'), part)));
    await writeFile(join(dir, 'list.txt'), parts.map((_, i) => 'file ' + i + '.mp4').join('\n'));
    await promisify(execFile)(
      ffmpeg.path,
      [
        '-v',
        'error',
        '-nostdin',
        '-f',
        'concat',
        '-safe',
        '1',
        '-i',
        'list.txt',
        '-c',
        'copy',
        '-movflags',
        '+faststart',
        'out.mp4',
      ],
      { cwd: dir, timeout: 20000 },
    );
    return await readFile(join(dir, 'out.mp4'));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

// Store a silent clip per narration passage, even when the camera shot spans two passages.
export async function renderDocumentaryClip(
  block: YouTubeScriptBlock,
  durations: number[],
  index: number,
  range?: { offset: number; length: number },
  directed?: DirectedShot[],
) {
  if (
    durations.length !== block.scenes.length ||
    !durations.every((n) => Number.isSafeInteger(n) && n > 0 && n <= 2250) ||
    !Number.isInteger(index) ||
    !durations[index]
  )
    throw new Error('Durasi klip 3D belum lengkap.');
  const { offset, length } = range ?? { offset: 0, length: durations[index] };
  if (
    !Number.isSafeInteger(offset) ||
    !Number.isSafeInteger(length) ||
    offset < 0 ||
    length <= 0 ||
    offset + length > durations[index]
  )
    throw new Error('Rentang klip tidak valid.');
  const start = durations.slice(0, index).reduce((a, b) => a + b, offset),
    end = start + length;
  if (
    directed &&
    (directed.at(-1)?.end !== durations.reduce((sum, f) => sum + f, 0) ||
      directed.some((s, i) => s.start !== (directed[i - 1]?.end ?? 0) || s.start >= s.end))
  )
    throw Error('Rencana visual tidak sesuai waktu rekaman.');
  const shots = (directed ?? documentaryShots(block, durations)).filter((s) => s.end > start && s.start < end);
  const dir = await mkdtemp(join(tmpdir(), 'veloxa-documentary-'));
  try {
    const file = join(dir, 'clip.mp4');
    const proc = spawn(
      ffmpeg.path,
      [
        '-v',
        'error',
        '-nostdin',
        '-f',
        'rawvideo',
        '-pix_fmt',
        'rgb24',
        '-s',
        width + 'x' + height,
        '-r',
        '25',
        '-i',
        'pipe:0',
        '-an',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-threads',
        '2',
        '-crf',
        '16',
        '-preset',
        'veryfast',
        '-maxrate',
        '1400k',
        '-bufsize',
        '2800k',
        '-g',
        '50',
        '-movflags',
        '+faststart',
        file,
      ],
      { timeout: 160000, stdio: ['pipe', 'ignore', 'ignore'] },
    );
    const done = new Promise<number | null>((resolve) => {
      proc.on('error', () => resolve(null));
      proc.on('close', resolve);
    });
    proc.stdin.on('error', () => proc.kill());
    try {
      for (const shot of shots) {
        const draw = 'action' in shot ? await theatre(shot as DirectedShot) : await documentaryStage(shot);
        for (let f = Math.max(shot.start, start); f < Math.min(shot.end, end); f++) {
          const frame = draw(f);
          await new Promise<void>((resolve, reject) => proc.stdin.write(frame, (e) => (e ? reject(e) : resolve())));
        }
      }
      proc.stdin.end();
      if ((await done) !== 0) throw new Error('Render klip dokumenter 3D gagal.');
      return await readFile(file);
    } finally {
      if (proc.exitCode === null) proc.kill();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
