import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { assertBusinessTargets, PRIMARY_BUSINESS } from '../business-context';
import { computeEventCampaignPhase } from '../veloxa-engine';
import type { EventCampaign, MetaAdCampaignPlan } from '../veloxa-types';
import { requireWorkspace, workspaceIdSchema } from './auth';
import { resolveBusinessContext } from './business-contexts';
import { ApiError, readJson } from './http';

type Dependencies = {
  authorize?: typeof requireWorkspace;
};

const MAX_WORKSPACE_CAMPAIGN_ITEMS = 100;
const businessIdSchema = z.string().regex(/^(primary|b_[a-f0-9-]{36})$/);
const connectionIdListSchema = z
  .array(z.string().regex(/^(instagram|facebook)_\d{1,128}$/))
  .min(1)
  .max(50)
  .refine(list => new Set(list).size === list.length, 'Duplikasi akun tujuan tidak diizinkan.');

const createEventInputSchema = z.object({
  workspaceId: workspaceIdSchema,
  businessId: businessIdSchema.default(PRIMARY_BUSINESS),
  name: z.string().trim().min(1).max(120),
  eventDateIso: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  ticketOrPromoHighlight: z.string().max(500).default(''),
  connectionIds: connectionIdListSchema,
}).strict();

const adPlanPayloadSchema = z.object({
  id: z.string().regex(/^adcamp_[a-zA-Z0-9_-]{1,100}$/),
  workspaceId: workspaceIdSchema,
  businessId: businessIdSchema.optional(),
  campaignName: z.string().trim().min(1).max(160),
  objective: z.enum(['WHATSAPP_MESSAGES', 'WEBSITE_CONVERSIONS', 'INSTAGRAM_PROFILE_VISITS', 'LEAD_GENERATION']),
  status: z.enum(['draft_paused', 'active_running', 'completed']).optional(),
  promotedOfferingTitle: z.string().trim().min(1).max(200),
  destinationUrlOrWa: z.string().max(2000),
  originatedFromOrganicDraftId: z.string().regex(/^draft_[a-zA-Z0-9_-]{1,100}$/).optional(),
  destinationAccounts: z.array(z.object({
    connectionId: z.string().regex(/^(instagram|facebook)_\d{1,128}$/),
    accountName: z.string().max(200).optional(),
    handle: z.string().max(200).optional(),
    channel: z.enum(['instagram', 'facebook', 'tiktok', 'youtube_shorts']),
  })).min(1).max(50),
  demographics: z.object({
    ageMin: z.number().int().min(18).max(64),
    ageMax: z.number().int().min(19).max(65),
    genders: z.enum(['all', 'male', 'female']),
    locations: z.array(z.object({
      cityOrPinName: z.string().trim().min(1).max(250),
      province: z.string().max(160).optional(),
      radiusKm: z.number().int().min(3).max(80),
      metaCityKey: z.string().regex(/^\d{1,32}$/).optional(),
    })).length(1),
  }).refine(value => value.ageMax > value.ageMin, 'Rentang usia rancangan tidak valid.'),
  budget: z.object({
    appliedDailyBudgetIdr: z.number().int().min(25000).max(500000000),
    durationDays: z.number().int().min(1).max(90),
    totalBudgetIdr: z.number().int().positive(),
  }).refine(value => value.appliedDailyBudgetIdr * value.durationDays === value.totalBudgetIdr, 'Total anggaran tidak sesuai budget harian dikalikan durasi.'),
});

const saveAdPlanInputSchema = z.object({
  workspaceId: workspaceIdSchema,
  businessId: businessIdSchema.default(PRIMARY_BUSINESS),
  plan: z.unknown(),
}).strict();

function readLegacyArray<T extends { id?: string }>(workspace: Record<string, unknown>, key: 'eventCampaigns' | 'metaAdCampaigns'): T[] {
  try {
    const parsed = JSON.parse(String(workspace.snapshotJson || '{}'));
    const list = parsed?.[key];
    return Array.isArray(list) ? list.filter((item): item is T => Boolean(item && typeof item === 'object' && typeof item.id === 'string')) : [];
  } catch {
    return [];
  }
}

function mergeById<T extends { id: string }>(primary: T[], fallback: T[]): T[] {
  const seen = new Set(primary.map(item => item.id));
  return [...primary, ...fallback.filter(item => !seen.has(item.id))];
}

export async function listWorkspaceEvents(request: Request, deps: Dependencies = {}) {
  const workspaceId = new URL(request.url).searchParams.get('workspaceId');
  const { ref, workspace } = await (deps.authorize ?? requireWorkspace)(request, workspaceId);
  const docs = await ref.collection('server_events').orderBy('createdAt', 'desc').limit(MAX_WORKSPACE_CAMPAIGN_ITEMS).get();
  const stored = docs.docs
    .map(doc => doc.data()?.event as EventCampaign | undefined)
    .filter((item): item is EventCampaign => Boolean(item && typeof item.id === 'string'));
  const legacy = readLegacyArray<EventCampaign>(workspace, 'eventCampaigns')
    .filter(evt => evt.id !== `evt_${ref.id}_1` && !evt.name?.startsWith('Kampanye Utama '));
  return { ok: true as const, events: mergeById(stored, legacy) };
}

