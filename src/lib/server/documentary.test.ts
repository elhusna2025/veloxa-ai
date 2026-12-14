import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { documentaryShots } from '../documentary-shots';
import { dawnwrittenChannelId } from '../dawnwritten-story';
import { productionProgress, visualMode, type YouTubeProduction, type YouTubeScriptBlock } from '../youtube-production';
import { joinDocumentaryParts, renderDocumentaryClip } from './documentary-render';

const block: YouTubeScriptBlock = {
  index: 0,
  chapter: 'The auction',
  scenes: [
    'The wine buyer came to the warehouse. The entire lot cost two hundred dollars.',
    'There was an auction that day. The bank put a floor under the price.',
    'Beyond the vineyard a road ran up to the estate. It was a long journey.',
    'On a table stood a bottle. In the room someone had kept a ledger.',
  ].map((narration) => ({
    title: 'The auction',
    supporting: 'Virginia',
    visual: 'Wine',
    characterIds: [],
    narration,
    lines: [{ speakerId: 'narrator', text: narration }],
  })),
};

test('four narration passages have eight visual cuts per nominal minute, recalculated on the audio clock', () => {
  const shots = documentaryShots(block);
  assert.equal(shots.length, 8);
  assert.deepEqual(shots, documentaryShots(block));
  assert.equal(shots.map((s) => s.words).join(' '), block.scenes.map((scene) => scene.narration).join(' '));
  assert.ok(new Set(shots.map((s) => s.motif)).size >= 5);
  const timed = documentaryShots(block, [265, 325, 410, 420]);
  assert.equal(timed.length, 7);
  assert.equal(timed.at(-1)?.end, 1420);
  timed.forEach((shot, i) => {
    assert.equal(shot.start, i === 0 ? 0 : timed[i - 1].end);
    assert.ok(Math.abs(shot.end - shot.start - 200) <= 4);
  });
  assert.equal(documentaryShots(block, [12, 12, 12, 12]).length, 1);
});

test('do not turn a price split by a cut into a smaller price', () => {
  const shots = documentaryShots(
    { ...block, scenes: [{ ...block.scenes[0], narration: 'The buyer paid two hundred dollars in cash.' }] },
    [400],
  );
  assert.equal(shots[0].emphasis, 'two hundred dollars');
  assert.equal(shots[1].emphasis, '');
});

test('review estimates remain separate from completed camera shots, attached clips and legacy images', () => {
  const job: YouTubeProduction = {
    id: 'demo',
    revision: 1,
    createdAt: 0,
    updatedAt: 0,
    state: 'script_review',
    settings: {
      topic: 'Virginia auction',
      delivery: 'Calm',
      direction: '',
      voice: 'achird',
      minutes: 1,
      characters: [],
      kind: 'video',
      language: 'en-US',
    },
    blocks: [block],
    completedScenes: 0,
  };
  assert.equal(visualMode(job), 'images');
  assert.equal(
    visualMode({ ...job, settings: { ...job.settings, language: 'id-ID' } }, dawnwrittenChannelId),
    'images',
  );
  assert.equal(visualMode({ ...job, settings: { ...job.settings, kind: 'short' } }, dawnwrittenChannelId), 'images');
  const step = (item: YouTubeProduction) =>
    productionProgress(item, dawnwrittenChannelId).steps.find((s) => s.id === 'images')!;
  assert.equal(step(job).total, 8);
  assert.equal(step(job).done, 0);
  assert.equal(step({ ...job, animationAvailable: true }).done, 4);
  const started = {
    ...job,
    documentary3d: true,
    state: 'producing' as const,
    sceneFrames: [180, 435, 510, 375],
    progress: { audio: 1, images: 1, rendered: 0, characters: 0, attempts: 0, working: false, checkedAt: 1 },
  };
  assert.equal(step(started).done, 0);
  started.progress.images = 2;
  assert.equal(step(started).done, 3);
  started.progress.images = 4;
  assert.equal(step(started).done, 8);
  assert.equal(visualMode({ ...job, state: 'ready' }, dawnwrittenChannelId), 'images');
});

test('encode a continuous camera move across two narration passages with the requested frame counts', async () => {
  const short = { ...block, scenes: block.scenes.slice(0, 2) };
  const raw = [];
  for (const [index, count] of [12, 13].entries()) {
    const input = index
      ? await joinDocumentaryParts([
          await renderDocumentaryClip(short, [12, 13], index, { offset: 0, length: 6 }),
          await renderDocumentaryClip(short, [12, 13], index, { offset: 6, length: 7 }),
        ])
      : await renderDocumentaryClip(short, [12, 13], index);
    const frames = execFileSync(
      ffmpeg.path,
      ['-v', 'error', '-i', 'pipe:0', '-vf', 'scale=64:36', '-pix_fmt', 'rgb24', '-f', 'rawvideo', 'pipe:1'],
      { input },
    );
    assert.equal(frames.length, 64 * 36 * 3 * count);
    raw.push(frames);
  }
  assert.notDeepEqual(raw[0].subarray(0, 64 * 36 * 3), raw[1].subarray(-64 * 36 * 3));
  await assert.rejects(renderDocumentaryClip(short, [12, 0], 1));
});
