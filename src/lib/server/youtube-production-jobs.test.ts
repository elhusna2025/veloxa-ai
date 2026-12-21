import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { Store } from './youtube-production-test-store';
import { blankBusinessProfile } from '../business-context';
import { runYouTubeProductionStep, youtubeProductionApi } from './youtube-production-jobs';
import type { requireWorkspace } from './auth';
import type { YouTubeProductionSettings, YouTubeScriptBlock } from '../youtube-production';

function fixture() {
  const store = new Store(), workspaceId = 'youtube-production-test';
  const workspaceRef = store.collection('workspaces').doc(workspaceId);
  store.rows.set(workspaceRef.path, { ownerUid: 'owner', snapshotJson: JSON.stringify({ brand: blankBusinessProfile(workspaceId, 'primary', 'Dafini Code') }) });
  const authorize = (async () => ({ user: { uid: 'owner' }, workspace: (await workspaceRef.get()).data(), ref: workspaceRef, workspaceId })) as unknown as typeof requireWorkspace;
  const url = `https://veloxa.example.test/api/veloxa/youtube/productions/?workspaceId=${workspaceId}&businessId=primary`;
  const id = randomUUID();
  const settings = { kind: 'short', minutes: 1, topic: 'Mengenal catatan usaha yang mudah dipahami', voice: 'marin' };
  const deps = { authorize, allowWorkspace: () => true, models: async () => ({}) };
  const request = (body?: object) => new Request(url, body ? { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } } : {});
  const create = (patch: object = {}) => youtubeProductionApi(request({ id, settings: { ...settings, ...patch } }), undefined, deps);
  const action = (body: object) => youtubeProductionApi(request(body), id, deps);
  const jobRef = () => {
    const key = [...store.rows.keys()].find(key => /^private_youtube_productions\/[^/]+$/.test(key))!;
    return store.collection('private_youtube_productions').doc(key.split('/')[1]);
  };
  return { store, deps, create, action, jobRef, workspaceRef, id, request };
}
function block(index = 0): YouTubeScriptBlock {
  return { index, chapter: 'Memulai dengan satu catatan', scenes: Array.from({ length: 4 }, () => {
    const narration = 'Mari kita pahami langkah pertama dengan contoh sederhana agar setiap orang mengetahui alasan dan tujuan sebelum mencoba cara yang sama pada kegiatan usaha mereka sendiri hari ini.';
    return { title: 'Mulai dari catatan usaha', supporting: 'Pahami manfaat lewat contoh sederhana.', narration, visual: 'Seorang pengelola memeriksa catatan transaksi di meja usaha.', characterIds: [], lines: [{ speakerId: 'narrator', text: narration }] };
  }) };
}
test('lost create response reuses the production, rejects changed intent and isolates scopes', async () => {
  const f = fixture();
  assert.equal((await f.create()).status, 200);
  const count = f.store.rows.size;
  assert.equal((await f.create()).status, 200); assert.equal(f.store.rows.size, count);
  assert.equal((await f.create({ topic: 'Topik lain yang belum disetujui' })).status, 409);
  const other = new Request(f.request().url.replace('businessId=primary', 'businessId=b_' + randomUUID()));
  assert.equal((await youtubeProductionApi(other, f.id, f.deps)).status, 409);
});
test('script retries preserve the outline and wait for explicit script approval before paid media', async () => {
  const f = fixture(); await f.create();
  const ref = f.jobRef() as unknown as FirebaseFirestore.DocumentReference;
  let calls = 0;
  const deps = { reserve: async () => ({ mode: 'standard' as const, day: '2026-11-22', used: 1, dailyLimit: 3 }),
    plan: async () => { calls++; return { title: 'Catatan Usaha yang Terarah', description: 'Contoh sederhana.', chapters: ['Mulai dari satu catatan'] }; },
    script: async () => { throw new Error('Temporary provider timeout'); } };
  await runYouTubeProductionStep(ref, deps);
  assert.equal((await f.jobRef().get()).data()?.state, 'scripting');
  await runYouTubeProductionStep(ref, deps);
  let saved = (await f.jobRef().get()).data()!;
  assert.equal(saved.state, 'scripting'); assert.equal(saved.scriptIndex, 0); assert.ok(Number(saved.retryAt) > Date.now());
  f.store.rows.set(f.jobRef().path, { ...saved, nextRunAt: 0 });
  await runYouTubeProductionStep(ref, { ...deps, script: async () => block() });
  saved = (await f.jobRef().get()).data()!;
  assert.equal(calls, 1); assert.equal(saved.state, 'script_review'); assert.equal(saved.imageIndex, 0);
  await runYouTubeProductionStep(ref, deps); assert.equal((await f.jobRef().get()).data()?.state, 'script_review');
  const stale = await f.action({ action: 'approve_script', revision: Number(saved.revision) - 1, confirmed: true }); assert.equal(stale.status, 409);
  const accepted = await f.action({ action: 'approve_script', revision: saved.revision, confirmed: true }); assert.equal(accepted.status, 200);
  assert.equal((await f.jobRef().get()).data()?.state, 'producing');
});
test('cast approval is separate and owner changes fence off queued AI work', async () => {
  const f = fixture(); await f.create({ characters: [{ id: 'actor_1', name: 'Rani', appearance: 'Perempuan berambut pendek dan memakai kemeja biru.', voice: 'coral', delivery: 'Tenang' }] });
  const ref = f.jobRef() as unknown as FirebaseFirestore.DocumentReference;
  const saved = (await f.jobRef().get()).data()!;
  f.store.rows.set(f.jobRef().path, { ...saved, state: 'script_review', scriptIndex: 1, outline: { title: 'Judul', description: '', chapters: ['Awal'] } });
  assert.equal((await f.action({ action: 'approve_script', revision: saved.revision, confirmed: true })).status, 200);
  assert.equal((await f.jobRef().get()).data()?.state, 'characters');
  let called = false;
  f.store.rows.set(f.workspaceRef.path, { ...f.store.rows.get(f.workspaceRef.path), ownerUid: 'someone-else' });
  await runYouTubeProductionStep(ref, { plan: async () => { called = true; throw new Error(); } });
  assert.equal(called, false); assert.equal((await f.jobRef().get()).data()?.state, 'attention');
});

