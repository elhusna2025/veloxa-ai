import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import { promisify } from 'node:util';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import sharp from 'sharp';
import { shotSeconds, type FilmPlan, type FilmStyle } from '../dawnwritten-story';
import { acting, poseArm } from './dawnwritten-acting';
import { filmProfiles } from './dawnwritten-profile';
import { finishStage, lettering, scenery } from './dawnwritten-stage';

const run = promisify(execFile);
const { width, height, fps } = filmProfiles.kopiSore;
const chunk = 30;
export const partsPerShot = (shotSeconds * fps) / chunk;

// Pin on approval. Only the operator configures the executable and trusted
// script. No storage paths, captions or prompt text enter the Python process.
export function blenderEnabled(path = process.env.VELOXA_BLENDER_PATH) {
  return !!path && isAbsolute(path);
}

export function blenderJob(plan: FilmPlan, style: FilmStyle, index: number, part: number) {
  if (!Number.isInteger(part) || part < 0 || part >= partsPerShot)
    throw new RangeError('Invalid render part');
  const { caption: _, ...shot } = plan.shots[index];
  const frames = Array.from({ length: chunk }, (_, i) => part * chunk + i);
  const poses = frames.map((frame) => {
    const t = frame / fps;
    const players = [acting(plan.shots[index], index, t, false)];
    if (shot.actor === 'both') players.push(acting(plan.shots[index], index, t, true));
    return players.map(({ body, ...values }, i) => ({
      ...values,
      chest: body(0, -94, 0),
      arms: [-1, 1].map((side) => poseArm(plan.shots[index], players[i], side, i === 1, players[0].prop, t)),
    }));
  });
  const cast = [plan.lead, plan.partner].map(({ skin, hair, outfit }) => ({ skin, hair, outfit }));
  return { width, samples: 2, frames, cast, style, shot, poses };
}

export async function renderBlenderPart(plan: FilmPlan, style: FilmStyle, index: number, part: number) {
  const executable = process.env.VELOXA_BLENDER_PATH;
  if (!executable || !blenderEnabled(executable)) throw new Error('Worker Blender belum dikonfigurasi.');
  const job = blenderJob(plan, style, index, part);
  const root = await mkdtemp(join(tmpdir(), 'dw-blender-'));
  try {
    const config = join(root, 'task.json');
    await writeFile(config, JSON.stringify(job));
    const script = join(process.cwd(), 'scripts', 'dawnwritten-3d', 'blender', 'coffee_cycles.py');
    await run(
      executable,
      [
        '-b',
        '--factory-startup',
        '--disable-autoexec',
        '-t',
        '8',
        '--python-exit-code',
        '1',
        '-P',
        script,
        '--',
        config,
      ],
      {
        cwd: root,
        timeout: 145000,
        killSignal: 'SIGKILL',
        maxBuffer: 4 * 1024 * 1024,
        env: {
          PATH: process.env.PATH,
          NODE_ENV: process.env.NODE_ENV,
          HOME: root,
          LANG: 'C.UTF-8',
          OPENBLAS_NUM_THREADS: '1',
          OMP_NUM_THREADS: '1',
        },
      },
    );
    const shot = plan.shots[index];
    const background = await scenery(shot, style, index, width, height);
    const caption = await lettering(shot.caption, width);
    const raw = { width, height, channels: 3 as const };
    for (const frame of job.frames) {
      const name = join(root, String(frame).padStart(4, '0') + '.png');
      const pixels = await sharp(background, { raw })
        .composite([{ input: name }])
        .removeAlpha()
        .raw()
        .toBuffer();
      if (pixels.length !== width * height * 3) throw new Error('Ukuran frame Blender tidak sesuai.');
      finishStage(pixels, caption, index, plan.shots.length, frame / fps);
      await writeFile(name + '.rgb', pixels);
      await rm(name);
    }
    const video = join(root, 'part.mp4');
    await run(
      ffmpeg.path,
      [
        '-nostdin',
        '-v',
        'error',
        '-xerror',
        '-f',
        'image2',
        '-framerate',
        String(fps),
        '-start_number',
        String(job.frames[0]),
        '-video_size',
        width + 'x' + height,
        '-pixel_format',
        'rgb24',
        '-c:v',
        'rawvideo',
        '-i',
        join(root, '%04d.png.rgb'),
        '-an',
        '-c:v',
        'libx264',
        '-threads',
        '2',
        '-preset',
        'veryfast',
        '-crf',
        '18',
        '-maxrate',
        '11M',
        '-bufsize',
        '12M',
        '-pix_fmt',
        'yuv420p',
        '-g',
        String(chunk),
        '-bf',
        '0',
        video,
      ],
      { timeout: 20000 },
    );
    return await readFile(video);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

export async function joinBlenderParts(load: (part: number) => Promise<Buffer>) {
  const root = await mkdtemp(join(tmpdir(), 'dw-join-'));
  try {
    const names = [];
    for (let i = 0; i < partsPerShot; i++) {
      const name = 'part-' + i + '.mp4';
      names.push('file ' + name);
      await writeFile(join(root, name), await load(i));
    }
    const list = join(root, 'list.txt'),
      video = join(root, 'shot.mp4');
    await writeFile(list, names.join('\n') + '\n');
    await run(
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
        video,
      ],
      { timeout: 15000 },
    );
    return await readFile(video);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
