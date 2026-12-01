import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { draftBusiness, type BusinessContext } from '../business-context';
import type { MetaAdsDashboard, MetaAdsExecution } from '../meta-ads';
import type { ContentDraft } from '../veloxa-types';
import { requireWorkspace, workspaceIdSchema } from './auth';
import { resolveBusinessContext } from './business-contexts';
import { adminBucket } from './firebase';
import { ApiError, readJson } from './http';
import { decryptMetaToken } from './meta-crypto';
import { MetaRequestError } from './meta-graph';
import { META_ADS_SCOPES } from './meta-oauth';
import { adAccountFields, marketingGraph, metaAdsAccount, metaAdsGeo, metaNumericId, searchMetaAdsCities, searchMetaAdsInterests, type MarketingGraph } from './meta-ads-graph';
import { readSocialAccounts } from './social-accounts';

type Ref = FirebaseFirestore.DocumentReference;
type Workspace = Awaited<ReturnType<typeof requireWorkspace>>;
type Data = FirebaseFirestore.DocumentData;
type Dependencies = { authorize?: typeof requireWorkspace; storage?: ReturnType<typeof adminBucket>; fetcher?: typeof fetch; decrypt?: typeof decryptMetaToken; now?: () => number };

const workspaceTarget = z.object({ workspaceId: workspaceIdSchema, businessId: z.string().regex(/^(primary|b_[a-f0-9-]{36})$/) });
const planId = z.string().regex(/^adcamp_[a-zA-Z0-9_-]{1,100}$/);
const prepareInput = workspaceTarget.extend({
  action: z.literal('prepare'), planId, adAccountId: metaNumericId,
  connectionId: z.string().regex(/^facebook_\d{1,32}$/), specialAdCategory: z.literal('NONE'),
}).strict();
const statusActions = ['activate', 'pause'] as const;
const statusInputs = statusActions.map(action => workspaceTarget.extend({ action: z.literal(action), planId, confirm: z.literal(true) }).strict());
const resumeInput = workspaceTarget.extend({ action: z.literal('resume'), planId, confirm: z.literal(true), reviewedEmptyCampaign: z.literal(true).optional() }).strict();
const operationInput = z.discriminatedUnion('action', [prepareInput, resumeInput, ...statusInputs]);

const websitePlan = z.object({
  id: planId,
  workspaceId: workspaceIdSchema,
  businessId: z.string().optional(),
  campaignName: z.string().trim().min(1).max(160),
  objective: z.literal('WEBSITE_CONVERSIONS'),
  destinationUrlOrWa: z.string().max(2000),
  promotedOfferingTitle: z.string().trim().min(1).max(200),
  originatedFromOrganicDraftId: z.string().regex(/^draft_[a-zA-Z0-9_-]{1,100}$/),
  destinationAccounts: z.array(z.object({ connectionId: z.string(), channel: z.string() })).max(50),
  demographics: z.object({
    ageMin: z.number().int().min(18).max(64), ageMax: z.number().int().min(19).max(65),
    genders: z.literal('all'), locations: z.array(z.object({ cityOrPinName: z.string().trim().min(1).max(250), radiusKm: z.number().int().min(3).max(80), metaCityKey: metaNumericId.optional() })).length(1),
  }).refine(value => value.ageMax > value.ageMin),
  validatedInterests: z.array(z.object({ id: z.string().max(64), name: z.string().trim().min(1).max(160) })).max(10).optional(),
  budget: z.object({
    appliedDailyBudgetIdr: z.number().int().min(25000), durationDays: z.number().int().min(1).max(90), totalBudgetIdr: z.number().int().positive(),
  }).refine(value => value.appliedDailyBudgetIdr * value.durationDays === value.totalBudgetIdr),
});

const minute = 60_000;
const operationTimeout = 5 * minute;
const executionRef = (ref: Ref, businessId: string, id: string) => ref.collection('meta_ads_executions').doc(createHash('sha256').update(JSON.stringify([businessId, id])).digest('hex'));
const credentialRef = (ref: Ref) => ref.collection('meta_ads_credentials').doc('current');
const isOperationInProgress = (row: Data) => ['preparing', 'activating', 'pausing'].includes(row.status);
const legacyAdRejection = 'Meta menolak langkah iklan. Periksa detail di Ads Manager sebelum mencoba lagi.';
const legacyResumeOutcome = 'Pembuatan iklan belum terkonfirmasi. Periksa iklan pada kampanye yang sama di Ads Manager.';
const billingMessage = 'Meta meminta metode pembayaran pada akun iklan. Setelah menambahkannya di Meta, lanjutkan pembuatan kampanye ini dalam status dijeda.';
const authenticationMessage = 'Meta meminta Anda mengautentikasi akun iklan di Ads Manager. Setelah selesai, lanjutkan pembuatan iklan pada kampanye ini.';
function adAccountBlock(error: unknown) {
  if (!(error instanceof MetaRequestError) || error.uncertain) return undefined;
  if (error.providerCode === 100 && error.providerSubcode === 1359188) return { code: 'payment_required', message: billingMessage };
  if (error.providerCode === 31 && error.providerSubcode === 3858385) return { code: 'authentication_required', message: authenticationMessage };
}
const isResumable = (row: Data, now: number) => row.status === 'attention' && row.operation === null && !row.adId && Number.isSafeInteger(row.endsAt) && row.endsAt > now &&
  [row.campaignId, row.adSetId, row.creativeId, row.adAccountId, row.pageId].every(id => metaNumericId.safeParse(id).success) &&
  (['payment_required', 'authentication_required', 'ad_check_retry'].includes(row.failureCode) || !row.failureCode && row.message === legacyAdRejection ||
    // The first resume release stopped before the write when Meta renamed a creative.
    row.failureCode === 'ad_manual_review' && row.message === 'Materi iklan berubah. Tinjau kampanye di Ads Manager.');
