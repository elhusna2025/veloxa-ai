import type { SpeechCue } from '../youtube-captions';
import { youtubeSpeechBounds } from './youtube-speech-pacing';

// Work in centiseconds, the native ASS clock. Use the final, normalized mono
// narration before music. Remove long breaths from the text allocation clock.
export function speechCues(
  text: string,
  frames: number,
  width: number,
  height: number,
  speech?: ReturnType<typeof youtubeSpeechBounds>,
  pcm?: Buffer,
): SpeechCue[] {
  const words = text.trim().split(/\s+/u).filter(Boolean);
  const limit = width < height ? 22 : 35;
  const phrases: string[] = [];
  let line = '';
  for (const word of words) {
    if (
      line &&
      (line.length + word.length + 1 > limit ||
        /[.!?…][”"’]?$/.test(line) ||
        (line.length >= 13 && /[,;:]$/.test(line)))
    ) {
      phrases.push(line);
      line = '';
    }
    line = line ? line + ' ' + word : word;
  }
  if (line) phrases.push(line);
  if (!phrases.length) return [];
  const first = Math.floor((speech?.first ?? 0) / 240);
  const end = Math.min(frames * 4, Math.ceil((speech?.last ?? frames * 960) / 240));
  if (end <= first) return [];
  const weights = phrases.map((p) =>
    p
      .split(' ')
      .reduce(
        (n, w) => n + 1 + 0.32 * w.replace(/[^\p{L}\d]/gu, '').length + 0.56 * (w.match(/[aeiouy]+/gi)?.length ?? 0),
        0,
      ),
  );
  const total = weights.reduce((a, b) => a + b, 0);
  const gaps: { start: number; end: number }[] = [];
  if (pcm && speech) {
    let quiet = first;
    for (let cs = first; cs < end; cs++) {
      let sum = 0;
      const stop = Math.min(pcm.length, (cs + 1) * 480);
      for (let i = cs * 480; i + 1 < stop; i += 2) sum += pcm.readInt16LE(i) ** 2;
      if (sum < 240 * 145 ** 2) continue;
      if (cs - quiet >= 6 && quiet > first) gaps.push({ start: quiet, end: cs });
      quiet = cs + 1;
    }
  }
  const spoken = end - first - gaps.reduce((n, g) => n + g.end - g.start, 0);
  const reserve = Math.min(46, Math.floor((end - first) / phrases.length));
  if (!reserve) return [{ start: first, end, text: words.join(' ') }];
  const cues: SpeechCue[] = [];
  let consumed = 0,
    start = first;
  for (const [i, phrase] of phrases.entries()) {
    consumed += weights[i];
    if (i === phrases.length - 1) {
      cues.push({ start, end, text: phrase });
      break;
    }
    let expected = first + Math.round((spoken * consumed) / total);
    for (const gap of gaps) if (expected >= gap.start) expected += gap.end - gap.start;
    const latest = end - reserve * (phrases.length - i - 1);
    const strong = /[.!?…][”"’]?$/.test(phrase);
    let best = strong ? 65 : 28;
    let cut = Math.max(start + reserve, Math.min(latest, expected)),
      next = cut;
    for (const gap of gaps) {
      const duration = gap.end - gap.start;
      const error = Math.max(0, gap.start - expected, expected - gap.end) + Math.max(0, (strong ? 29 : 12) - duration);
      if (error >= best || gap.start < start + reserve || gap.end > latest) continue;
      best = error;
      cut = Math.min(gap.end, gap.start + 18);
      next = gap.end;
    }
    cues.push({ start, end: cut, text: phrase });
    start = next;
  }
  return cues;
}
