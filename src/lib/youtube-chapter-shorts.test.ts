import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chapterShorts } from './youtube-chapter-shorts';
import { youtubeProductionSettings, type YouTubeScriptBlock } from './youtube-production';

const settings = youtubeProductionSettings.parse({ kind: 'video', minutes: 3, topic: 'Dari petikan cabai pertama sampai ke pasar', voice: 'marin' });
const blocks: YouTubeScriptBlock[] = ['Modal', ' MODAL ', 'Petikan'].map((chapter, index) => ({
  index, chapter, scenes: [{ title: 'Cabai', supporting: '', visual: '', narration: 'cerita ' + index, lines: [], characterIds: [] }],
}));
const source = { state: 'ready' as const, settings, blocks, openingFrames: 150, sceneFrames: [1497, 1500, 1503] };

test('chapter exports omit the opening, merge repeated headings and use exact scene times', () => {
  const clips = chapterShorts(source);
  assert.deepEqual(clips.map(c => [c.title, c.start, c.end]), [['Modal', 6, 125.88], ['Petikan', 125.88, 186]]);
  assert.equal(clips[0].scenes[0].until, 59.88);
  assert.equal(clips[1].scenes[0].text, 'cerita 2');
});

test('long chapters split at scene boundaries without losing a frame', () => {
  const clips = chapterShorts({ ...source, openingFrames: 0, sceneFrames: [2300, 2200, 1500] });
  assert.deepEqual(clips.map(c => [c.start, c.end]), [[0, 92], [92, 180], [180, 240]]);
});

test('do not guess timings or export unfinished and vertical productions', () => {
  for (const sceneFrames of [undefined, [1500], [0, 1, 2], [4500, 1, 1], [1, NaN, 1]]) {
    assert.deepEqual(chapterShorts({ ...source, sceneFrames }), []);
  }
  assert.deepEqual(chapterShorts({ ...source, state: 'producing' }), []);
  assert.deepEqual(chapterShorts({ ...source, settings: { ...settings, kind: 'short' } }), []);
});
