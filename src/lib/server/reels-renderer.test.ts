import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import sharp from 'sharp';
import { renderReelsVideo } from './reels-renderer';
import { REELS_SPEC } from '../reels-spec';
import { animatedReelsStyles } from '../reels-style';

const require = createRequire(import.meta.url);
const ffmpegBinary = (require('@ffmpeg-installer/ffmpeg') as { path: string }).path;

test('setiap pembuka Reels memiliki poster dan 50 frame potret tanpa audio', async () => {
  const probe = (require('ffprobe-static') as { path: string }).path;
  for (const style of animatedReelsStyles) {
    const asset = path.join(process.cwd(), 'public', 'reels', style);
    const poster = await sharp(asset + '.jpg').metadata();
    assert.equal(poster.width! * 16, poster.height! * 9);
    const { streams } = JSON.parse(execFileSync(probe, [
      '-v', 'error', '-show_streams', '-of', 'json', asset + '.mp4',
    ], { encoding: 'utf8' }));
    assert.equal(streams.length, 1);
    const { codec_name, width, height, nb_frames, avg_frame_rate } = streams[0];
    assert.deepEqual([codec_name, width, height, nb_frames, avg_frame_rate], ['h264', 720, 1280, '50', '25/1']);
  }
});

test('menolak jumlah gambar, audio, sampel, dan bobot adegan yang tidak valid', async () => {
  const pcm = Buffer.alloc(24000 * 2 * 20);
  const images = [Buffer.from('a'), Buffer.from('b'), Buffer.from('c'), Buffer.from('d')];
  await assert.rejects(renderReelsVideo({ images: images.slice(0, 3), pcm, sampleRate: 24000 }), { code: 'invalid_reels_render_input' });
  await assert.rejects(renderReelsVideo({ images, pcm: Buffer.alloc(0), sampleRate: 24000 }), { code: 'invalid_reels_render_input' });
  await assert.rejects(renderReelsVideo({ images, pcm, sampleRate: 48000 as 24000 }), { code: 'invalid_reels_render_input' });
  await assert.rejects(renderReelsVideo({ images, pcm, sampleRate: 24000, sceneWeights: [1, 0, 1, 1] }), { code: 'invalid_reels_render_input' });
  await assert.rejects(renderReelsVideo({ images, pcm, sampleRate: 24000, motionLayers: [] }), { code: 'invalid_reels_render_input' });
  await assert.rejects(renderReelsVideo({ images, pcm, sampleRate: 24000, fixedOverlay: images[0] }), { code: 'invalid_reels_render_input' });
  await assert.rejects(renderReelsVideo({ images, pcm: Buffer.alloc(24000 * 2 * 9), sampleRate: 24000 }), { code: 'reels_render_unavailable' });
  await assert.rejects(renderReelsVideo({ images, pcm: Buffer.alloc(REELS_SPEC.maxSourceAudioSeconds * 48_000 + 2), sampleRate: 24000 }), { code: 'reels_render_unavailable' });
});

test('render diagnostics contain only safe phase/timing fields, never image bytes or raw errors', async () => {
  const messages: string[] = [];
  const originalWarn = console.warn;
  console.warn = (value: unknown) => { messages.push(String(value)); };
  try {
    await assert.rejects(renderReelsVideo({ images: Array.from({ length: 4 }, () => Buffer.from('PRIVATE_MEDIA_SENTINEL')), pcm: Buffer.alloc(24000 * 2 * 20), sampleRate: 24000 }), { code: 'reels_render_unavailable' });
  } finally { console.warn = originalWarn; }
  assert.equal(messages.length, 1);
  assert.equal(messages[0].includes('PRIVATE_MEDIA_SENTINEL'), false);
  const event = JSON.parse(messages[0]);
  assert.equal(event.event, 'reels_render_failed');
  assert.equal(event.phase, 'normalize');
  assert.equal(event.reason, 'operation_failed');
  assert.equal(typeof event.elapsedMs, 'number');
  assert.deepEqual(Object.keys(event).sort(), ['elapsedMs', 'event', 'phase', 'reason', 'sourceDurationSeconds', 'targetDurationSeconds']);
});