// Old releases combined definite rejections and unknown outcomes. Require a
// separate user review after the request window, then verify all remote objects.
const needsResumeReview = (row: Data, now: number) => row.status === 'attention' && row.failureCode === 'ad_manual_review' && row.message === legacyResumeOutcome &&
  row.updatedAt + operationTimeout < now && isResumable({ ...row, failureCode: 'ad_check_retry' }, now);

function publicExecution(row: Data, now: number): MetaAdsExecution {
  const expiredOperation = isOperationInProgress(row) && Number(row.updatedAt) + operationTimeout < now;
  return {
    planId: row.planId, adAccountId: row.adAccountId, adAccountName: row.adAccountName,
    connectionId: row.connectionId, destinationUrl: row.destinationUrl, dailyBudgetIdr: row.dailyBudgetIdr,
    totalBudgetIdr: row.totalBudgetIdr, durationDays: row.durationDays, updatedAt: row.updatedAt,
    status: expiredOperation ? 'attention' : row.status,
    ...(row.title && { title: row.title }), ...(row.insights && { insights: row.insights }),
    ...(row.effectiveStatus && { effectiveStatus: row.effectiveStatus }),
    ...(row.campaignId && { campaignId: row.campaignId }), ...(row.adSetId && { adSetId: row.adSetId }),
    ...(row.adId && { adId: row.adId }), ...(row.endsAt && { endsAt: row.endsAt }),
    ...(isResumable(row, now) && { canResume: true }),
    ...(needsResumeReview(row, now) && { canResume: true, reviewBeforeResume: true }),
    ...(row.status === 'attention' && row.failureCode === 'payment_required' && { paymentRequired: true }),
    ...(expiredOperation ? { message: 'Proses terhenti. Periksa status kampanye di Meta Ads Manager.' } : row.message && { message: row.message }),
  };
}

function readCredential(row: Data | undefined, ownerUid: unknown, now: number) {
  if (!row || row.authorizedBy !== ownerUid) return { status: 'disconnected' as const };
  const missing = META_ADS_SCOPES.filter(scope => !Array.isArray(row.scopes) || !row.scopes.includes(scope));
  if (missing.length) return { status: 'permission_error' as const, missing };
  if (!Number.isSafeInteger(row.expiresAt) || row.expiresAt < 0 || row.expiresAt > 0 && row.expiresAt <= now) return { status: 'expired' as const };
  if (typeof row.encryptedToken !== 'string' || !row.encryptedToken) return { status: 'permission_error' as const };
  return { status: 'connected' as const, token: row.encryptedToken, authorizedAt: row.authorizedAt };
}

function assertSafeAdAccountTarget(adAccountId: string, isMockedFetcher: boolean) {
  const sandboxIds = (process.env.META_ADS_SANDBOX_ACCOUNT_IDS || '')
    .split(',')
    .map(value => value.trim().replace(/^act_/i, ''))
    .filter(Boolean);
  const cleanId = adAccountId.replace(/^act_/i, '');
  if (process.env.META_ADS_SANDBOX_ONLY === 'true' && !sandboxIds.includes(cleanId)) {
    throw new ApiError(403, 'Mode pengujian Meta Ads aktif. Gunakan Sandbox Ad Account yang terdaftar.', 'meta_ads_sandbox_only');
  }
  if (!isMockedFetcher && process.env.NODE_ENV !== 'production' && process.env.META_ADS_ALLOW_DEV_MUTATIONS !== 'true' && !sandboxIds.includes(cleanId)) {
    throw new ApiError(403, 'Pembuatan iklan live dinonaktifkan di lingkungan pengembangan demi keamanan akun Meta. Gunakan Sandbox Ad Account.', 'meta_ads_dev_blocked');
  }
}

function getMarketingGraph(credential: ReturnType<typeof readCredential>, ref: Ref, deps: Dependencies) {
  if (credential.status !== 'connected') throw new ApiError(409, 'Hubungkan kembali akun Meta Ads dan berikan izin yang diperlukan.', 'meta_ads_reconnect_required');
  try { return marketingGraph((deps.decrypt || decryptMetaToken)(credential.token, `${ref.id}/meta_ads`), deps.fetcher); }
  catch { throw new ApiError(409, 'Koneksi Meta Ads perlu dihubungkan kembali.', 'meta_ads_reconnect_required'); }
}

async function listIdentities(ref: Ref, context: BusinessContext, now: number, tx?: FirebaseFirestore.Transaction) {
  const query = ref.collection('private_meta_connections');
  const accounts = readSocialAccounts((await (tx ? tx.get(query) : query.get())).docs);
  return accounts.filter(row => row.channel === 'facebook' && (!row.expiresAt || row.expiresAt > now) && context.connectionIds.includes(row.connectionId));
}

async function insights(graph: MarketingGraph, id: string, now: number) {
  const [campaign, metrics] = await Promise.all([
    graph.get<Data>(id, { fields: 'effective_status' }),
    graph.get<{ data?: Data[] }>(`${id}/insights`, { fields: 'spend,impressions,clicks', date_preset: 'maximum' }),
  ]);
  const row = metrics.data?.[0];
  const values = [row?.spend, row?.impressions, row?.clicks].map(value => typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : NaN);
  return {
    ...(typeof campaign.effective_status === 'string' && /^[A-Z_]{1,40}$/.test(campaign.effective_status) && { effectiveStatus: campaign.effective_status }),
    ...(values.every(value => Number.isFinite(value) && value >= 0) && { insights: { spendIdr: values[0], impressions: values[1], clicks: values[2], asOf: now } }),
  };
}

