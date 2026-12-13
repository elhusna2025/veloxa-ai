import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cinematicIdea } from './cinematic-idea';
import { example } from '../cinematic/director';
import { ApiError } from './http';
const body = {
  workspaceId: 'w',
  businessId: 'primary',
  idea: 'A late cup of coffee.',
  format: 'instagram',
  language: 'en',
  genre: 'drama',
};
function request(override: object = {}) {
  return new Request('https://localhost/api/veloxa/cinematic/', {
    method: 'POST',
    body: JSON.stringify({ ...body, ...override }),
  });
}
function setup() {
  const calls: string[] = [];
  const deps = {
    authorize: async () => ({ ref: { firestore: {} }, workspace: { ownerUid: 'a' }, user: { uid: 'a' } }),
    business: async () => {
      calls.push('check');
    },
    models: async () => ({ scriptModel: 'gpt-6-luna' }),
    reserve: async () => {
      calls.push('quota');
    },
    generate: async () => {
      calls.push('generate');
      return { plan: example(), usage: { input: 1, output: 1, usd: null } };
    },
  } as unknown as NonNullable<Parameters<typeof cinematicIdea>[1]>;
  return { deps, calls };
}
test('cinematic AI uses server model and checks business & quota before a suggestion', async () => {
  const { deps, calls } = setup();
  assert.equal((await cinematicIdea(request({ model: 'other' }), deps)).status, 400);
  assert.equal((await cinematicIdea(request({ businessId: '../other' }), deps)).status, 400);
  assert.deepEqual(calls, []);
  const response = await cinematicIdea(request(), deps);
  assert.equal(response.status, 200);
  const { film } = await response.json();
  assert.equal(film.format, 'instagram');
  assert.equal(film.scenes.length, 10);
  assert.deepEqual(calls, ['check', 'quota', 'generate']);
});
test('denied quota never starts generation', async () => {
  const { deps, calls } = setup();
  const response = await cinematicIdea(request(), {
    ...deps,
    reserve: async () => {
      throw new ApiError(429, 'Kuota habis.');
    },
  });
  assert.equal(response.status, 429);
  assert.deepEqual(calls, ['check']);
});
