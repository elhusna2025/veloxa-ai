import assert from 'node:assert/strict';
import test from 'node:test';
import { BRAND_PRESETS } from '../veloxa-engine';
import { marketingGraph, metaAdsGeo } from './meta-ads-graph';
import { mutateMetaAds, searchMetaAdsTargeting } from './meta-ads';

class Doc {
  constructor(public firestore: Db, public path: string) {}
  get id() { return this.path.split('/').at(-1)!; }
  collection(name: string) { return new Col(this.firestore, `${this.path}/${name}`); }
  async get() { const d = this.firestore.values.get(this.path); return { id: this.id, ref: this, exists: Boolean(d), data: () => d ? structuredClone(d) : undefined }; }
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
  async runTransaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
    const ops: (() => void)[] = [];
    const tx = {
      get: (ref: Doc) => ref.get(),
      create: (ref: Doc, data: any) => ops.push(() => { assert.equal(this.values.has(ref.path), false); this.values.set(ref.path, structuredClone(data)); }),
      set: (ref: Doc, data: any) => ops.push(() => this.values.set(ref.path, structuredClone(data))),
      update: (ref: Doc, data: any) => ops.push(() => this.values.set(ref.path, { ...(this.values.get(ref.path) || {}), ...structuredClone(data) })),
      delete: (ref: Doc) => ops.push(() => this.values.delete(ref.path)),
    };
    const res = await fn(tx);
    ops.forEach(op => op());
    return res;
  }
}

test('metaAdsGeo disambiguates duplicate city names via cityKey or "City, Region"', async () => {
  const fetcher: typeof fetch = async (input) => {
    const url = new URL(String(input));
    assert.equal(url.searchParams.get('q'), 'Bekasi');
    return Response.json({
      data: [
        { key: '101', name: 'Bekasi', region: 'Jawa Barat', country_code: 'ID', type: 'city' },
        { key: '102', name: 'Bekasi', region: 'Lampung', country_code: 'ID', type: 'city' },
      ],
    });
  };
  const graph = marketingGraph('tok', fetcher, '');
  await assert.rejects(metaAdsGeo(graph, 'Bekasi', 25), /meta_ads_location_unverified|Kota target tidak cocok/);
  const byKey = await metaAdsGeo(graph, 'Bekasi', 25, '102');
  assert.deepEqual(byKey, { cities: [{ key: '102', radius: 25, distance_unit: 'kilometer' }] });
  const byRegion = await metaAdsGeo(graph, 'Bekasi, Jawa Barat', 20);
  assert.deepEqual(byRegion, { cities: [{ key: '101', radius: 20, distance_unit: 'kilometer' }] });
});