export async function getMetaAds(request: Request, deps: Dependencies = {}): Promise<MetaAdsDashboard> {
  const query = new URL(request.url).searchParams;
  const input = workspaceTarget.parse({ workspaceId: query.get('workspaceId'), businessId: query.get('businessId') });
  const { user, workspace, ref } = await (deps.authorize || requireWorkspace)(request, input.workspaceId);
  const now = (deps.now || Date.now)();
  const { context } = await resolveBusinessContext(ref, workspace, input.businessId);
  const owner = workspace.ownerUid === user.uid;
  const [stored, rows, pages] = await Promise.all([
    credentialRef(ref).get(),
    ref.collection('meta_ads_executions').where('businessId', '==', context.id).limit(101).get(),
    listIdentities(ref, context, now),
  ]);
  const credential = readCredential(stored.data(), workspace.ownerUid, now);
  const campaigns = rows.docs.map(doc => publicExecution(doc.data(), now)).sort((a, b) => b.updatedAt - a.updatedAt);
  const result: MetaAdsDashboard = {
    canManage: owner, canPrepare: owner, connection: credential.status,
    ...(credential.missing && { missingScopes: credential.missing }),
    accounts: [], identities: pages.map(page => ({ connectionId: page.connectionId, name: page.accountName })), campaigns,
  };
  if (!owner || credential.status !== 'connected') return result;
  try {
    const graph = getMarketingGraph(credential, ref, deps);
    result.accounts = (await graph.list('me/adaccounts', { fields: adAccountFields })).map(metaAdsAccount).filter(account => account !== null);
    await Promise.all(campaigns.filter(campaign => campaign.campaignId && ['active', 'paused', 'attention'].includes(campaign.status)).slice(0, 5).map(async campaign => {
      try {
        const metrics = await insights(graph, campaign.campaignId!, now);
        const execution = executionRef(ref, context.id, campaign.planId);
        await ref.firestore.runTransaction(async tx => {
          const current = (await tx.get(execution)).data();
          if (current?.campaignId === campaign.campaignId && current?.updatedAt === campaign.updatedAt && (current?.metricsCheckedAt || 0) < now) {
            tx.update(execution, { ...metrics, metricsCheckedAt: now });
          }
        });
        Object.assign(campaign, metrics);
      }
      catch { /* Previously confirmed IDs remain available during a reporting failure. */ }
    }));
  } catch (error) {
    result.connection = error instanceof MetaRequestError && error.providerCode === 190 || error instanceof ApiError && error.code === 'meta_ads_reconnect_required'
      ? 'expired' : error instanceof MetaRequestError && [10, 200].includes(error.providerCode || 0) ? 'permission_error' : 'unavailable';
  }
  return result;
}

function assertOwner(workspace: Data | undefined, uid: string) {
  if (!workspace || workspace.ownerUid !== uid) throw new ApiError(403, 'Hanya pemilik workspace yang dapat mengelola kampanye Meta Ads.', 'forbidden');
}

async function savedPlan(workspace: Data, ref: Ref, id: string, context: BusinessContext) {
  const planDoc = await ref.collection('server_ad_plans').doc(id).get();
  if (planDoc.exists) {
    const candidate = planDoc.data()?.plan;
    const belongsToContext = candidate && typeof candidate === 'object' && (((candidate as { businessId?: string }).businessId || 'primary') === context.id);
    const plan = websitePlan.safeParse(belongsToContext ? candidate : null);
    if (!plan.success || plan.data.workspaceId !== ref.id) throw new ApiError(409, 'Siapkan rancangan kunjungan website dari satu gambar Studio pada bisnis ini.', 'meta_ads_plan_unsupported');
    return { plan: plan.data, serverPlanRevision: Number(planDoc.data()?.revision || 1) };
  }
  let raw: unknown;
  try { raw = JSON.parse(String(workspace.snapshotJson)).metaAdCampaigns; } catch { throw new ApiError(409, 'Rancangan bisnis belum dapat dibaca.'); }
  const matches = Array.isArray(raw) ? raw.filter(item => item?.id === id && (item.businessId || 'primary') === context.id) : [];
  const plan = websitePlan.safeParse(matches.length === 1 ? matches[0] : null);
  if (!plan.success || plan.data.workspaceId !== ref.id) throw new ApiError(409, 'Siapkan rancangan kunjungan website dari satu gambar Studio pada bisnis ini.', 'meta_ads_plan_unsupported');
  return { plan: plan.data, serverPlanRevision: undefined };
}

function validateDestination(raw: string, profileWebsite: string) {
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.href !== new URL(profileWebsite).href) throw new Error();
    return url.href;
  } catch { throw new ApiError(409, 'Website HTTPS pada rancangan harus sama dengan profil bisnis aktif.', 'meta_ads_destination_mismatch'); }
}

async function checkLegacyPageTasks(graph: MarketingGraph, pageId: string) {
  // Existing campaigns lack the original creative spec. Preserve the prior
  // activation gate for those records; new preparation validates with Meta Ads.
  const pages = await graph.list('me/accounts', { fields: 'id,tasks' });
  const adTasks = ['ADVERTISE', 'MANAGE', 'PROFILE_PLUS_ADVERTISE', 'PROFILE_PLUS_FULL_CONTROL'];
  if (!pages.some(page => page.id === pageId && Array.isArray(page.tasks) && page.tasks.some(task => adTasks.includes(task)))) {
    throw new ApiError(409, 'Akun Facebook yang menghubungkan Meta Ads belum memiliki izin membuat iklan untuk Halaman ini.', 'meta_ads_page_ineligible');
  }
}

function reportAdsFailure(phase: string, error: unknown) {
  console.warn('[veloxa/meta-ads] request failed', {
    phase,
    ...(error instanceof MetaRequestError && { code: error.providerCode, subcode: error.providerSubcode, uncertain: error.uncertain }),
  });
}

