import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dawnwrittenNarration, dawnwrittenOpening, dawnwrittenTitleAsset, mixScore } from './dawnwritten';

const karura = 'Police stopped her at the entrance to Karura Forest in Nairobi.';
const noClip = async (): Promise<never> => { throw Error('A bespoke opener should not load the clip'); };
const auction = 'December 2010. In a warehouse in Madison County, Virginia, a wine buyer bids two hundred dollars. Two dollars a case.';

test('only use story-specific props when the approved opener supports them', () => {
  assert.equal(dawnwrittenTitleAsset(karura), 'karura.mpegts');
  assert.equal(dawnwrittenTitleAsset('A gate outside Nairobi.'), null);
  assert.equal(dawnwrittenTitleAsset('The entrance to a forest.'), null);
  assert.equal(dawnwrittenTitleAsset(auction), 'wine-auction.mpegts');
  assert.equal(dawnwrittenTitleAsset('At a football stadium during the World Cup.'), 'opening.mpegts');
  for (const text of ['', 'Jakarta. A Gojek driver waits outside a stadium.', 'A wine auction in Virginia.',
    auction.replace('2010', '2011'), auction.replace('Two dollars', 'Ten dollars')]) {
    assert.equal(dawnwrittenTitleAsset(text), null);
  }
});

function inspectFrames(ts: Buffer) {
  const hashes = execFileSync(ffmpeg.path, ['-v', 'error', '-f', 'mpegts', '-i', 'pipe:0',
    '-vf', 'scale=96:54', '-f', 'framemd5', 'pipe:1'], { input: ts, encoding: 'utf8' })
    .split('\n').filter(line => line.startsWith('0,')).map(line => line.split(',').at(-1));
  assert.equal(hashes.length, 150);
  assert.ok(new Set(hashes.slice(24, 130)).size > 70, 'The central shot must move after the title fade');
}

test('Karura has its own animated opening and six-second audio lead', async () => {
  const opening = await dawnwrittenOpening(karura, noClip);
  inspectFrames(opening.ts);
  assert.equal(opening.audio.length, 150 * 1920);
});

test('new stories use their own moving shot and keep the score intact', async () => {
  const animation = execFileSync(ffmpeg.path, ['-v', 'error', '-f', 'lavfi', '-i',
    'testsrc2=s=320x180:r=25:d=4', '-c:v', 'libx264', '-threads', '2', '-f', 'mpegts', 'pipe:1']);
  const neutral = await dawnwrittenOpening('The first order came by phone.', async () => ({ animation, sourceFrames: 100 }));
  inspectFrames(neutral.ts);
  const wine = await dawnwrittenOpening(auction, noClip);
  assert.equal(neutral.ts[0], 0x47);
  assert.ok(!neutral.ts.equals(wine.ts));
  assert.deepEqual(neutral.audio.subarray(0, 72 * 1920), wine.audio.subarray(0, 72 * 1920));
  assert.ok(!neutral.audio.equals(wine.audio));
  assert.deepEqual(neutral.tail, wine.tail);
});

test('Dawnwritten score crosses the six-second cut without changing timeline or input', async () => {
  const { audio, ts, tail } = await dawnwrittenOpening(auction, noClip);
  assert.equal(ts[0], 0x47);
  assert.equal(audio.length, 150 * 1920);
  assert.equal(tail.length, 5 * 48000);
  const voice = Buffer.alloc(6 * 48000);
  const mixed = mixScore(voice, tail);
  assert.deepEqual(mixed, Buffer.concat([tail, Buffer.alloc(48000)]));
  assert.equal(voice.some(Boolean), false);
});

test('natural takes keep all speech and add a longer pause after a chapter', async () => {
  const raw = Buffer.alloc(48000, 1);
  const speak = async () => raw;
  const a = await dawnwrittenNarration(['Two words'], false, speak);
  const b = await dawnwrittenNarration(['Two words'], true, speak);
  assert.deepEqual(a.pcm.subarray(4800, 52800), raw);
  assert.equal(b.pcm.length % 1920, 0);
  assert.ok(b.pcm.length > a.pcm.length);
  await assert.rejects(dawnwrittenNarration(['Silent'], false, async () => Buffer.alloc(48000)));
});
