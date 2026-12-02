import type { DocumentReference, Transaction } from 'firebase-admin/firestore';
import { DEFAULT_VIDEO_MOTION_LIMITS, DEFAULT_YOUTUBE_MAX_MINUTES } from '../admin-settings';
import { SUBSCRIPTION_PLANS } from '../veloxa-engine';
import { effectiveWorkspacePlan, isFreeTrialExpired } from '../subscription';
import type { SubscriptionPlanId } from '../veloxa-types';
import type { GenerationQuota, VideoMotionQuota } from '../content-generation';
import { ApiError } from './http';
import { wibDay, wibMonth } from './clock';
import { adminQuotaRefs, resolveAdminQuota } from './admin-settings';

export const ASSISTANCE_DAILY_LIMITS: Record<SubscriptionPlanId, number> = {
  free_trial: 15,
  starter_500k: 30,
  growth_1000k: 60,
  pro_1500k: 120,
};

/** Admin-only platform config. Never trust a body, profile, or workspace snapshot flag. */
export async function generationPolicy(ref: DocumentReference, workspaceId: string, planId: SubscriptionPlanId, tx?: Transaction): Promise<Pick<GenerationQuota, 'mode' | 'dailyLimit'>> {
  const read = (document: DocumentReference) => tx ? tx.get(document) : document.get();
  const policy = adminQuotaRefs(ref.firestore, workspaceId, planId);
  const plan = (await read(policy.plan)).data();
  const workspace = (await read(policy.workspace)).data();
  const override = resolveAdminQuota(planId, undefined, workspace).dailyDraftLimit;
  if (override === null) return { mode: 'development', dailyLimit: null };
  if (override !== undefined) return { mode: 'standard', dailyLimit: override };

  // Legacy development exemptions remain active unless this workspace has an explicit policy.
  let legacy;
  try { legacy = (await read(ref.firestore.collection('platform_configs').doc(`generation_${workspaceId}`))).data(); }
  catch { /* An unverified legacy record never grants an exemption. */ }
  if (legacy?.workspaceId === workspaceId && legacy.mode === 'development' && legacy.enabled === true) return { mode: 'development', dailyLimit: null };
  const planLimit = resolveAdminQuota(planId, plan, undefined).dailyDraftLimit;
  return { mode: 'standard', dailyLimit: planLimit ?? SUBSCRIPTION_PLANS[planId].maxPostsPerDay * 3 };
}
function validCount(value: unknown): number {
  const count = value === undefined ? 0 : value;
  if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0 || count >= Number.MAX_SAFE_INTEGER) throw new ApiError(503, 'Penggunaan pembuatan konten belum dapat diverifikasi. Silakan coba lagi.');
  return count;
}
export async function reserveGenerationAttempt(
  ref: DocumentReference,
  workspaceId: string,
  planId: SubscriptionPlanId,
  scheduledJob?: DocumentReference,
): Promise<GenerationQuota> {
  const today = wibDay();
  return ref.firestore.runTransaction(async tx => {
    // The workspace, policy and counter share the same transaction as a new reservation.
    const workspace = (await tx.get(ref)).data();
    if (!workspace) throw new ApiError(409, 'Workspace tidak lagi tersedia.');
    const currentPlan = workspace.subscriptionPlanId === undefined ? planId : effectiveWorkspacePlan(workspace);
    const policy = await generationPolicy(ref, workspaceId, currentPlan, tx);
    if (policy.mode !== 'development' && policy.dailyLimit !== null && isFreeTrialExpired(workspace)) {
      throw new ApiError(402, 'Masa uji coba gratis telah berakhir. Aktifkan paket berbayar untuk melanjutkan.', 'trial_expired');
    }
    const job = scheduledJob ? (await tx.get(scheduledJob)).data() : undefined;
    const studioJob = scheduledJob?.parent?.id === 'generation_jobs';
    if (scheduledJob && job?.state !== (studioJob ? 'running' : 'generating')) {
      throw new ApiError(409, 'Slot Otonom sudah berubah. Periksa jadwal sebelum melanjutkan.');
    }
    // Recovery belongs to the same slot and its original WIB reservation, including after midnight.
    const reservedDay = typeof job?.generationQuotaDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(job.generationQuotaDay)
      ? job.generationQuotaDay : undefined;
    const day = reservedDay ?? today;
    const usage = ref.collection('generation_usage').doc(day);
    const count = validCount((await tx.get(usage)).data()?.count);
    if (reservedDay) return { ...policy, day, used: count };
    if (policy.dailyLimit !== null && count >= policy.dailyLimit) throw new ApiError(429, 'Batas pembuatan konten hari ini tercapai. Coba lagi besok.', 'daily_draft_quota_exhausted');
    if (scheduledJob) tx.update(scheduledJob, { generationQuotaDay: day });
    tx.set(usage, { count: count + 1 });
    return { ...policy, day, used: count + 1 };
  });
}
export async function generationQuotaStatus(ref: DocumentReference, workspaceId: string, planId: SubscriptionPlanId): Promise<GenerationQuota> {
  const day = wibDay();
  const [policy, usage] = await Promise.all([generationPolicy(ref, workspaceId, planId), ref.collection('generation_usage').doc(day).get()]);
  return { ...policy, day, used: validCount(usage.data()?.count) };
}