function preflightFailure(phase: 'image' | 'creative_validation', error: unknown) {
  if (error instanceof MetaRequestError && error.providerCode === 190) return new ApiError(409, 'Sesi Meta Ads berakhir. Hubungkan ulang akun iklan sebelum mencoba lagi.', 'meta_ads_reconnect_required');
  if (phase === 'creative_validation' && error instanceof MetaRequestError && [10, 200, 294].includes(error.providerCode || 0)) {
    return new ApiError(409, 'Meta tidak mengizinkan akun iklan ini memakai Halaman yang dipilih. Periksa izin keduanya atau pilih akun iklan lain. Kampanye belum dibuat.', 'meta_ads_page_ineligible');
  }
  if (error instanceof MetaRequestError && !error.uncertain) {
    const reason = phase === 'image' ? 'Meta menolak gambar iklan. Periksa gambar atau pilih materi lain.' : 'Meta menolak materi iklan untuk pasangan akun dan Halaman ini. Periksa materi dan tujuan iklan.';
    return new ApiError(409, `${reason} Kampanye belum dibuat.`, 'meta_ads_preflight_rejected');
  }
  return new ApiError(502, 'Pemeriksaan awal Meta belum selesai. Kampanye belum dibuat; Anda dapat mencoba lagi.', 'meta_ads_preflight_unavailable');
}

async function releasePreflight(ref: Ref, operation: string) {
  return ref.firestore.runTransaction(async tx => {
    const row = (await tx.get(ref)).data();
    if (!row || row.operation !== operation || row.status !== 'preparing' || row.campaignId || row.adSetId || row.adId || row.creativeId) {
      throw new ApiError(409, 'Status pembuatan berubah. Muat ulang sebelum mencoba lagi.', 'meta_ads_operation_changed');
    }
    tx.delete(ref);
  });
}

async function verifiedAccount(graph: MarketingGraph, accountId: string) {
  const account = metaAdsAccount(await graph.get(`act_${accountId}`, { fields: adAccountFields }));
  if (!account || account.id !== accountId || !account.eligible) throw new ApiError(409, 'Pilih akun iklan aktif dengan mata uang IDR dan izin beriklan.', 'meta_ads_account_ineligible');
  return account;
}

async function updateOperation(ref: Ref, operation: string, updates: Data, now: number) {
  const changes = { ...updates, updatedAt: now };
  return ref.firestore.runTransaction(async tx => {
    const row = (await tx.get(ref)).data();
    if (!row || row.operation !== operation) throw new ApiError(409, 'Operasi Meta Ads sedang ditangani oleh proses lain.');
    tx.update(ref, changes);
    return { ...row, ...changes };
  });
}

