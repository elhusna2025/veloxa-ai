import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate as yieldTurn } from 'node:timers/promises';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { storyboard, shotSeconds, type FilmPlan, type FilmStyle } from '../dawnwritten-story';
import { digestTrack, mixShort } from './dawnwritten-short';
import { filmProfiles, type FilmProfile } from './dawnwritten-profile';
import { createStage } from './dawnwritten-stage';
import { composeFilm } from './dawnwritten-music';
import { createReview } from './dawnwritten-review';

export async function renderFilmShot(
  plan: FilmPlan,
  style: FilmStyle,
  index: number,
  profile: FilmProfile = 'kopiSore',
) {
  const { width, height, fps, outputWidth, outputHeight } = filmProfiles[profile];
  const draw = await createStage(plan, style, index, profile);
  const dir = await mkdtemp(join(tmpdir(), 'dw-shot-'));
  const path = join(dir, 'shot.mp4');
  try {
    const encoder = spawn(
      ffmpeg.path,
      [
        '-nostdin',
        '-loglevel',
        'error',
        '-f',
        'rawvideo',
        '-pixel_format',
        'rgb24',
        '-video_size',
        width + 'x' + height,
        '-framerate',
        String(fps),
        '-i',
        'pipe:0',
        '-an',
        ...(width === outputWidth
          ? []
          : ['-vf', 'scale=' + outputWidth + ':' + outputHeight + ':flags=bicubic']),
        '-c:v',
        'libx264',
        '-threads',
        '2',
        '-preset',
        'veryfast',
        '-crf',
        '18',
        ...(profile === 'kopiSore' ? ['-maxrate', '12M', '-bufsize', '16M'] : []),
        '-pix_fmt',
        'yuv420p',
        '-g',
        String(fps),
        '-bf',
        '0',
        path,
      ],
      { timeout: 150000, stdio: ['pipe', 'ignore', 'ignore'] },
    );
    const done = new Promise<number | null>((resolve) => {
      encoder.on('error', () => resolve(null));
      encoder.on('close', resolve);
    });
    encoder.stdin.on('error', () => encoder.kill());
    try {
      for (let frame = 0; frame < shotSeconds * fps; frame++) {
        // draw reuses a single frame buffer. Wait for the pipe before writing it again.
        const data = draw(frame);
        await new Promise<void>((resolve, reject) =>
          encoder.stdin.write(data, (e) => (e ? reject(e) : resolve())),
        );
        if (frame % 4 === 0) await yieldTurn();
      }
      encoder.stdin.end();
      if ((await done) !== 0) throw new Error('Pengodean adegan gagal.');
      return await readFile(path);
    } finally {
      if (encoder.exitCode === null) encoder.kill();
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function finishFilm(
  plan: FilmPlan,
  style: FilmStyle,
  load: (i: number) => Promise<Buffer>,
  profile: FilmProfile = 'kopiSore',
) {
  const dir = await mkdtemp(join(tmpdir(), 'dw-final-'));
  try {
    const files: string[] = [];
    for (let i = 0; i < plan.shots.length; i++) {
      const name = 'shot-' + i + '.mp4';
      await writeFile(join(dir, name), await load(i));
      files.push('file ' + name);
    }
    const list = join(dir, 'list.txt'),
      video = join(dir, 'picture.mp4'),
      master = join(dir, 'final.mp4');
    await writeFile(list, files.join('\n') + '\n');
    await promisify(execFile)(
      ffmpeg.path,
      [
        '-nostdin',
        '-v',
        'error',
        '-xerror',
        '-f',
        'concat',
        '-safe',
        '1',
        '-i',
        list,
        '-an',
        '-c:v',
        'copy',
        '-movflags',
        '+faststart',
        video,
      ],
      { timeout: 30000 },
    );
    const picture = await readFile(video),
      score = composeFilm(plan, style);
    const { shortFilm } = storyboard(plan);
    const final = await mixShort(
      picture,
      score,
      { picture: digestTrack(picture), score: digestTrack(score), gainDb: -1, profile },
      shortFilm.seconds,
    );
    await writeFile(master, final);
    const result = await createReview(master, shortFilm, dir, false, profile);
    return {
      final,
      review: { ...result, warnings: result.warnings.map((row) => row.join(' · ')) },
      sheet: await readFile(join(dir, 'shots.jpg')),
    };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
