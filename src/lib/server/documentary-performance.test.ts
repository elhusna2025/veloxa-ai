import test from 'node:test';
import assert from 'node:assert/strict';
import { reaction, finger } from './documentary-performance';
import { forestLabels, forestCoverage } from '../documentary-forest';
import { theatre } from './documentary-theatre';
import type { DirectedShot } from '../documentary-direction';

const shot: DirectedShot = {
  words: 'The entrance to the forest in Kenya was closed to the women with seedlings.',
  start: 0,
  end: 200,
  seed: 33,
  lens: 1,
  emphasis: '',
  wineStory: false,
  cast: false,
  set: 'land',
  action: 'panorama',
  variant: 0,
  motif: 'books',
};
test('expressions and grip change without restarting at chunk boundaries', () => {
  const sad = reaction(shot, 0.5, 1, false);
  const glad = reaction({ ...shot, words: 'The women won.' }, 0.5, 1, false);
  assert.ok(sad.smile < 0 && glad.smile > 0 && sad.brow > glad.brow);
  assert.deepEqual(reaction(shot, 0.5, 1, false), sad);
  const closed = finger([0, 0, 0], 1, 0, 1, 0),
    open = finger([0, 0, 0], 1, 0, 0, 0);
  assert.ok(closed.tip[2] < open.tip[2] && closed.tip[0] > open.tip[0]);
  assert.deepEqual(closed.knuckle, open.knuckle);
});
test('forest cutaways follow the script and open the gate on the return', async () => {
  const plan = forestCoverage([
    [
      shot,
      { ...shot, words: 'The forest reopened to the public.' },
      { ...shot, words: 'At the entrance to the forest.' },
    ],
  ])[0];
  assert.equal(plan[0].forest, 'gate');
  assert.equal(plan[0].opened, false);
  assert.equal(plan.at(-1)?.opened, true);
  for (const forest of Object.keys(forestLabels) as (keyof typeof forestLabels)[]) {
    const draw = await theatre({ ...plan[0], forest });
    const start = Buffer.from(draw(0));
    assert.notDeepEqual(start, draw(100), forest);
  }
});