async function prepareCampaign(args: Workspace, context: BusinessContext, input: z.infer<typeof prepareInput>, deps: Dependencies, now: () => number) {
  assertSafeAdAccountTarget(input.adAccountId, Boolean(deps.fetcher));
  const { ref, workspace, user } = args;
  const campaign = executionRef(ref, context.id, input.planId);
  const existing = (await campaign.get()).data();
  if (existing) return publicExecution(existing, now());
  const { plan, serverPlanRevision } = await savedPlan(workspace, ref, input.planId, context);
  if (!plan.destinationAccounts.some(account => account.connectionId === input.connectionId && account.channel === 'facebook')) {
    throw new ApiError(409, 'Facebook Page perlu dipilih pada rancangan bisnis ini.', 'meta_ads_page_mismatch');
  }
  const destinationUrl = validateDestination(plan.destinationUrlOrWa, context.brand.websiteUrl);
  const [pages, stored, grant] = await Promise.all([
    listIdentities(ref, context, now()),
    ref.collection('social_drafts').doc(plan.originatedFromOrganicDraftId).get(),
    credentialRef(ref).get(),
  ]);
  const page = pages.find(account => account.connectionId === input.connectionId);
  if (!page || !metaNumericId.safeParse(page.accountId).success) throw new ApiError(409, 'Hubungkan Facebook Page ke bisnis ini sebelum membuat iklan.', 'meta_ads_page_ineligible');
  const source = stored.data();
  const draft = source?.draft as ContentDraft | undefined;
  if (!draft || draft.id !== plan.originatedFromOrganicDraftId || draft.workspaceId !== ref.id || draftBusiness(draft) !== context.id || draft.format !== 'single_post' || draft.renderedMedia?.mimeType !== 'image/jpeg' || typeof draft.caption !== 'string' || !draft.caption.trim() || typeof source?.storagePath !== 'string' || !source.storagePath.startsWith(`workspaces/${ref.id}/renders/`)) {
    throw new ApiError(409, 'Gambar Studio untuk iklan tidak tersedia di bisnis ini.', 'meta_ads_source_unavailable');
  }
  const credential = readCredential(grant.data(), user.uid, now());
  const graph = getMarketingGraph(credential, ref, deps);
  const { cityOrPinName, radiusKm, metaCityKey } = plan.demographics.locations[0];
  const [account, geo, media] = await Promise.all([
    verifiedAccount(graph, input.adAccountId), metaAdsGeo(graph, cityOrPinName, radiusKm, metaCityKey),
    (deps.storage || adminBucket()).file(source.storagePath).download(),
  ]);
  if (!media[0]?.length || media[0].length > 8 * 1024 * 1024 || media[0][0] !== 0xff || media[0][1] !== 0xd8) throw new ApiError(409, 'Gambar JPEG iklan belum tersedia atau melebihi batas unggah.', 'meta_ads_source_unavailable');
  const operation = randomUUID();
  const startsAt = now() + 3 * minute;
  const endsAt = startsAt + plan.budget.durationDays * 24 * 60 * minute;
  const numericInterests = (plan.validatedInterests || [])
    .filter(item => metaNumericId.safeParse(item.id).success)
    .slice(0, 10)
    .map(item => ({ id: item.id, name: item.name }));
  const targeting = {
    geo_locations: geo,
    age_min: plan.demographics.ageMin,
    age_max: plan.demographics.ageMax,
    publisher_platforms: ['facebook'],
    targeting_automation: { advantage_audience: 0 },
    ...(numericInterests.length ? { flexible_spec: [{ interests: numericInterests }] } : {}),
  };
  const initial = {
    planId: input.planId, title: plan.campaignName, businessId: context.id, adAccountId: account.id, adAccountName: account.name,
    ownerUid: user.uid, pageId: page.accountId, connectionId: page.connectionId, status: 'preparing', operation,
    destinationUrl, startsAt, endsAt, dailyBudgetIdr: plan.budget.appliedDailyBudgetIdr,
    totalBudgetIdr: plan.budget.totalBudgetIdr, durationDays: plan.budget.durationDays, targeting,
    createdAt: now(), updatedAt: now(),
  };
  const assertUnchanged = async (tx: FirebaseFirestore.Transaction) => {
    const latest = (await tx.get(ref)).data();
    assertOwner(latest, user.uid);
    const latestGrant = (await tx.get(credentialRef(ref))).data();
    const latestContext = (await resolveBusinessContext(ref, latest!, context.id, tx)).context;
    const planChanged = serverPlanRevision !== undefined
      ? (await tx.get(ref.collection('server_ad_plans').doc(plan.id))).data()?.revision !== serverPlanRevision
      : latest!.snapshotJson !== workspace.snapshotJson;
    if (planChanged || latestContext.revision !== context.revision || latestGrant?.encryptedToken !== grant.data()?.encryptedToken || !(await listIdentities(ref, latestContext, now(), tx)).some(item => item.connectionId === page.connectionId)) {
      throw new ApiError(409, 'Rancangan, akun, atau koneksi berubah. Tinjau kembali sebelum melanjutkan.');
    }
  };
  const previous = await ref.firestore.runTransaction(async tx => {
    const row = (await tx.get(campaign)).data();
    if (row) return row;
    await assertUnchanged(tx);
    tx.create(campaign, initial);
    return null;
  });
  if (previous) return publicExecution(previous, now());

  const accountPath = `act_${account.id}`;
  const name = `${plan.campaignName} [Veloxa ${campaign.id.slice(0, 12)}]`;
  let phase: 'image' | 'creative_validation' | 'scope_check' | 'campaign' | 'ad_set' | 'creative' | 'ad' = 'image';
  try {
    const imageHash = await graph.uploadImage(account.id, media[0]);
    const creativeSpec = {
      name, object_story_spec: JSON.stringify({ page_id: page.accountId, link_data: { link: destinationUrl, image_hash: imageHash,
        name: plan.promotedOfferingTitle, message: draft.caption.trim().slice(0, 2200), call_to_action: { type: 'LEARN_MORE' } } }),
    };
    phase = 'creative_validation';
    await graph.validateCreative(account.id, creativeSpec);
    phase = 'scope_check';
    await ref.firestore.runTransaction(async tx => {
      const row = (await tx.get(campaign)).data();
      if (row?.operation !== operation || row.status !== 'preparing') throw new ApiError(409, 'Status pembuatan berubah. Muat ulang sebelum mencoba lagi.', 'meta_ads_operation_changed');
      await assertUnchanged(tx);
    });
    phase = 'campaign';
    const campaignId = await graph.create(`${accountPath}/campaigns`, {
      name, objective: 'OUTCOME_TRAFFIC', status: 'PAUSED', special_ad_categories: '[]', buying_type: 'AUCTION', is_adset_budget_sharing_enabled: 'false',
    });
    await updateOperation(campaign, operation, { campaignId }, now());
    phase = 'ad_set';
    const adSetId = await graph.create(`${accountPath}/adsets`, {
      campaign_id: campaignId, name, optimization_goal: 'LINK_CLICKS', billing_event: 'IMPRESSIONS', status: 'PAUSED',
      // Meta's budget offset for IDR is one. No scaling from rupiah is needed.
      destination_type: 'WEBSITE', bid_strategy: 'LOWEST_COST_WITHOUT_CAP', lifetime_budget: String(initial.totalBudgetIdr),
      start_time: new Date(startsAt).toISOString(), end_time: new Date(endsAt).toISOString(),
      targeting: JSON.stringify(targeting),
    });
    await updateOperation(campaign, operation, { adSetId }, now());
    phase = 'creative';
    const creativeId = await graph.create(`${accountPath}/adcreatives`, creativeSpec);
    await updateOperation(campaign, operation, { creativeId, creativeSpec }, now());
    phase = 'ad';
    const adId = await graph.create(`${accountPath}/ads`, { name, adset_id: adSetId, creative: JSON.stringify({ creative_id: creativeId }), status: 'PAUSED' });
    return publicExecution(await updateOperation(campaign, operation, { adId, creativeSpec, status: 'paused', operation: null }, now()), now());
  } catch (error) {
    reportAdsFailure(phase, error);
    if (phase === 'scope_check') {
      await releasePreflight(campaign, operation);
      throw error;
    }
    if ((phase === 'image' || phase === 'creative_validation') && !(error instanceof ApiError && error.code === 'meta_ads_validation_unexpected_id')) {
      await releasePreflight(campaign, operation);
      throw preflightFailure(phase, error);
    }
    const step = { image: 'gambar', creative_validation: 'validasi materi', campaign: 'kampanye', ad_set: 'set iklan', creative: 'materi iklan', ad: 'iklan' }[phase];
    const message = error instanceof MetaRequestError && !error.uncertain
      ? `Meta menolak langkah ${step}. Periksa detail di Ads Manager sebelum mencoba lagi.`
      : `Langkah ${step} belum terkonfirmasi. Periksa Ads Manager sebelum mencoba lagi.`;
    const blocked = phase === 'ad' ? adAccountBlock(error) : undefined;
    return publicExecution(await updateOperation(campaign, operation, { status: 'attention', operation: null, message: blocked?.message ?? message,
      ...(blocked && { failureCode: blocked.code }),
    }, now()), now());
  }
}