test('a rejected cast reference gets a new version without changing speaker IDs or replaying the script', async () => {
  const f = fixture(); await f.create({ characters: [{ id: 'actor_1', name: 'Rani', appearance: 'Perempuan berambut pendek dengan kemeja biru.', voice: 'coral', delivery: 'Hangat' }] });
  const saved = (await f.jobRef().get()).data()!;
  f.store.rows.set(f.jobRef().path, { ...saved, state: 'character_review', scriptIndex: 1, portraitIndex: 1 });
  const response = await f.action({ action: 'revise_character', revision: saved.revision, characterId: 'actor_1', appearance: 'Perempuan berambut panjang dengan kemeja biru.', voice: 'sage', delivery: 'Tenang dan ekspresif', confirmed: true });
  assert.equal(response.status, 200);
  const result = (await f.jobRef().get()).data()!;
  assert.equal(result.state, 'characters'); assert.equal(result.portraitIndex, 0); assert.equal(result.scriptIndex, 1);
  assert.equal((result.characterVersions as Record<string, number>).actor_1, 2);
  const settings = result.settings as YouTubeProductionSettings;
  assert.equal(settings.characters[0].id, 'actor_1'); assert.equal(settings.characters[0].name, 'Rani'); assert.equal(settings.characters[0].voice, 'sage');
});

test('manual recovery requeues the same checkpoints without holding navigation for AI work', async () => {
  const f = fixture(); await f.create();
  const saved = (await f.jobRef().get()).data()!;
  f.store.rows.set(f.jobRef().path, { ...saved, state: 'attention', scriptIndex: 1, imageIndex: 2,
    audioIndex: 0, attempts: 8, nextRunAt: Number.MAX_SAFE_INTEGER,
    outline: { title: 'Judul tersimpan', description: '', chapters: ['Awal'] } });
  const quotaRows = [...f.store.rows.keys()].filter(key => key.includes('quotas/'));
  let response = await f.action({ action: 'resume', revision: saved.revision, confirmed: true });
  assert.equal(response.status, 200);
  let current = (await f.jobRef().get()).data()!;
  assert.equal(current.state, 'producing'); assert.equal(current.imageIndex, 2); assert.equal(current.scriptIndex, 1);
  assert.equal(current.lease, null); assert.equal(current.attempts, 0); assert.ok(Number(current.nextRunAt) <= Date.now());
  f.store.rows.set(f.jobRef().path, { ...current, attempts: 2, retryAt: Date.now() + 60_000, nextRunAt: Date.now() + 60_000 });
  response = await f.action({ action: 'retry_now', revision: current.revision, confirmed: true });
  assert.equal(response.status, 200);
  current = (await f.jobRef().get()).data()!;
  assert.equal(current.imageIndex, 2); assert.equal(current.attempts, 2); assert.equal(current.lease, null);
  assert.deepEqual([...f.store.rows.keys()].filter(key => key.includes('quotas/')), quotaRows);
  assert.equal((await f.action({ action: 'retry_now', revision: saved.revision, confirmed: true })).status, 409);
});

