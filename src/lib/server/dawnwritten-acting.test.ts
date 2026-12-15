import assert from 'node:assert/strict';
import { test } from 'node:test';
import { shotOptions, type FilmShot } from '../dawnwritten-story';
import { acting, bendArm } from './dawnwritten-acting';

const shot: FilmShot = {
  actor: 'both',
  action: 'offer',
  mood: 'joy',
  place: 'shop',
  camera: 'medium',
  prop: 'cup',
  caption: '',
};

test('the listener looks down before nodding and smiles after the offer', () => {
  const react = (t: number) => acting(shot, 0, t, true);
  const watching = react(1.18);
  const glance = react(1.43);
  assert.ok(glance.focus - watching.focus > 3);
  assert.ok(Math.abs(glance.pitch - watching.pitch) < 0.06);
  assert.ok(react(1.95).pitch - glance.pitch > 0.18);
  assert.ok(react(2.76).jaw > 0.5);
  assert.ok(react(3.87).smile > react(2.7).smile + 0.65);
  assert.ok(acting(shot, 0, 1.65, false).smile > react(1.65).smile);
  assert.ok(react(3.3).handToChest > 0.95);
});

test('the elbow maintains both bone lengths as the cup moves across the counter', () => {
  const distance = (a: number[], b: number[]) => Math.hypot(...a.map((x, i) => x - b[i]));
  for (const side of [-1, 1]) {
    let prev: number[] | undefined;
    for (let frame = 0; frame < 360; frame++) {
      const pose = acting(shot, 0, frame / 60, false);
      const shoulder = pose.body(side * 62, 42, -7);
      const [x, y, z] = pose.prop;
      const hand: [number, number, number] = [x + side * 27, y + 9 + side * 2, z + 10];
      const elbow = bendArm(shoulder, hand, side, 0);
      assert.ok(Math.abs(distance(elbow, shoulder) - 92) < 0.01);
      assert.ok(Math.abs(distance(elbow, hand) - 107) < 0.01);
      if (prev) assert.ok(distance(elbow, prev) < 4);
      prev = elbow;
    }
  }
});

test('each action keeps the upper body alive after the main movement and is deterministic on seek', () => {
  for (const action of Object.keys(shotOptions.action) as FilmShot['action'][]) {
    const act = (t: number) => acting({ ...shot, action, actor: 'lead' }, 1, t, false);
    const late = act(4.35);
    const settled = act(5.7);
    assert.notDeepEqual(late.body(60, 42, 0), settled.body(60, 42, 0));
    assert.deepEqual(late.body(60, 42, 0), act(4.35).body(60, 42, 0));
    assert.deepEqual(late.center, act(4.35).center);
    assert.deepEqual(late.body(0, 190, 0), settled.body(0, 190, 0));
    assert.notEqual(late.brow, settled.brow);
    assert.notEqual(late.jaw, settled.jaw);
    if (action === 'wave') assert.ok(act(2).wave > 0.99 && settled.wave === 0);
  }
});
