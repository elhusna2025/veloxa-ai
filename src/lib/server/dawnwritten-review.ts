import { filmProfiles, type FilmProfile } from './dawnwritten-profile';
import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { strict as assert } from 'node:assert';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import sharp from 'sharp';
import type { YouTubeProduction } from '../youtube-production';

import { promisify } from 'node:util';

const execute = promisify(execFile);
type Film = NonNullable<YouTubeProduction['shortFilm']>;
const width = 72,
  height = 128,
  stride = width * height * 3;
const columns = 6;

function distance(a: Buffer, b: Buffer) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
}

// Five ordered samples per cut, excluding transitions. Similarity is an editorial
// hint: a deliberate flashback may use the same composition as a previous shot.
export function compareShots(samples: Buffer[][]) {
  return samples.map((frames, i) => {
    const warnings: string[] = [];
    if (frames.every((frame) => distance(frame, frames[0]) < 1)) warnings.push('Gerak sangat sedikit');
    for (let j = 0; j < i; j++) {
      const similar = (reverse: boolean) =>
        frames.every((frame, k) => distance(frame, samples[j][reverse ? frames.length - 1 - k : k]) < 4);
      if (similar(false) || similar(true)) {
        warnings.push('Mirip adegan ' + (j + 1));
        break;
      }
    }
    return warnings;
  });
}

export function measureMix(log: string) {
  const summary = log.slice(log.lastIndexOf('Summary:'));
  const loudness = Number(summary.match(/I:\s+(-?[\d.]+) LUFS/)?.[1]);
  const peak = Number(summary.match(/Peak:\s+(-?[\d.]+) dBFS/)?.[1]);
  assert(
    Number.isFinite(loudness) && Number.isFinite(peak),
    'Periksa musik. Audio hening atau tidak dapat diukur.',
  );
  return { loudness, peak };
}

export async function createReview(
  master: string,
  film: Film,
  directory: string,
  makeProxy = true,
  profile: FilmProfile = 'classic',
) {
  const { fps } = filmProfiles[profile];
  const input = ['-nostdin', '-xerror', '-threads', '2', '-i', master];
  const meter = await execute(
    ffmpeg.path,
    [...input, '-vn', '-af', 'ebur128=peak=true:framelog=verbose', '-f', 'null', '-'],
    { timeout: 90000, encoding: 'utf8' },
  );

  const mix = measureMix(meter.stderr);
  const { stdout: data } = await execute(
    ffmpeg.path,
    [
      ...input,
      '-loglevel',
      'error',
      '-an',
      '-vf',
      'scale=72:128:flags=area',
      '-pix_fmt',
      'rgb24',
      '-f',
      'rawvideo',
      '-',
    ],
    { timeout: 90000, encoding: 'buffer', maxBuffer: stride * fps * 61 },
  );
  assert.equal(data.length, stride * fps * film.seconds, 'Film tidak dapat dibaca sampai akhir.');
  const samples = film.shots.map(({ at }, i) => {
    const first = Math.ceil(at * fps),
      after = Math.ceil((film.shots[i + 1]?.at ?? film.seconds) * fps);
    assert(after > first, 'Setiap adegan memerlukan sedikitnya satu frame.');
    return [0.15, 0.32, 0.5, 0.68, 0.85].map((ratio) => {
      const offset = (first + Math.floor(ratio * (after - first))) * stride;
      return data.subarray(offset, offset + stride);
    });
  });
  const raw = { width, height, channels: 3 as const };
  await sharp({
    create: {
      ...raw,
      width: columns * width,
      height: Math.ceil(samples.length / columns) * height,
      background: 'black',
    },
  })
    .composite(
      samples.map((frames, i) => ({
        input: frames[2],
        raw,
        top: Math.floor(i / columns) * height,
        left: (i % columns) * width,
      })),
    )
    .jpeg({ quality: 90 })
    .toFile(join(directory, 'shots.jpg'));
  if (makeProxy)
    await execute(
      ffmpeg.path,
      [
        ...input,
        '-v',
        'error',
        '-vf',
        'scale=360:640,fps=24',
        '-c:v',
        'libx264',
        '-threads',
        '2',
        '-preset',
        'veryfast',
        '-crf',
        '23',
        '-g',
        '24',
        '-c:a',
        'copy',
        '-movflags',
        '+faststart',
        join(directory, 'review-small.mp4'),
      ],
      { timeout: 90000 },
    );
  return { ...mix, warnings: compareShots(samples) };
}
