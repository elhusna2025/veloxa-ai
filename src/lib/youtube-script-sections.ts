import type { YouTubeProduction } from './youtube-production';

function clock(frame: number) {
  const seconds = Math.floor(frame / 25);
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}

export function scriptSections({ blocks, sceneFrames, openingFrames, state }: Pick<YouTubeProduction, 'blocks' | 'sceneFrames' | 'openingFrames' | 'state'>) {
  const timeline = state === 'ready' && sceneFrames?.length === blocks.reduce((n,b) => n + b.scenes.length, 0)
    && sceneFrames.every(n => Number.isSafeInteger(n) && n > 0) ? sceneFrames : undefined;
  let previous = '', offset = 0, frame = openingFrames ?? 0;
  return blocks.map(block => {
    const title = block.chapter.trim().replace(/\s+/g, ' ');
    const heading = title.toLowerCase() === previous ? '' : title;
    previous = title.toLowerCase();
    const firstScene = offset;
    const start = frame;
    offset += block.scenes.length;
    if (timeline) frame += timeline.slice(firstScene, offset).reduce((sum, n) => sum + n, 0);
    const text = block.scenes.map(scene => scene.narration).join(' ').trim().replace(/\s+/g, ' ');
    const preview = text.length <= 108 ? text : text.slice(0, 108).replace(/\s+\S*$/, '') + '…';
    return { block, heading, firstScene, preview, time: timeline ? clock(start) + '–' + clock(frame) : '' };
  });
}