export async function createWorkspaceEvent(request: Request, deps: Dependencies = {}) {
  const input = createEventInputSchema.parse(await readJson(request));
  if (!Number.isFinite(Date.parse(input.eventDateIso))) {
    throw new ApiError(400, 'Tanggal event tidak valid.', 'invalid_event_date');
  }
  const { ref, user } = await (deps.authorize ?? requireWorkspace)(request, input.workspaceId, true);
  const eventsRef = ref.collection('server_events');
  const event = await ref.firestore.runTransaction(async tx => {
    const [wsSnap, countSnap] = await Promise.all([tx.get(ref), eventsRef.limit(MAX_WORKSPACE_CAMPAIGN_ITEMS + 1).get()]);
    const wsData = wsSnap.data();
    if (!wsData) throw new ApiError(404, 'Workspace tidak ditemukan.');
    if (countSnap.docs.length >= MAX_WORKSPACE_CAMPAIGN_ITEMS) {
      throw new ApiError(429, `Maksimal ${MAX_WORKSPACE_CAMPAIGN_ITEMS} rencana event per workspace. Hapus atau arsipkan event lama.`, 'events_limit_reached');
    }
    const { contexts, context } = await resolveBusinessContext(ref, wsData, input.businessId, tx);
    assertBusinessTargets(contexts, context.id, input.connectionIds);
    const created: EventCampaign = {
      id: `camp_${randomUUID()}`,
      workspaceId: ref.id,
      businessId: context.id,
      connectionIds: input.connectionIds,
      name: input.name,
      eventDateIso: input.eventDateIso,
      location: context.brand.city,
      ticketOrPromoHighlight: input.ticketOrPromoHighlight.trim(),
      targetRegistrationsOrSales: 0,
      currentConversions: 0,
      status: 'Scheduled',
      currentPhase: computeEventCampaignPhase(input.eventDateIso).phase,
      autoInjectIntoDailyAutonomy: false,
    };
    const now = Date.now();
    tx.create(eventsRef.doc(created.id), {
      event: created,
      businessId: context.id,
      createdBy: user.uid,
      createdAt: now,
      updatedAt: now,
    });
    return created;
  });
  return { ok: true as const, event };
}

export async function listWorkspaceAdPlans(request: Request, deps: Dependencies = {}) {
  const workspaceId = new URL(request.url).searchParams.get('workspaceId');
  const { ref, workspace } = await (deps.authorize ?? requireWorkspace)(request, workspaceId);
  const docs = await ref.collection('server_ad_plans').orderBy('createdAt', 'desc').limit(MAX_WORKSPACE_CAMPAIGN_ITEMS).get();
  const stored = docs.docs
    .map(doc => doc.data()?.plan as MetaAdCampaignPlan | undefined)
    .filter((item): item is MetaAdCampaignPlan => Boolean(item && typeof item.id === 'string'));
  const legacy = readLegacyArray<MetaAdCampaignPlan>(workspace, 'metaAdCampaigns')
    .filter(plan => !plan.campaignName?.includes('Kampanye Akuisisi Pelanggan '));
  return { ok: true as const, plans: mergeById(stored, legacy) };
}

export async function saveWorkspaceAdPlan(request: Request, deps: Dependencies = {}) {
  const rawBody = await readJson(request, 64 * 1024);
  const input = saveAdPlanInputSchema.parse(rawBody);
  const parsedPlan = adPlanPayloadSchema.parse(input.plan);
  const { ref, user } = await (deps.authorize ?? requireWorkspace)(request, input.workspaceId, true);
  if (parsedPlan.workspaceId !== ref.id) {
    throw new ApiError(403, 'Rancangan tidak cocok dengan workspace aktif.', 'forbidden');
  }
  const plansRef = ref.collection('server_ad_plans');
  const planDocRef = plansRef.doc(parsedPlan.id);

  const savedPlan = await ref.firestore.runTransaction(async tx => {
    const [wsSnap, existingSnap, countSnap] = await Promise.all([
      tx.get(ref),
      tx.get(planDocRef),
      plansRef.limit(MAX_WORKSPACE_CAMPAIGN_ITEMS + 1).get(),
    ]);
    const wsData = wsSnap.data();
    if (!wsData) throw new ApiError(404, 'Workspace tidak ditemukan.');
    if (!existingSnap.exists && countSnap.docs.length >= MAX_WORKSPACE_CAMPAIGN_ITEMS) {
      throw new ApiError(429, `Maksimal ${MAX_WORKSPACE_CAMPAIGN_ITEMS} rancangan iklan per workspace.`, 'ad_plans_limit_reached');
    }
    const { contexts, context } = await resolveBusinessContext(ref, wsData, input.businessId, tx);
    if ((parsedPlan.businessId || PRIMARY_BUSINESS) !== context.id) {
      throw new ApiError(409, 'Rancangan iklan harus mengikuti bisnis aktif.', 'business_mismatch');
    }
    assertBusinessTargets(
      contexts,
      context.id,
      parsedPlan.destinationAccounts.map(item => item.connectionId),
    );
    const existingData = existingSnap.data();
    const prevRevision = Number(existingData?.revision || 0);
    const normalizedPlan = {
      ...(input.plan as MetaAdCampaignPlan),
      workspaceId: ref.id,
      businessId: context.id,
      status: 'draft_paused' as const,
    };
    const now = Date.now();
    tx.set(planDocRef, {
      plan: normalizedPlan,
      businessId: context.id,
      revision: prevRevision + 1,
      createdBy: existingData?.createdBy || user.uid,
      updatedBy: user.uid,
      createdAt: existingData?.createdAt || now,
      updatedAt: now,
    });
    return normalizedPlan;
  });

  return { ok: true as const, plan: savedPlan };
}