test('reviewing a variable scene script updates its manifest before any paid media', async () => {
  const f = fixture(); await f.create();
  const ref = f.jobRef() as unknown as FirebaseFirestore.DocumentReference;
  const words = block().scenes.flatMap(scene => scene.narration.split(' '));
  const make = (count: number) => ({ ...block(), scenes: Array.from({ length: count }, (_, index) => {
    const narration = words.slice(Math.floor(words.length * index / count), Math.floor(words.length * (index + 1) / count)).join(' ');
    return { ...block().scenes[0], narration, lines: [{ speakerId: 'narrator', text: narration }] };
  }) });
  await runYouTubeProductionStep(ref, { reserve: async () => ({ mode: 'standard', day: '2026-11-22', used: 1, dailyLimit: 3 }), plan: async () => ({ title: 'Judul', description: '', chapters: ['Awal'] }) });
  await runYouTubeProductionStep(ref, { script: async () => make(6) });
  let saved = (await f.jobRef().get()).data()!;
  assert.deepEqual(saved.sceneCounts, [6]);
  const edited = await f.action({ action: 'edit', revision: saved.revision, index: 0, block: { scenes: make(9).scenes } });
  assert.equal(edited.status, 200);
  saved = (await f.jobRef().get()).data()!;
  assert.deepEqual(saved.sceneCounts, [9]); assert.equal(saved.imageIndex, 0); assert.equal(saved.audioIndex, 0);
});

test('new Shorts and long videos both opt into full-frame narrative production for unrelated topics', async () => {
  for (const [kind, minutes, topic] of [['short', 1, 'Membuat kopi susu di kafe'], ['video', 15, 'Cerita petugas panggung saat konser']] as const) {
    const f = fixture();
    assert.equal((await f.create({ kind, minutes, topic })).status, 200);
    assert.equal((await f.jobRef().get()).data()?.narrativeComposition, true);
  }
});

test('revision notes return an unsaved proposal only while reviewing the matching revision', async () => {
  const f = fixture(); await f.create();
  const ref = f.jobRef(), job = (await ref.get()).data()!;
  const original = block();
  f.store.rows.set(ref.path, { ...job, state: 'script_review', scriptIndex: 1, outline: { title: 'Catatan', chapters: [original.chapter], description: '' } });
  f.store.rows.set(ref.path + '/blocks/000', original);
  const input = { action: 'suggest_edit', index: 0, revision: job.revision, note: 'Perjelas pembukaan', block: { scenes: original.scenes } };
  let calls = 0;
  const deps = { ...f.deps, suggest: async () => { calls++; return { ...original, scenes: original.scenes.map(s => ({ ...s, title: 'Pembuka baru' })) }; } };
  const response = await youtubeProductionApi(f.request(input), f.id, deps);
  assert.equal(response.status, 200);
  assert.equal((await response.json()).proposal.scenes[0].title, 'Pembuka baru');
  assert.deepEqual(f.store.rows.get(ref.path + '/blocks/000'), original);
  assert.equal(f.store.rows.get(ref.path)?.revision, job.revision);
  assert.equal((await youtubeProductionApi(f.request({ ...input, revision: -1 }), f.id, deps)).status, 409);
  f.store.rows.set(ref.path, { ...job, state: 'producing' });
  assert.equal((await youtubeProductionApi(f.request(input), f.id, deps)).status, 409);
  assert.equal(calls, 1);
});

test('paste preserves timed narration in a separate review draft and acquires the guard only on approval', async () => {
  const f = fixture();
  await f.create();
  const id = randomUUID();
  const text = '**Menit 1 — Pembuka**\nNarator: Siapa dia?\nVisual: Pintu kedai masih tertutup.\n01:00–02:00 — Jawaban\nHari itu, ia datang kembali.';
  const input = { id, settings: { kind: 'video', minutes: 2, genre: 'true_story', topic: 'Kisah kedai kecil', voice: 'achird' }, scriptText: text };
  const create = (scriptText: string) => youtubeProductionApi(f.request({ ...input, scriptText }), undefined, f.deps);
  const first = await create(text);
  assert.equal(first.status, 200);
  const { production } = await first.json();
  assert.equal(production.state, 'script_review');
  assert.equal(production.openingFrames, undefined);
  assert.deepEqual(production.blocks.map((b: YouTubeScriptBlock) => b.scenes[0].narration), ['Siapa dia?', 'Hari itu, ia datang kembali.']);
  assert.match(production.blocks[0].scenes[0].visual, /Pintu kedai/);
  assert.equal((await create(text)).status, 200);
  assert.equal((await create(text + ' Lagi.')).status, 409);
  assert.equal((await create(text.replace('01:00–02:00', '02:00–03:00'))).status, 400);
  const action = (body: object) => youtubeProductionApi(f.request(body), id, f.deps);
  assert.equal((await action({ action: 'approve_script', revision: 1, confirmed: true })).status, 400);
  for (let index = 0; index < 2; index++) {
    assert.equal((await action({ action: 'edit', revision: index + 1, index, block: { scenes: block(index).scenes } })).status, 200);
  }
  assert.equal((await action({ action: 'approve_script', revision: 3, confirmed: true })).status, 409);
  assert.equal((await f.action({ action: 'stop', revision: 1, confirmed: true })).status, 200);
  assert.equal((await action({ action: 'approve_script', revision: 3, confirmed: true })).status, 200);
  const key = (await f.workspaceRef.collection('youtube_production_guards').doc('primary').get()).data()?.jobKey as string;
  const ref = f.store.collection('private_youtube_productions').doc(key);
  assert.equal((await ref.get()).data()?.openingFrames, 150);
  let reserved = 0;
  await runYouTubeProductionStep(ref as unknown as FirebaseFirestore.DocumentReference, { reserve: async () => {
    reserved++; return { mode: 'standard', day: '2026-11-28', used: 1, dailyLimit: 3 };
  } });
  assert.equal(reserved, 1);
  assert.equal((await ref.get()).data()?.importQuotaPending, false);
});

