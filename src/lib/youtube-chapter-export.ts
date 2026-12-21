import type { ChapterShort } from './youtube-chapter-shorts';
import type { VideoSample } from 'mediabunny';

const width = 720, height = 1280;
function compositor(clip: ChapterShort, number: number, english: boolean) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw Error('Kanvas video tidak tersedia.');
  const max = 560;
  const wrap = (text: string, size: number) => {
    ctx.font = 'bold ' + size + 'px sans-serif';
    const lines: string[] = [];
    for (const word of text.split(' ')) {
      const line = lines.at(-1);
      if (line && ctx.measureText(line + ' ' + word).width <= max) lines[lines.length - 1] += ' ' + word;
      else lines.push(word);
    }
    return lines;
  };
  const title = wrap(clip.title, 48);
  if (title.length > 3) title[2] += '…';
  const captions: { until: number; lines: string[] }[] = [];
  let start = 0;
  for (const scene of clip.scenes) {
    const lines = wrap(scene.text, 41);
    let chars = 0;
    for (let i = 0; i < lines.length; i += 2) {
      const pair = lines.slice(i, i + 2);
      chars += pair.join(' ').length + 1;
      captions.push({ until: start + (scene.until - start) * chars / (scene.text.length + 1), lines: pair });
    }
    start = scene.until;
  }
  const fill = ctx.createLinearGradient(0, 0, 0, height);
  fill.addColorStop(0, '#071b21');
  fill.addColorStop(.52, '#135451');
  fill.addColorStop(1, '#03181d');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  return (sample: VideoSample) => {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, width, height);
    ctx.font = 'bold 25px sans-serif';
    ctx.fillStyle = '#9feaca';
    ctx.fillText((english ? 'CLIP ' : 'KLIP ') + String(number).padStart(2, '0'), 330, 149);
    ctx.font = 'bold 48px sans-serif';
    ctx.fillStyle = '#ffcf77';
    title.slice(0, 3).forEach((line, i) => ctx.fillText(line, 330, 264 + (i - (Math.min(3, title.length) - 1) / 2) * 55, max));
    // Preserve both speakers, on-screen numbers and graphics at the edges.
    const h = Math.min(500, width * sample.displayHeight / sample.displayWidth);
    const w = h * sample.displayWidth / sample.displayHeight;
    sample.draw(ctx, (width - w) / 2, 600 - h / 2, w, h);
    ctx.fillStyle = '#ff986e';
    ctx.fillRect(0, 600 + h / 2, width * Math.min(1, sample.timestamp / (clip.end - clip.start)), 5);
    const cue = captions.find(c => c.until > sample.timestamp);
    ctx.font = 'bold 41px sans-serif';
    ctx.fillStyle = '#fff9ee';
    cue?.lines.forEach((line, i) => ctx.fillText(line, 330, 947 + (i - (cue.lines.length - 1) / 2) * 54, max));
    return canvas;
  };
}

export async function exportChapter(url: string, clip: ChapterShort, number: number, english: boolean,
  signal: AbortSignal, progress: (percent: number) => void) {
  const { Input, MP4, UrlSource, Conversion, Output, BufferTarget, Mp4OutputFormat } = await import('mediabunny');
  signal.throwIfAborted();
  const source = new UrlSource(new URL(url, location.href), {
    requestInit: { credentials: 'same-origin', redirect: 'error' },
    getRetryDelay: n => n < 2 ? 1 : null,
  });
  const input = new Input({ source, formats: [MP4] });
  const dispose = () => input.dispose();
  signal.addEventListener('abort', dispose, { once: true });
  try {
    const target = new BufferTarget();
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
    const conversion = await Conversion.init({
      input, output, tracks: 'primary', trim: { start: clip.start, end: clip.end },
      video: { codec: 'avc', processedWidth: width, processedHeight: height, bitrate: 3800000,
        process: compositor(clip, number, english) },
      audio: { codec: 'aac', bitrate: 160000, forceTranscode: true },
    });
    if (!conversion.isValid || !['audio', 'video'].every(type => conversion.utilizedTracks.some(t => t.type === type)))
      throw Error('Perlu dukungan MP4 dengan gambar H.264 dan suara AAC. Coba Chrome di komputer.');
    const cancel = () => { void conversion.cancel(); };
    signal.removeEventListener('abort', dispose);
    signal.throwIfAborted();
    signal.addEventListener('abort', cancel, { once: true });
    try {
      conversion.onProgress = f => progress(Math.min(99, Math.floor(f * 100)));
      await conversion.execute();
    } finally {
      signal.removeEventListener('abort', cancel);
    }
    signal.throwIfAborted();
    if (!target.buffer?.byteLength) throw Error('MP4 belum selesai.');
    return new Blob([target.buffer], { type: 'video/mp4' });
  } finally {
    signal.removeEventListener('abort', dispose);
    input.dispose();
  }
}