test('merender MP4 H.264/AAC potret dari empat gambar dan audio PCM nyata secara offline', { timeout: 120_000 }, async () => {
  const colors = [
    { r: 230, g: 35, b: 35 },
    { r: 35, g: 190, b: 55 },
    { r: 35, g: 70, b: 225 },
    { r: 235, g: 205, b: 35 },
  ];
  const images = await Promise.all(colors.map((background) => sharp({
    create: { width: 720, height: 1280, channels: 3, background },
  }).jpeg().toBuffer()));
  const pcm = Buffer.alloc(24_000 * 2 * 25);
  for (let index = 0; index < pcm.length / 2; index += 1) {
    const sample = Math.round(Math.sin(2 * Math.PI * 440 * index / 24_000) * 6000);
    pcm.writeInt16LE(sample, index * 2);
  }

  const result = await renderReelsVideo({ images, pcm, sampleRate: 24000 });
  assert.ok(result.mp4.length > 0);
  assert.equal(result.mp4.subarray(4, 8).toString(), 'ftyp');
  assert.equal(result.width, 720);
  assert.equal(result.height, 1280);
  assert.ok(result.durationSeconds >= REELS_SPEC.minDurationSeconds && result.durationSeconds <= REELS_SPEC.maxDurationSeconds);
  assert.ok(Math.abs(result.durationSeconds - 25) < 0.15, 'normal 25s narration keeps its original timing');
  assert.equal(result.mimeType, 'video/mp4');
  const poster = await sharp(result.poster).metadata();
  assert.equal(poster.format, 'jpeg');
  assert.equal(poster.width, 720);
  assert.equal(poster.height, 1280);

  const sampleDir = await mkdtemp(path.join(tmpdir(), 'veloxa-reels-test-'));
  try {
    const videoPath = path.join(sampleDir, 'render.mp4');
    await writeFile(videoPath, result.mp4);
    const sampleFrame = (seconds: number) => execFileSync(ffmpegBinary, [
      '-hide_banner', '-loglevel', 'error', '-ss', String(seconds), '-i', videoPath,
      '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1',
    ], { maxBuffer: 4 * 1024 * 1024 });
    const first = sampleFrame(0.1);
    const last = sampleFrame(Math.max(0.1, result.durationSeconds - 0.2));
    const centerOffset = (640 * 720 + 360) * 3;
    const firstPixel = [...first.subarray(centerOffset, centerOffset + 3)];
    const lastPixel = [...last.subarray(centerOffset, centerOffset + 3)];
    assert.ok(firstPixel[0] > firstPixel[1] * 2 && firstPixel[0] > firstPixel[2] * 2, `Warna frame pertama tidak sesuai: ${firstPixel}`);
    assert.ok(lastPixel[0] > lastPixel[2] * 2 && lastPixel[1] > lastPixel[2] * 2, `Warna frame terakhir tidak sesuai: ${lastPixel}`);
  } finally {
    await rm(sampleDir, { recursive: true, force: true });
  }
});

