import assert from 'node:assert/strict';
import test from 'node:test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { PAID_ACCESS_DAYS } from '../billing';
import { effectiveWorkspacePlan } from '../subscription';
import { SUBSCRIPTION_PLANS } from '../veloxa-engine';
import { beginWorkspaceInvoice, billingWorkspace, checkWorkspaceInvoice, confirmDuitkuPayment, readAdminBilling, readWorkspaceBilling } from './billing';
import { checkDuitkuInvoice, createDuitkuInvoice, duitkuCallbackSignature, duitkuConfig, duitkuPopSignature, duitkuStatusSignature, parseDuitkuCallback, type DuitkuConfig } from './duitku';
import { ApiError } from './http';

const now = Date.parse('2026-11-14T10:00:00+07:00');
const sandbox = { mode: 'sandbox', merchantCode: 'TEST1', key: 'fixture-key', origin: 'https://billing.example.test' } satisfies DuitkuConfig;
const production = { ...sandbox, mode: 'production' } satisfies DuitkuConfig;
const fixtureId = 'vlx_0123456789abcdef0123456789abcdef';
const providerReference = 'DUITKU_TEST_REFERENCE';
const workspaceId = 'billing_test_workspace';
const price = SUBSCRIPTION_PLANS.starter_500k.priceMonthlyIdr;
const url = 'https://billing.example.test/api/veloxa/billing/';
const day = 86_400_000;
const accessMs = PAID_ACCESS_DAYS * day;
const owner = { uid: 'billing_owner', email: 'owner@example.test', email_verified: true } as DecodedIdToken;
const status = (value: number) => (error: unknown) => error instanceof ApiError && error.status === value;
const json = (data: unknown, statusCode = 200) => Response.json(data, { status: statusCode });

function callback(id: string, overrides: Record<string, string> = {}) {
  const amount = String(price);
  return new Request(url + 'webhook/', { method: 'POST', body: new URLSearchParams({
    merchantCode: sandbox.merchantCode, merchantOrderId: id, reference: providerReference, amount, resultCode: '00',
    signature: duitkuCallbackSignature(sandbox.merchantCode, amount, id, sandbox.key), ...overrides,
  }) });
}

test('expiry falls back to free quota without removing paid plan history; legacy grants persist', () => {
  const paid = { subscriptionPlanId: 'starter_500k', subscriptionPaidUntilMs: now + day };
  assert.equal(effectiveWorkspacePlan(paid, now), 'starter_500k');
  assert.equal(effectiveWorkspacePlan(paid, now + day), 'free_trial');
  assert.deepEqual(billingWorkspace(workspaceId, paid, now + day), { id: workspaceId, name: workspaceId,
    planId: 'free_trial', state: 'expired', paidUntil: now + day });
  assert.equal(effectiveWorkspacePlan({ subscriptionPlanId: 'growth_1000k' }, now), 'growth_1000k');
  assert.equal(billingWorkspace(workspaceId, { subscriptionPlanId: 'growth_1000k' }, now).state, 'legacy');
  assert.equal(effectiveWorkspacePlan({ subscriptionPlanId: 'growth_1000k', subscriptionPaidUntilMs: 'forever' }, now), 'free_trial');
  assert.equal(effectiveWorkspacePlan({ subscriptionPlanId: '__proto__' }, now), 'free_trial');
});

