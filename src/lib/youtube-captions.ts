import type { YouTubeScriptBlock } from './youtube-production';

export type SpeechCue = { start: number; end: number; text: string };
const escapeText = (s: string) => s.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;');

function timestamp(frame: number) {
  return new Date(frame * 40).toISOString().slice(11, 23);
}

/** Use the rendered 25 fps scene timeline and keep long passages in readable cues. */
export function youtubeWebVtt(blocks: YouTubeScriptBlock[], frames: number[], openingFrames = 0, aligned?: (SpeechCue[] | undefined)[]) {
  const scenes = blocks.flatMap(block => block.scenes);
  if (scenes.length !== frames.length || frames.some(count => !Number.isSafeInteger(count) || count < 1)) {
    throw new Error('Waktu subtitle belum lengkap.');
  }
  let start = openingFrames;
  const cues = ['WEBVTT', ''];
  scenes.forEach((scene, index) => {
    const words = scene.narration.trim().split(/\s+/u);
    const count = frames[index];
    const recorded = aligned?.[index];
    if (recorded?.length && recorded.map(c => c.text).join(' ') === words.join(' ') &&
        recorded.every((c,i) => Number.isInteger(c.start) && Number.isInteger(c.end) &&
          c.start >= (recorded[i-1]?.end ?? 0) && c.end > c.start && c.end <= count * 4)) {
      for (const cue of recorded)
        cues.push(timestamp(start + cue.start / 4) + ' --> ' + timestamp(start + cue.end / 4), escapeText(cue.text), '');
      start += count;
      return;
    }
    const size = Math.max(7, Math.ceil(words.length / count));
    for (let i = 0; i < words.length; i += size) {
      const next = Math.min(i + size, words.length);
      const at = (word: number) => timestamp(start + Math.floor(count * word / words.length));
      const text = escapeText(words.slice(i, next).join(' '));
      cues.push(at(i) + ' --> ' + at(next), text, '');
    }
    start += count;
  });
  return cues.join('\n');
}