export async function reserveAssistanceAttempt(
  ref: DocumentReference,
  workspaceId: string,
  fallbackPlan: SubscriptionPlanId = 'free_trial',
): Promise<void> {
  const day = wibDay();
  await ref.firestore.runTransaction(async tx => {
    const workspace = (await tx.get(ref)).data();
    if (!workspace) throw new ApiError(409, 'Workspace tidak lagi tersedia.');
    const currentPlan = workspace.subscriptionPlanId === undefined ? fallbackPlan : effectiveWorkspacePlan(workspace);
    const policy = await generationPolicy(ref, workspaceId, currentPlan, tx);
    const usage = ref.collection('ai_assistance_usage').doc(day);
    const count = validCount((await tx.get(usage)).data()?.count);
    if (policy.mode !== 'development' && policy.dailyLimit !== null) {
      if (isFreeTrialExpired(workspace)) {
        throw new ApiError(402, 'Masa uji coba gratis telah berakhir. Aktifkan paket berbayar untuk melanjutkan.', 'trial_expired');
      }
      const cap = ASSISTANCE_DAILY_LIMITS[currentPlan];
      if (count >= cap) {
        throw new ApiError(429, 'Batas bantuan AI harian workspace telah tercapai. Coba lagi besok.', 'daily_assistance_quota_exhausted');
      }
    }
    tx.set(usage, { count: count + 1 });
  });
}

async function videoMotionPolicy(
  ref: DocumentReference,
  workspaceId: string,
  planId: SubscriptionPlanId,
  tx?: Transaction,
): Promise<number | null> {
  const read = (document: DocumentReference) => tx ? tx.get(document) : document.get();
  const policy = adminQuotaRefs(ref.firestore, workspaceId, planId);
  const plan = (await read(policy.plan)).data();
  const workspace = (await read(policy.workspace)).data();
  const override = resolveAdminQuota(planId, undefined, workspace).monthlyVideoMotionLimit;
  if (override === null) return null;
  if (override !== undefined) return override;

  let legacy;
  try { legacy = (await read(ref.firestore.collection('platform_configs').doc(`generation_${workspaceId}`))).data(); }
  catch { /* An unverified legacy record never grants an exemption. */ }
  if (legacy?.workspaceId === workspaceId && legacy.mode === 'development' && legacy.enabled === true) return null;
  return resolveAdminQuota(planId, plan, undefined).monthlyVideoMotionLimit ?? DEFAULT_VIDEO_MOTION_LIMITS[planId];
}

export async function youtubeMaxMinutesPolicy(
  ref: DocumentReference,
  workspaceId: string,
  planId: SubscriptionPlanId,
  tx?: Transaction,
): Promise<{ maxMinutes: number | null; source: 'workspace' | 'plan' | 'legacy' }> {
  const read = (document: DocumentReference) => tx ? tx.get(document) : document.get();
  const policy = adminQuotaRefs(ref.firestore, workspaceId, planId);
  const [planSnap, workspaceSnap] = await Promise.all([read(policy.plan), read(policy.workspace)]);
  const plan = planSnap.data();
  const workspace = workspaceSnap.data();
  const override = resolveAdminQuota(planId, undefined, workspace).maxYoutubeMinutes;
  if (override === null) return { maxMinutes: null, source: 'workspace' };
  if (override !== undefined) return { maxMinutes: override, source: 'workspace' };

  let legacy;
  try { legacy = (await read(ref.firestore.collection('platform_configs').doc(`generation_${workspaceId}`))).data(); }
  catch { /* An unverified legacy record never grants an exemption. */ }
  if (legacy?.workspaceId === workspaceId && legacy.mode === 'development' && legacy.enabled === true) {
    return { maxMinutes: null, source: 'legacy' };
  }
  return {
    maxMinutes: resolveAdminQuota(planId, plan, undefined).maxYoutubeMinutes ?? DEFAULT_YOUTUBE_MAX_MINUTES[planId],
    source: 'plan',
  };
}

