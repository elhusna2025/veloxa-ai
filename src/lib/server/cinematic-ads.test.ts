import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cinematicAdApi } from './cinematic-ads';
import { ApiError } from './http';
const voice = {
  action: 'voice',
  voice: { language: 'id-ID', speaker: 'Kore', tone: 'warm' },
  lines: ['Apa?', 'Cek stok.', 'Coba.'],
};
const plan = {
  action: 'plan',
  brief: {
    name: 'Shop',
    audience: 'Merchants',
    features: 'Stock and cash',
    cta: 'Get started',
    destination: '',
    genre: 'problem',
    screens: ['Stock'],
    language: 'en-US',
    duration: 15,
  },
};
function run(params: object, calls: string[], owner = 'a', quota = true) {
  const req = new Request('https://localhost/api/veloxa/cinematic-ads/', {
    method: 'POST',
    body: JSON.stringify({ workspaceId: 'w', businessId: 'primary', ...params }),
  });
  return cinematicAdApi(req, {
    authorize: async () => ({ ref: { firestore: {} }, workspace: { ownerUid: owner }, user: { uid: 'a' } }),
    business: async () => {
      calls.push('business');
    },
    models: async () => ({ scriptModel: 'test' }),
    reserve: async () => {
      calls.push('quota');
      if (!quota) throw new ApiError(429, 'Kuota habis.');
    },
    speak: async () => {
      calls.push('speak');
      return { clips: [] };
    },
    plan: async () => {
      calls.push('plan');
      return { scenes: [] };
    },
  } as unknown as NonNullable<Parameters<typeof cinematicAdApi>[1]>);
}
test('business access and quota precede planning and speech synthesis', async () => {
  for (const args of [plan, voice]) {
    const calls: string[] = [];
    assert.equal((await run(args, calls, 'other')).status, 403);
    assert.equal((await run({ ...args, businessId: '../other' }, calls)).status, 400);
    assert.equal((await run({ ...args, assetUrl: 'https://example.test' }, calls)).status, 400);
    assert.deepEqual(calls, []);
    assert.equal((await run(args, calls, 'a', false)).status, 429);
    assert.deepEqual(calls, ['business', 'quota']);
    calls.length = 0;
    const res = await run(args, calls);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Cache-Control'), 'no-store');
    assert.deepEqual(calls, ['business', 'quota', args === plan ? 'plan' : 'speak']);
  }
});
