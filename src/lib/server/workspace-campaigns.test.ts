import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiError } from './http';
import { BRAND_PRESETS } from '../veloxa-engine';
import { createWorkspaceEvent, listWorkspaceAdPlans, listWorkspaceEvents, saveWorkspaceAdPlan } from './workspace-campaigns';
import { mutateMetaAds } from './meta-ads';

class TestDoc {
  constructor(public firestore: TestDb, public path: string) {}
  get id() { return this.path.split('/').at(-1)!; }
  collection(name: string) { return new TestCollection(this.firestore, `${this.path}/${name}`); }
  async get() {
    const data = this.firestore.values.get(this.path);
    return { id: this.id, ref: this, exists: Boolean(data), data: () => data ? structuredClone(data) : undefined };
  }
}

class TestCollection {
  constructor(public firestore: TestDb, public path: string) {}
  doc(id: string) { return new TestDoc(this.firestore, `${this.path}/${id}`); }
  async get() {
    const docs = [...this.firestore.values.keys()]
      .filter(k => k.startsWith(this.path + '/') && !k.slice(this.path.length + 1).includes('/'))
      .map(k => new TestDoc(this.firestore, k));
    return { docs: await Promise.all(docs.map(d => d.get())) };
  }
  limit(n: number) {
    return { get: async () => ({ docs: (await this.get()).docs.slice(0, n) }) };
  }
  orderBy(key: string, dir: 'asc' | 'desc' = 'asc') {
    return {
      limit: (n: number) => ({
        get: async () => ({
          docs: (await this.get()).docs
            .sort((a, b) => (Number(a.data()?.[key] || 0) - Number(b.data()?.[key] || 0)) * (dir === 'asc' ? 1 : -1))
            .slice(0, n),
        }),
      }),
    };
  }
  where(key: string, _op: string, value: unknown) {
    return {
      limit: (n: number) => ({
        get: async () => ({
          docs: (await this.get()).docs.filter(d => d.data()?.[key] === value).slice(0, n),
        }),
      }),
    };
  }
}

class TestDb {
  values = new Map<string, Record<string, any>>();
  collection(name: string) { return new TestCollection(this, name); }
  async runTransaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
    const ops: (() => void)[] = [];
    const tx = {
      get: (ref: TestDoc) => ref.get(),
      getAll: (...refs: TestDoc[]) => Promise.all(refs.map(r => r.get())),
      create: (ref: TestDoc, data: any) => ops.push(() => { assert.equal(this.values.has(ref.path), false); this.values.set(ref.path, structuredClone(data)); }),
      set: (ref: TestDoc, data: any) => ops.push(() => this.values.set(ref.path, structuredClone(data))),
      update: (ref: TestDoc, data: any) => ops.push(() => this.values.set(ref.path, { ...(this.values.get(ref.path) || {}), ...structuredClone(data) })),
      delete: (ref: TestDoc) => ops.push(() => this.values.delete(ref.path)),
    };
    const res = await fn(tx);
    ops.forEach(op => op());
    return res;
  }
}

function setupFixture() {
  const db = new TestDb();
  const wsId = 'ws_campaigns_test';
  const ref = db.collection('workspaces').doc(wsId);
  const destination = 'https://www.example.com/';
  const workspace = {
    ownerUid: 'owner-1',
    snapshotRevision: 1,
    snapshotJson: JSON.stringify({
      brand: { ...BRAND_PRESETS.cafe_fnb, workspaceId: wsId, websiteUrl: destination },
      eventCampaigns: [{ id: 'camp_legacy', workspaceId: wsId, businessId: 'primary', name: 'Event Legacy', eventDateIso: '2026-12-20', location: 'Bandung', ticketOrPromoHighlight: 'Promo', targetRegistrationsOrSales: 0, currentConversions: 0, status: 'Scheduled', currentPhase: 'teaser_awareness', autoInjectIntoDailyAutonomy: false }],
      metaAdCampaigns: [],
    }),
  };
  db.values.set(ref.path, workspace);
  db.values.set(`${ref.path}/business_contexts/primary`, { revision: 1, connectionIds: ['facebook_100'] });
  const authorize = async () => ({ ref: ref as any, workspace, workspaceId: wsId, user: { uid: 'owner-1' } as any });
  return { db, wsId, ref, authorize, destination };
}

test('createWorkspaceEvent stores in server_events, enforces business targets, and merges legacy events', async () => {
  const f = setupFixture();
  const res = await createWorkspaceEvent(new Request('http://local/api/veloxa/events', {
    method: 'POST',
    body: JSON.stringify({
      workspaceId: f.wsId,
      businessId: 'primary',
      name: 'Grand Opening',
      eventDateIso: '2026-12-28',
      ticketOrPromoHighlight: 'Diskon 30%',
      connectionIds: ['facebook_100'],
    }),
  }), { authorize: f.authorize as any });
  assert.equal(res.event.name, 'Grand Opening');

  await assert.rejects(
    createWorkspaceEvent(new Request('http://local/api/veloxa/events', {
      method: 'POST',
      body: JSON.stringify({
        workspaceId: f.wsId,
        businessId: 'primary',
        name: 'Foreign Account',
        eventDateIso: '2026-12-28',
        ticketOrPromoHighlight: 'Test',
        connectionIds: ['instagram_999'],
      }),
    }), { authorize: f.authorize as any }),
    /belum ditautkan ke bisnis ini/,
  );

  const listed = await listWorkspaceEvents(new Request(`http://local/api/veloxa/events?workspaceId=${f.wsId}`), { authorize: f.authorize as any });
  assert.equal(listed.events.length, 2);
  assert.deepEqual(listed.events.map(e => e.name), ['Grand Opening', 'Event Legacy']);
});

