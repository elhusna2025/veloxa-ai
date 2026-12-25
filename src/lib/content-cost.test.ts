import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AI_COST_USD_TO_IDR,
  estimateStudioCost,
  reelsMotionClipCount,
  resolveDraftCost,
} from './content-cost';
import { DEFAULT_CONTENT_MODELS } from './admin-settings';
import type { ContentDraft } from './veloxa-types';

test('reelsMotionClipCount maps motion modes to clip counts', () => {
  assert.equal(reelsMotionClipCount(), 0);
  assert.equal(reelsMotionClipCount('standard'), 0);
  assert.equal(reelsMotionClipCount('hero_ai'), 1);
  assert.equal(reelsMotionClipCount('full_ai'), 4);
});

test('estimateStudioCost computes accurate USD and IDR across formats and motion modes', () => {
  const single = estimateStudioCost({ format: 'single_post' });
  assert.equal(single.usdToIdr, AI_COST_USD_TO_IDR);
  assert.equal(single.items.length, 2);
  assert.equal(single.items.find(item => item.stage === 'images')?.model, DEFAULT_CONTENT_MODELS.imageModel);
  assert.equal(single.totalUsd, 0.0492);
  assert.equal(single.totalIdr, Math.round(0.0012 * 16_000) + Math.round(0.048 * 16_000));

  const carousel = estimateStudioCost({ format: 'carousel' });
  assert.equal(carousel.items.length, 2);
  assert.equal(carousel.totalUsd, 0.2412);

  const reelsStandard = estimateStudioCost({ format: 'short_video', reelsMotionMode: 'standard', reelsVoice: 'achird' });
  assert.equal(reelsStandard.items.length, 3);
  assert.equal(reelsStandard.totalUsd, 0.21);

  const reelsHero = estimateStudioCost({ format: 'short_video', reelsMotionMode: 'hero_ai', reelsVoice: 'achird' });
  assert.equal(reelsHero.items.length, 4);
  assert.equal(reelsHero.totalUsd, 0.81);

  const reelsFull = estimateStudioCost({ format: 'short_video', reelsMotionMode: 'full_ai', reelsVoice: 'achird' });
  assert.equal(reelsFull.items.length, 4);
  assert.equal(reelsFull.totalUsd, 2.61);
  assert.equal(reelsFull.totalIdr, Math.round(0.0012 * 16_000) + Math.round(0.192 * 16_000) + Math.round(0.0168 * 16_000) + Math.round(2.4 * 16_000));

  const deterministic = estimateStudioCost({ format: 'short_video', reelsMotionMode: 'full_ai', engineMode: 'deterministic_local' });
  assert.equal(deterministic.totalIdr, 0);
  assert.equal(deterministic.items.length, 0);
});

test('resolveDraftCost prefers stored aiCost and falls back cleanly for legacy drafts', () => {
  const stored = estimateStudioCost({ format: 'short_video', reelsMotionMode: 'full_ai', reelsVoice: 'achird' });
  const withStored = {
    id: 'draft-1',
    format: 'short_video',
    usedRealAssetIds: [],
    aiCost: stored,
  } as unknown as ContentDraft;
  assert.deepEqual(resolveDraftCost(withStored), stored);

  const legacyFull = {
    id: 'draft-legacy',
    format: 'short_video',
    reelsMotionMode: 'full_ai',
    videoMotionModel: 'veo-3.1-generate-001',
    voiceoverModel: 'id-ID-Chirp3-HD-Achird',
    usedRealAssetIds: [],
    videoScenes: [
      { voiceover: 'Kalimat satu untuk adegan pembuka.' },
      { voiceover: 'Kalimat dua untuk adegan kedua.' },
      { voiceover: 'Kalimat tiga untuk adegan ketiga.' },
      { voiceover: 'Kalimat empat untuk adegan penutup.' },
    ],
  } as unknown as ContentDraft;
  const resolved = resolveDraftCost(legacyFull);
  assert.equal(resolved.items.find(item => item.stage === 'video_motion')?.model, 'veo-3.1-generate-001');
  assert.equal(resolved.items.find(item => item.stage === 'video_motion')?.usd, 4.8);
});
