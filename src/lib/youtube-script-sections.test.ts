import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scriptSections } from './youtube-script-sections';

const blocks = ['School', ' SCHOOL ', 'Family', 'School'].map((chapter, index) => ({
  chapter, index, scenes: [{ narration: 'Scene ' + index }]
})) as Parameters<typeof scriptSections>[0]['blocks'];

test('group adjacent chapter headings without losing narration, edits or real times', () => {
  const rows = scriptSections({blocks, openingFrames: 150, sceneFrames: [250, 500, 750, 250], state:'ready'});
  assert.deepEqual(rows.map(r => r.heading), ['School', '', 'Family', 'School']);
  assert.deepEqual(rows.map(r => r.time), ['00:06–00:16', '00:16–00:36', '00:36–01:06', '01:06–01:16']);
  assert.equal(rows[1].block, blocks[1]);
  assert.equal(rows[1].preview, 'Scene 1');
});

test('no invented times during review or on incomplete timelines', () => {
  for (const state of ['script_review', 'ready'] as const)
    assert.ok(scriptSections({blocks, state, sceneFrames:[250]}).every(r => !r.time));
});
