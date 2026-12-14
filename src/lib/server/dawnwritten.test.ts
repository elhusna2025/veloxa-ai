import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dawnwrittenNarration, dawnwrittenOpening, dawnwrittenTitleAsset, mixScore } from './dawnwritten';

const auction = 'December 2010. In a warehouse in Madison County, Virginia, a wine buyer bids two hundred dollars. Two dollars a case.';

test('only use story-specific props when the approved opener supports them', () => {
  assert.equal(dawnwrittenTitleAsset(auction), 'wine-auction.mpegts');
  assert.equal(dawnwrittenTitleAsset('At a football stadium during the World Cup.'), 'opening.mpegts');
  for (const text of ['', 'Jakarta. A Gojek driver waits outside a stadium.', 'A wine auction in Virginia.',
    auction.replace('2010', '2011'), auction.replace('Two dollars', 'Ten dollars')]) {
    assert.equal(dawnwrittenTitleAsset(text), null);
  }
});

test('unrelated stories keep the music on a neutral title card', async () => {
  const neutral = await dawnwrittenOpening('The first order came by phone.');
  const wine = await dawnwrittenOpening(auction);
  assert.equal(neutral.ts[0], 0x47);
  assert.ok(!neutral.ts.equals(wine.ts));
  assert.deepEqual(neutral.audio.subarray(0, 72 * 1920), wine.audio.subarray(0, 72 * 1920));
  assert.ok(!neutral.audio.equals(wine.audio));
  assert.deepEqual(neutral.tail, wine.tail);
});

test('Dawnwritten score crosses the six-second cut without changing timeline or input', async () => {
  const { audio, ts, tail } = await dawnwrittenOpening(auction);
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
