import type { SubscriptionPlanId } from './veloxa-types';

export const DEFAULT_CONTENT_MODELS = {
  scriptModel: 'gpt-6-luna',
  imageModel: 'gpt-image-2.6-sunburst',
  voiceModel: 'gpt-realtime-2.1-mini',
  videoModel: 'veo-3.1-fast-generate-001',
} as const;

export const DEFAULT_VIDEO_MOTION_LIMITS: Record<SubscriptionPlanId, number> = {
  free_trial: 1,
  starter_500k: 5,
  growth_1000k: 15,
  pro_1500k: 35,
};

export const MAX_YOUTUBE_VIDEO_MINUTES = 120;

export const DEFAULT_YOUTUBE_MAX_MINUTES: Record<SubscriptionPlanId, number> = {
  free_trial: 1,
  starter_500k: 15,
  growth_1000k: 30,
  pro_1500k: 60,
};

export type AdminModelKey = keyof typeof DEFAULT_CONTENT_MODELS;
export type AdminModelOverrides = Partial<Record<AdminModelKey, string>>;
export type AdminQuotaOverrides = {
  dailyDraftLimit?: number | null;
  monthlyPublicationLimit?: number | null;
  dailyPublicationLimit?: number | null;
  monthlyVideoMotionLimit?: number | null;
  maxYoutubeMinutes?: number | null;
};

export type AdminPlanSettings = {
  id: SubscriptionPlanId;
  label: string;
  priceMonthlyIdr: number;
  dailyDraftLimit: number;
  monthlyPublicationLimit: number;
  dailyPublicationLimit: number | null;
  monthlyVideoMotionLimit: number;
  maxYoutubeMinutes: number;
};

export type AdminSettingsAudit = {
  id: string;
  actor: string;
  action: 'update' | 'restore';
  reason: string;
  at: number;
  revision: number;
  restoredFrom?: number;
  changes?: string[];
};

type SettingsBase = {
  revision: number;
  models: AdminModelOverrides;
  defaultModels: Record<AdminModelKey, string>;
  effectiveModels: Record<AdminModelKey, string>;
  availableModels: Record<AdminModelKey, string[]>;
  audit: AdminSettingsAudit[];
};

export type AdminSettingsView = SettingsBase & (
  | { scope: 'global'; plans: AdminPlanSettings[] }
  | {
    scope: 'workspace';
    workspaceId: string;
    workspaceName: string;
    quota: AdminQuotaOverrides;
    effectiveQuota: Required<AdminQuotaOverrides>;
  }
);

export type AdminSettingsUpdate = {
  workspaceId?: string;
  expectedRevision: number;
  reason: string;
  models?: AdminModelOverrides;
  quota?: AdminQuotaOverrides;
  plans?: Array<
    Omit<AdminPlanSettings, 'label' | 'priceMonthlyIdr' | 'monthlyVideoMotionLimit' | 'maxYoutubeMinutes'> & {
      priceMonthlyIdr?: number;
      monthlyVideoMotionLimit?: number;
      maxYoutubeMinutes?: number;
    }
  >;
  restoreRevision?: number;
};
