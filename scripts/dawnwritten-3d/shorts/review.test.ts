import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareShots, measureMix } from './review';

test('review flags still shots, near duplicates and reversed cuts without mutating the timeline', () => {
  const frame = (v: number) => Buffer.alloc(12, v);
  const sequence = [10, 20, 30, 42, 53].map(frame);
  assert.deepEqual(compareShots([sequence, [51, 40, 30, 20, 10].map(frame), [80, 80, 80, 80, 80].map(frame),
    [30, 60, 90, 120, 150].map(frame), sequence]), [[], ['Mirip adegan 1'], ['Gerak sangat sedikit'], [], ['Mirip adegan 1']]);
  assert.equal(sequence[0][0], 10);
});

test('audio report reads final mix and rejects silent or missing measurements', () => {
  assert.deepEqual(measureMix('I: -55 LUFS\nSummary:\n I: -15.9 LUFS\n Peak: -2.3 dBFS'), { loudness: -15.9, peak: -2.3 });
  assert.throws(() => measureMix('Summary:\n I: -70 LUFS\n Peak: -inf dBFS'));
  assert.throws(() => measureMix(''));
});
