import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dawnwrittenNarration, dawnwrittenOpening, mixScore } from './dawnwritten';

test('Dawnwritten score crosses the six-second cut without changing timeline or input', async () => {
  const { audio, ts, tail } = await dawnwrittenOpening();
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
