import { SUBSCRIPTION_PLANS } from './veloxa-engine';
import type { SubscriptionPlanId } from './veloxa-types';

export type PaidPlanId = Exclude<SubscriptionPlanId, 'free_trial'>;

export function storedWorkspacePlan(workspace: Record<string, unknown>): SubscriptionPlanId {
  const id = workspace.subscriptionPlanId;
  return typeof id === 'string' && Object.hasOwn(SUBSCRIPTION_PLANS, id) ? id as SubscriptionPlanId : 'free_trial';
}

export const FREE_TRIAL_DAYS = 14;

export function isFreeTrialExpired(workspace: Record<string, unknown>, now = Date.now()): boolean {
  if (storedWorkspacePlan(workspace) !== 'free_trial') return false;
  const raw = workspace.trialEndsAt;
  if (raw == null) return false;
  let endMs = Number.NaN;
  if (typeof raw === 'number') endMs = raw;
  else if (typeof raw === 'string') endMs = Date.parse(raw);
  else if (typeof raw === 'object' && typeof (raw as { toMillis?: unknown }).toMillis === 'function') {
    endMs = (raw as { toMillis: () => number }).toMillis();
  }
  if (!Number.isFinite(endMs)) return true;
  if (typeof workspace.createdAt === 'string') {
    const createdMs = Date.parse(workspace.createdAt);
    if (Number.isFinite(createdMs)) endMs = Math.min(endMs, createdMs + FREE_TRIAL_DAYS * 86_400_000);
  }
  return endMs <= now;
}

export function effectiveWorkspacePlan(workspace: Record<string, unknown>, now = Date.now()): SubscriptionPlanId {
  const plan = storedWorkspacePlan(workspace);
  const paidUntil = workspace.subscriptionPaidUntilMs;
  // Preserve entitlements created before Veloxa recorded a paid-through date.
  if (plan === 'free_trial' || paidUntil === undefined) return plan;
  return Number.isSafeInteger(paidUntil) && Number(paidUntil) > now ? plan : 'free_trial';
}