export async function videoMotionQuotaStatus(
  ref: DocumentReference,
  workspaceId: string,
  planId: SubscriptionPlanId,
  at = new Date(),
): Promise<VideoMotionQuota> {
  const month = wibMonth(at);
  const [monthlyLimit, usage] = await Promise.all([
    videoMotionPolicy(ref, workspaceId, planId),
    ref.collection('video_motion_usage').doc(month).get(),
  ]);
  return { month, monthlyLimit, used: validCount(usage.data()?.count) };
}

export async function assertVideoMotionQuotaAvailable(
  ref: DocumentReference,
  workspaceId: string,
  planId: SubscriptionPlanId,
  at = new Date(),
  requiredClips = 1,
): Promise<VideoMotionQuota> {
  if (!Number.isSafeInteger(requiredClips) || requiredClips < 1) {
    throw new ApiError(400, 'Jumlah klip Video Motion AI tidak valid.');
  }
  const month = wibMonth(at);
  const [workspaceSnap, monthlyLimit, usage] = await Promise.all([
    ref.get(),
    videoMotionPolicy(ref, workspaceId, planId),
    ref.collection('video_motion_usage').doc(month).get(),
  ]);
  const workspace = workspaceSnap.data();
  if (!workspace) throw new ApiError(409, 'Workspace tidak lagi tersedia.');
  const used = validCount(usage.data()?.count);
  if (monthlyLimit !== null && isFreeTrialExpired(workspace)) {
    throw new ApiError(402, 'Masa uji coba gratis telah berakhir. Aktifkan paket berbayar untuk melanjutkan.', 'trial_expired');
  }
  if (monthlyLimit !== null && used + requiredClips > monthlyLimit) {
    const message = requiredClips > 1 && used < monthlyLimit
      ? `Sisa kuota Video Motion AI bulan ini ${monthlyLimit - used} klip, sedangkan Full Motion AI membutuhkan ${requiredClips} klip. Pilih Hero Motion AI (1 klip), Standar Sinematik, atau tingkatkan paket.`
      : 'Kuota Hero Motion AI bulan ini sudah terpakai penuh. Pilih Standar Sinematik atau tingkatkan paket.';
    throw new ApiError(429, message, 'monthly_video_motion_quota_exhausted');
  }
  return { month, monthlyLimit, used };
}

export async function consumeVideoMotionQuota(
  ref: DocumentReference,
  workspaceId: string,
  planId: SubscriptionPlanId,
  receiptId: string,
  at = new Date(),
  clips = 1,
): Promise<VideoMotionQuota> {
  if (!Number.isSafeInteger(clips) || clips < 1) {
    throw new ApiError(400, 'Jumlah klip Video Motion AI tidak valid.');
  }
  const month = wibMonth(at);
  const safeReceiptId = receiptId.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 120) || 'motion';
  return ref.firestore.runTransaction(async tx => {
    const workspace = (await tx.get(ref)).data();
    if (!workspace) throw new ApiError(409, 'Workspace tidak lagi tersedia.');
    const currentPlan = workspace.subscriptionPlanId === undefined ? planId : effectiveWorkspacePlan(workspace);
    const monthlyLimit = await videoMotionPolicy(ref, workspaceId, currentPlan, tx);
    const usageRef = ref.collection('video_motion_usage').doc(month);
    const receiptRef = ref.collection('video_motion_receipts').doc(safeReceiptId);
    const [usageSnap, receiptSnap] = await Promise.all([tx.get(usageRef), tx.get(receiptRef)]);
    const count = validCount(usageSnap.data()?.count);
    if (receiptSnap.exists) return { month, monthlyLimit, used: count };
    if (monthlyLimit !== null && isFreeTrialExpired(workspace)) {
      throw new ApiError(402, 'Masa uji coba gratis telah berakhir. Aktifkan paket berbayar untuk melanjutkan.', 'trial_expired');
    }
    if (monthlyLimit !== null && count + clips > monthlyLimit) {
      const message = clips > 1 && count < monthlyLimit
        ? `Sisa kuota Video Motion AI bulan ini ${monthlyLimit - count} klip, sedangkan Full Motion AI membutuhkan ${clips} klip. Pilih Hero Motion AI (1 klip), Standar Sinematik, atau tingkatkan paket.`
        : 'Kuota Hero Motion AI bulan ini sudah terpakai penuh. Pilih Standar Sinematik atau tingkatkan paket.';
      throw new ApiError(429, message, 'monthly_video_motion_quota_exhausted');
    }
    tx.set(usageRef, { count: count + clips });
    tx.set(receiptRef, { month, clips, createdAt: at.getTime() });
    return { month, monthlyLimit, used: count + clips };
  });
}
