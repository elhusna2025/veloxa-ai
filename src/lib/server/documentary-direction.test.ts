import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { planDocumentary, shotLabel, type DirectedShot } from '../documentary-direction';
import { documentaryShots } from '../documentary-shots';
import type { YouTubeScriptBlock } from '../youtube-production';
import { documentaryName } from './youtube-animation';
import { renderDocumentaryClip } from './documentary-render';

function block(index: number, narration: string): YouTubeScriptBlock {
  return {
    index,
    chapter: 'Chapter',
    scenes: [
      {
        title: 'Scene',
        supporting: '',
        visual: '',
        narration,
        characterIds: [],
        lines: [{ speakerId: 'narrator', text: narration }],
      },
    ],
  };
}

const pair = (shot: DirectedShot) => shot.set + '/' + (shot.action === 'detail' ? shot.motif : shot.action);

test('direction follows narration, persists over chapter boundaries and matches recorded frame counts', () => {
  const blocks = [
    block(0, 'In a warehouse a wine buyer bids two hundred dollars.'),
    block(1, 'The bank stops the bidding and sets a floor.'),
    block(2, 'A porter moves the shipment through the warehouse.'),
    block(3, 'The reporter opened the newspaper and read the article.'),
  ];
  const lengths = [179, 202, 165, 213];
  const plan = planDocumentary(blocks, lengths);
  assert.deepEqual(plan.flat().map(pair), ['auction/bid', 'stage/auction', 'warehouse/pack', 'news/read']);
  assert.match(shotLabel(plan[0][0]), /Peserta/);
  assert.equal(plan[1][0].cast, false);
  assert.deepEqual(plan, planDocumentary(blocks, lengths));
  plan.forEach((shots, i) => {
    assert.deepEqual(
      shots.map(({ start, end, words }) => ({ start, end, words })),
      documentaryShots(blocks[i], [lengths[i]]).map(({ start, end, words }) => ({ start, end, words })),
    );
  });
});

test('repeating the same keywords never repeats a setup by changing just the camera or resetting at a chapter', () => {
  const blocks = Array.from({ length: 18 }, (_, i) =>
    block(i, 'A buyer at a vineyard bought wine bottles at the auction. '.repeat(14)),
  );
  const plan = planDocumentary(blocks).flat();
  assert.equal(plan.length, 144);
  assert.ok(plan.some((s) => s.cast));
  assert.ok(plan.some((s) => !s.cast));
  assert.ok(new Set(plan.map(pair)).size >= 12);
  for (const [i, shot] of plan.entries()) {
    assert.ok(!plan.slice(Math.max(0, i - 7), i).some((s) => pair(s) === pair(shot)));
    if (i) {
      assert.notEqual(shot.set, plan[i - 1].set);
      assert.notEqual(shot.action, plan[i - 1].action);
      assert.notEqual(shot.lens, plan[i - 1].lens);
    }
  }
});

test('unrelated stories do not inherit the winery and legacy clips use their original storage paths', () => {
  const plan = planDocumentary([block(0, 'The teacher entered the classroom to write on the board.')], [200]);
  assert.equal(pair(plan[0][0]), 'school/teach');
  assert.equal(plan[0][0].wineStory, false);
  assert.match(documentaryName(1), /^documentary-v1\//);
  assert.match(documentaryName(1, 2), /^documentary-v2\//);
});

test('the worker animates the studio cast and refuses mismatched shot timings', async () => {
  const scene = block(0, 'A buyer bids at the auction.');
  const [shots] = planDocumentary([scene], [10]);
  assert.equal(shots[0].cast, true);
  await assert.rejects(renderDocumentaryClip(scene, [9], 0, undefined, shots), /waktu rekaman/);
  const input = await renderDocumentaryClip(scene, [10], 0, undefined, shots);
  const frames = execFileSync(
    ffmpeg.path,
    ['-v', 'error', '-i', 'pipe:0', '-vf', 'scale=96:54', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1'],
    { input },
  );
  const size = 96 * 54 * 3;
  assert.equal(frames.length, size * 10);
  assert.notDeepEqual(frames.subarray(0, size), frames.subarray(-size));
});

test('different actions and returning sets change the rendered subject with lens preset, words and seed held constant', async () => {
  const { theatre } = await import('./documentary-theatre');
  const [[base]] = planDocumentary([block(0, 'Wine bottles in the cellar.')], [200]);
  const render = async (shot: Partial<DirectedShot>) => {
    const draw = await theatre({ ...base, emphasis: '', lens: 1, ...shot });
    return Buffer.from(draw(100));
  };
  for (const [a, b] of [
    [
      { set: 'shop', action: 'sample', cast: true },
      { set: 'shop', action: 'inspect', cast: true },
    ],
    [
      { set: 'kitchen', action: 'empty', cast: false, variant: 0 },
      { set: 'kitchen', action: 'empty', cast: false, variant: 1 },
    ],
    [
      { set: 'home', action: 'empty', cast: false },
      { set: 'cellar', action: 'empty', cast: false },
    ],
  ] as const) {
    const first = await render(a);
    const second = await render(b);
    // Ignore the backdrop and uniform colour grading. Count large changes in the centre.
    let changes = 0;
    for (let y = 200; y < 520; y += 4) {
      for (let x = 320; x < 960; x += 4) {
        const offset = (y * 1280 + x) * 3;
        if (Math.abs(first[offset] - second[offset]) > 45) changes++;
      }
    }
    assert.ok(changes > 250, 'Expected a visibly different foreground for ' + a.action + ' in ' + a.set);
  }
});