test('Duitku uses the documented signed checkout and status requests and rejects unsafe redirects', async () => {
  const input = { id: fixtureId, amountIdr: price, planName: 'Veloxa Starter', email: owner.email!, now, expiryMinutes: 60 };
  assert.equal(duitkuConfig({ DUITKU_MERCHANT_CODE: 'TEST1', DUITKU_API_KEY: 'fixture-key', VELOXA_DUITKU_MODE: 'production',
    VELOXA_BILLING_ORIGIN: 'http://localhost:3035' }), null);
  assert.equal(duitkuConfig({ DUITKU_MERCHANT_CODE: 'TEST1', DUITKU_API_KEY: 'fixture-key', VELOXA_DUITKU_MODE: 'production',
    VELOXA_BILLING_ORIGIN: sandbox.origin })?.mode, 'production');
  const checkoutUrl = 'https://app-sandbox.duitku.com/redirect_checkout?reference=' + providerReference;
  assert.deepEqual(await createDuitkuInvoice(sandbox, input, async (target, options) => {
    assert.equal(target, 'https://api-sandbox.duitku.com/api/merchant/createInvoice');
    const headers = new Headers(options?.headers);
    assert.equal(headers.get('x-duitku-signature'), duitkuPopSignature(sandbox.merchantCode, String(now), sandbox.key));
    assert.equal(headers.get('x-duitku-timestamp'), String(now));
    const body = JSON.parse(String(options?.body));
    assert.equal(body.merchantOrderId, fixtureId);
    assert.equal(body.paymentAmount, price);
    assert.equal(body.returnUrl, sandbox.origin + '/?billing=return');
    assert.equal(body.callbackUrl, sandbox.origin + '/api/veloxa/billing-webhook/');
    return json({ merchantCode: sandbox.merchantCode, reference: providerReference, statusCode: '00', paymentUrl: checkoutUrl });
  }), { reference: providerReference, paymentUrl: checkoutUrl + '&lang=id' });
  await assert.rejects(createDuitkuInvoice(sandbox, input, async () => json({
    merchantCode: sandbox.merchantCode, reference: providerReference, statusCode: '00', paymentUrl: checkoutUrl.replace('.duitku.com', '.duitku.com.attacker.test'),
  })), status(502));
  const result = await checkDuitkuInvoice(production, fixtureId, async (target, options) => {
    assert.equal(target, 'https://passport.duitku.com/webapi/api/merchant/transactionStatus');
    assert.deepEqual(JSON.parse(String(options?.body)), { merchantCode: production.merchantCode,
      merchantOrderId: fixtureId, signature: duitkuStatusSignature(production.merchantCode, fixtureId, production.key) });
    return json({ merchantOrderId: fixtureId, reference: providerReference, statusCode: '01', amount: String(price) + '.00' });
  });
  assert.deepEqual(result, { status: 'found', merchantOrderId: fixtureId, reference: providerReference, statusCode: '01', amount: price });
  assert.deepEqual(await checkDuitkuInvoice(production, fixtureId, async () => json({ Message: 'Transaction not found' }, 404)), { status: 'not_found' });
  assert.deepEqual(await parseDuitkuCallback(callback(fixtureId), sandbox), { id: fixtureId, amount: price, reference: providerReference });
  await assert.rejects(parseDuitkuCallback(callback(fixtureId, { amount: '1' }), sandbox), status(403));
  await assert.rejects(readAdminBilling(new Request(url), { authorize: async () => owner }), status(403));
  await assert.rejects(confirmDuitkuPayment(callback(fixtureId), { config: null }), status(501));
});