test('stop with a stale displayed revision revokes in-flight work and repeated stops do not restart it', async () => {
  const f = fixture();
  await f.create();
  const ref = f.jobRef() as unknown as FirebaseFirestore.DocumentReference;
  let calls = 0;
  const deps = {
    reserve: async () => ({ mode: 'standard' as const, day: '2026-11-28', used: 1, dailyLimit: 3 }),
    plan: async () => {
      calls++;
      assert.equal((await f.action({ action: 'stop', confirmed: true, revision: 0 })).status, 200);
      return { title: 'Late result', description: '', chapters: ['Late result'] };
    },
  };
  await runYouTubeProductionStep(ref, deps);
  const stopped = (await f.jobRef().get()).data()!;
  assert.equal(stopped.state, 'cancelled');
  assert.equal(stopped.lease, null);
  assert.equal(stopped.outline, undefined);
  assert.equal(stopped.nextRunAt, Number.MAX_SAFE_INTEGER);
  assert.equal((await f.action({ action: 'stop', confirmed: true, revision: 0 })).status, 200);
  await runYouTubeProductionStep(ref, deps);
  assert.equal((await f.jobRef().get()).data()?.revision, stopped.revision);
  assert.equal(calls, 1);
});

test('resume from stop keeps approvals, legacy checkpoints and the single active production guard', async () => {
  for (const stage of ['script_review', 'characters', 'character_review', 'producing'] as const) {
    const f = fixture(); await f.create();
    const ref = f.jobRef(), saved = (await ref.get()).data()!;
    f.store.rows.set(ref.path, { ...saved, state: stage, imageIndex: stage === 'producing' ? 10 : 0 });
    await f.action({ action: 'stop', revision: saved.revision, confirmed: true });
    const stopped = (await ref.get()).data()!;
    assert.equal(stopped.stoppedFrom, stage);
    assert.equal((await f.action({ action: 'resume', revision: stopped.revision, confirmed: true })).status, 200);
    const resumed = (await ref.get()).data()!;
    assert.equal(resumed.state, stage);
    assert.equal(resumed.imageIndex, stopped.imageIndex);
    assert.equal(resumed.nextRunAt === Number.MAX_SAFE_INTEGER, stage.endsWith('review'));
  }
  const f = fixture(); await f.create();
  const ref = f.jobRef(), saved = (await ref.get()).data()!;
  const stopped = { ...saved, state: 'cancelled', outline: { title: 'Draf', chapters: ['Awal'] }, scriptIndex: 1, imageIndex: 10 };
  f.store.rows.set(ref.path, stopped);
  const guard = f.workspaceRef.collection('youtube_production_guards').doc('primary');
  f.store.rows.set(guard.path, { jobKey: 'other' });
  f.store.rows.set('private_youtube_productions/other', { state: 'producing' });
  const resume = () => f.action({ action: 'resume', revision: saved.revision, confirmed: true });
  assert.equal((await resume()).status, 409);
  assert.equal((await ref.get()).data()?.state, 'cancelled');
  f.store.rows.set('private_youtube_productions/other', { state: 'ready' });
  assert.equal((await resume()).status, 200);
  assert.equal((await ref.get()).data()?.imageIndex, 10);
  assert.equal((await ref.get()).data()?.state, 'producing');
  f.store.rows.set(ref.path, { ...stopped, imageIndex: 0 });
  assert.equal((await resume()).status, 200);
  assert.equal((await ref.get()).data()?.state, 'script_review');
});

test('long-video thumbnails accept only a saved proposal after approval and freeze on submission', async () => {
  const f = fixture();
  await f.create({ kind: 'video', minutes: 5 });
  const ref = f.jobRef(), job = (await ref.get()).data()!;
  const id = randomUUID(), thumbnails = { options: [id, randomUUID()], selected: null };
  const select = () => f.action({ action: 'select_thumbnail', id });
  f.store.rows.set(ref.path, { ...job, thumbnails, state: 'script_review' });
  assert.equal((await select()).status, 409);
  f.store.rows.set(ref.path, { ...job, thumbnails, state: 'ready' });
  assert.equal((await f.action({ action: 'select_thumbnail', id: randomUUID() })).status, 409);
  assert.equal((await select()).status, 200);
  assert.deepEqual((await ref.get()).data()?.thumbnails, { ...thumbnails, selected: id });
  f.store.rows.set(ref.path, { ...job, thumbnails, state: 'ready', thumbnailSubmitted: true });
  assert.equal((await select()).status, 409);
});