function matchesTargeting(actual: Data | undefined, expected: Data | undefined) {
  if (!expected || !actual || actual.age_min !== expected.age_min || actual.age_max !== expected.age_max ||
      actual.targeting_automation?.advantage_audience !== 0 || actual.publisher_platforms?.length !== 1 || actual.publisher_platforms[0] !== 'facebook') return false;
  if (JSON.stringify(actual.flexible_spec || []) !== JSON.stringify(expected.flexible_spec || [])) return false;
  const geo = actual.geo_locations;
  if (!geo || Object.keys(geo).some(key => !['location_types', 'countries', 'cities'].includes(key) && geo[key]?.length !== 0)) return false;
  if (expected.geo_locations.countries) return geo.countries?.length === 1 && geo.countries[0] === 'ID' && !geo.cities?.length;
  const city = geo.cities?.[0];
  const selected = expected.geo_locations.cities[0];
  return !geo.countries?.length && geo.cities?.length === 1 && city.key === selected.key && city.radius === selected.radius && city.distance_unit === selected.distance_unit;
}

async function assertRemoteSetup(graph: MarketingGraph, row: Data, now: number, resuming: boolean) {
  const [campaign, adSet, creative, adSets, ads] = await Promise.all([
    graph.get<Data>(row.campaignId, { fields: 'id,account_id,status,objective,daily_budget,lifetime_budget,special_ad_categories' }),
    graph.get<Data>(row.adSetId, { fields: 'id,account_id,campaign_id,status,lifetime_budget,daily_budget,end_time,targeting' }),
    graph.get<Data>(row.creativeId, { fields: 'id,account_id,object_story_spec' }),
    graph.list(`${row.campaignId}/adsets`, { fields: 'id', limit: '2' }),
    graph.list(`${row.adSetId}/ads`, { fields: 'id', limit: '2' }),
  ]);
  const endTime = Date.parse(adSet.end_time);
  const changed = [
    ['campaign', campaign.id !== row.campaignId || campaign.account_id !== row.adAccountId || campaign.status !== 'PAUSED' || campaign.objective !== 'OUTCOME_TRAFFIC' || Number(campaign.daily_budget || 0) !== 0 || Number(campaign.lifetime_budget || 0) !== 0 || !Array.isArray(campaign.special_ad_categories) || campaign.special_ad_categories.some((value: unknown) => value !== 'NONE')],
    ['ad_set', adSet.id !== row.adSetId || adSet.account_id !== row.adAccountId || adSet.campaign_id !== row.campaignId || !(resuming ? adSet.status === 'PAUSED' : ['PAUSED', 'ACTIVE'].includes(adSet.status)) || Number(adSet.lifetime_budget) !== row.totalBudgetIdr || Number(adSet.daily_budget || 0) !== 0],
    ['schedule', !Number.isFinite(endTime) || endTime <= now || Math.abs(endTime - row.endsAt) >= 1000],
    ['targeting', !matchesTargeting(adSet.targeting, row.targeting)],
    ['creative', creative.id !== row.creativeId || creative.object_story_spec?.page_id !== row.pageId || creative.object_story_spec?.link_data?.link !== row.destinationUrl || resuming && creative.account_id !== row.adAccountId],
    ['inventory', adSets.length !== 1 || adSets[0].id !== row.adSetId || (resuming ? ads.length !== 0 : ads.length !== 1 || ads[0].id !== row.adId)],
  ].filter(([, mismatch]) => mismatch).map(([field]) => field);
  if (changed.length) {
    console.warn('[veloxa/meta-ads] remote setup mismatch', { resuming, changed });
    throw new ApiError(409, 'Kampanye atau anggaran berubah di Meta. Tinjau kampanye di Ads Manager.', 'meta_ads_remote_changed');
  }
  return creative;
}

async function assertRemoteCampaign(graph: MarketingGraph, row: Data, now: number) {
  const [ad] = await Promise.all([
    graph.get<Data>(row.adId, { fields: 'id,account_id,adset_id,status,creative{id}' }),
    assertRemoteSetup(graph, row, now, false),
  ]);
  if (ad.id !== row.adId || ad.account_id !== row.adAccountId || ad.adset_id !== row.adSetId || !['PAUSED', 'ACTIVE'].includes(ad.status) || ad.creative?.id !== row.creativeId) {
    throw new ApiError(409, 'Kampanye atau anggaran berubah di Meta. Tinjau kampanye di Ads Manager.', 'meta_ads_remote_changed');
  }
}