test('motion changes photo framing and blends all three cuts while artwork stays at fixed coordinates', { timeout: 120_000 }, async () => {
  const width = 720;
  const height = 1280;
  const canvas = (background: string) => sharp({ create: { width, height, channels: 4, background } });
  const marker = await sharp({ create: { width: 36, height: 100, channels: 3, background: '#ffffff' } }).png().toBuffer();
  const photos = await Promise.all(['#de302f', '#35c634', '#3232dc', '#dcca32'].map(background =>
    canvas(background).composite([{ input: marker, left: 176, top: 620 }]).jpeg().toBuffer()));
  const title = await canvas('#00000000').composite([{ input: marker, left: 70, top: 160 }]).png().toBuffer();
  const fixedOverlay = await canvas('#00000000').composite([{ input: marker, left: 70, top: 40 }]).png().toBuffer();
  const pcm = Buffer.alloc(24_000 * 2 * 20);
  const result = await renderReelsVideo({
    images: photos, pcm, sampleRate: 24000, sceneWeights: [4, 5, 6, 5], useReviewedFrames: true,
    motionLayers: photos.map(photo => ({ photo, overlay: title })), fixedOverlay,
  });
  assert.deepEqual(result.poster, photos[0]);
  assert.ok(Math.abs(result.durationSeconds - 20) < 0.15);

  const sampleDir = await mkdtemp(path.join(tmpdir(), 'veloxa-reels-motion-test-'));
  try {
    const videoPath = path.join(sampleDir, 'motion.mp4');
    await writeFile(videoPath, result.mp4);
    const sampleFrame = (seconds: number) => execFileSync(ffmpegBinary, [
      '-hide_banner', '-loglevel', 'error', '-ss', String(seconds), '-i', videoPath,
      '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1',
    ], { maxBuffer: 4 * 1024 * 1024 });
    const rgb = (frame: Buffer, x: number, y: number) => {
      const offset = (y * width + x) * 3;
      return [...frame.subarray(offset, offset + 3)];
    };
    const white = (frame: Buffer, x: number, y: number) => rgb(frame, x, y).every(value => value > 235);
    const first = sampleFrame(0.2);
    const pushed = sampleFrame(3.6);
    assert.equal(white(first, 179, 660), true, 'photo marker starts near its source position');
    assert.equal(white(pushed, 175, 660), true, 'photo marker moves under the zoom');
    assert.equal(white(first, 174, 660), false);
    assert.equal(white(first, 82, 180), true, `title remains at its source position, RGB ${rgb(first, 82, 180)}`);
    assert.equal(white(pushed, 82, 180), true, `title does not zoom with photo, RGB ${rgb(pushed, 82, 180)}`);
    for (const cut of [4, 9, 15]) {
      const before = rgb(sampleFrame(cut - 0.32), 500, 400);
      const middle = sampleFrame(cut);
      const after = rgb(sampleFrame(cut + 0.32), 500, 400);
      assert.ok(rgb(middle, 500, 400).some((value, channel) =>
        value > Math.min(before[channel], after[channel]) + 20 && value < Math.max(before[channel], after[channel]) - 20),
      `cut at ${cut}s must contain a blend of both photos`);
      assert.equal(white(middle, 83, 64), true, `fixed asset stays visible through the ${cut}s blend`);
      assert.equal(white(middle, 83, 180), false, `titles leave room for the ${cut}s blend`);
    }
  } finally {
    await rm(sampleDir, { recursive: true, force: true });
  }
});


test('30/31s timing is preserved and 60/61s narration reserves AAC padding without cutting the ending', { timeout: 300_000 }, async () => {
  const images = await Promise.all(['#e63232', '#32c832', '#3232dc', '#dcca32'].map(background => sharp({ create: { width: 720, height: 1280, channels: 3, background } }).jpeg().toBuffer()));
  const sampleDir = await mkdtemp(path.join(tmpdir(), 'veloxa-reels-padding-test-'));
  try {
    for (const seconds of [30, 31, 60, 61]) {
      const pcm = Buffer.alloc(24_000 * 2 * seconds);
      // An audible marker only in the final 80ms detects trimming instead of time compression.
      for (let sample = 24_000 * seconds - 1920; sample < pcm.length / 2; sample += 1) pcm.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 440 * sample / 24_000) * 6000), sample * 2);
      const result = await renderReelsVideo({ images, pcm, sampleRate: 24000, sceneWeights: [10, 12, 15, 13], useReviewedFrames: true });
      assert.deepEqual(result.poster, images[0]);
      const target = Math.min(seconds, REELS_SPEC.maxDurationSeconds - REELS_SPEC.encodingHeadroomSeconds);
      assert.ok(result.durationSeconds >= REELS_SPEC.minDurationSeconds && result.durationSeconds <= REELS_SPEC.maxDurationSeconds, `actual duration ${result.durationSeconds} must stay within the publication bounds`);
      assert.ok(Math.abs(result.durationSeconds - target) < 0.15, `source ${seconds}s should render near ${target}s`);
      assert.equal(result.mp4.subarray(4, 8).toString(), 'ftyp');
      const videoPath = path.join(sampleDir, `source-${seconds}.mp4`);
      await writeFile(videoPath, result.mp4);
      const ending = execFileSync(ffmpegBinary, ['-hide_banner', '-loglevel', 'error', '-ss', String(result.durationSeconds - 0.2), '-i', videoPath, '-vn', '-ac', '1', '-ar', '24000', '-f', 's16le', 'pipe:1'], { maxBuffer: 128 * 1024 });
      let energy = 0;
      for (let sample = 0; sample < ending.length / 2; sample += 1) energy += ending.readInt16LE(sample * 2) ** 2;
      assert.ok(Math.sqrt(energy / (ending.length / 2)) > 200, `source ${seconds}s must retain its final audio marker`);
    }
  } finally { await rm(sampleDir, { recursive: true, force: true }); }
});

