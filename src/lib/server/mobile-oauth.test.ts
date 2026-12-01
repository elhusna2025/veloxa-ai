import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { ApiError } from './http';
import { createMobileOAuthTicket, launchMobileOAuth } from './mobile-oauth';
import { verifyOAuthBrowserState } from './oauth-browser-state';
import type { YouTubeEnv } from './youtube-config';
import { youtubeCallback } from './youtube-oauth';

class Doc {
  constructor(public firestore: Db, public path: string) {}
  get id() { return this.path.split('/').at(-1)!; }
  collection(name: string) { return new Col(this.firestore, `${this.path}/${name}`); }
  async get() { const d = this.firestore.values.get(this.path); return { id: this.id, ref: this, exists: Boolean(d), data: () => d ? structuredClone(d) : undefined }; }
  async create(data: any) { assert.equal(this.firestore.values.has(this.path), false); this.firestore.values.set(this.path, structuredClone(data)); }
}

class Col {
  constructor(public firestore: Db, public path: string) {}
  doc(id: string) { return new Doc(this.firestore, `${this.path}/${id}`); }
  async get() {
    const docs = [...this.firestore.values.keys()]
      .filter(k => k.startsWith(this.path + '/') && !k.slice(this.path.length + 1).includes('/'))
      .map(k => new Doc(this.firestore, k));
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
      delete: (ref: Doc) => ops.push(() => this.values.delete(ref.path)),
    };
    const res = await fn(tx);
    ops.forEach(op => op());
    return res;
  }
}

test('mobile OAuth ticket is single-use, sets browser state cookie in system browser, and rejects replay or expiry', async () => {
  const prevAppId = process.env.META_APP_ID;
  const prevSecret = process.env.META_APP_SECRET;
  const prevRedirect = process.env.META_REDIRECT_URI;
  const prevCrypto = process.env.META_TOKEN_ENCRYPTION_KEY;
  const prevOrigin = process.env.VELOXA_BILLING_ORIGIN;
  process.env.META_APP_ID = '1234567890';
  process.env.META_APP_SECRET = 'meta-app-secret-for-test';
  process.env.META_REDIRECT_URI = 'https://veloxa.dafinicode.com/api/veloxa/meta/callback';
  process.env.META_TOKEN_ENCRYPTION_KEY = randomBytes(32).toString('base64');
  process.env.VELOXA_BILLING_ORIGIN = 'https://veloxa.dafinicode.com';

  try {
    const db = new Db();
    const wsId = 'ws_mobile_1';
    const ref = db.collection('workspaces').doc(wsId);
    const workspace = { ownerUid: 'owner-m', snapshotJson: '{}' };
    db.values.set(ref.path, workspace);
    let now = 1_000_000_000;
    const authorize = async () => ({ ref: ref as any, workspace, workspaceId: wsId, user: { uid: 'owner-m' } as any });

    const ticketRes = await createMobileOAuthTicket(
      new Request('https://veloxa.dafinicode.com/api/veloxa/mobile/oauth-ticket', {
        method: 'POST',
        body: JSON.stringify({ workspaceId: wsId, flow: 'meta' }),
      }),
      { authorize: authorize as any, database: db as any, now: () => now },
    );

    const launchUrl = new URL(ticketRes.launchUrl);
    assert.equal(launchUrl.origin, 'https://veloxa.dafinicode.com');
    assert.equal(launchUrl.pathname, '/api/veloxa/mobile/oauth-launch');

    const redirectRes = await launchMobileOAuth(
      new Request(launchUrl.toString()),
      { database: db as any, now: () => now },
    );
    assert.equal(redirectRes.status, 303);
    const location = new URL(redirectRes.headers.get('location')!);
    assert.equal(location.hostname, 'www.facebook.com');
    const cookies = redirectRes.headers.getSetCookie();
    assert.equal(cookies.some(c => c.startsWith('__Host-veloxa_meta_oauth=')), true);
    verifyOAuthBrowserState(new Request(`https://veloxa.dafinicode.com/api/veloxa/meta/callback?state=${location.searchParams.get('state')}`, {
      headers: { cookie: cookies.map(c => c.split(';')[0]).join('; ') },
    }), 'meta');

    // Replay of consumed ticket must fail cleanly
    await assert.rejects(
      launchMobileOAuth(new Request(launchUrl.toString()), { database: db as any, now: () => now }),
      err => err instanceof ApiError && err.status === 400 && err.code === 'expired_mobile_ticket',
    );

    // Expired ticket (>60s) must fail cleanly
    const secondTicket = await createMobileOAuthTicket(
      new Request('https://veloxa.dafinicode.com/api/veloxa/mobile/oauth-ticket', {
        method: 'POST',
        body: JSON.stringify({ workspaceId: wsId, flow: 'meta_ads' }),
      }),
      { authorize: authorize as any, database: db as any, now: () => now },
    );
    now += 61_000;
    await assert.rejects(
      launchMobileOAuth(new Request(secondTicket.launchUrl), { database: db as any, now: () => now }),
      err => err instanceof ApiError && err.status === 400 && err.code === 'expired_mobile_ticket',
    );
  } finally {
    const restore = (k: string, v: string | undefined) => { if (v === undefined) delete process.env[k]; else process.env[k] = v; };
    restore('META_APP_ID', prevAppId);
    restore('META_APP_SECRET', prevSecret);
    restore('META_REDIRECT_URI', prevRedirect);
    restore('META_TOKEN_ENCRYPTION_KEY', prevCrypto);
    restore('VELOXA_BILLING_ORIGIN', prevOrigin);
  }
});