test('Duitku POP not_found releases failed creating locks and expired pending locks while preserving active pending links', async () => {
  const rows = new Map<string, Record<string, unknown>>();
  let currentTime = now;
  const docRef = (path: string): any => ({
    path, id: path.split('/').at(-1), firestore: db,
    collection: (name: string) => colRef(`${path}/${name}`),
    get: async () => ({ exists: rows.has(path), get: (k: string) => rows.get(path)?.[k], data: () => rows.get(path) ? structuredClone(rows.get(path)) : undefined }),
  });
  const colRef = (path: string): any => ({
    doc: (id: string) => docRef(`${path}/${id}`),
    orderBy: () => ({ limit: () => ({ get: async () => ({ docs: [] }) }) }),
    where: () => ({ count: () => ({ get: async () => ({ data: () => ({ count: 0 }) }) }) }),
  });
  const db: any = {
    collection: (name: string) => colRef(name),
    runTransaction: async (fn: (tx: any) => Promise<unknown>) => {
      const ops: (() => void)[] = [];
      const tx = {
        get: (r: any) => r.get(),
        getAll: (...refs: any[]) => Promise.all(refs.map(r => r.get())),
        create: (r: any, d: Record<string, unknown>) => ops.push(() => { if (rows.has(r.path)) throw new Error('exists'); rows.set(r.path, structuredClone(d)); }),
        set: (r: any, d: Record<string, unknown>) => ops.push(() => { rows.set(r.path, structuredClone(d)); }),
        update: (r: any, d: Record<string, unknown>) => ops.push(() => { rows.set(r.path, { ...(rows.get(r.path) || {}), ...structuredClone(d) }); }),
        delete: (r: any) => ops.push(() => { rows.delete(r.path); }),
      };
      const out = await fn(tx);
      ops.forEach(op => op());
      return out;
    },
  };
  const wsRef = docRef(`workspaces/${workspaceId}`);
  rows.set(wsRef.path, { ownerUid: owner.uid, name: 'Test', subscriptionPlanId: 'free_trial' });
  let failCreate = true;
  let statusResponse: () => Response = () => json({ Message: 'Transaction not found' }, 404);
  const fetcher: typeof fetch = async (target) => {
    if (String(target).endsWith('/createInvoice')) {
      if (failCreate) throw new Error('timeout');
      return json({ merchantCode: production.merchantCode, reference: providerReference, statusCode: '00',
        paymentUrl: `https://app-prod.duitku.com/redirect_checkout?reference=${providerReference}` });
    }
    return statusResponse();
  };
  const deps = { database: db, config: production, authorizeWorkspace: async () => ({ user: owner, ref: wsRef, workspace: rows.get(wsRef.path)!, workspaceId }), now: () => currentTime, fetcher };
  const req = (method: string, body: object) => new Request(url, { method, body: JSON.stringify({ workspaceId, ...body }) });

  await assert.rejects(beginWorkspaceInvoice(req('POST', { planId: 'starter_500k' }), deps), status(502));
  const failedId = [...rows.keys()].find(k => k.includes('/private_billing_invoices/'))!.split('/').at(-1)!;
  const lockPath = `${wsRef.path}/private_billing_state/checkout_production`;
  assert.equal(rows.get(lockPath)?.invoiceId, failedId);
  const checkedFailed = await checkWorkspaceInvoice(req('PATCH', { invoiceId: failedId }), deps);
  assert.equal(checkedFailed.invoice.state, 'cancelled');
  assert.equal(rows.has(lockPath), false);

  failCreate = false;
  const created = await beginWorkspaceInvoice(req('POST', { planId: 'starter_500k' }), deps);
  assert.equal(created.invoice.state, 'pending');
  const activeCheck = await checkWorkspaceInvoice(req('PATCH', { invoiceId: created.invoice.id }), deps);
  assert.equal(activeCheck.invoice.state, 'pending');
  assert.ok(activeCheck.invoice.paymentUrl);
  assert.equal(rows.has(lockPath), true);

  currentTime += 61 * 60_000;
  const expiredCheck = await checkWorkspaceInvoice(req('PATCH', { invoiceId: created.invoice.id }), deps);
  assert.equal(expiredCheck.invoice.state, 'cancelled');
  assert.equal(rows.has(lockPath), false);
});