test('prepareCampaign sends verified numeric flexible_spec interests and ignores synthetic int_ IDs', async () => {
  const db = new Db();
  const wsId = 'ws_targeting_1';
  const ref = db.collection('workspaces').doc(wsId);
  const destination = 'https://www.example.com/';
  const plan = {
    id: 'adcamp_target',
    workspaceId: wsId,
    businessId: 'primary',
    campaignName: 'Target Minat',
    objective: 'WEBSITE_CONVERSIONS',
    promotedOfferingTitle: 'Promo Kopi',
    originatedFromOrganicDraftId: 'draft_t1',
    destinationUrlOrWa: destination,
    destinationAccounts: [{ connectionId: 'facebook_100', channel: 'facebook' }],
    demographics: { ageMin: 20, ageMax: 45, genders: 'all', locations: [{ cityOrPinName: 'Bandung', radiusKm: 15, metaCityKey: '777' }] },
    validatedInterests: [
      { id: 'int_synthetic_local', name: 'Local Placeholder' },
      { id: '6003139266461', name: 'Coffee' },
    ],
    budget: { appliedDailyBudgetIdr: 50000, durationDays: 2, totalBudgetIdr: 100000 },
  };
  const workspace = { ownerUid: 'owner-1', snapshotJson: JSON.stringify({ brand: { ...BRAND_PRESETS.cafe_fnb, workspaceId: wsId, websiteUrl: destination }, metaAdCampaigns: [] }) };
  db.values.set(ref.path, workspace);
  db.values.set(`${ref.path}/server_ad_plans/adcamp_target`, { revision: 1, plan });
  db.values.set(`${ref.path}/business_contexts/primary`, { revision: 1, connectionIds: ['facebook_100'] });
  db.values.set(`${ref.path}/meta_ads_credentials/current`, { authorizedBy: 'owner-1', scopes: ['ads_management', 'ads_read', 'pages_show_list'], expiresAt: 0, encryptedToken: 'enc' });
  db.values.set(`${ref.path}/private_meta_connections/facebook_100`, { connectionId: 'facebook_100', channel: 'facebook', accountId: '100', accountName: 'Page', expiresAt: 0, encryptedToken: 'enc' });
  db.values.set(`${ref.path}/social_drafts/draft_t1`, { storagePath: `workspaces/${wsId}/renders/draft_t1.jpg`, draft: { id: 'draft_t1', workspaceId: wsId, businessId: 'primary', format: 'single_post', caption: 'Kopi', renderedMedia: { mimeType: 'image/jpeg' } } });

  let capturedTargeting: Record<string, any> | undefined;
  const fetcher: typeof fetch = async (input, init) => {
    const p = new URL(String(input)).pathname.replace(/^\/v\d+\.0\//, '');
    if (init?.method === 'POST') {
      if (p === 'act_55/adimages') return Response.json({ images: { 'veloxa.jpg': { hash: 'a'.repeat(32) } } });
      if (p === 'act_55/adcreatives') return (init.body as URLSearchParams).get('execution_options') ? Response.json({ success: true }) : Response.json({ id: '103' });
      if (p === 'act_55/campaigns') return Response.json({ id: '101' });
      if (p === 'act_55/adsets') {
        capturedTargeting = JSON.parse(String((init.body as URLSearchParams).get('targeting')));
        return Response.json({ id: '102' });
      }
      if (p === 'act_55/ads') return Response.json({ id: '104' });
    }
    if (p === 'act_55') return Response.json({ account_id: '55', account_status: 1, name: 'Akun', currency: 'IDR', user_tasks: ['ADVERTISE'] });
    if (p === 'search') {
      const qType = new URL(String(input)).searchParams.get('type');
      if (qType === 'adgeolocation') return Response.json({ data: [{ key: '777', name: 'Bandung', region: 'Jawa Barat', country_code: 'ID', type: 'city' }] });
      return Response.json({ data: [{ id: '6003139266461', name: 'Coffee', topic: 'Food & Drink' }] });
    }
    throw new Error(`Unexpected path: ${p}`);
  };
  const authorize = async () => ({ ref: ref as any, workspace, workspaceId: wsId, user: { uid: 'owner-1' } as any });
  const storage = { file: () => ({ download: async () => [Buffer.from([0xff, 0xd8, 0xff, 0xd9])] }) };

  const searchRes = await searchMetaAdsTargeting(
    new Request(`http://local/api/veloxa/meta-ads/targeting?workspaceId=${wsId}&businessId=primary&type=interest&q=Coffee`),
    { authorize: authorize as any, fetcher, decrypt: () => 'tok' },
  );
  assert.equal(searchRes.connected, true);
  assert.equal((searchRes.items[0] as { id?: string }).id, '6003139266461');

  await mutateMetaAds(
    new Request('http://local/api/veloxa/meta-ads', {
      method: 'POST',
      body: JSON.stringify({ workspaceId: wsId, businessId: 'primary', planId: 'adcamp_target', action: 'prepare', adAccountId: '55', connectionId: 'facebook_100', specialAdCategory: 'NONE' }),
    }),
    { authorize: authorize as any, fetcher, decrypt: () => 'tok', storage: storage as any },
  );

  assert.deepEqual(capturedTargeting?.geo_locations, { cities: [{ key: '777', radius: 15, distance_unit: 'kilometer' }] });
  assert.deepEqual(capturedTargeting?.flexible_spec, [{ interests: [{ id: '6003139266461', name: 'Coffee' }] }]);
});