test('youtube mobileReturn state redirects callback back to veloxa://oauth-callback?youtube=failed cleanly', async () => {
  const env: YouTubeEnv = {
    YOUTUBE_OAUTH_ENABLED: 'true',
    YOUTUBE_CLIENT_ID: 'client-id-123',
    YOUTUBE_CLIENT_SECRET: 'client-secret-456',
    YOUTUBE_REDIRECT_URI: 'https://veloxa.dafinicode.com/api/veloxa/youtube/callback',
    YOUTUBE_OAUTH_ALLOWED_WORKSPACE_IDS: 'ws_yt_m',
    YOUTUBE_TOKEN_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
  };
  const db = new Db();
  const wsId = 'ws_yt_m';
  const ref = db.collection('workspaces').doc(wsId);
  const workspace = { ownerUid: 'owner-yt', snapshotJson: JSON.stringify({ brand: { workspaceId: wsId, businessName: 'Cafe Uji' } }) };
  db.values.set(ref.path, workspace);
  const authorize = async () => ({ ref: ref as any, workspace, workspaceId: wsId, user: { uid: 'owner-yt' } as any });

  const ticketRes = await createMobileOAuthTicket(
    new Request('https://veloxa.dafinicode.com/api/veloxa/mobile/oauth-ticket', {
      method: 'POST',
      body: JSON.stringify({ workspaceId: wsId, flow: 'youtube', businessId: 'primary', startRevision: 0 }),
    }),
    { authorize: authorize as any, database: db as any },
  );
  const launchRes = await launchMobileOAuth(new Request(ticketRes.launchUrl), { database: db as any, env });
  assert.equal(launchRes.status, 303);
  const authUrl = new URL(launchRes.headers.get('location')!);
  assert.equal(authUrl.hostname, 'accounts.google.com');
  const state = authUrl.searchParams.get('state')!;
  const cookieHeader = launchRes.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');

  const cbRes = await youtubeCallback(
    new Request(`https://veloxa.dafinicode.com/api/veloxa/youtube/callback?state=${state}&error=access_denied`, {
      headers: { cookie: cookieHeader },
    }),
    { database: db as any, env },
  );
  assert.equal(cbRes.status, 303);
  assert.equal(cbRes.headers.get('location'), 'veloxa://oauth-callback?youtube=failed');
});