test('new video defaults follow the connected channel and stale channel choices cannot be saved', async () => {
  const f = fixture();
  const connection = f.workspaceRef.collection('private_youtube_connections').doc('primary');
  const channelId = 'UC' + 'A'.repeat(22);
  f.store.rows.set(connection.path, { channelId, handle: '@Dawnwritten' });
  const list = async () => (await (await youtubeProductionApi(f.request(), undefined, f.deps)).json()).defaults;
  assert.equal((await list()).language, 'en-US');
  const settings = { kind: 'short', minutes: 1, topic: 'A decision at dawn', voice: 'achird', language: 'id-ID' };
  const post = (id: string) => youtubeProductionApi(f.request({ id, settings, channelId, scriptText: 'Minute 1 — Opening\nNarrator: One morning.' }), undefined, f.deps);
  assert.equal((await post(f.id)).status, 200);
  assert.deepEqual(await list(), { channelId, language: 'id-ID', voice: 'achird' });
  f.store.rows.set(connection.path, { channelId: 'UC' + 'B'.repeat(22), handle: '@another' });
  assert.equal((await post(randomUUID())).status, 409);
  assert.equal((await list()).voice, null);
});

test('YouTube Studio gates unapproved workspaces, enforces plan duration limits, and advances nextRunAt while leased', async () => {
  const f = fixture();
  const blocked = await youtubeProductionApi(f.request(), undefined, { authorize: f.deps.authorize, models: f.deps.models });
  assert.equal(blocked.status, 403);

  f.store.rows.set(f.workspaceRef.path, {
    ...f.store.rows.get(f.workspaceRef.path),
    subscriptionPlanId: 'free_trial',
  });
  const longDenied = await f.create({ kind: 'video', minutes: 15, topic: 'Cerita usaha lima belas menit penuh' });
  assert.equal(longDenied.status, 403);
  const shortAllowed = await f.create({ kind: 'short', minutes: 1, topic: 'Cerita usaha satu menit singkat' });
  assert.equal(shortAllowed.status, 200);

  const ref = f.jobRef() as unknown as FirebaseFirestore.DocumentReference;
  const startedAt = Date.now();
  await runYouTubeProductionStep(ref, {
    reserve: async () => ({ mode: 'standard', day: '2026-12-01', used: 1, dailyLimit: 3 }),
    plan: async () => {
      const leased = (await f.jobRef().get()).data()!;
      assert.ok(Number(leased.nextRunAt) >= startedAt + 200_000);
      assert.ok(leased.lease && typeof leased.lease === 'object');
      return { title: 'Judul', description: '', chapters: ['Awal'] };
    },
  });
});

test('YouTube Studio honors Super Admin global plan and workspace maxYoutubeMinutes overrides', async () => {
  const f = fixture();
  f.store.rows.set(f.workspaceRef.path, {
    ...f.store.rows.get(f.workspaceRef.path),
    subscriptionPlanId: 'starter_500k',
  });
  const readMax = async () => (await (await youtubeProductionApi(f.request(), undefined, f.deps)).json()).maxMinutes;
  const createWithId = (minutes: number) => youtubeProductionApi(
    f.request({ id: randomUUID(), settings: { kind: 'video', minutes, topic: `Cerita usaha berdurasi ${minutes} menit penuh`, voice: 'marin' } }),
    undefined,
    f.deps,
  );

  // Default Starter cap is 15 minutes.
  assert.equal(await readMax(), 15);
  const deniedDefault = await createWithId(26);
  assert.equal(deniedDefault.status, 403);
  assert.match((await deniedDefault.json()).error, /15 menit/);

  // Global Super Admin plan override expands Starter to 30 minutes.
  f.store.rows.set('private_admin_settings/global', {
    plans: { starter_500k: { dailyDraftLimit: 3, monthlyPublicationLimit: 20, dailyPublicationLimit: null, maxYoutubeMinutes: 30 } },
  });
  assert.equal(await readMax(), 30);
  const deniedOverPlan = await createWithId(31);
  assert.equal(deniedOverPlan.status, 403);
  assert.match((await deniedOverPlan.json()).error, /30 menit/);

  // Explicit workspace override takes precedence even when dailyDraftLimit is unlimited.
  f.store.rows.set(`private_admin_settings/workspace_${f.workspaceRef.id}`, {
    quota: { dailyDraftLimit: null, maxYoutubeMinutes: 45 },
  });
  assert.equal(await readMax(), 45);
  const deniedWorkspace = await createWithId(46);
  assert.equal(deniedWorkspace.status, 403);
  assert.match((await deniedWorkspace.json()).error, /workspace ini adalah 45 menit/);

  // Workspace unlimited override (null) unlocks up to technical max (120 minutes).
  f.store.rows.set(`private_admin_settings/workspace_${f.workspaceRef.id}`, {
    quota: { maxYoutubeMinutes: null },
  });
  assert.equal(await readMax(), 120);
  const allowedLong = await createWithId(120);
  assert.equal(allowedLong.status, 200);
});

