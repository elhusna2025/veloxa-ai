import { direct, formats, duration, issues, type Film } from './director';
import { player } from './frame';
import { sampleRate, soundtrack } from './music';

export const fps = 24;
// Encode with absolute timestamps; render speed and tab throttling never set film duration.
export async function encode(
  film: Film,
  signal: AbortSignal,
  report: (fraction: number) => void,
  file?: FileSystemFileHandle,
) {
  const {
    Output,
    BufferTarget,
    StreamTarget,
    Mp4OutputFormat,
    AudioBufferSource,
    CanvasSource,
    canEncodeAudio,
    canEncodeVideo,
  } = await import('mediabunny');
  const [, width, height] = formats[film.format],
    cuts = direct(film),
    total = duration(film) * fps;
  const problem = cuts.flatMap(issues)[0];
  if (problem) throw Error(problem);
  const bitrate = 3900000;
  if (
    !(await canEncodeVideo('avc', { width, height, bitrate, frameRate: fps })) ||
    !(await canEncodeAudio('aac', { sampleRate, numberOfChannels: 2, bitrate: 192000 }))
  )
    throw Error('Perangkat ini belum mendukung ekspor MP4 H.264 dan AAC. Coba Chrome di Mac atau Windows.');
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw Error('Kanvas video tidak tersedia.');
  const draw = player(ctx, film, cuts);
  const memory = new BufferTarget();
  signal.throwIfAborted();
  const disk = await file?.createWritable();
  try {
    const target = disk
      ? new StreamTarget(new WritableStream({ write: (chunk) => disk.write(chunk) }), { chunked: true })
      : memory;
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: disk ? false : 'in-memory' }), target });
    const video = new CanvasSource(canvas, { codec: 'avc', bitrate, keyFrameInterval: 2 });
    const audio = new AudioBufferSource({ codec: 'aac', bitrate: 192000 });
    output.addVideoTrack(video, { frameRate: fps });
    output.addAudioTrack(audio);
    await output.start();
    try {
      for (const cut of cuts) {
        signal.throwIfAborted();
        const block = soundtrack(cut, cuts[cut.index - 1], cut.index === cuts.length - 1);
        await audio.add(block);
        for (let i = 0; i < cut.seconds * fps; i++) {
          signal.throwIfAborted();
          draw(cut, i / fps);
          await video.add(cut.start + i / fps, 1 / fps, { keyFrame: i === 0 || i % (fps * 2) === 0 });
          if (i % 6 === 0) {
            report((cut.start * fps + i + 1) / total);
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
    signal.throwIfAborted();
    if (disk) {
      await disk.close();
      return null;
    }
    if (!memory.buffer?.byteLength) throw Error('MP4 belum lengkap.');
    return new Blob([memory.buffer], { type: 'video/mp4' });
  } catch (e) {
    await disk?.abort().catch(() => {});
    throw e;
  }
}
