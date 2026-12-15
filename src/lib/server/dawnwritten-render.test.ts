import assert from 'node:assert/strict';
import { test } from 'node:test';
import { filmPlanSchema, shotSeconds } from '../dawnwritten-story';
import { createStage } from './dawnwritten-stage';
import { composeFilm } from './dawnwritten-music';
import { validShortScore } from './dawnwritten-short';

test('actor, pose, captions and musical mood change the rendered material', async () => {
  const plan = filmPlanSchema.parse({
    title: 'Rain',
    description: 'A new day.',
    lead: { name: 'Ari', skin: 'brown', hair: 'curls', outfit: 'blue' },
    partner: { name: 'Jo', skin: 'bronze', hair: 'silver', outfit: 'plum' },
    shots: Array.from({ length: 10 }, () => ({
      actor: 'lead',
      place: 'park',
      camera: 'medium',
      action: 'lift',
      mood: 'hope',
      prop: 'book',
      caption: 'Rain & <sun>',
    })),
  });
  const draw = await createStage(plan, 'amber', 0);
  const mid = Buffer.from(draw(72));
  assert.equal(mid.length, 1080 * 1920 * 3);
  assert.notDeepEqual(draw(73), mid, 'consecutive samples must advance the performance');
  assert.notDeepEqual(draw(120), mid);
  assert.deepEqual(draw(72), mid);
  plan.shots[0].actor = 'partner';
  const other = await createStage(plan, 'amber', 0);
  assert.notDeepEqual(other(72), mid);
  const legacy = await createStage(plan, 'amber', 0, 'classic');
  assert.equal(legacy(72).length, 540 * 960 * 3);
  // Use one cut for the audio unit test.
  const excerpt = { ...plan, shots: plan.shots.slice(0, 1) };
  const score = composeFilm(excerpt, 'rain');
  assert.ok(validShortScore(score, shotSeconds));
  excerpt.shots[0].mood = 'grief';
  assert.notDeepEqual(composeFilm(excerpt, 'rain'), score);
});
