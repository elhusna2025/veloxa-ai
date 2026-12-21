import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { Readable } from 'node:stream';
import { createWriteStream } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import ffprobe from 'ffprobe-static';
import { longFormBlockFrames, YOUTUBE_CLOSING_FRAMES, sceneSubtitles, composeYouTubeFrame, masterYouTubeNarration, normalizeYouTubeSceneAudio, remuxYouTubeVideo, renderYouTubeScene, sceneFrameCounts } from './youtube-production-renderer';
import { blankBusinessProfile } from '../business-context';
import { youtubeProductionSettings, type YouTubeScene } from '../youtube-production';
import { productionRange } from './youtube-production-preview';

test('timing follows actual dialogue weights and sums to target frames', () => {
  assert.deepEqual(sceneFrameCounts([10, 20, 15, 15], 60), [250, 500, 375, 375]);
  assert.equal(sceneFrameCounts([11.1, 15.4, 18.2, 12.3], 59.8).reduce((sum, frames) => sum + frames, 0), 1495);
  assert.throws(() => sceneFrameCounts([0, 1, 2, 3], 60));
  const seven = sceneFrameCounts([4, 6, 7, 8, 9, 10, 12], 59.8);
  assert.equal(seven.length, 7); assert.equal(seven.reduce((a, b) => a + b, 0), 1495);
  assert.ok(seven[0] < seven[6]);
});
test('long documentary timelines include title and closing in the requested duration', () => {
  for (const minutes of [1, 7, 15, 20]) {
    for (const closing of [0, YOUTUBE_CLOSING_FRAMES]) {
      const opening = 150;
      const blocks = Array.from({ length: minutes }, (_, i) => longFormBlockFrames(minutes, i, opening, closing));
      assert.equal(opening + blocks.reduce((a, b) => a + b, 0) + closing, minutes * 60 * 25);
      assert.ok(Math.max(...blocks) - Math.min(...blocks) <= 1);
    }
  }
});
test('private preview ranges handle seek, suffix, malformed and out of bounds requests', () => {
  assert.deepEqual(productionRange('bytes=5-9', 20), { start: 5, end: 9, partial: true });
  assert.deepEqual(productionRange('bytes=-5', 20), { start: 15, end: 19, partial: true });
  assert.deepEqual(productionRange('bytes=5-', 20), { start: 5, end: 19, partial: true });
  for (const range of ['bytes=20-', 'bytes=5-4', 'bytes=-0', 'bytes=0-1,4-5', 'bytes=-']) assert.equal(productionRange(range, 20), null);
});
const scene: YouTubeScene = { title: 'Mulai dari catatan usaha', supporting: 'Pahami manfaatnya melalui satu contoh sederhana.', narration: 'Kalimat contoh narasi untuk pengujian media.', lines: [{ speakerId: 'narrator', text: 'Kalimat contoh narasi untuk pengujian media.' }], characterIds: [], visual: 'Foto ruang usaha yang terang.' };
test('both video canvases keep measured text on natural photo space and reject unreadable regions', async () => {
  const brand = blankBusinessProfile('ws', 'primary', 'Dafini Code');
  for (const kind of ['short', 'video'] as const) {
    const settings = youtubeProductionSettings.parse({ kind, minutes: 1, topic: 'Pahami manfaat catatan usaha', voice: 'marin' });
    const width = kind === 'short' ? 720 : 1280, height = kind === 'short' ? 1280 : 720;
    const photo = await sharp({ create: { width, height, channels: 3, background: '#efefed' } }).jpeg().toBuffer();
    const frame = await composeYouTubeFrame(photo, scene, settings, brand);
    const metadata = await sharp(frame.overlay).metadata(); assert.equal(metadata.width, width); assert.equal(metadata.height, height); assert.equal(metadata.hasAlpha, true);
    const strip = Buffer.from(`<svg width="${width}" height="${height}"><rect width="100%" height="100%" fill="black"/><rect width="${width / 3}" height="100%" fill="white"/></svg>`);
    await assert.rejects(composeYouTubeFrame(strip, scene, settings, brand), /ruang teks/);
  }
});

