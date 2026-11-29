import assert from 'node:assert/strict';
import test from 'node:test';
import { youtubeWebVtt } from './youtube-captions';
import { parseYouTubeScript } from './youtube-script-import';

test('English captions end on rendered scene boundaries and escape literal markup', () => {
  const blocks = parseYouTubeScript('Minute 1 — Arrival\nNarrator: She read <yes> & turned.\n\nMinute 2 — Later\nNarrator: One two three four five six seven eight.');
  const vtt = youtubeWebVtt(blocks, [50, 100]);
  assert.match(vtt, /00:00:00\.000 --> 00:00:02\.000\nShe read &lt;yes&gt; &amp; turned\./u);
  assert.match(vtt, /00:00:05\.480 --> 00:00:06\.000\neight\./u);
  assert.throws(() => youtubeWebVtt(blocks, [50]));
});
