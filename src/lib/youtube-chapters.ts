import type { YouTubeProduction } from './youtube-production';

export function youtubeChapters(production: YouTubeProduction): string {
  const { blocks, settings, sceneFrames } = production;
  if (production.state !== 'ready' || settings.kind !== 'video' || !sceneFrames ||
      blocks.length !== settings.minutes || blocks.some(block => !block.scenes.length) ||
      sceneFrames.length !== blocks.reduce((sum, block) => sum + block.scenes.length, 0) ||
      sceneFrames.some(count => !Number.isSafeInteger(count) || count < 1)) return '';

  let frame = production.openingFrames ?? 0;
  const duration = Math.floor(sceneFrames.reduce((sum, frames) => sum + frames, frame) / 25);
  const chapters: string[] = [];
  let sceneIndex = 0;
  let previous = -10;
  let previousTitle = '';
  for (const block of blocks) {
    for (const [index, scene] of block.scenes.entries()) {
      const start = sceneIndex === 0 ? 0 : Math.floor(frame / 25);
      frame += sceneFrames[sceneIndex++];
      // Short scripts may have fewer than three named blocks. Use their scene titles.
      if ((index > 0 && blocks.length >= 3) || start - previous < 10 || duration - start < 10) continue;
      const heading = block.chapter.trim();
      const useHeading = index === 0 && heading && heading.length <= 80 && !/^(bagian|part|minute|menit)\s+\d+$/iu.test(heading);
      const title = (useHeading ? heading : scene.title).replace(/\s+/gu, ' ').trim();
      const normalizedTitle = title.toLowerCase();
      if (normalizedTitle === previousTitle) continue;
      previousTitle = normalizedTitle;
      const minutes = Math.floor(start / 60);
      const pad = (value: number) => String(value).padStart(2, '0');
      const clock = minutes >= 60 ? Math.floor(minutes / 60) + ':' + pad(minutes % 60) : pad(minutes);
      chapters.push(clock + ':' + pad(start % 60) + ' ' + title);
      previous = start;
    }
  }
  if (chapters.length < 3) return '';
  // Leave room for the synopsis within YouTube's 5,000-character description.
  let stride = 1;
  while (chapters.filter((_, i) => i % stride === 0).join('\n').length > 4000) stride++;
  return [settings.language === 'en-US' ? 'Chapters' : 'Bab video', ...chapters.filter((_, i) => i % stride === 0)].join('\n');
}