async function resumeCampaign(args: Workspace, context: BusinessContext, input: z.infer<typeof resumeInput>, deps: Dependencies, now: () => number) {
  const { ref, user } = args;
  const campaign = executionRef(ref, context.id, input.planId);
  const operation = randomUUID();
  async function verifyContext(tx: FirebaseFirestore.Transaction, row: Data) {
    const [latest, grant] = await Promise.all([tx.get(ref), tx.get(credentialRef(ref))]);
    const workspace = latest.data();
    assertOwner(workspace, user.uid);
    const current = (await resolveBusinessContext(ref, workspace!, context.id, tx)).context;
    const pages = await listIdentities(ref, current, now(), tx);
    if (row.ownerUid !== user.uid || row.businessId !== current.id || row.endsAt <= now() || !pages.some(page => page.connectionId === row.connectionId && page.accountId === row.pageId)) {
      throw new ApiError(409, 'Halaman, bisnis, atau jadwal kampanye berubah. Tinjau kampanye di Ads Manager.', 'meta_ads_resume_context_changed');
    }
    validateDestination(row.destinationUrl, current.brand.websiteUrl);
    const credential = readCredential(grant.data(), user.uid, now());
    if (credential.status !== 'connected') throw new ApiError(409, 'Hubungkan kembali akun Meta Ads sebelum melanjutkan.', 'meta_ads_reconnect_required');
    return credential;
  }
  const { row, credential } = await ref.firestore.runTransaction(async tx => {
    const row = (await tx.get(campaign)).data();
    if (!row || !(isResumable(row, now()) || input.reviewedEmptyCampaign && needsResumeReview(row, now()))) throw new ApiError(409, 'Kampanye ini tidak dapat dilanjutkan. Muat ulang status atau periksa Ads Manager.', 'meta_ads_cannot_resume');
    assertSafeAdAccountTarget(String(row.adAccountId || ''), Boolean(deps.fetcher));
    const credential = await verifyContext(tx, row);
    tx.update(campaign, { status: 'preparing', operation, updatedAt: now(), message: null });
    return { row, credential };
  });
  let creatingAd = false;
  try {
    const graph = getMarketingGraph(credential, ref, deps);
    const name = `${row.title} [Veloxa ${campaign.id.slice(0, 12)}]`;
    const [, creative] = await Promise.all([verifiedAccount(graph, row.adAccountId), assertRemoteSetup(graph, row, now(), true)]);
    // Meta may normalize the creative label. The persisted creative ID, owning
    // account, Page and destination above are the authoritative references.
    const link = creative.object_story_spec.link_data;
    const creativeSpec = row.creativeSpec || (typeof link.image_hash === 'string' && /^[a-f0-9]{32}$/i.test(link.image_hash) && typeof link.name === 'string' && typeof link.message === 'string' && link.call_to_action?.type === 'LEARN_MORE'
      ? { name, object_story_spec: JSON.stringify({ page_id: row.pageId, link_data: { link: row.destinationUrl, image_hash: link.image_hash, name: link.name, message: link.message, call_to_action: { type: 'LEARN_MORE' } } }) }
      : null);
    await ref.firestore.runTransaction(async tx => {
      const current = (await tx.get(campaign)).data();
      if (current?.operation !== operation || current.status !== 'preparing' || (await verifyContext(tx, row)).token !== credential.token) {
        throw new ApiError(409, 'Koneksi atau status berubah. Muat ulang sebelum melanjutkan.', 'meta_ads_resume_context_changed');
      }
    });
    creatingAd = true;
    const adId = await graph.create(`act_${row.adAccountId}/ads`, { name, adset_id: row.adSetId, creative: JSON.stringify({ creative_id: row.creativeId }), status: 'PAUSED' });
    return publicExecution(await updateOperation(campaign, operation, { adId, creativeSpec, status: 'paused', operation: null, failureCode: null, message: null }, now()), now());
  } catch (error) {
    reportAdsFailure(creatingAd ? 'resume_ad' : 'resume_check', error);
    const blocked = creatingAd ? adAccountBlock(error) : undefined;
    const checkRetry = !creatingAd && !(error instanceof ApiError && ['meta_ads_remote_changed', 'meta_ads_resume_context_changed', 'meta_ads_destination_mismatch'].includes(error.code || ''));
    const message = blocked?.message ?? (error instanceof ApiError && error.status < 500 ? error.message : checkRetry
      ? 'Status di Meta belum dapat diperiksa. Coba lanjutkan kembali.'
      : legacyResumeOutcome);
    return publicExecution(await updateOperation(campaign, operation, { status: 'attention', operation: null, message, failureCode: blocked?.code ?? (checkRetry ? 'ad_check_retry' : 'ad_resume_blocked') }, now()), now());
  }
}

async function pauseRemoteCampaign(graph: MarketingGraph, row: Data) {
  const remote = await graph.get<Data>(row.campaignId, { fields: 'id,account_id' });
  if (remote.id !== row.campaignId || remote.account_id !== row.adAccountId) throw new ApiError(409, 'Kampanye tidak cocok dengan akun Meta Ads ini.');
  await graph.status(row.campaignId, 'PAUSED');
}