test('hybrid Hero Motion composites AI scene-0 MP4 under fixed title overlay and blends into zoompan scenes 1–3', { timeout: 120_000 }, async () => {
  const width = 720;
  const height = 1280;
  const sampleDir = await mkdtemp(path.join(tmpdir(), 'veloxa-reels-hero-video-test-'));
  try {
    const heroRawPath = path.join(sampleDir, 'raw-hero.mp4');
    // Synthesize a 4s vertical H.264 clip that transitions cleanly across its middle so motion is measurable.
    execFileSync(ffmpegBinary, [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'lavfi', '-i', `color=c=#d62828:s=${width}x${height}:r=25:d=1.8`,
      '-f', 'lavfi', '-i', `color=c=#1d3557:s=${width}x${height}:r=25:d=2.2`,
      '-filter_complex', '[0:v][1:v]concat=n=2:v=1:a=0,format=yuv420p[v]',
      '-map', '[v]', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', heroRawPath,
    ]);
    const { readFile } = await import('node:fs/promises');
    const heroClip = await readFile(heroRawPath);
    const photos = await Promise.all(['#de302f', '#35c634', '#3232dc', '#dcca32'].map(background =>
      sharp({ create: { width, height, channels: 4, background } }).jpeg().toBuffer()));
    const marker = await sharp({ create: { width: 36, height: 100, channels: 3, background: '#ffffff' } }).png().toBuffer();
    const title = await sharp({ create: { width, height, channels: 4, background: '#00000000' } })
      .composite([{ input: marker, left: 70, top: 160 }]).png().toBuffer();
    const fixedOverlay = await sharp({ create: { width, height, channels: 4, background: '#00000000' } })
      .composite([{ input: marker, left: 70, top: 40 }]).png().toBuffer();
    const pcm = Buffer.alloc(24_000 * 2 * 20);

    const result = await renderReelsVideo({
      images: photos, pcm, sampleRate: 24000, sceneWeights: [4, 5, 6, 5], useReviewedFrames: true,
      motionLayers: photos.map((photo, index) => ({ photo, overlay: title, ...(index === 0 ? { video: heroClip } : {}) })),
      fixedOverlay,
    });
    assert.ok(Math.abs(result.durationSeconds - 20) < 0.15);
    const renderedPath = path.join(sampleDir, 'hybrid-out.mp4');
    await writeFile(renderedPath, result.mp4);
    const sampleFrame = (seconds: number) => execFileSync(ffmpegBinary, [
      '-hide_banner', '-loglevel', 'error', '-ss', String(seconds), '-i', renderedPath,
      '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1',
    ], { maxBuffer: 4 * 1024 * 1024 });
    const rgb = (frame: Buffer, x: number, y: number) => {
      const offset = (y * width + x) * 3;
      return [...frame.subarray(offset, offset + 3)];
    };
    const early = sampleFrame(0.3);
    const lateScene0 = sampleFrame(2.8);
    const scene1 = sampleFrame(5.0);
    // Scene 0 moves from red (#d62828) to navy (#1d3557), then Scene 1 shows green (#35c634).
    const earlyBg = rgb(early, 400, 700);
    const lateBg = rgb(lateScene0, 400, 700);
    const scene1Bg = rgb(scene1, 400, 700);
    assert.ok(earlyBg[0] > earlyBg[2] * 2, `Early scene 0 should come from first part of hero clip, got ${earlyBg}`);
    assert.ok(lateBg[2] > lateBg[0] * 2, `Late scene 0 should come from second part of hero clip, got ${lateBg}`);
    assert.ok(scene1Bg[1] > scene1Bg[0] * 2, `Scene 1 should transition to green zoompan scene, got ${scene1Bg}`);
    // Title and fixed brand overlay stay sharp white over the moving video clip.
    assert.ok(rgb(early, 82, 180).every(v => v > 235));
    assert.ok(rgb(lateScene0, 82, 64).every(v => v > 235));
  } finally {
    await rm(sampleDir, { recursive: true, force: true });
  }
});

