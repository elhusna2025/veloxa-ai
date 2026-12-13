import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { YouTubeProduction } from './youtube-production';
import { filmProgress, isSavedFilmClip } from './dawnwritten-progress';

const job = {
  state: 'producing',
  completedScenes: 4,
  shortFilm: { seconds: 60, shots: Array.from({ length: 10 }, (_, i) => ({ at: 6 * i, label: 'Scene ' + i })) },
  progress: { attempts: 1, working: false, checkedAt: 5000 },
} as YouTubeProduction;

test('the active clip is not counted until stored and 100% animation still needs finalization', () => {
  const current = filmProgress(job);
  assert.equal(current.percent, 40);
  assert.equal(current.title, 'Menganimasikan adegan 5 dari 10');
  assert.equal(current.stage, 1);
  assert.equal(filmProgress({ ...job, completedScenes: -1 }).saved, 0);
  const merge = filmProgress({ ...job, completedScenes: 10 });
  assert.equal(merge.percent, 100);
  assert.equal(merge.stage, 2);
  assert.match(merge.title, /Menggabungkan/);
  assert.equal(filmProgress({ ...job, completedScenes: 10, state: 'ready' }).stage, 3);
});
test('retry, paused, manual recovery and running are distinct', () => {
  assert.equal(filmProgress({ ...job, retryAt: 6100 }).retry, 6100);
  assert.equal(filmProgress({ ...job, retryAt: 6100 }).running, false);
  assert.equal(filmProgress({ ...job, retryAt: 4500 }).running, true);
  assert.equal(filmProgress({ ...job, retryAt: 6100, state: 'cancelled' }).retry, null);
  assert.equal(filmProgress({ ...job, state: 'attention' }).title, 'Produksi tertahan');
});
test('private previews serve only committed film slots in the current production', () => {
  const film = { state: 'producing', filmPlan: { shots: job.shortFilm!.shots }, renderIndex: 4 };
  assert.ok(isSavedFilmClip(film, 'film-3.mp4'));
  assert.ok(isSavedFilmClip({ ...film, state: 'cancelled' }, 'film-0.mp4'));
  for (const name of ['film-4.mp4', 'film-03.mp4', 'film--1.mp4', '../film-3.mp4', 'film-3.mp4?test', 'final.mp4'])
    assert.equal(isSavedFilmClip(film, name), false);
  assert.equal(isSavedFilmClip({ ...film, filmPlan: undefined }, 'film-1.mp4'), false);
  assert.equal(isSavedFilmClip({ ...film, state: 'ready' }, 'film-1.mp4'), false);
  assert.equal(isSavedFilmClip({ ...film, renderIndex: 12 }, 'film-10.mp4'), false);
});
