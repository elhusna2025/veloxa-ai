import { filmProfiles, shortDimensions } from './dawnwritten-profile';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mixShort, shortPlan, validShortScore } from './dawnwritten-short';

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

test('synthesized PCM can be checked without WAV support in the Linux video probe', () => {
  const score = Buffer.alloc(44 + 44100 * 4);
  score.write('RIFF');
  score.writeUInt32LE(score.length - 8, 4);
  score.write('WAVEfmt ', 8);
  score.writeUInt32LE(16, 16);
  score.writeUInt16LE(1, 20);
  score.writeUInt16LE(2, 22);
  score.writeUInt32LE(44100, 24);
  score.writeUInt32LE(44100 * 4, 28);
  score.writeUInt16LE(4, 32);
  score.writeUInt16LE(16, 34);
  score.write('data', 36);
  score.writeUInt32LE(score.length - 44, 40);
  assert.ok(validShortScore(score, 1));
  assert.equal(validShortScore(score, 2), false);
  assert.equal(validShortScore(score.subarray(0, 43), 1), false);
  for (const offset of [0, 4, 8, 16, 20, 22, 24, 28, 32, 34, 36, 40]) {
    const corrupt = Buffer.from(score);
    corrupt[offset] ^= 1;
    assert.equal(validShortScore(corrupt, 1), false);
  }
});

test('new and unversioned film masters keep their own validation and upload dimensions', () => {
  const plan = {title: 'A new story', description: 'An offer', seconds: 60, gainDb: -1,
    shots: [{at:0,label:'Open'}]};
  assert.deepEqual(shortPlan.parse(plan), plan);
  assert.equal(shortPlan.parse({...plan,profile:'kopiSore'}).profile, 'kopiSore');
  assert.equal(shortPlan.safeParse({...plan,profile:'other'}).success, false);
  assert.deepEqual(shortDimensions(), {width:720,height:1280});
  assert.deepEqual(shortDimensions('kopiSore'), {width:1080,height:1920});
  assert.equal(filmProfiles.kopiSore.fps*plan.seconds, 3600);
});