test('a landscape horizon can separate the title and supporting copy during a pan', async () => {
  const settings = youtubeProductionSettings.parse({ kind: 'video', minutes: 5, topic: 'Sejarah Kota Bandar Lampung', voice: 'marin' });
  const photo = Buffer.from('<svg width="1280" height="720"><rect width="1280" height="720" fill="#aac9ed"/><rect y="240" width="1280" height="120" fill="#172137"/></svg>');
  const frame = await composeYouTubeFrame(photo, { ...scene, title: 'Dua Kota Berbeda', supporting: 'Namun nama itu menyimpan kisah dua kota yang pernah berdiri terpisah.' }, settings, blankBusinessProfile('ws', 'primary', 'Cendekia AI'), 1);
  assert.equal((await sharp(frame.image).metadata()).width, 1280);
});

test('business name is not stamped onto a YouTube or Shorts scene', async () => {
  const brand = blankBusinessProfile('ws', 'primary', 'Cendekia AI');
  for (const kind of ['short', 'video'] as const) {
    const settings = youtubeProductionSettings.parse({ kind, minutes: 1, topic: 'Sejarah Kota Bandar Lampung', voice: 'marin' });
    const photo = await sharp({ create: { width: 1280, height: 720, channels: 3, background: '#18202e' } }).jpeg().toBuffer();
    const first = await composeYouTubeFrame(photo, scene, settings, brand);
    const renamed = await composeYouTubeFrame(photo, scene, settings, { ...brand, businessName: 'Nama lain' });
    assert.deepEqual(first.overlay, renamed.overlay);
  }
});