test('billing uses Super Admin overridden plan pricing for checkout, dialog, admin list, and locks pending invoice amounts', async () => {
  const overridePrice = 399_000;
  const laterPrice = 449_000;
  const rows = new Map<string, Record<string, unknown>>([
    [`workspaces/${workspaceId}`, { ownerUid: owner.uid, name: 'Promo Cafe', subscriptionPlanId: 'free_trial' }],
    ['private_admin_settings/global', {
      plans: { starter_500k: { dailyDraftLimit: 4, monthlyPublicationLimit: 25, dailyPublicationLimit: null, priceMonthlyIdr: overridePrice } },
    }],
  ]);
  const snapshot = (path: string) => ({
    id: path.split('/').at(-1), exists: rows.has(path),
    get: (k: string) => rows.get(path)?.[k],
    data: () => rows.get(path) ? structuredClone(rows.get(path)) : undefined,
  });
  const docRef = (path: string): any => ({
    path, id: path.split('/').at(-1), firestore: db,
    collection: (name: string) => colRef(`${path}/${name}`),
    get: async () => snapshot(path),
  });
  const colRef = (path: string): any => ({
    doc: (id: string) => docRef(`${path}/${id}`),
    orderBy: () => ({
      limit: () => ({ get: async () => ({ docs: [] }) }),
      select: () => ({ limit: () => ({ get: async () => ({ docs: [snapshot(`workspaces/${workspaceId}`)], size: 1 }) }) }),
    }),
    where: () => ({ count: () => ({ get: async () => ({ data: () => ({ count: 0 }) }) }) }),
  });
  const db: any = {
    collection: (name: string) => colRef(name),
    runTransaction: async (fn: (tx: any) => Promise<unknown>) => {
      const ops: (() => void)[] = [];
      const tx = {
        get: (r: any) => r.get(),
        getAll: (...refs: any[]) => Promise.all(refs.map(r => r.get())),
        create: (r: any, d: Record<string, unknown>) => ops.push(() => { if (rows.has(r.path)) throw new Error('exists'); rows.set(r.path, structuredClone(d)); }),
        set: (r: any, d: Record<string, unknown>) => ops.push(() => { rows.set(r.path, structuredClone(d)); }),
        update: (r: any, d: Record<string, unknown>) => ops.push(() => { rows.set(r.path, { ...(rows.get(r.path) || {}), ...structuredClone(d) }); }),
        delete: (r: any) => ops.push(() => { rows.delete(r.path); }),
      };
      const out = await fn(tx);
      ops.forEach(op => op());
      return out;
    },
  };
  let requestedAmount = 0;
  let confirmAmount = overridePrice;
  const fetcher: typeof fetch = async (target, init) => {
    const payload = JSON.parse(String(init?.body || '{}'));
    if (String(target).endsWith('/createInvoice')) {
      requestedAmount = payload.paymentAmount;
      return json({
        merchantCode: sandbox.merchantCode, reference: providerReference, statusCode: '00',
        paymentUrl: `https://app-sandbox.duitku.com/redirect_checkout?reference=${providerReference}`,
      });
    }
    return json({ merchantOrderId: payload.merchantOrderId, reference: providerReference, statusCode: '00', amount: String(confirmAmount) });
  };
  const wsRef = docRef(`workspaces/${workspaceId}`);
  const deps = {
    database: db, config: sandbox, now: () => now, fetcher,
    authorize: async () => ({ ...owner, role: 'admin' }) as DecodedIdToken,
    authorizeWorkspace: async () => ({ user: owner, ref: wsRef, workspace: rows.get(wsRef.path)!, workspaceId }),
  };

  const wsView = await readWorkspaceBilling(new Request(`${url}?workspaceId=${workspaceId}`), deps);
  assert.equal(wsView.plans.find(p => p.id === 'starter_500k')?.priceMonthlyIdr, overridePrice);

  const adminView = await readAdminBilling(new Request(url), deps);
  assert.ok('plans' in adminView && Array.isArray(adminView.plans));
  assert.equal(adminView.plans.find(p => p.id === 'starter_500k')?.priceMonthlyIdr, overridePrice);
  assert.equal(adminView.plans.find(p => p.id === 'starter_500k')?.maxYoutubeMinutes, 15);

  const created = await beginWorkspaceInvoice(new Request(url, { method: 'POST', body: JSON.stringify({ workspaceId, planId: 'starter_500k' }) }), deps);
  assert.equal(requestedAmount, overridePrice);
  assert.equal(created.invoice.amountIdr, overridePrice);

  // Changing global plan price while invoice is pending must not break reconciliation of that pending invoice.
  rows.set('private_admin_settings/global', {
    plans: { starter_500k: { dailyDraftLimit: 4, monthlyPublicationLimit: 25, dailyPublicationLimit: null, priceMonthlyIdr: laterPrice } },
  });
  confirmAmount = overridePrice;
  await confirmDuitkuPayment(callback(created.invoice.id, {
    amount: String(overridePrice),
    signature: duitkuCallbackSignature(sandbox.merchantCode, String(overridePrice), created.invoice.id, sandbox.key),
  }), deps);
  assert.equal(rows.get(`${wsRef.path}/private_billing_invoices/${created.invoice.id}`)?.state, 'paid');
});

