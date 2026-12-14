import test from 'node:test';
import assert from 'node:assert/strict';
import type { DirectedShot, ShotReview } from '../documentary-direction';
import { reviewedPlan } from '../documentary-direction';
import { reviewShots } from './documentary-review';

const initial: ShotReview = { checked: 0, total: 0, similar: [], changes: [] };
function fixture(index: number): DirectedShot {
  return {
    start: index * 200,
    end: (index + 1) * 200,
    seed: index,
    words: 'The auction',
    emphasis: '',
    motif: 'auction',
    lens: index % 4,
    variant: 0,
    set: 'auction',
    action: 'bid',
    wineStory: false,
    cast: true,
  };
}

test('reframe visually identical shots even across chapters, keeping their subjects and times', async () => {
  const plan = [[fixture(0)], [fixture(1)]];
  const { review } = await reviewShots(plan, initial, [], async (s) =>
    s.reframed ? Buffer.from([40, 240, 20, 216]) : Buffer.from([61, 81, 76, 61]),
  );
  assert.equal(review.checked, 2);
  assert.equal(review.changes.length, 1);
  assert.deepEqual(review.similar, []);
  const corrected = reviewedPlan(plan, review);
  assert.equal(corrected[1][0].reframed, true);
  assert.notEqual(corrected[1][0].lens, plan[1][0].lens);
  assert.notEqual(corrected[1][0].lens, plan[0][0].lens);
  for (const k of ['start', 'end', 'action', 'set', 'words', 'cast'] as const)
    assert.equal(corrected[1][0][k], plan[1][0][k]);
  assert.deepEqual(plan, [[fixture(0)], [fixture(1)]]);
});

test('a retry resumes comparison across the worker boundary and flags unresolved duplicates after two alternatives', async () => {
  const plan = [Array.from({ length: 17 }, (_, i) => fixture(i))];
  let samples = 0;
  const stuck = async () => {
    samples++;
    return Buffer.alloc(336, 78);
  };
  const first = await reviewShots(plan, initial, [], stuck);
  assert.equal(first.review.checked, 16);
  const resumed = await reviewShots(plan, first.review, first.history, stuck);
  assert.equal(samples, 1 + 16 * 3);
  assert.equal(resumed.review.checked, 17);
  assert.deepEqual(resumed.review.changes, []);
  assert.equal(resumed.review.similar.length, 16);
  assert.equal(resumed.review.similar.at(-1), 16);
  await assert.rejects(reviewShots(plan, first.review, [], stuck), /tidak lengkap/);
});