test('a dark object outside the actual moving lettering no longer rejects a readable photograph', async () => {
  const settings = youtubeProductionSettings.parse({ kind: 'short', minutes: 1, topic: 'Pahami manfaat catatan usaha', voice: 'marin' });
  const photo = await sharp({ create: { width: 720, height: 1280, channels: 3, background: '#efefed' } })
    .composite([{ input: Buffer.from('<svg width="720" height="90"><rect width="720" height="90" fill="black"/></svg>'), left: 0, top: 680 }]).jpeg().toBuffer();
  const frame = await composeYouTubeFrame(photo, scene, settings, blankBusinessProfile('ws', 'primary', 'Dafini Code'));
  assert.ok(frame.image.length > 1000);
});
test('real segmented rendering produces a continuous H264/AAC MP4 with both scenes', { timeout: 120_000 }, async () => {
  const directory = await mkdtemp(path.join(tmpdir(), 'youtube-production-test-'));
  try {
    const overlay = await sharp({ create: { width: 1280, height: 720, channels: 4, background: '#00000000' } }).png().toBuffer();
    const photos = await Promise.all(['#ff3333', '#3333ff'].map(background => sharp({ create: { width: 1280, height: 720, channels: 3, background } }).jpeg().toBuffer()));
    const pcm = Buffer.alloc(48000 * 2);
    for (let sample = 0; sample < pcm.length / 2; sample++) pcm.writeInt16LE(Math.round(600 * Math.sin(2 * Math.PI * 330 * sample / 24000)), sample * 2);
    const mastered = await masterYouTubeNarration(Buffer.concat([pcm, pcm]));
    const first = await renderYouTubeScene({ photo: photos[0], overlay, pcm: mastered.subarray(0, pcm.length), frames: 50, startFrame: 0, index: 0, kind: 'video' });
    const second = await renderYouTubeScene({ photo: photos[1], overlay, pcm: mastered.subarray(pcm.length), frames: 50, startFrame: 50, index: 1, kind: 'video', previousFrame: first.last });
    const filename = path.join(directory, 'result.mp4');
    await remuxYouTubeVideo(Readable.from([first.ts, second.ts]), Readable.from([first.audio, second.audio]), createWriteStream(filename), 100);
    assert.ok((await readFile(filename)).length > 1000);
    const result = JSON.parse(execFileSync(ffprobe.path, ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', filename], { encoding: 'utf8' }));
    assert.equal(result.streams.find((stream: { codec_type: string }) => stream.codec_type === 'video').codec_name, 'h264');
    assert.equal(result.streams.find((stream: { codec_type: string }) => stream.codec_type === 'audio').codec_name, 'aac');
    assert.ok(Math.abs(Number(result.format.duration) - 4) < .2, `Duration ${result.format.duration}`);
    assert.equal(Number(result.streams.find((stream: { codec_type: string }) => stream.codec_type === 'video').nb_read_frames), 100);
    const binary = (await import('@ffmpeg-installer/ffmpeg')).default.path;
    const meter = spawnSync(binary, ['-hide_banner', '-nostats', '-i', filename, '-vn', '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { encoding: 'utf8' });
    assert.equal(meter.status, 0);
    const report = JSON.parse(meter.stderr.slice(meter.stderr.lastIndexOf('{')));
    assert.ok(Math.abs(Number(report.input_i) + 15) < 1, `Stereo loudness ${report.input_i} LUFS`);
    assert.ok(Number(report.input_tp) < -1, `AAC peak ${report.input_tp} dBTP`);
    const colors = execFileSync(binary, ['-v', 'error', '-i', filename, '-map', '0:v:0', '-vf', 'scale=1:1,format=rgb24', '-f', 'rawvideo', 'pipe:1']);
    const [red, blue] = [0, 2].map(channel => Array.from({ length: 13 }, (_, i) => colors[(50 + i) * 3 + channel]));
    assert.ok(red[0] > 220 && blue[0] < 80);
    assert.ok(red[9] > 75 && blue[9] > 150, 'outgoing image remains visible through the dissolve');
    assert.ok(blue[12] > 220 && red[12] < 80);
    assert.ok(red.every((value, i) => i === 0 || value <= red[i - 1] + 2));
    const decoded = execFileSync(binary, ['-v', 'error', '-i', filename, '-map', '0:a:0', '-f', 's16le', '-ar', '24000', '-ac', '1', 'pipe:1'], { maxBuffer: 1024 * 1024 });
    // The former all-silence fixture missed ~700ms of chopped speech at EVERY join.
    // A continuous voiced signal must survive both the boundary and the final word.
    for (let offset = 2400; offset < 24000 * 3.9; offset += 240) {
      let energy = 0;
      for (let sample = offset; sample < offset + 240; sample++) energy += decoded.readInt16LE(sample * 2) ** 2;
      assert.ok(Math.sqrt(energy / 240) > 1500, `Audio gap at ${offset / 24000}s`);
    }
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('chapter mastering accommodates a loud transient in quiet narration and preserves silence', async () => {
  const pcm = Buffer.alloc(4 * 48000);
  assert.deepEqual(await masterYouTubeNarration(pcm), pcm);
  for (let i = 0; i < pcm.length / 2; i++) pcm.writeInt16LE(Math.round(600 * Math.sin(i / 12)), i * 2);
  pcm.writeInt16LE(30000, 96000);
  const output = await masterYouTubeNarration(pcm);
  assert.equal(output.length, pcm.length);
  let peak = 0, energy = 0;
  for (let i = 0; i < output.length; i += 2) {
    const value = output.readInt16LE(i);
    peak = Math.max(peak, Math.abs(value));
    energy += value ** 2;
  }
  assert.ok(peak < 30000, 'transient exceeds headroom');
  assert.ok(Math.sqrt(energy / (output.length / 2)) > 1500, 'dialogue remains too quiet');
});

test('lossless scene audio has exactly the samples used by the picture timeline', async () => {
  const pcm = Buffer.alloc(48000 * 3);
  pcm.writeInt16LE(12000, pcm.length - 4);
  const audio = await normalizeYouTubeSceneAudio(pcm, 75);
  assert.equal(audio.length, 75 * 960 * 2);
  assert.deepEqual(audio, pcm);
});

test('new landscape and portrait story layouts render narration captions over the full image', async () => {
  const brand = blankBusinessProfile('ws', 'primary', 'Atelier');
  for (const kind of ['video', 'short'] as const) {
    const settings = youtubeProductionSettings.parse({ kind, minutes: 1, topic: 'Suasana di bengkel', voice: 'ash' });
    const photo = await sharp({ create: { width: 1280, height: 720, channels: 3, background: '#456789' } }).jpeg().toBuffer();
    const frame = await composeYouTubeFrame(photo, scene, settings, brand, 0, true);
    const clip = await renderYouTubeScene({ photo: frame.photo, overlay: frame.overlay, frames: 25, startFrame: 1000, pcm: Buffer.alloc(48000), index: 1, kind, caption: scene.narration });
    assert.ok(clip.ts.length > 1000);
    assert.equal(clip.audio.length, 48000);
    assert.equal((await sharp(clip.last).metadata()).width, kind === 'short' ? 720 : 1280);
  }
  const subs = sceneSubtitles('Satu gambar, lalu satu kalimat yang mengikuti suara.', 150, 1280, 720);
  assert.match(subs, /Dialogue: 0,0:00:00.00,/);
  assert.match(subs, /,0:00:06.00,Speech/);
});

test('long videos keep every narration sample at recorded speed and align the next shot to a frame', async () => {
  const samples = 48017;
  const pcm = Buffer.alloc(samples * 2, 0x25);
  const [frames] = sceneFrameCounts([samples / 24000]);
  assert.equal(frames, 51);
  const normalized = await normalizeYouTubeSceneAudio(pcm, frames);
  assert.deepEqual(normalized.subarray(0, pcm.length), pcm);
  assert.equal(normalized.length, 51 * 960 * 2);
  assert.ok(normalized.subarray(pcm.length).every(byte => byte === 0));
});

test('3D clips follow the narration frame count through both title fade and captioned dissolve', { timeout:120000 }, async () => {
  const binary = (await import('@ffmpeg-installer/ffmpeg')).default.path;
  const animation = execFileSync(binary, ['-v','error','-f','lavfi','-i','testsrc2=size=1280x720:rate=15:duration=1','-c:v','libx264','-threads','2','-f','mpegts','pipe:1']);
  const input = { animation, sourceFrames:15, kind:'video' as const, index:0, startFrame:0, frames:32, pcm:Buffer.alloc(32*1920) };
  const first = await renderYouTubeScene({ ...input, followsOpening:true });
  const second = await renderYouTubeScene({ ...input, previousFrame:first.last, caption:'Test the timing.', startFrame:32, index:1, frames:21, pcm:Buffer.alloc(21*1920) });
  for (const [part, frames] of [[first,32],[second,21]] as const) {
    const count = execFileSync(ffprobe.path,['-v','error','-count_frames','-select_streams','v:0','-show_entries','stream=nb_read_frames','-of','json','pipe:0'],{ input:part.ts });
    assert.equal(Number(JSON.parse(count.toString()).streams[0].nb_read_frames),frames);
    assert.equal(part.audio.length,frames*1920);
    assert.equal((await sharp(part.last).metadata()).width,1280);
  }
});

test('vertical episode keeps motion, part badge and captions, with no teaser on the last part', async () => {
  const binary = (await import('@ffmpeg-installer/ffmpeg')).default.path;
  const animation = execFileSync(binary, ['-v','error','-f','lavfi','-i','testsrc2=size=1280x720:rate=15:duration=1','-c:v','libx264','-threads','2','-f','mpegts','pipe:1']);
  const part = { number: 1, total: 2, lastScene: true, english: false };
  const caption = 'Berapa kali Budi memetik cabai?';
  const output = await renderYouTubeScene({ animation, sourceFrames: 15, kind: 'short', part, caption,
    index: 0, startFrame: 0, frames: 25, pcm: Buffer.alloc(25 * 1920) });
  const meta = await sharp(output.last).metadata();
  assert.deepEqual([meta.width, meta.height, output.audio.length], [720, 1280, 48000]);
  const sub = (n: number) => sceneSubtitles(caption, 100, 720, 1280, undefined, undefined, { ...part, number: n });
  assert.match(sub(1), /PART 01 .*2/);
  assert.match(sub(1), /Lanjut ke PART 02/);
  assert.doesNotMatch(sub(2), /Lanjut ke PART/);
});