test('emulator billing preserves checkout locks, validates confirmations and applies paid days exactly once', {
  skip: !process.env.FIRESTORE_EMULATOR_HOST,
}, async () => {
  assert.match(process.env.FIRESTORE_EMULATOR_HOST!, /^(localhost|127\.0\.0\.1):\d+$/);
  const app = initializeApp({ projectId: 'demo-veloxa-billing' }, 'veloxa-billing-emulator');
  const database = getFirestore(app);
  const id = workspaceId + Date.now();
  const ref = database.collection('workspaces').doc(id);
  const lock = (mode: DuitkuConfig['mode']) => ref.collection('private_billing_state').doc(`checkout_${mode}`);
  const orderIds: string[] = [];
  let fetched = 0;
  let createFails = false;
  let providerState = '01';
  let amount = price;
  let mode: DuitkuConfig['mode'] = 'sandbox';
  const fetcher: typeof fetch = async (target, options) => {
    fetched++;
    const body = JSON.parse(String(options?.body));
    if (String(target).endsWith('/createInvoice')) {
      orderIds.push(body.merchantOrderId);
      if (createFails) throw new Error('fixture network timeout');
      return json({ merchantCode: sandbox.merchantCode, reference: providerReference, statusCode: '00',
        paymentUrl: `https://app-${mode === 'sandbox' ? 'sandbox' : 'prod'}.duitku.com/redirect_checkout?reference=${providerReference}` });
    }
    return json({ merchantOrderId: body.merchantOrderId, reference: providerReference, statusCode: providerState, amount });
  };
  const authorizeWorkspace = async () => ({ user: owner, ref, workspace: (await ref.get()).data()!, workspaceId: id });
  const authorize = async () => ({ ...owner, role: 'admin' }) as DecodedIdToken;
  const deps = { database, config: sandbox as DuitkuConfig, authorizeWorkspace, authorize, now: () => now, fetcher };
  const request = (method: string, data: object) => new Request(url, { method, body: JSON.stringify({ workspaceId: id, ...data }) });
  const buy = () => beginWorkspaceInvoice(request('POST', { planId: 'starter_500k' }), deps);
  const read = () => readWorkspaceBilling(new Request(url + '?workspaceId=' + id), deps);
  const confirm = (order: string, overrides?: Record<string, string>) => confirmDuitkuPayment(callback(order, overrides), deps);
  try {
    await ref.set({ ownerUid: owner.uid, name: 'Berez Billing Test', subscriptionPlanId: 'free_trial', quotaUsed: 0, quotaLimit: 20 });
    assert.equal((await read()).mode, 'sandbox');
    await assert.rejects(beginWorkspaceInvoice(request('POST', { planId: 'starter_500k' }), { ...deps, config: null }), status(501));
    assert.equal(fetched, 0);
    const concurrent = await Promise.allSettled([buy(), buy()]);
    assert.equal(fetched, 1);
    assert.equal(concurrent.filter(result => result.status === 'fulfilled').length, 1);
    const first = orderIds.at(-1)!;
    await assert.rejects(confirm(first), status(503));
    assert.equal((await lock('sandbox').get()).get('invoiceId'), first);
    assert.equal((await ref.get()).get('subscriptionPlanId'), 'free_trial');
    providerState = '00';
    amount = 1;
    await assert.rejects(confirm(first), status(409));
    amount = price;
    await confirm(first);
    assert.equal((await read()).invoices[0].state, 'paid');
    assert.equal((await ref.get()).get('subscriptionPaidUntilMs'), undefined);
    assert.equal((await lock('sandbox').get()).exists, false);
    const { invoice: abandonedSandbox } = await buy();

    mode = 'production';
    deps.config = production;
    const { invoice: second } = await buy();
    assert.equal(second.state, 'pending');
    assert.equal((await lock('sandbox').get()).get('invoiceId'), abandonedSandbox.id);
    await Promise.all([confirm(second.id), confirm(second.id)]);
    assert.equal((await ref.get()).get('subscriptionPaidUntilMs'), now + accessMs);
    assert.equal((await read()).workspace.planId, 'starter_500k');
    assert.equal((await read()).publication.limit, SUBSCRIPTION_PLANS.starter_500k.monthlyPostQuota);
    await assert.rejects(beginWorkspaceInvoice(request('POST', { planId: 'growth_1000k' }), deps), status(409));
    const { invoice: renewal } = await buy();
    await confirm(renewal.id);
    assert.equal((await ref.get()).get('subscriptionPaidUntilMs'), now + accessMs * 2);
    const detail = await readAdminBilling(new Request(url + '?workspaceId=' + id), deps);
    assert.ok('costs' in detail);
    assert.equal(detail.costs.paidIdr, price * 2);
    assert.equal(detail.invoices.find(item => item.id === second.id)?.paymentUrl, null);

    createFails = true;
    await assert.rejects(buy(), status(502));
    const lost = orderIds.at(-1)!;
    assert.equal((await lock('production').get()).get('invoiceId'), lost);
    await assert.rejects(buy(), status(409));
    providerState = '02';
    const checked = await checkWorkspaceInvoice(request('PATCH', { invoiceId: lost }), deps);
    assert.equal(checked.invoice.state, 'cancelled');
    assert.equal((await lock('production').get()).exists, false);
    assert.equal((await ref.get()).get('subscriptionPaidUntilMs'), now + accessMs * 2);
  } finally {
    try {
      await Promise.all([database.recursiveDelete(ref), ...orderIds.map(id => database.collection('private_billing_order_index').doc(id).delete())]);
    } finally { await deleteApp(app); }
  }
});
