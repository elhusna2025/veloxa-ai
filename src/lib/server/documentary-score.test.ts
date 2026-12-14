import { test } from 'node:test';
import assert from 'node:assert/strict';
import { documentaryScore } from './documentary-score';

const frames = [250, 200, 300];
const score = () => documentaryScore(['Intro', 'Ending'], [2, 1], frames, 150, 5 * 24000);
function rms(pcm: Buffer) {
  let sum = 0;
  for (let i = 0; i < pcm.length; i += 2) sum += pcm.readInt16LE(i) ** 2;
  return Math.sqrt(sum / (pcm.length / 2));
}

test('score crosses clip boundaries identically on retry, keeps opening and fades through closing', () => {
  const mix = score();
  const parts = [...frames, 150].map((f) => mix(Buffer.alloc(f * 1920)));
  const pcm = Buffer.concat(parts);
  assert.equal(pcm.length, 36 * 48000);
  assert.ok(pcm.subarray(0, 3 * 48000).every((v) => v === 0));
  assert.ok(rms(parts[1]) > 300);
  assert.ok(rms(parts[3].subarray(0, 48000)) > 200);
  assert.ok(rms(pcm.subarray(-4800)) < 50);
  assert.deepEqual(pcm, score()(Buffer.alloc(pcm.length)));
  assert.throws(() => mix(Buffer.alloc(2)));
});

test('duck under narration while preserving voice level, sample count and input', () => {
  const input = Buffer.alloc(20 * 48000);
  for (let i = 0; i < input.length; i += 2) input.writeInt16LE(i % 4 ? -4500 : 4500, i);
  const out = score()(input);
  const delta = Buffer.alloc(out.length);
  for (let i = 0; i < out.length; i += 2) delta.writeInt16LE(out.readInt16LE(i) - input.readInt16LE(i), i);
  const unmasked = score()(Buffer.alloc(out.length));
  assert.ok(rms(delta) < 0.5 * rms(unmasked));
  assert.ok(rms(delta) > 0.4 * rms(unmasked));
  assert.equal(rms(input), 4500);
  assert.equal(out.length, input.length);
  assert.throws(() => documentaryScore([], [1], [], 0, 0));
});
