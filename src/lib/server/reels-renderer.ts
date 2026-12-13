import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import ffmpegInstaller from '@ffmpeg-installer/ffmpeg';
import ffprobe from 'ffprobe-static';
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { animateReelsScene } from './reels-animation';
import { reelsObjects, type ReelsObject } from './reels-style';
import { reelsSoundtrack } from './reels-soundtrack';
import { animatedReelsStyles, reelsMusicOptions, resolveReelsMusic, type ReelsMusic, type AnimatedReelsStyle } from '../reels-style';
import { ApiError } from './http';
import { REELS_PHOTO_MOTIONS, REELS_PHOTO_VERTICAL_ANCHOR, REELS_SPEC } from '../reels-spec';

const execFileAsync = promisify(execFile);
const ffmpegBinary = ffmpegInstaller.path;
const ffprobeBinary = ffprobe.path;
const WIDTH = 720;
const HEIGHT = 1280;
const FPS = 25;
const HALF_TRANSITION_FRAMES = 4;
const MAX_IMAGE_BYTES = 20 * 1024 * 1024;
const MAX_VIDEO_BYTES = 30 * 1024 * 1024;
const SAFE_RENDER_ERROR = new ApiError(503, 'Video Reels belum dapat dirender. Silakan coba lagi.', 'reels_render_unavailable');
const INVALID_RENDER_INPUT = new ApiError(400, 'Gambar, audio, atau durasi Reels tidak valid.', 'invalid_reels_render_input');

export interface ReelsRenderParams {
  images: Buffer[];
  pcm: Buffer;
  sampleRate: 24000;
  sceneWeights?: number[];
  useReviewedFrames?: boolean;
  motionLayers?: { photo: Buffer; overlay: Buffer; video?: Buffer }[];
  fixedOverlay?: Buffer;
  style?: AnimatedReelsStyle;
  objects?: ReelsObject[];
  music?: ReelsMusic;
}

export interface ReelsRenderResult {
  mp4: Buffer;
  poster: Buffer;
  width: 720;
  height: 1280;
  durationSeconds: number;
  mimeType: 'video/mp4';
}

function validImageBytes(image: Buffer): boolean {
  return Buffer.isBuffer(image) && image.length > 0 && image.length <= MAX_IMAGE_BYTES;
}

function validVideoBytes(video: Buffer): boolean {
  return Buffer.isBuffer(video) && video.length > 0 && video.length <= MAX_VIDEO_BYTES;
}

function validateParams(params: ReelsRenderParams): number {
  if (!params || !Array.isArray(params.images) || params.images.length !== REELS_SPEC.sceneCount ||
      !params.images.every(validImageBytes) ||
      !Buffer.isBuffer(params.pcm) || params.pcm.length === 0 || params.pcm.length % 2 !== 0 ||
      params.sampleRate !== 24000) throw INVALID_RENDER_INPUT;
  const sourceDuration = params.pcm.length / (params.sampleRate * 2);
  if (!Number.isFinite(sourceDuration) || sourceDuration < 10 || sourceDuration > REELS_SPEC.maxSourceAudioSeconds) throw SAFE_RENDER_ERROR;
  if (params.sceneWeights !== undefined && (params.sceneWeights.length !== REELS_SPEC.sceneCount ||
      params.sceneWeights.some((weight) => !Number.isFinite(weight) || weight <= 0))) throw INVALID_RENDER_INPUT;
  if (params.motionLayers !== undefined && (!Array.isArray(params.motionLayers) ||
      params.motionLayers.length !== REELS_SPEC.sceneCount ||
      params.motionLayers.some(layer => !layer || !validImageBytes(layer.photo) || !validImageBytes(layer.overlay) ||
        (layer.video !== undefined && !validVideoBytes(layer.video))))) throw INVALID_RENDER_INPUT;
  if (params.fixedOverlay !== undefined && (!params.motionLayers || !validImageBytes(params.fixedOverlay))) throw INVALID_RENDER_INPUT;
  if (params.style !== undefined && (!params.motionLayers || !animatedReelsStyles.includes(params.style))) throw INVALID_RENDER_INPUT;
  if (params.objects && (!params.style || !Array.isArray(params.objects) || params.objects.length!==4 || params.objects.some(key=>!reelsObjects.includes(key)))) throw INVALID_RENDER_INPUT;
  if (params.music !== undefined && !reelsMusicOptions.includes(params.music)) throw INVALID_RENDER_INPUT;
  return sourceDuration;
}

