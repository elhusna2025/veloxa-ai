import type { ContentDraft, ContentFormat, ReelsMotionMode } from './veloxa-types';
import { DEFAULT_CONTENT_MODELS } from './admin-settings';

export const AI_COST_USD_TO_IDR = 16_000;

export type DraftCostStage = 'script' | 'images' | 'voiceover' | 'video_motion';

export interface DraftCostItem {
  stage: DraftCostStage;
  label: string;
  model: string;
  quantityLabel: string;
  usd: number;
  idr: number;
}

export interface DraftCostSummary {
  usdToIdr: number;
  totalUsd: number;
  totalIdr: number;
  items: DraftCostItem[];
}

export function reelsMotionClipCount(mode?: ReelsMotionMode): number {
  if (mode === 'full_ai') return 4;
  if (mode === 'hero_ai') return 1;
  return 0;
}

function roundUsd(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

function makeCostItem(
  stage: DraftCostStage,
  label: string,
  model: string,
  quantityLabel: string,
  usd: number,
  usdToIdr = AI_COST_USD_TO_IDR,
): DraftCostItem {
  const roundedUsd = roundUsd(usd);
  return {
    stage,
    label,
    model,
    quantityLabel,
    usd: roundedUsd,
    idr: Math.round(roundedUsd * usdToIdr),
  };
}

export function estimateStudioCost(params: {
  format: ContentFormat;
  reelsMotionMode?: ReelsMotionMode;
  reelsVoice?: string;
  scriptModel?: string;
  imageModel?: string;
  voiceModel?: string;
  videoModel?: string;
  hasSourceAsset?: boolean;
  scriptChars?: number;
  engineMode?: 'openai_live' | 'deterministic_local';
}): DraftCostSummary {
  if (params.engineMode === 'deterministic_local') {
    return { usdToIdr: AI_COST_USD_TO_IDR, totalUsd: 0, totalIdr: 0, items: [] };
  }

  const items: DraftCostItem[] = [];
  const scriptModel = params.scriptModel || 'gpt-6-luna';
  const scriptUsd = /mini/i.test(scriptModel) ? 0.0005 : 0.0012;
  items.push(makeCostItem('script', 'Naskah & caption', scriptModel, '1 set naskah', scriptUsd));

  const imageCount = params.hasSourceAsset
    ? 0
    : params.format === 'carousel'
      ? 5
      : params.format === 'short_video'
        ? 4
        : 1;
  if (imageCount > 0) {
    const imageModel = params.imageModel || DEFAULT_CONTENT_MODELS.imageModel;
    const perImageUsd = /mini/i.test(imageModel) ? 0.015 : 0.048;
    items.push(
      makeCostItem(
        'images',
        'Visual & foto adegan',
        imageModel,
        `${imageCount} gambar AI`,
        imageCount * perImageUsd,
      ),
    );
  }

  if (params.format === 'short_video') {
    const usesAchird =
      params.reelsVoice === 'achird' ||
      Boolean(params.voiceModel && /Chirp3-HD/i.test(params.voiceModel)) ||
      (!params.reelsVoice && !params.voiceModel);

    if (usesAchird) {
      const chars = Math.max(420, Math.min(1800, params.scriptChars || 560));
      const voiceUsd = chars * 0.00003; // Cloud Text-to-Speech Chirp 3 HD: $30 / 1M chars
      items.push(
        makeCostItem(
          'voiceover',
          'Voiceover YouTube HD',
          'id-ID-Chirp3-HD-Achird',
          `~${chars} karakter`,
          voiceUsd,
        ),
      );
    } else {
      const voiceModel = params.voiceModel || 'gpt-realtime-2.1-mini';
      const voiceUsd = /1\.5|pro/i.test(voiceModel) ? 0.09 : 0.045;
      items.push(
        makeCostItem(
          'voiceover',
          'Voiceover Realtime',
          voiceModel,
          '1 sesi narasi (~30 dtk)',
          voiceUsd,
        ),
      );
    }

    const clips = reelsMotionClipCount(params.reelsMotionMode);
    if (clips > 0) {
      const videoModel = params.videoModel || 'veo-3.1-fast-generate-001';
      const perClipUsd = /fast/i.test(videoModel) ? 0.6 : 1.2; // 6s @ $0.10/s Fast vs $0.20/s Standard (audio off)
      items.push(
        makeCostItem(
          'video_motion',
          clips === 4 ? 'Full Motion AI' : 'Hero Motion AI',
          videoModel,
          `${clips} klip × 6 dtk`,
          clips * perClipUsd,
        ),
      );
    }
  }

  const totalUsd = roundUsd(items.reduce((sum, item) => sum + item.usd, 0));
  const totalIdr = items.reduce((sum, item) => sum + item.idr, 0);
  return { usdToIdr: AI_COST_USD_TO_IDR, totalUsd, totalIdr, items };
}

export function resolveDraftCost(draft: ContentDraft): DraftCostSummary {
  if (draft.aiCost && Array.isArray(draft.aiCost.items) && Number.isFinite(draft.aiCost.totalIdr)) {
    return draft.aiCost;
  }
  const scriptChars = draft.videoScenes?.reduce((sum, scene) => sum + (scene.voiceover?.length || 0), 0);
  const hasSourceAsset =
    draft.format === 'single_post' &&
    draft.usedRealAssetIds.length === 1 &&
    !draft.renderedMedia?.url.includes('/renders/');
  return estimateStudioCost({
    format: draft.format,
    reelsMotionMode: draft.reelsMotionMode,
    reelsVoice: draft.reelsVoice,
    voiceModel: draft.voiceoverModel,
    videoModel: draft.videoMotionModel,
    hasSourceAsset,
    scriptChars,
  });
}

export function formatCostIdr(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.max(0, Math.round(amount)));
}

export function formatCostUsd(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: amount > 0 && amount < 0.05 ? 3 : 2,
    maximumFractionDigits: amount > 0 && amount < 0.05 ? 3 : 2,
  }).format(Math.max(0, amount));
}
