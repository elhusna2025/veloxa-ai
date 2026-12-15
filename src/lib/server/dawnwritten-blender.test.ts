import test from 'node:test';
import assert from 'node:assert/strict';
import { filmPlanSchema, shotOptions } from '../dawnwritten-story';
import { blenderEnabled, blenderJob, partsPerShot } from './dawnwritten-blender';

function film() {
  return filmPlanSchema.parse({
    title: 'Private title',
    description: 'Private description',
    lead: { name: 'Private lead', skin: 'peach', hair: 'bun', outfit: 'blue' },
    partner: { name: 'Private partner', skin: 'brown', hair: 'short', outfit: 'teal' },
    shots: Array.from({ length: 10 }, () => ({
      place: 'shop',
      actor: 'both',
      camera: 'medium',
      action: 'offer',
      prop: 'cup',
      mood: 'joy',
      caption: 'Private caption',
    })),
  });
}

test('Blender is enabled only by an absolute operator path, and its input excludes script text', () => {
  assert.equal(blenderEnabled(''), false);
  assert.equal(blenderEnabled('./blender'), false);
  assert.equal(blenderEnabled('/usr/bin/blender'), true);
  const job = blenderJob(film(), 'amber', 0, 0);
  assert.doesNotMatch(JSON.stringify(job), /Private|caption|name|title/);
  assert.equal(job.poses[0].length, 2);
  assert.ok(job.poses[0][0].arms.every((arm) => arm.grip));
  assert.ok(job.poses[0][1].arms.every((arm) => !arm.grip));
});

test('render retries cover 360 deterministic samples exactly once across consecutive parts', () => {
  const plan = film();
  const parts = Array.from({ length: partsPerShot }, (_, i) => blenderJob(plan, 'blue', 3, i));
  assert.deepEqual(
    parts.flatMap((part) => part.frames),
    Array.from({ length: 360 }, (_, i) => i),
  );
  assert.deepEqual(parts[4], blenderJob(plan, 'blue', 3, 4));
  assert.notDeepEqual(parts[4].poses.at(-1), parts[5].poses[0]);
  for (const invalid of [-1, partsPerShot, 1.5])
    assert.throws(() => blenderJob(plan, 'amber', 0, invalid), RangeError);
});

test('the same hand contacts, props and acting controls are available for a solo performer', () => {
  const plan = film();
  plan.shots[0].actor = 'partner';
  for (const action of Object.keys(shotOptions.action) as (keyof typeof shotOptions.action)[]) {
    plan.shots[0].action = action;
    const job = blenderJob(plan, 'rain', 0, 4);
    assert.equal(job.poses[0].length, 1);
    assert.equal(job.poses[0][0].arms.filter((a) => a.grip).length, action === 'wave' ? 1 : 2);
    assert.doesNotMatch(JSON.stringify(job.poses), /null/);
  }
});