async function writeOverlay(directory: string, name: string, bytes: Buffer) {
  const info = await sharp(bytes, { limitInputPixels: WIDTH * HEIGHT }).metadata();
  if (info.format !== 'png' || !info.hasAlpha || info.width !== WIDTH || info.height !== HEIGHT ||
      (info.orientation && info.orientation !== 1) || (info.pages && info.pages !== 1)) throw INVALID_RENDER_INPUT;
  const file = path.join(directory, name);
  await writeFile(file, bytes);
  return file;
}

function framesPerScene(weights: number[], totalFrames: number, weightTotal: number): number[] {
  let weight = 0;
  let start = 0;
  return weights.map((sceneWeight, index) => {
    weight += sceneWeight;
    const remaining = weights.length - index - 1;
    const end = remaining ? Math.min(totalFrames - remaining, Math.max(start + 1, Math.round(totalFrames * (weight / weightTotal)))) : totalFrames;
    const frames = end - start;
    start = end;
    return frames;
  });
}

function photoMotion(index: number, input: number, start: number, frames: number, duration: number, output: string, style?: AnimatedReelsStyle): string {
  const smooth = `(0.5-0.5*cos(PI*(on+${start})/${Math.max(1, duration - 1)}))`;
  // Retime the existing path without exceeding the contrast-checked crop.
  const ease = style === 'pop' ? `(1-pow(1-${smooth},3))`
    : style === 'city' ? `(1-pow(1-${smooth},2))`
    : style === 'dawn' ? `(${smooth}*${smooth}*(3-2*${smooth}))` : smooth;
  const motion = REELS_PHOTO_MOTIONS[index];
  const interpolate = ([from, to]: readonly [number, number]) =>
    from === to ? String(from) : `${from}+(${to}-${from})*${ease}`;
  return `[${input}:v]scale=iw:ih:in_range=pc:out_range=tv,format=yuv420p,zoompan=z='${interpolate(motion.zoom)}':x='(iw-iw/zoom)*(${interpolate(motion.horizontal)})':y='(ih-ih/zoom)*${REELS_PHOTO_VERTICAL_ANCHOR}':d=${frames}:s=${WIDTH}x${HEIGHT}:fps=${FPS},setsar=1[${output}]`;
}