test('English narration is burned into newly approved Dawnwritten videos only', async () => {
  for (const channelId of ['UCHTF6shon-AlcxPVT6-xUVw', 'UC' + 'B'.repeat(22)]) {
    const f = fixture();
    const connection = f.workspaceRef.collection('private_youtube_connections').doc('primary');
    f.store.rows.set(connection.path, { channelId });
    await f.create({ language: 'en-US' });
    const ref = f.jobRef();
    f.store.rows.set(ref.path, { ...f.store.rows.get(ref.path), state: 'script_review', scriptIndex: 1 });
    assert.equal((await f.action({ action: 'approve_script', revision: 1, confirmed: true })).status, 200);
    assert.equal(f.store.rows.get(ref.path)?.burnInEnglishCaptions, channelId === 'UCHTF6shon-AlcxPVT6-xUVw');
  }
});

test('3D requires an intact pack and explicit choice, never falls back to paid images', async () => {
  const f = fixture();
  await f.create({kind:'video', minutes:1});
  const ref = f.jobRef();
  const saved = (await ref.get()).data()!;
  const review = { ...saved, state:'script_review', scriptIndex:1, sceneCounts:[4] };
  const approve = { action:'approve_3d', revision:saved.revision, confirmed:true };
  const pack = { id:'1'.repeat(64), frames:[175,200,200,211] };
  for (const animationPack of [null, {...pack, frames:[1]}, {...pack,id:'../bad'}]) {
    f.store.rows.set(ref.path, { ...review, animationPack });
    assert.equal((await f.action(approve)).status,409);
  }
  f.store.rows.set(ref.path, { ...review, animationPack:pack });
  const accepted = await f.action(approve);
  assert.equal(accepted.status,200);
  const result = (await accepted.json()).production;
  assert.equal(result.animation3d,true);
  assert.equal(result.progress.images,4);
  assert.equal(result.progress.audio,0);
  assert.equal(result.animationPack,undefined);
  assert.equal(result.state,'producing');
});

test('editing a scene invalidates its draft animation even if the count stays the same', async () => {
  const f = fixture();
  await f.create({ kind: 'video', minutes: 1 });
  const ref = f.jobRef(), saved = (await ref.get()).data()!;
  f.store.rows.set(ref.path, { ...saved, state: 'script_review', scriptIndex: 1, sceneCounts: [4],
    outline: { chapters: [block().chapter] }, animationPack: { id: 'a'.repeat(64), frames: [160, 160, 160, 160] } });
  f.store.rows.set(ref.collection('blocks').doc('000').path, { ...block() });
  const edit = await f.action({ action: 'edit', index: 0, revision: saved.revision, block: { scenes: block().scenes } });
  assert.equal(edit.status, 200);
  assert.equal((await ref.get()).data()?.animationPack, null);
  assert.equal((await f.action({ action: 'approve_3d', revision: Number(saved.revision) + 1, confirmed: true })).status, 409);
});

test('Dawnwritten Shorts require a private pack and the correct channel, without exposing file hashes', async () => {
  const f = fixture();
  const request = { action: 'approve_film', confirmed: true, revision: 1 };
  await f.create();
  assert.equal((await f.action(request)).status, 409);
  const ref = f.jobRef();
  const shortFilm = { seconds: 59, shots: [{ at: 0, label: 'Opening' }] };
  f.store.rows.set(ref.path, { ...(await ref.get()).data(), state: 'script_review', nextRunAt: Number.MAX_SAFE_INTEGER,
    shortFilm, shortTracks: { picture: 'private', score: 'private', gainDb: -1.25 } });
  assert.equal((await f.action({ ...request, action: 'approve_script' })).status, 409);
  assert.equal((await f.action({ ...request, action: 'opening_sample', confirmed: undefined })).status, 409);
  assert.equal((await f.action(request)).status, 409);
  f.store.rows.set(f.workspaceRef.collection('private_youtube_connections').doc('primary').path, { channelId: 'UCHTF6shon-AlcxPVT6-xUVw' });
  const result = await f.action(request);
  assert.equal(result.status, 200);
  const { production } = await result.json();
  assert.deepEqual(production.shortFilm, shortFilm);
  assert.equal(production.shortTracks, undefined);
  assert.equal(production.state, 'producing');
  assert.equal((await f.action(request)).status, 409);
  await f.action({ ...request, revision: 2, action: 'stop' });
  const resumed = await f.action({ ...request, revision: 3, action: 'resume' });
  assert.equal((await resumed.json()).production.state, 'producing');
});