test('saveWorkspaceAdPlan persists to server_ad_plans without bloating snapshotJson and meta-ads prepare reads it', async () => {
  const f = setupFixture();
  const plan = {
    id: 'adcamp_server_1',
    workspaceId: f.wsId,
    businessId: 'primary',
    campaignName: 'Promo Akhir Tahun',
    objective: 'WEBSITE_CONVERSIONS' as const,
    status: 'draft_paused' as const,
    promotedOfferingTitle: 'Paket Kopi',
    destinationUrlOrWa: f.destination,
    originatedFromOrganicDraftId: 'draft_ads_1',
    destinationAccounts: [{ connectionId: 'facebook_100', accountName: 'Kopi Page', handle: 'kopi', channel: 'facebook' as const }],
    demographics: { ageMin: 21, ageMax: 45, genders: 'all' as const, locations: [{ cityOrPinName: 'Indonesia', province: '', radiusKm: 30 }], languages: ['id'], advantagePlusAudienceEnabled: false },
    validatedInterests: [],
    budget: { requestedDailyBudgetIdr: 50000, appliedDailyBudgetIdr: 50000, hardCapClamped: false, durationDays: 3, totalBudgetIdr: 150000, spentToDateIdr: 0 },
  };
  await saveWorkspaceAdPlan(new Request('http://local/api/veloxa/meta-ads/plans', {
    method: 'POST',
    body: JSON.stringify({ workspaceId: f.wsId, businessId: 'primary', plan }),
  }), { authorize: f.authorize as any });

  const snapAfter = JSON.parse(f.db.values.get(f.ref.path)!.snapshotJson);
  assert.equal(snapAfter.metaAdCampaigns.length, 0);

  const listed = await listWorkspaceAdPlans(new Request(`http://local/api/veloxa/meta-ads/plans?workspaceId=${f.wsId}`), { authorize: f.authorize as any });
  assert.equal(listed.plans.length, 1);
  assert.equal(listed.plans[0].id, 'adcamp_server_1');

  // Wire credentials + source draft to confirm prepareCampaign reads from server_ad_plans even when snapshotJson.metaAdCampaigns is empty.
  f.db.values.set(`${f.ref.path}/meta_ads_credentials/current`, { authorizedBy: 'owner-1', scopes: ['ads_management', 'ads_read', 'pages_show_list'], expiresAt: 0, encryptedToken: 'enc' });
  f.db.values.set(`${f.ref.path}/private_meta_connections/facebook_100`, { connectionId: 'facebook_100', channel: 'facebook', accountId: '100', accountName: 'Kopi Page', expiresAt: 0, encryptedToken: 'enc' });
  const storagePath = `workspaces/${f.wsId}/renders/draft_ads_1.jpg`;
  f.db.values.set(`${f.ref.path}/social_drafts/draft_ads_1`, { storagePath, draft: { id: 'draft_ads_1', workspaceId: f.wsId, businessId: 'primary', format: 'single_post', caption: 'Kopi enak', renderedMedia: { mimeType: 'image/jpeg' } } });
  const fetcher: typeof fetch = async (input, init) => {
    const p = new URL(String(input)).pathname.replace(/^\/v\d+\.0\//, '');
    if (init?.method === 'POST') {
      if (p === 'act_55/adimages') return Response.json({ images: { 'veloxa.jpg': { hash: 'a'.repeat(32) } } });
      if (p === 'act_55/adcreatives') return (init.body as URLSearchParams).get('execution_options') ? Response.json({ success: true }) : Response.json({ id: '103' });
      if (p === 'act_55/campaigns') return Response.json({ id: '101' });
      if (p === 'act_55/adsets') return Response.json({ id: '102' });
      if (p === 'act_55/ads') return Response.json({ id: '104' });
    }
    if (p === 'act_55') return Response.json({ account_id: '55', account_status: 1, name: 'Akun IDR', currency: 'IDR', user_tasks: ['ADVERTISE'] });
    throw new Error(`Unexpected path: ${p}`);
  };
  const storage = { file: () => ({ download: async () => [Buffer.from([0xff, 0xd8, 0xff, 0xd9])] }) };
  const prepared = await mutateMetaAds(new Request('http://local/api/veloxa/meta-ads', {
    method: 'POST',
    body: JSON.stringify({ workspaceId: f.wsId, businessId: 'primary', planId: 'adcamp_server_1', action: 'prepare', adAccountId: '55', connectionId: 'facebook_100', specialAdCategory: 'NONE' }),
  }), { authorize: f.authorize as any, fetcher, decrypt: () => 'tok', storage: storage as any });
  assert.equal(prepared.campaign.status, 'paused');
  assert.equal(prepared.campaign.adId, '104');
});

test('createWorkspaceEvent rejects with 429 when server_events reaches 100 entries', async () => {
  const f = setupFixture();
  for (let i = 0; i < 100; i++) {
    f.db.values.set(`${f.ref.path}/server_events/camp_${i}`, { event: { id: `camp_${i}` }, createdAt: i });
  }
  await assert.rejects(
    createWorkspaceEvent(new Request('http://local/api/veloxa/events', {
      method: 'POST',
      body: JSON.stringify({
        workspaceId: f.wsId,
        businessId: 'primary',
        name: 'Overflow',
        eventDateIso: '2026-12-28',
        ticketOrPromoHighlight: '',
        connectionIds: ['facebook_100'],
      }),
    }), { authorize: f.authorize as any }),
    err => err instanceof ApiError && err.status === 429 && err.code === 'events_limit_reached',
  );
});