async function changeCampaignStatus(args: Workspace, context: BusinessContext, input: z.infer<(typeof statusInputs)[number]>, deps: Dependencies, now: () => number) {
  const { ref, user } = args;
  const campaign = executionRef(ref, context.id, input.planId);
  const activate = input.action === 'activate';
  const operation = randomUUID();
  const claimed = await ref.firestore.runTransaction(async tx => {
    const [snapshot, grant, latest] = await Promise.all([tx.get(campaign), tx.get(credentialRef(ref)), tx.get(ref)]);
    const workspace = latest.data();
    assertOwner(workspace, user.uid);
    const row = snapshot.data();
    if (!row || !metaNumericId.safeParse(row.campaignId).success || row.businessId !== context.id) throw new ApiError(404, 'Kampanye Meta belum tersedia untuk bisnis ini.');
    if (isOperationInProgress(row) && Number(row.updatedAt) + operationTimeout >= now()) throw new ApiError(409, 'Operasi kampanye sedang berjalan. Muat ulang status sebentar lagi.');
    if (activate) {
      assertSafeAdAccountTarget(String(row.adAccountId || ''), Boolean(deps.fetcher));
      const currentContext = (await resolveBusinessContext(ref, workspace!, context.id, tx)).context;
      const pages = await listIdentities(ref, currentContext, now(), tx);
      if (row.status !== 'paused' || row.ownerUid !== user.uid || !row.adSetId || !row.adId || !row.creativeId || row.endsAt <= now() || !pages.some(item => item.connectionId === row.connectionId && item.accountId === row.pageId)) {
        throw new ApiError(409, 'Kampanye harus lengkap, dijeda, dan masih terhubung ke bisnis sebelum diaktifkan.', 'meta_ads_cannot_activate');
      }
      validateDestination(row.destinationUrl, currentContext.brand.websiteUrl);
    }
    const currentGrant = grant.data();
    const credential = readCredential(currentGrant, user.uid, now());
    const pauseCredential = readCredential(row.pauseGrant, user.uid, now());
    if (credential.status !== 'connected' && (activate || pauseCredential.status !== 'connected')) throw new ApiError(409, 'Hubungkan kembali Meta Ads sebelum mengubah status kampanye.', 'meta_ads_reconnect_required');
    tx.update(campaign, {
      status: activate ? 'activating' : 'pausing', operation, updatedAt: now(), message: null,
      // A later connection can select a different Meta profile. Preserve the original owner grant for stopping delivery.
      ...(activate && { pauseGrant: { authorizedBy: user.uid, scopes: currentGrant!.scopes, encryptedToken: currentGrant!.encryptedToken,
        expiresAt: currentGrant!.expiresAt ? Math.min(currentGrant!.expiresAt, row.endsAt) : row.endsAt } }),
    });
    return { row, credential, pauseCredential };
  });
  const { row, credential, pauseCredential } = claimed;
  try {
    if (activate) {
      const graph = getMarketingGraph(credential, ref, deps);
      await Promise.all([verifiedAccount(graph, row.adAccountId), assertRemoteCampaign(graph, row, now()),
        row.creativeSpec ? graph.validateCreative(row.adAccountId, row.creativeSpec) : checkLegacyPageTasks(graph, row.pageId)]);
      await graph.status(row.adId, 'ACTIVE');
      await graph.status(row.adSetId, 'ACTIVE');
      const [latest, grant] = await Promise.all([ref.get(), credentialRef(ref).get()]);
      const workspace = latest.data();
      assertOwner(workspace, user.uid);
      const { context: latestContext } = await resolveBusinessContext(ref, workspace!, context.id);
      if (readCredential(grant.data(), user.uid, now()).token !== credential.token || !(await listIdentities(ref, latestContext, now())).some(item => item.connectionId === row.connectionId && item.accountId === row.pageId)) {
        throw new ApiError(409, 'Koneksi atau identitas Facebook berubah sebelum aktivasi.');
      }
      validateDestination(row.destinationUrl, latestContext.brand.websiteUrl);
      await graph.status(row.campaignId, 'ACTIVE');
    } else {
      try { await pauseRemoteCampaign(getMarketingGraph(credential, ref, deps), row); }
      catch (error) {
        if (pauseCredential.status !== 'connected' || pauseCredential.token === credential.token) throw error;
        await pauseRemoteCampaign(getMarketingGraph(pauseCredential, ref, deps), row);
      }
    }
    return publicExecution(await updateOperation(campaign, operation, { status: activate ? 'active' : row.adId ? 'paused' : 'attention', effectiveStatus: activate ? null : 'PAUSED', operation: null, message: !activate && !row.adId ? row.message ?? null : null, ...(!activate && { pauseGrant: null }) }, now()), now());
  } catch (error) {
    const message = error instanceof ApiError && error.status < 500 ? error.message : 'Perubahan status belum terkonfirmasi. Periksa Meta Ads Manager atau jeda kampanye dari Veloxa.';
    return publicExecution(await updateOperation(campaign, operation, { status: 'attention', operation: null, message }, now()), now());
  }
}

export async function mutateMetaAds(request: Request, deps: Dependencies = {}) {
  const input = operationInput.parse(await readJson(request));
  const args = await (deps.authorize || requireWorkspace)(request, input.workspaceId, true);
  assertOwner(args.workspace, args.user.uid);
  const { context } = await resolveBusinessContext(args.ref, args.workspace, input.businessId);
  const now = deps.now || Date.now;
  const campaign = input.action === 'prepare' ? await prepareCampaign(args, context, input, deps, now)
    : input.action === 'resume' ? await resumeCampaign(args, context, input, deps, now) : await changeCampaignStatus(args, context, input, deps, now);
  return { campaign };
}

const targetingQuerySchema = workspaceTarget.extend({
  type: z.enum(['city', 'interest']),
  q: z.string().trim().min(2).max(120),
});

export async function searchMetaAdsTargeting(request: Request, deps: Dependencies = {}) {
  const query = new URL(request.url).searchParams;
  const input = targetingQuerySchema.parse({
    workspaceId: query.get('workspaceId'),
    businessId: query.get('businessId'),
    type: query.get('type'),
    q: query.get('q'),
  });
  const { user, workspace, ref } = await (deps.authorize || requireWorkspace)(request, input.workspaceId);
  assertOwner(workspace, user.uid);
  await resolveBusinessContext(ref, workspace, input.businessId);
  const now = (deps.now || Date.now)();
  const stored = await credentialRef(ref).get();
  const credential = readCredential(stored.data(), user.uid, now);
  if (credential.status !== 'connected') {
    return { ok: true as const, connected: false, items: [] };
  }
  try {
    const graph = getMarketingGraph(credential, ref, deps);
    const items = input.type === 'city'
      ? await searchMetaAdsCities(graph, input.q)
      : await searchMetaAdsInterests(graph, input.q);
    return { ok: true as const, connected: true, items };
  } catch (error) {
    if (error instanceof ApiError && error.status < 500) throw error;
    return { ok: true as const, connected: false, items: [] };
  }
}
