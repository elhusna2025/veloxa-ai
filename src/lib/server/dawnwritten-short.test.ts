import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mixShort, shortPlan } from './dawnwritten-short';

test('reject incomplete or unsorted shot lists, oversized Shorts and excessive gain', () => {
  const plan = { title: 'The First Order', description: 'A short film', seconds: 59, gainDb: -1.25,
    shots: [{ at: 0, label: 'Order' }, { at: 5, label: 'Reaction' }] };
  assert.ok(shortPlan.safeParse(plan).success);
  for (const change of [{ seconds: 61 }, { seconds: 5 }, { gainDb: 5 }, { shots: [] },
    { shots: plan.shots.slice(1) }, { shots: [...plan.shots, plan.shots[0]] }]) {
    assert.equal(shortPlan.safeParse({ ...plan, ...change }).success, false);
  }
});

test('do not invoke an encoder for substituted footage or music', async () => {
  await assert.rejects(mixShort(Buffer.from('changed'), Buffer.alloc(0), { picture: 'wrong', score: 'wrong', gainDb: 0 }, 59), /tidak sesuai/);
});
