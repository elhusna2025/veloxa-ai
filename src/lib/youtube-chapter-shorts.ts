import type { YouTubeProduction } from './youtube-production';

export type ChapterShort = {
  title: string;
  start: number;
  end: number;
  scenes: { until: number; text: string }[];
};

const fps = 25;
const maxFrames = 179 * fps;
type Source = Pick<YouTubeProduction, 'settings' | 'state' | 'blocks' | 'sceneFrames' | 'openingFrames'>;

// The same chapter can span several minute blocks. Use actual rendered frames,
// never the nominal minute marks, and leave the film intro and credits out.
export function chapterShorts({ settings, state, blocks, sceneFrames, openingFrames = 0 }: Source) {
  const clips: ChapterShort[] = [];
  if (state !== 'ready' || settings.kind !== 'video' || !sceneFrames ||
    blocks.length !== settings.minutes || blocks.some(block => !block.scenes.length) ||
    sceneFrames.length !== blocks.reduce((n, b) => n + b.scenes.length, 0) ||
    !Number.isSafeInteger(openingFrames) || openingFrames < 0 ||
    sceneFrames.some(n => !Number.isSafeInteger(n) || n < 1 || n > maxFrames)) return clips;

  let frame = openingFrames, index = 0, clipFrame = 0, previous = '';
  for (const block of blocks) {
    const name = block.chapter.trim().replace(/\s+/gu, ' ');
    const title = name && !/^(bagian|part|minute|menit)\s+\d+$/iu.test(name) ? name : block.scenes[0].title;
    let next = !name || name.toLowerCase() !== previous;
    for (const scene of block.scenes) {
      const count = sceneFrames[index++];
      let clip = clips.at(-1);
      if (next || !clip || frame + count - clipFrame > maxFrames) {
        clipFrame = frame;
        clip = { title, start: frame / fps, end: 0, scenes: [] };
        clips.push(clip);
      }
      next = false;
      frame += count;
      clip.end = frame / fps;
      clip.scenes.push({ until: (frame - clipFrame) / fps, text: scene.narration.trim().replace(/\s+/gu, ' ') });
    }
    previous = name.toLowerCase();
  }
  return clips;
}