function srgbLuminance(r: number, g: number, b: number): number {
  const linear = (channel: number) => {
    const s = channel / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

function wcagContrast(lumA: number, lumB: number): number {
  const hi = Math.max(lumA, lumB);
  const lo = Math.min(lumA, lumB);
  return (hi + 0.05) / (lo + 0.05);
}

function measureBoxPatchContrast(
  rgb: Buffer,
  box: { minX: number; maxX: number; minY: number; maxY: number },
  inkLum: number,
): number {
  let lowest = Number.POSITIVE_INFINITY;
  const tile = 8;
  for (let y = box.minY; y <= box.maxY; y += tile) {
    for (let x = box.minX; x <= box.maxX; x += tile) {
      const endY = Math.min(HEIGHT, y + tile);
      const endX = Math.min(WIDTH, x + tile);
      let lumSum = 0;
      let count = 0;
      for (let py = y; py < endY; py += 2) {
        for (let px = x; px < endX; px += 2) {
          const offset = (py * WIDTH + px) * 3;
          lumSum += srgbLuminance(rgb[offset], rgb[offset + 1], rgb[offset + 2]);
          count += 1;
        }
      }
      if (count > 0) {
        lowest = Math.min(lowest, wcagContrast(inkLum, lumSum / count));
      }
    }
  }
  return Number.isFinite(lowest) ? lowest : 21;
}

async function protectSceneVideoCopyContrast(
  directory: string,
  index: number,
  normalizedPath: string,
  photoPath: string,
  overlayPath: string,
  targetFrames: number,
  targetSeconds: number,
  deadline: number,
): Promise<string> {
  if (!ffmpegBinary) return normalizedPath;
  try {
    const { data: overlayRgba, info } = await sharp(overlayPath, { limitInputPixels: WIDTH * HEIGHT })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    if (info.width !== WIDTH || info.height !== HEIGHT || info.channels !== 4) return normalizedPath;

    let minX = WIDTH;
    let maxX = -1;
    let minY = HEIGHT;
    let maxY = -1;
    let lumSum = 0;
    let glyphCount = 0;
    const upperScanMaxY = 690;
    for (let y = 0; y < upperScanMaxY; y += 2) {
      for (let x = 0; x < WIDTH; x += 2) {
        const offset = (y * WIDTH + x) * 4;
        if (overlayRgba[offset + 3] >= 160) {
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
          lumSum += srgbLuminance(overlayRgba[offset], overlayRgba[offset + 1], overlayRgba[offset + 2]);
          glyphCount += 1;
        }
      }
    }
    if (glyphCount < 8 || maxX <= minX || maxY <= minY) return normalizedPath;

    const inkLum = lumSum / glyphCount;
    const box = {
      minX: Math.max(0, minX - 4),
      maxX: Math.min(WIDTH - 1, maxX + 4),
      minY: Math.max(0, minY - 4),
      maxY: Math.min(HEIGHT - 1, maxY + 4),
    };

    const photoRgb = await sharp(photoPath, { limitInputPixels: WIDTH * HEIGHT * 4 })
      .resize(WIDTH, HEIGHT, { fit: 'cover', position: 'centre' })
      .removeAlpha()
      .raw()
      .toBuffer();
    const photoMinContrast = measureBoxPatchContrast(photoRgb, box, inkLum);

    const probeTimes = [0.35, 0.68, 0.92].map(fraction => Math.max(0.05, targetSeconds * fraction));
    let worstVideoContrast = Number.POSITIVE_INFINITY;
    for (const seconds of probeTimes) {
      const remaining = deadline - Date.now();
      if (remaining < 4_000) return normalizedPath;
      const frame = await execFileAsync(
        ffmpegBinary,
        [
          '-hide_banner', '-loglevel', 'error', '-ss', seconds.toFixed(2),
          '-i', normalizedPath, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1',
        ],
        { timeout: Math.min(5_000, remaining), maxBuffer: WIDTH * HEIGHT * 3 + 65536, windowsHide: true, encoding: 'buffer' },
      );
      if (Buffer.isBuffer(frame.stdout) && frame.stdout.length >= WIDTH * HEIGHT * 3) {
        worstVideoContrast = Math.min(worstVideoContrast, measureBoxPatchContrast(frame.stdout, box, inkLum));
      }
    }

    if (worstVideoContrast >= 3.6 || photoMinContrast < worstVideoContrast + 0.8) {
      return normalizedPath;
    }

    const solidBottom = Math.min(HEIGHT - 1, maxY + 16);
    const fadeBottom = Math.min(HEIGHT - 1, solidBottom + 96);
    const shieldRgba = Buffer.alloc(WIDTH * HEIGHT * 4);
    for (let y = 0; y < HEIGHT; y += 1) {
      let alpha = 0;
      if (y <= solidBottom) alpha = 255;
      else if (y < fadeBottom) {
        const t = (y - solidBottom) / (fadeBottom - solidBottom);
        alpha = Math.round(255 * 0.5 * (1 + Math.cos(Math.PI * t)));
      }
      if (alpha === 0) continue;
      for (let x = 0; x < WIDTH; x += 1) {
        const src = (y * WIDTH + x) * 3;
        const dst = (y * WIDTH + x) * 4;
        shieldRgba[dst] = photoRgb[src];
        shieldRgba[dst + 1] = photoRgb[src + 1];
        shieldRgba[dst + 2] = photoRgb[src + 2];
        shieldRgba[dst + 3] = alpha;
      }
    }

    const shieldPath = path.join(directory, `sky-shield-${index}.png`);
    const shieldedPath = path.join(directory, `shielded-scene-${index}.mp4`);
    await sharp(shieldRgba, { raw: { width: WIDTH, height: HEIGHT, channels: 4 } }).png().toFile(shieldPath);

    const remaining = deadline - Date.now();
    if (remaining < 2_000) return normalizedPath;
    await runBinary(
      ffmpegBinary,
      [
        '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
        '-i', normalizedPath, '-i', shieldPath,
        '-filter_complex', `[0:v][1:v]overlay=0:0:format=yuv420[v]`,
        '-map', '[v]', '-an', '-frames:v', String(targetFrames),
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-threads', '2', '-bf', '0',
        '-pix_fmt', 'yuv420p', '-r', String(FPS), shieldedPath,
      ],
      remaining,
    );
    return shieldedPath;
  } catch {
    return normalizedPath;
  }
}

async function normalizeSceneVideo(
  directory: string,
  index: number,
  videoBytes: Buffer,
  targetFrames: number,
  deadline: number,
  photoPath: string,
  overlayPath: string,
): Promise<string> {
  if (!ffmpegBinary || !ffprobeBinary) throw SAFE_RENDER_ERROR;
  const rawPath = path.join(directory, `raw-scene-video-${index}.mp4`);
  const normalizedPath = path.join(directory, `hero-scene-${index}.mp4`);
  await writeFile(rawPath, videoBytes);

  let sourceSeconds = 0;
  try {
    const probeOut = await runBinary(ffprobeBinary, [
      '-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height', '-of', 'json', rawPath,
    ], Math.min(8_000, Math.max(1_000, deadline - Date.now())));
    const parsed = JSON.parse(probeOut.stdout) as {
      format?: { duration?: string };
      streams?: Array<{ codec_type?: string; width?: number; height?: number }>;
    };
    const videoStream = parsed.streams?.find(s => s.codec_type === 'video' && Number(s.width) > 0 && Number(s.height) > 0);
    sourceSeconds = Number(parsed.format?.duration);
    if (!videoStream || !Number.isFinite(sourceSeconds) || sourceSeconds <= 0.2) throw INVALID_RENDER_INPUT;
  } catch (error) {
    if (error === INVALID_RENDER_INPUT) throw error;
    throw INVALID_RENDER_INPUT;
  }

  const deadlineRemaining = deadline - Date.now();
  if (deadlineRemaining < 1) throw SAFE_RENDER_ERROR;
  const targetSeconds = targetFrames / FPS;
  const stretch = sourceSeconds < targetSeconds ? Math.min(2.0, targetSeconds / sourceSeconds) : 1;
  const padSeconds = Math.max(0, targetSeconds - sourceSeconds * stretch + 0.25);
  const filter = [
    ...(stretch > 1.001 ? [`setpts=${stretch.toFixed(6)}*PTS`] : []),
    `fps=${FPS}`,
    `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=increase`,
    `crop=${WIDTH}:${HEIGHT}`,
    'setsar=1',
    'format=yuv420p',
    ...(padSeconds > 0 ? [`tpad=stop_mode=clone:stop_duration=${padSeconds.toFixed(3)}`] : []),
  ].join(',');

  await runBinary(ffmpegBinary, [
    '-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-i', rawPath,
    '-vf', filter, '-an', '-frames:v', String(targetFrames),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-threads', '2', '-bf', '0',
    '-pix_fmt', 'yuv420p', '-r', String(FPS), normalizedPath,
  ], deadlineRemaining);
  return protectSceneVideoCopyContrast(directory, index, normalizedPath, photoPath, overlayPath, targetFrames, targetSeconds, deadline);
}

async function renderMotionClips(
  directory: string,
  images: { photo: string; overlay: string; video?: Buffer }[],
  frameCounts: number[],
  deadline: number,
  fixedOverlay?: string,
  style?: AnimatedReelsStyle,
  objects?: ReelsObject[],
): Promise<string> {
  // Clip bodies and short transition overlaps are encoded separately. A single
  // FFmpeg concat filter would queue full-resolution frames from later scenes.
  const overlaps = frameCounts.slice(1).map((next, index) =>
    2 * Math.min(HALF_TRANSITION_FRAMES, Math.floor((frameCounts[index] - 1) / 2), Math.floor((next - 1) / 2)));
  const durations = frameCounts.map((nominal, index) =>
    nominal + ((overlaps[index - 1] ?? 0) + (overlaps[index] ?? 0)) / 2);
  const videoSources: Array<string | undefined> = await Promise.all(
    images.map((item, index) => item.video ? normalizeSceneVideo(directory, index, item.video, durations[index], deadline, item.photo, item.overlay) : Promise.resolve(undefined)),
  );
  const files: string[] = [];
  const clipOutput = fixedOverlay ? 'withTitleOrBlend' : 'visual';

  const sceneSource = (index: number, inputIdx: number, startFrame: number, count: number, outLabel: string) => {
    const videoFile = videoSources[index];
    if (videoFile) {
      return {
        input: videoFile,
        filter: `[${inputIdx}:v]trim=start_frame=${startFrame}:end_frame=${startFrame + count},setpts=PTS-STARTPTS,fps=${FPS},setsar=1,format=yuv420p[${outLabel}]`,
      };
    }
    return {
      input: images[index].photo,
      filter: photoMotion(index, inputIdx, startFrame, count, durations[index], outLabel, style),
    };
  };

  const encode = async (inputs: string[], filters: string[], frames: number) => {
    const name = `segment${files.length}.mp4`;
    if (fixedOverlay) filters.push(`[${clipOutput}][${inputs.length}:v]overlay=format=yuv420[visual]`);
    const args = [...inputs, ...(fixedOverlay ? [fixedOverlay] : [])].flatMap(input => ['-threads', '1', '-i', input]);
    const deadlineRemaining = deadline - Date.now();
    if (deadlineRemaining < 1) throw SAFE_RENDER_ERROR;
    await runBinary(ffmpegBinary, [
      '-hide_banner', '-loglevel', 'error', '-nostdin', '-y', '-filter_complex_threads', '1', ...args,
      '-filter_complex', filters.join(';'), '-map', '[visual]', '-frames:v', String(frames),
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-threads', '2', '-bf', '0',
      '-pix_fmt', 'yuv420p', '-r', String(FPS), path.join(directory, name),
    ], deadlineRemaining);
    files.push(`file '${name}'`);
  };

  for (const [index, image] of images.entries()) {
    const before = overlaps[index - 1] ?? 0;
    const after = overlaps[index] ?? 0;
    const body = durations[index] - before - after;
    const ramp = Math.min(HALF_TRANSITION_FRAMES, Math.floor((body - 1) / 2));
    const fadeIn = before && ramp ? `,fade=t=in:s=0:n=${ramp}:alpha=1` : '';
    const fadeOut = after && ramp ? `,fade=t=out:s=${body - ramp}:n=${ramp}:alpha=1` : '';
    const bodySource = sceneSource(index, 0, before, body, 'photo');
    const inputs = [bodySource.input, image.overlay];
    const animated = style && body >= 12;
    const filters = [
      bodySource.filter,
      `[1:v]format=yuva420p,loop=loop=${body - 1}:size=1:start=0,settb=1/${FPS},setpts=N${fadeIn}${fadeOut}[title]`,
      `[photo][title]overlay=format=yuv420[${animated ? 'product' : clipOutput}]`,
    ];
    if (animated) {
      await animateReelsScene({style, object: objects?.[index] ?? 'check', scene:index, directory, fixed:fixedOverlay,
        inputs, filters, output:clipOutput, body, video:!!image.video});
    }
    await encode(inputs, filters, body);
    if (after) {
      // App Hosting's bundled FFmpeg predates xfade. Animate the incoming
      // opacity over the outgoing visual, then composite fixed brand assets.
      const outSource = sceneSource(index, 0, before + body, after, 'outgoing');
      const nextSource = sceneSource(index + 1, 1, 0, after, 'next');
      await encode([outSource.input, nextSource.input], [
        outSource.filter,
        nextSource.filter,
        `[next]format=yuva420p,fade=t=in:s=0:n=${after - 1}:alpha=1[incoming]`,
        `[outgoing][incoming]overlay=format=yuv420:shortest=1[${clipOutput}]`,
      ], after);
    }
  }
  const listPath = path.join(directory, 'motion-clips.txt');
  await writeFile(listPath, `${files.join('\n')}\n`, 'utf8');
  return listPath;
}

async function runBinary(binary: string, args: string[], timeout: number) {
  return execFileAsync(binary, args, { timeout, maxBuffer: 4 * 1024 * 1024, windowsHide: true });
}

export async function renderReelsVideo(params: ReelsRenderParams): Promise<ReelsRenderResult> {
  const sourceDuration = validateParams(params);
  // Reserve AAC/container padding while retaining every spoken word up to the 60s output limit.
  const targetDuration = Math.min(REELS_SPEC.maxDurationSeconds - REELS_SPEC.encodingHeadroomSeconds, Math.max(REELS_SPEC.minDurationSeconds, sourceDuration));
  const weights = params.sceneWeights || Array(REELS_SPEC.sceneCount).fill(1);
  const weightTotal = weights.reduce((sum, weight) => sum + weight, 0);
  if (!Number.isFinite(weightTotal) || weightTotal <= 0) throw INVALID_RENDER_INPUT;
  if (!ffmpegBinary || !ffprobeBinary) throw SAFE_RENDER_ERROR;

  let workDir: string | undefined;
  let phase: 'normalize' | 'encode' | 'probe' | 'verify' = 'normalize';
  const startedAt = Date.now();
  const deadline = startedAt + 90_000;
  let outputDurationSeconds: number | undefined;
  try {
    workDir = await mkdtemp(path.join(tmpdir(), 'veloxa-reels-'));
    const normalizedImages: Buffer[] = [];
    for (let index = 0; index < params.images.length; index += 1) {
      const frame = params.images[index];
      const image = sharp(frame, { limitInputPixels: 60_000_000 });
      let normalized = frame;
      if (params.useReviewedFrames) {
        const { format, width, height, orientation } = await image.metadata();
        if (format !== 'jpeg' || width !== WIDTH || height !== HEIGHT || (orientation && orientation !== 1)) throw INVALID_RENDER_INPUT;
      } else {
        normalized = await image.rotate().resize(WIDTH, HEIGHT, { fit: 'cover', position: 'centre' })
          .jpeg({ quality: 88 }).toBuffer();
      }
      normalizedImages.push(normalized);
      if (!params.motionLayers) await writeFile(path.join(workDir, `scene${index}.jpg`), normalized);
    }
    const poster = normalizedImages[0];
    const voicePath = path.join(workDir, 'voice.pcm');
    await writeFile(voicePath, params.pcm);

    let scenesPath: string;
    let videoCodec: string[];
    if (params.motionLayers) {
      const layers: { photo: string; overlay: string; video?: Buffer }[] = [];
      for (const [index, layer] of params.motionLayers.entries()) {
        const photo = path.join(workDir, `photo${index}.jpg`);
        // Upscale once to reduce subpixel stepping in zoompan.
        await sharp(layer.photo, { limitInputPixels: 60_000_000 }).rotate()
          .resize(WIDTH * 2, HEIGHT * 2, { fit: 'cover', position: 'centre' })
          .jpeg({ quality: 95 }).toFile(photo);
        layers.push({
          photo,
          overlay: await writeOverlay(workDir, `title${index}.png`, layer.overlay),
          ...(layer.video ? { video: layer.video } : {}),
        });
      }
      const fixed = params.fixedOverlay ? await writeOverlay(workDir, 'fixed.png', params.fixedOverlay) : undefined;
      phase = 'encode';
      const frames = framesPerScene(weights, Math.ceil(targetDuration * FPS), weightTotal);
      scenesPath = await renderMotionClips(workDir, layers, frames, deadline, fixed, params.style, params.objects);
      videoCodec = ['-c:v', 'copy'];
    } else {
      const concatLines = weights.map((weight, index) =>
        `file 'scene${index}.jpg'\nduration ${(targetDuration * (weight / weightTotal)).toFixed(6)}`);
      concatLines.push(`file 'scene${REELS_SPEC.sceneCount - 1}.jpg'`);
      scenesPath = path.join(workDir, 'scenes.txt');
      await writeFile(scenesPath, `${concatLines.join('\n')}\n`, 'utf8');
      videoCodec = [
        '-vf', `scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=increase,crop=${WIDTH}:${HEIGHT},setsar=1,fps=${FPS},format=yuv420p`,
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-threads', '2', '-pix_fmt', 'yuv420p', '-r', String(FPS),
      ];
    }

    const audioFilters = [`aresample=48000${sourceDuration > targetDuration ? `,atempo=${(sourceDuration / targetDuration).toFixed(6)}` : ''}`, 'apad'];
    const music = resolveReelsMusic(params.style ?? 'classic', params.music);
    const scorePath = path.join(workDir, 'music.pcm');
    if (music !== 'none') {
      await writeFile(scorePath, reelsSoundtrack(music, targetDuration, weights, params.pcm));
    }
    const outputPath = path.join(workDir, 'render.mp4');
    phase = 'encode';
    const deadlineRemaining = deadline - Date.now();
    if (deadlineRemaining < 1) throw SAFE_RENDER_ERROR;
    await runBinary(ffmpegBinary, [
      '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
      '-f', 'concat', '-safe', '0', '-i', scenesPath,
      '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', voicePath,
      ...(music === 'none' ? ['-map', '0:v:0', '-map', '1:a:0', '-af', audioFilters.join(',')] : [
        '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', scorePath,
        '-filter_complex', `[1:a]${audioFilters.join(',')},aformat=channel_layouts=stereo[vo];[vo][2:a]amix=inputs=2:duration=shortest:dropout_transition=0,volume=1.88[mixed]`,
        '-map', '0:v:0', '-map', '[mixed]',
      ]), ...videoCodec, '-t', targetDuration.toFixed(3),
      '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart',
      outputPath,
    ], deadlineRemaining);

    phase = 'verify';
    const outputStat = await stat(outputPath);
    if (!outputStat.isFile() || outputStat.size === 0 || outputStat.size > MAX_VIDEO_BYTES) throw SAFE_RENDER_ERROR;
    phase = 'probe';
    const probeResult = await runBinary(ffprobeBinary, [
      '-v', 'error', '-show_entries', 'format=duration:stream=codec_type,codec_name,width,height,r_frame_rate',
      '-of', 'json', outputPath,
    ], 8_000);
    const probe = JSON.parse(probeResult.stdout) as {
      format?: { duration?: string };
      streams?: Array<{ codec_type?: string; codec_name?: string; width?: number; height?: number; r_frame_rate?: string }>;
    };
    phase = 'verify';
    const duration = Number(probe.format?.duration);
    if (Number.isFinite(duration)) outputDurationSeconds = duration;
    const video = probe.streams?.find((stream) => stream.codec_type === 'video');
    const audio = probe.streams?.find((stream) => stream.codec_type === 'audio');
    if (!Number.isFinite(duration) || duration < REELS_SPEC.minDurationSeconds || duration > REELS_SPEC.maxDurationSeconds || Math.abs(duration - targetDuration) > 0.15 ||
        video?.codec_name !== 'h264' || video.width !== WIDTH || video.height !== HEIGHT || video.r_frame_rate !== '25/1' ||
        audio?.codec_name !== 'aac') throw SAFE_RENDER_ERROR;

    return {
      mp4: await readFile(outputPath),
      poster,
      width: 720,
      height: 1280,
      durationSeconds: duration,
      mimeType: 'video/mp4',
    };
  } catch (error) {
    // Only enum diagnostics and numeric timing; never log media, stderr or file paths.
    const details = error && typeof error === 'object' ? error as { code?: unknown; signal?: unknown; killed?: unknown } : {};
    const processCode = ['ENOENT', 'EACCES', 'ETIMEDOUT', 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER'].includes(String(details.code)) ? String(details.code) : typeof details.code === 'number' ? 'EXIT_NONZERO' : undefined;
    const signal = ['SIGKILL', 'SIGTERM', 'SIGABRT', 'SIGSEGV'].includes(String(details.signal)) ? String(details.signal) : undefined;
    const reason = error === SAFE_RENDER_ERROR ? 'output_validation' : processCode === 'ENOENT' ? 'binary_missing' : details.killed === true ? 'deadline_or_signal' : 'operation_failed';
    console.warn(JSON.stringify({ event: 'reels_render_failed', phase, reason, sourceDurationSeconds: sourceDuration, targetDurationSeconds: targetDuration, elapsedMs: Date.now() - startedAt, outputDurationSeconds, processCode, signal }));
    if (error instanceof ApiError && error.code === 'invalid_reels_render_input') throw error;
    throw SAFE_RENDER_ERROR;
  } finally {
    if (workDir) await rm(workDir, { recursive: true, force: true }).catch(() => undefined);
  }
}
