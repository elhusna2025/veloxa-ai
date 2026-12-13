import {
  fps,
  platforms,
  timing,
  audit,
  variant,
  type Timed,
  type Brief,
  type Media,
  type Platform,
  type Scene,
} from './plan';
import { sampleRate } from '../cinematic/music';
import { adMusic, defaultMusic, type MusicStyle } from './music';
import { adPlayer } from './visual';

function take(clip: string) {
  const bytes = atob(clip);
  if (!bytes.length || bytes.length % 2) throw Error('Rekaman suara tidak lengkap.');
  const data = new Int16Array(Uint8Array.from(bytes, (ch) => ch.charCodeAt(0)).buffer);
  let power = 0;
  for (const s of data) power += s * s;
  const rms = Math.sqrt(power / data.length) / 32768;
  if (!Number.isFinite(rms) || rms < 0.003) throw Error('Rekaman narator terlalu pelan.');
  const gain = Math.min(6, 0.145 / rms);
  return Float32Array.from(data, (s) => (gain * s) / 32768);
}
export function mixAdAudio(rows: Timed[], r: Timed, style: MusicStyle, voice?: Float32Array) {
  const tracks = adMusic(
    style,
    rows.map((s) => s.cut),
    r.cut.start,
    r.cut.seconds,
  );
  const length = tracks[0].length;
  const start = Math.round((r.voiceStart - r.cut.start) * sampleRate);
  if (voice && start + voice.length * 2 > length) throw Error('Narasi melewati batas adegan.');
  const demo = r.kind === 'demo' || r.kind === 'focus';
  let power = 0,
    peak = 0;
  for (let i = 0; i < length; i++) {
    const p = (i - start) / 2,
      ix = Math.floor(p);
    const speaking = voice && p >= 0 && p < voice.length;
    const speech = speaking ? (voice[ix] + (voice[ix + 1] ?? 0)) * 0.5 : 0;
    const mono = speaking && p === ix ? voice[ix] : speech;
    const duck = voice ? Math.max(0, Math.min(1, 1 + p / 4200, 1 + (voice.length - p) / 6200)) : 0;
    const bed = style === 'cinematic' ? 0.61 - 0.455 * duck : 0.48 - 0.323 * duck;
    const t = i / sampleRate - r.cut.seconds * 0.32;
    const click = demo && t >= 0 && t < 0.12 ? 0.084 * Math.sin(5400 * t) * Math.exp(-62 * t) : 0;
    for (let k = 0; k < 2; k++) {
      const v = 0.94 * Math.tanh(mono + click + tracks[k][i] * (voice ? bed : 0.93));
      tracks[k][i] = v;
      peak = Math.max(peak, Math.abs(v));
      power += v * v;
    }
  }
  if (!(peak < 0.96 && power / length > 0.00001))
    throw Error('Periksa level audio adegan ' + (r.cut.index + 1) + '.');
  return { tracks, peak };
}
export function prepare(
  b: Brief,
  original: Scene[],
  clips: string[] | null,
  platform: Platform,
  batch: boolean,
) {
  const error = audit(original, b)[0];
  if (error) throw Error(error);
  if (clips && clips.length !== original.length) throw Error('Jumlah rekaman tidak sesuai.');
  const target = batch ? Math.min(platforms[platform][3], b.duration) : b.duration;
  const rows = variant(original, target, b.duration);
  if (rows.length < 3 || !rows.some((r) => r.kind === 'demo' || r.kind === 'focus'))
    throw Error('Potongan pendek memerlukan satu demo.');
  const voices = rows.map((row) => (clips ? take(clips[original.indexOf(row)]) : undefined));
  const d = voices.map((v) => (v?.length || 0) / 24000);
  let seconds = target;
  for (;;) {
    try {
      return { rows: timing(rows, seconds, d), voices, seconds };
    } catch (e) {
      if (seconds >= Math.min(b.duration, target + 15)) throw e;
      seconds++;
    }
  }
}
export async function renderAd(
  b: Brief,
  original: Scene[],
  media: Media,
  clips: string[] | null,
  platform: Platform,
  batch: boolean,
  signal: AbortSignal,
  progress: (n: number, status: string) => void,
  music: MusicStyle = defaultMusic,
) {
  const {
    Output,
    BufferTarget,
    Mp4OutputFormat,
    CanvasSource,
    AudioBufferSource,
    Input,
    BlobSource,
    MP4,
    CanvasSink,
    canEncodeAudio,
    canEncodeVideo,
  } = await import('mediabunny');
  const [, width, height] = platforms[platform],
    bitrate = 5400000;
  const { rows, voices, seconds } = prepare(b, original, clips, platform, batch);
  if (
    !(await canEncodeVideo('avc', { width, height, bitrate, frameRate: fps })) ||
    !(await canEncodeAudio('aac', { sampleRate, numberOfChannels: 2, bitrate: 192000 }))
  )
    throw Error('Ekspor memerlukan H.264 dan AAC. Coba Chrome di komputer.');
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const draw = adPlayer(canvas.getContext('2d', { alpha: false })!, rows, b, media);
  rows.forEach((r, i) => draw(i, r.cut.seconds * 0.62));
  signal.throwIfAborted();
  const target = new BufferTarget(),
    output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const video = new CanvasSource(canvas, { codec: 'avc', bitrate, keyFrameInterval: 2 });
  const audio = new AudioBufferSource({ codec: 'aac', bitrate: 192000 });
  output.addVideoTrack(video, { frameRate: fps });
  output.addAudioTrack(audio);
  const duration = rows.reduce((a, r) => a + r.frames, 0) / fps;
  let peak = 0;
  await output.start();
  try {
    for (const [i, row] of rows.entries()) {
      signal.throwIfAborted();
      const sound = mixAdAudio(rows, row, music, voices[i]);
      const block = new AudioBuffer({ length: sound.tracks[0].length, sampleRate, numberOfChannels: 2 });
      sound.tracks.forEach((track, k) => block.copyToChannel(track, k));
      peak = Math.max(peak, sound.peak);
      await audio.add(block);
      for (let j = 0; j < row.frames; j++) {
        signal.throwIfAborted();
        draw(i, j / fps);
        await video.add((row.startFrame + j) / fps, 1 / fps, { keyFrame: j % 48 === 0 });
        if (j % 8 === 0) {
          progress(
            (0.96 * (row.startFrame + j)) / (duration * fps),
            'Adegan ' + (i + 1) + ' dari ' + rows.length + ' · ' + row.headline,
          );
          await new Promise((r) => setTimeout(r, 0));
        }
      }
    }
    signal.throwIfAborted();
    await output.finalize();
  } catch (e) {
    await output.cancel().catch(() => {});
    throw e;
  }
  progress(0.97, 'Memeriksa gambar terakhir, suara, dan durasi');
  if (!target.buffer?.byteLength) throw Error('Belum ada MP4.');
  const blob = new Blob([target.buffer], { type: 'video/mp4' });
  const input = new Input({ formats: [MP4], source: new BlobSource(blob) });
  try {
    const v = await input.getPrimaryVideoTrack(),
      a = await input.getPrimaryAudioTrack();
    if (!v || !a || (await v.getDisplayWidth()) !== width || (await v.getDisplayHeight()) !== height)
      throw Error('Trek MP4 tidak lengkap.');
    const vd = await v.computeDuration(),
      ad = await a.computeDuration();
    if (
      ![vd, ad].every((d) => Math.abs(d - duration) < 0.09 && d <= seconds) ||
      !(await new CanvasSink(v).getCanvas(duration - 0.3))
    )
      throw Error('Durasi atau penutup MP4 tidak sesuai.');
    signal.throwIfAborted();
    progress(1, 'Lolos pemeriksaan teknis');
    return { blob, duration: Math.max(vd, ad), peakDb: 20 * Math.log10(peak), count: rows.length };
  } finally {
    input.dispose();
  }
}