test('contrast shield protects upper copy contrast when moving video background darkens behind dark text', { timeout: 120_000 }, async () => {
  const width = 720;
  const height = 1280;
  const sampleDir = await mkdtemp(path.join(tmpdir(), 'veloxa-reels-contrast-shield-'));
  try {
    const heroRawPath = path.join(sampleDir, 'intruding-hero.mp4');
    // Video starts light sky (#e8f0fa) then turns completely dark maroon (#4a101b) after 1.5s.
    execFileSync(ffmpegBinary, [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'lavfi', '-i', `color=c=#e8f0fa:s=${width}x${height}:r=25:d=1.5`,
      '-f', 'lavfi', '-i', `color=c=#4a101b:s=${width}x${height}:r=25:d=2.5`,
      '-filter_complex', '[0:v][1:v]concat=n=2:v=1:a=0,format=yuv420p[v]',
      '-map', '[v]', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', heroRawPath,
    ]);
    const { readFile } = await import('node:fs/promises');
    const heroClip = await readFile(heroRawPath);
    const photos = await Promise.all(['#e8f0fa', '#35c634', '#3232dc', '#dcca32'].map(background =>
      sharp({ create: { width, height, channels: 4, background } }).jpeg().toBuffer()));
    // Dark ink block at top-left y=180..260 (luminance low -> needs light sky from photo[0]).
    const darkBlock = await sharp({ create: { width: 120, height: 80, channels: 3, background: '#163a59' } }).png().toBuffer();
    const darkTitle = await sharp({ create: { width, height, channels: 4, background: '#00000000' } })
      .composite([{ input: darkBlock, left: 70, top: 180 }]).png().toBuffer();
    const emptyFixed = await sharp({ create: { width, height, channels: 4, background: '#00000000' } }).png().toBuffer();
    const pcm = Buffer.alloc(24_000 * 2 * 20);

    const result = await renderReelsVideo({
      images: photos, pcm, sampleRate: 24000, sceneWeights: [4, 5, 6, 5], useReviewedFrames: true,
      motionLayers: photos.map((photo, index) => ({ photo, overlay: darkTitle, ...(index === 0 ? { video: heroClip } : {}) })),
      fixedOverlay: emptyFixed,
    });
    const outPath = path.join(sampleDir, 'shielded-out.mp4');
    await writeFile(outPath, result.mp4);
    const lateFrame = execFileSync(ffmpegBinary, [
      '-hide_banner', '-loglevel', 'error', '-ss', '3.0', '-i', outPath,
      '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1',
    ], { maxBuffer: 4 * 1024 * 1024 });
    const rgb = (x: number, y: number) => {
      const offset = (y * width + x) * 3;
      return [...lateFrame.subarray(offset, offset + 3)];
    };
    // Adjacent to dark ink (x=230, y=210) stays light sky (#e8f0fa), while lower scene (x=400, y=900) keeps dark maroon video motion (#4a101b).
    const upperBg = rgb(230, 210);
    const lowerVideo = rgb(400, 900);
    assert.ok(upperBg.every(v => v > 190), `Expected light shielded sky near upper copy, got ${upperBg}`);
    assert.ok(lowerVideo[0] < 120 && lowerVideo[1] < 50 && lowerVideo[2] < 60, `Expected moving maroon video preserved in lower scene, got ${lowerVideo}`);
  } finally {
    await rm(sampleDir, { recursive: true, force: true });
  }
});