test('short review notes are versioned, validated and never replace approved media', async () => {
  const f = fixture();
  await f.create();
  const save = (revision: number, notes: string[]) => f.action({ action: 'save_shot_notes', notes, revision });
  assert.equal((await save(1, ['wrong production'])).status, 409);
  const ref = f.jobRef();
  const shortFilm = { seconds: 10, shots: [{ at: 0, label: 'Shop' }, { at: 4, label: 'Smile' }] };
  const fixtureJob = { ...(await ref.get()).data(), shortFilm, state: 'ready', nextRunAt: Number.MAX_SAFE_INTEGER,
    durationSeconds: 10, sourceGeneration: '12345', videoBytes: 98765, revision: 5 };
  f.store.rows.set(ref.path, fixtureJob);
  assert.equal((await save(5, ['only one'])).status, 409);
  assert.equal((await save(5, ['x'.repeat(251), ''])).status, 400);
  const response = await save(5, ['', '  Hold this shot  ']);
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).production.shortFilm.notes, ['', 'Hold this shot']);
  assert.equal((await save(5, ['old tab', ''])).status, 409);
  const saved = (await ref.get()).data()!;
  assert.deepEqual(saved, { ...fixtureJob, revision: 6, updatedAt: saved.updatedAt, shortFilm: { ...shortFilm, notes: ['', 'Hold this shot'] } });
  f.store.rows.set(ref.path, { ...fixtureJob, state: 'producing' });
  assert.equal((await save(5, ['', ''])).status, 409);
  f.store.rows.set(ref.path, { ...fixtureJob, state: 'script_review' });
  assert.equal((await save(5, ['New idea', ''])).status, 200);
});

test('Dawnwritten automation is channel scoped, editable and gated before the first frame', async () => {
  const f = fixture();
  const { dawnwrittenChannelId, filmPlanSchema } = await import('../dawnwritten-story');
  const connection = f.workspaceRef.collection('private_youtube_connections').doc('primary');
  const input = { id:f.id, channelId:dawnwrittenChannelId, filmStyle:'rain',
    settings:{kind:'short',minutes:1,language:'en-US',genre:'fiction',voice:'achird',topic:'The Last Letter'} };
  const create = () => youtubeProductionApi(f.request(input),undefined,f.deps);
  assert.equal((await create()).status,409);
  f.store.rows.set(connection.path,{channelId:dawnwrittenChannelId});
  assert.equal((await create()).status,200);
  const ref=f.jobRef() as unknown as FirebaseFirestore.DocumentReference;
  const plan=filmPlanSchema.parse({title:'The Last Letter',description:'A message arrives after a long wait.',
    lead:{name:'Mia',skin:'brown',hair:'bun',outfit:'blue'},partner:{name:'Jo',skin:'bronze',hair:'silver',outfit:'plum'},
    shots:Array.from({length:10},(_,i)=>({actor:'lead',place:'window',camera:'medium',action:'lift',mood:'hope',prop:'letter',caption:String(i)}))});
  assert.equal(filmPlanSchema.safeParse({...plan,shots:plan.shots.slice(1)}).success,false);
  assert.equal(filmPlanSchema.safeParse({...plan,lead:{...plan.lead,url:'https://example.org'}}).success,false);
  await runYouTubeProductionStep(ref,{reserve:async()=>({mode:'standard',day:'2026-12-13',used:1,dailyLimit:3}),filmPlan:async()=>plan});
  const saved=(await f.jobRef().get()).data()!;
  assert.equal(saved.state,'script_review');
  assert.equal(saved.renderIndex,0);
  assert.equal((await f.action({action:'approve_script',confirmed:true,revision:2})).status,409);
  plan.shots[0].caption='The letter came back.';
  const edited=await f.action({action:'edit_film',revision:2,plan});
  assert.equal(edited.status,200);
  const body=(await edited.json()).production;
  assert.equal(body.shortFilm.shots[0].label,plan.shots[0].caption);
  assert.equal(body.shortFilm.shots[9].at,54);
  assert.equal(body.shortFilm.seconds,60);
  const approve=(revision:number)=>f.action({action:'approve_film',revision,confirmed:true});
  assert.equal((await approve(2)).status,409);
  f.store.rows.set(connection.path,{channelId:'other'});
  assert.equal((await approve(3)).status,409);
  f.store.rows.set(connection.path,{channelId:dawnwrittenChannelId});
  assert.equal((await approve(3)).status,200);
  assert.equal((await f.action({action:'edit_film',revision:4,plan})).status,409);
  assert.equal((await f.action({action:'stop',revision:4,confirmed:true})).status,200);
  const resumed=await f.action({action:'resume',revision:5,confirmed:true});
  assert.equal((await resumed.json()).production.state,'producing');
});

