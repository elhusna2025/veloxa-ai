import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from './http';
import { BRAND_PRESETS } from '../veloxa-engine';
import { publishSocialContent } from './publishing';

class Doc {
  constructor(public firestore: Db, public path: string) {}
  get id() { return this.path.split('/').at(-1)!; }
  collection(name: string) { return new Col(this.firestore, `${this.path}/${name}`); }
  async get() { const d = this.firestore.values.get(this.path); return { id: this.id, ref: this, exists: Boolean(d), data: () => d ? structuredClone(d) : undefined }; }
  async update(data: Record<string, any>) { this.firestore.write(this, data); }
}

class Col {
  constructor(public firestore: Db, public path: string) {}
  doc(id: string) { return new Doc(this.firestore, `${this.path}/${id}`); }
  async get() {
    const docs = [...this.firestore.values.keys()].filter(k => k.startsWith(this.path + '/') && !k.slice(this.path.length + 1).includes('/')).map(k => new Doc(this.firestore, k));
    return { docs: await Promise.all(docs.map(d => d.get())) };
  }
}

class Db {
  values = new Map<string, Record<string, any>>();
  collection(name: string) { return new Col(this, name); }
  write(ref: Doc, data: Record<string, any>, merge = true) {
    const result = merge ? structuredClone(this.values.get(ref.path) || {}) : {};
    for (const [key, value] of Object.entries(data)) {
      const keys = key.split('.');
      let target = result;
      for (const part of keys.slice(0, -1)) target = target[part] ||= {};
      target[keys.at(-1)!] = structuredClone(value);
    }
    this.values.set(ref.path, result);
  }
  async runTransaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
    const ops: (() => void)[] = [];
    const tx = {
      get: (ref: Doc) => ref.get(),
      getAll: (...refs: Doc[]) => Promise.all(refs.map(r => r.get())),
      set: (ref: Doc, data: any, options?: { merge?: boolean }) => ops.push(() => this.write(ref, data, options?.merge)),
      update: (ref: Doc, data: any) => ops.push(() => this.write(ref, data)),
    };
    const res = await fn(tx);
    ops.forEach(op => op());
    return res;
  }
}

function makePublishFixture() {
  const db = new Db();
  const wsId = 'ws_pub_recover';
  const ref = db.collection('workspaces').doc(wsId);
  const workspace = {
    ownerUid: 'owner-1',
    subscriptionPlanId: 'starter_500k',
    subscriptionPaidUntilMs: Date.now() + 60_000,
    snapshotJson: JSON.stringify({ brand: { ...BRAND_PRESETS.cafe_fnb, workspaceId: wsId, forbiddenWords: [] } }),
  };
  db.values.set(ref.path, workspace);
  db.values.set(`${ref.path}/business_contexts/primary`, { revision: 1, connectionIds: ['facebook_100'] });
  db.values.set(`${ref.path}/private_meta_connections/facebook_100`, {
    connectionId: 'facebook_100', channel: 'facebook', accountId: '100', accountName: 'Kopi Page', handle: 'kopi', encryptedToken: 'enc', expiresAt: 0,
  });
  const storagePath = `workspaces/${wsId}/renders/draft_1.jpg`;
  db.values.set(`${ref.path}/social_drafts/draft_1`, {
    storagePath,
    forbiddenWordsAtGeneration: [],
    targetBindings: [{ connectionId: 'facebook_100', channel: 'facebook', accountId: '100', accountName: 'Kopi Page', handle: 'kopi', loginProvider: 'facebook' }],
    draft: {
      id: 'draft_1', workspaceId: wsId, businessId: 'primary', format: 'single_post', title: 'Test', caption: 'Kopi nikmat', hashtags: ['#kopi'],
      qualityReview: { passed: true, score: 95, summary: 'ok', issues: [], repairAttempts: 0 },
      renderedMedia: { mimeType: 'image/jpeg', url: 'https://example.com/1.jpg', width: 1080, height: 1350 },
      publishTargets: [{ connectionId: 'facebook_100', channel: 'facebook', accountId: '100', accountName: 'Kopi Page', handle: 'kopi' }],
      channelStatuses: [{ channel: 'facebook', connectionId: 'facebook_100', status: 'pending' }],
    },
  });
  const authorize = async () => ({ ref: ref as any, workspace, workspaceId: wsId, user: { uid: 'owner-1' } as any });
  const storage = { file: () => ({ download: async () => [Buffer.from([0xff, 0xd8, 0xff, 0xd9])] }) };
  return { db, wsId, ref, authorize, storage };
}

test('stale pre-dispatch processing publish_job (>10 min) can be reclaimed without double-charging quota', async () => {
  const f = makePublishFixture();
  const now = 2_000_000_000;
  f.db.values.set(`${f.ref.path}/publish_jobs/draft_1`, {
    state: 'processing',
    phase: 'preparing',
    startedAt: now - 11 * 60_000,
    quotaReserved: true,
    reservedMonth: '2026-12',
    receipts: [],
    remainingTargets: ['facebook_100'],
  });
  f.db.values.set(`${f.ref.path}/publication_usage/2026-12`, { count: 1 });

  let publishedCalls = 0;
  const res = await publishSocialContent(new Request('http://local/api/veloxa/publish', {
    method: 'POST',
    body: JSON.stringify({ workspaceId: f.wsId, draftId: 'draft_1' }),
  }), {
    authorize: f.authorize as any,
    database: f.db as any,
    storage: f.storage as any,
    decrypt: () => 'tok',
    now: () => now,
    publisher: async () => { publishedCalls++; return { externalPostId: '100_999' }; },
  });

  assert.equal(publishedCalls, 1);
  assert.equal(res.draft.status, 'published');
  assert.equal(f.db.values.get(`${f.ref.path}/publication_usage/2026-12`)?.count, 1);
});

test('dispatching or legacy processing publish_job still rejects with 409 delivery_in_progress', async () => {
  const f = makePublishFixture();
  const now = 2_000_000_000;
  for (const job of [
    { state: 'processing', phase: 'dispatching', startedAt: now - 20 * 60_000 },
    { state: 'processing', startedAt: now - 20 * 60_000 },
  ]) {
    f.db.values.set(`${f.ref.path}/publish_jobs/draft_1`, job);
    await assert.rejects(
      publishSocialContent(new Request('http://local/api/veloxa/publish', {
        method: 'POST',
        body: JSON.stringify({ workspaceId: f.wsId, draftId: 'draft_1' }),
      }), {
        authorize: f.authorize as any,
        database: f.db as any,
        storage: f.storage as any,
        decrypt: () => 'tok',
        now: () => now,
      }),
      err => err instanceof ApiError && err.status === 409 && err.code === 'delivery_in_progress',
    );
  }
});
