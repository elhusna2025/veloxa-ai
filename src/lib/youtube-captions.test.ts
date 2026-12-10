import assert from 'node:assert/strict';
import test from 'node:test';
import { youtubeWebVtt } from './youtube-captions';
import { parseYouTubeScript } from './youtube-script-import';
import { youtubeChapters } from './youtube-chapters';
import { youtubeOpeningFrames, youtubeProductionSettings, youtubeStoryGenres } from './youtube-production';

test('English captions end on rendered scene boundaries and escape literal markup', () => {
  const blocks = parseYouTubeScript('Minute 1 — Arrival\nNarrator: She read <yes> & turned.\n\nMinute 2 — Later\nNarrator: One two three four five six seven eight.');
  const vtt = youtubeWebVtt(blocks, [50, 100]);
  assert.match(vtt, /00:00:00\.000 --> 00:00:02\.000\nShe read &lt;yes&gt; &amp; turned\./u);
  assert.match(vtt, /00:00:05\.480 --> 00:00:06\.000\neight\./u);
  assert.throws(() => youtubeWebVtt(blocks, [50]));
});

test('factual long-form title cards offset the first cue and later chapters', () => {
  const settings = youtubeProductionSettings.parse({ kind: 'video', genre: 'true_story', language: 'en-US', minutes: 3, topic: 'The early years', voice: 'marin' });
  for (const genre of [...youtubeStoryGenres, undefined]) {
    const factual = genre === 'true_story' || genre === 'success' || genre === 'history';
    assert.equal(youtubeOpeningFrames({ kind: 'video', genre }), factual ? 150 : 0);
    assert.equal(youtubeOpeningFrames({ kind: 'short', genre }), 0);
  }
  const blocks = parseYouTubeScript('Minute 1 — Arrival\nNarrator: The first day.\nMinute 2 — Departure\nNarrator: The next day.\nMinute 3 — Return\nNarrator: The following day.');
  const sceneFrames = [1500, 1500, 1500];
  const production = { settings, blocks, sceneFrames, state: 'ready' as const, id: 'p', revision: 1, completedScenes: 3, createdAt: 0, updatedAt: 0 };
  const openingFrames = youtubeOpeningFrames(settings);
  assert.match(youtubeWebVtt(blocks, sceneFrames, openingFrames), /00:00:06\.000 --> 00:01:06\.000\nThe first day\./);
  assert.equal(youtubeChapters({ ...production, openingFrames }), 'Chapters\n00:00 Arrival\n01:06 Departure\n02:06 Return');
  assert.equal(youtubeChapters(production), 'Chapters\n00:00 Arrival\n01:00 Departure\n02:00 Return');
});

test('consecutive blocks share the first chapter timestamp while a later return remains visible', () => {
  const blocks = parseYouTubeScript('Minute 1 — Arrival\nNarrator: At home.\nMinute 2 — ARRIVAL\nNarrator: Still home.\nMinute 3 — Departure\nNarrator: Leaving.\nMinute 4 — Arrival\nNarrator: Back again.');
  const settings = youtubeProductionSettings.parse({ kind: 'video', language: 'en-US', minutes: 4, topic: 'The long journey', voice: 'marin' });
  assert.equal(youtubeChapters({ settings, blocks, sceneFrames: [950, 975, 1000, 1100], openingFrames: 150,
    state: 'ready', id: 'p', revision: 1, completedScenes: 4, createdAt: 0, updatedAt: 0 }),
  'Chapters\n00:00 Arrival\n01:23 Departure\n02:03 Arrival');
});