test('history includes older titles in this scope and only hydrates the latest production', async () => {
  const f = fixture();
  const list = async () => (await youtubeProductionApi(new Request(f.request().url + '&history=1'), undefined, f.deps)).json();
  assert.deepEqual((await list()).history, []);
  await f.create();
  const ref = f.jobRef(), job = (await ref.get()).data()!;
  const prefix = String(job.listKey).split(':')[0];
  const older = [];
  for (let n = 1; n <= 16; n++) {
    const id = randomUUID(), createdAt = Number(job.createdAt) - n;
    const path = ref.path.replace(f.id, id);
    older.push(id);
    f.store.rows.set(path, { ...job, id, state: 'ready', createdAt, outline: { title: 'Story ' + n },
      listKey: prefix + ':' + (9_999_999_999_999 - createdAt) + ':' + id });
    f.store.rows.set(path + '/blocks/000', block());
  }
  f.store.rows.set('private_youtube_productions/foreign', { ...job, id: randomUUID(), listKey: 'other:1' });
  const result = await list();
  assert.deepEqual(result.history.map((row: { id: string }) => row.id), [f.id, ...older]);
  assert.equal(result.history[16].title, 'Story 16');
  assert.equal(result.productions.length, 1);
  assert.equal(result.productions[0].id, f.id);
  assert.ok(!('blocks' in result.history[16]) && !('brand' in result.history[16]));
  const detail = await (await youtubeProductionApi(f.request(), older[15], f.deps)).json();
  assert.equal(detail.production.blocks[0].chapter, block().chapter);
});

test('documentary approval checks the active channel and starts audio with no paid stills or prefilled progress', async () => {
  const { dawnwrittenChannelId } = await import('../dawnwritten-story');
  const f = fixture();
  assert.equal((await f.create({ kind: 'video', minutes: 1, language: 'en-US' })).status, 200);
  const ref = f.jobRef(), saved = (await ref.get()).data()!;
  const review = { ...saved, state: 'script_review', scriptIndex: 1, sceneCounts: [4] };
  f.store.rows.set(ref.path, review);
  f.store.rows.set(ref.collection('blocks').doc('000').path, block());
  const action = { action: 'approve_documentary', revision: saved.revision, confirmed: true };
  assert.equal((await f.action(action)).status, 409);
  f.store.rows.set(f.workspaceRef.collection('private_youtube_connections').doc('primary').path, { channelId: dawnwrittenChannelId });
  assert.equal((await f.action({ ...action, confirmed: false })).status, 400);
  assert.equal((await f.action(action)).status, 200);
  const result = (await ref.get()).data()!;
  assert.equal(result.state, 'producing');
  assert.equal(result.documentary3d, true);
  assert.equal(result.documentaryVersion, 2);
  assert.equal(result.cinematicDetails, true);
  assert.deepEqual(result.shotReview, { checked: 0, total: 0, changes: [], similar: [] });
  assert.equal(result.dawnwritten3d, true);
  assert.equal(result.animation3d, true);
  assert.equal(result.imageIndex, 0);
  assert.equal(result.audioIndex, 0);
  assert.equal((await f.action(action)).status, 409);
});

test('a private film becomes a separate ordered story with adjacent context and original motion', async () => {
  const f = fixture();
  await f.create({ kind: 'video', minutes: 2 });
  const parent = f.jobRef();
  const id = randomUUID();
  const create = (sourceId: string) => youtubeProductionApi(f.request({ id, sourceId, settings: { kind: 'short',
    topic: 'This must be ignored', minutes: 2, story: true, voice: 'echo' } }), undefined, f.deps);
  assert.equal((await create(randomUUID())).status, 404);
  assert.equal((await create(f.id)).status, 404);
  const film = { ...f.store.rows.get(parent.path), state: 'ready', animation3d: true, documentary3d: true,
    sceneFrames: Array(8).fill(375), sceneCounts: [4, 4], outline: { title: 'Cabai', description: '', chapters: ['Budi', 'Ibu'] } };
  f.store.rows.set(parent.path, film);
  for (const index of [0, 1]) f.store.rows.set(parent.path + '/blocks/00' + index, { ...block(index), chapter: film.outline.chapters[index] });
  const result = await create(f.id);
  assert.equal(result.status, 200);
  const { production } = await result.json();
  assert.equal(production.settings.voice, 'marin');
  assert.equal(production.reusedMotion, true);
  assert.equal(production.settings.story, true);
  const child = f.store.collection('private_youtube_productions').doc(parent.id.replace(f.id, id)) as unknown as FirebaseFirestore.DocumentReference;
  const reserve = async () => ({ mode: 'standard' as const, day: '2026-11-22', used: 1, dailyLimit: 3 });
  await runYouTubeProductionStep(child, { reserve });
  for (const i of [0, 1]) await runYouTubeProductionStep(child, { script: async (_s, _b, _o, index, prev, _m, context) => {
    assert.equal(index, i);
    assert.equal(context?.source?.length, 4);
    assert.equal(context?.nextSource?.length, i ? undefined : 4);
    assert.equal(prev?.index, i ? 0 : undefined);
    return block(index);
  } });
  const data = (await child.get()).data()!;
  assert.equal(data.state, 'script_review');
  assert.equal(data.audioIndex, 0);
  assert.deepEqual(f.store.rows.get(parent.path), film);
});
