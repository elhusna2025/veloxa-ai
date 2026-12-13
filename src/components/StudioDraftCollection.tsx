'use client';

import React, { useMemo, type RefObject } from 'react';
import { Download, Megaphone, Send, Volume2 } from 'lucide-react';
import StudioMediaPreview from '@/components/StudioMediaPreview';
import type { BrandProfile, ContentDraft, SocialChannelId } from '@/lib/veloxa-types';
import { musicStyles } from '@/lib/cinematic-ads/music';
import { reelsStyles } from '@/lib/reels-style';
import { formatCostIdr, formatCostUsd, resolveDraftCost } from '@/lib/content-cost';
import { buildRenderedVisualSvgDataUrl } from '@/lib/veloxa-visual-renderer';

export interface ChannelMetaDisplay {
  label: string;
  shortLabel: string;
  badgeClass: string;
  supportsPhoto: boolean;
  supportsVideo: boolean;
}

interface StudioDraftCardProps {
  draft: ContentDraft;
  brand: BrandProfile;
  channelMeta: Record<SocialChannelId, ChannelMetaDisplay>;
  publishingDraftId: string | null;
  playingVoiceoverDraftId: string | null;
  onPublish: (draftId: string) => void;
  onOpenMedia: (draft: ContentDraft) => void;
  onPlayVoiceover: (draft: ContentDraft) => void;
  onDesignAds: (draft: ContentDraft) => void;
  t: (text: string) => string;
}

const StudioDraftCard = React.memo(function StudioDraftCard({
  draft,
  brand,
  channelMeta,
  publishingDraftId,
  playingVoiceoverDraftId,
  onPublish,
  onOpenMedia,
  onPlayVoiceover,
  onDesignAds,
  t,
}: StudioDraftCardProps) {
  const needsSvgFallback =
    !draft.renderedMedia && !draft.renderedSlides?.length && !draft.renderedVideo;
  const fallbackUrl = useMemo(
    () => (needsSvgFallback ? buildRenderedVisualSvgDataUrl({ brand, draft, slideIndex: 0 }) : ''),
    [needsSvgFallback, brand, draft],
  );
  const draftCost = useMemo(() => resolveDraftCost(draft), [draft]);

  return (
    <article className="veloxa-panel p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-neutral-100 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full border border-pink-200 bg-pink-50/70 px-2.5 py-0.5 text-sm font-semibold text-[#a92e5d]">
              {draft.status === 'published'
                ? t('✓ Sudah Tayang')
                : draft.status === 'needs_attention'
                  ? t('Perlu diperiksa di Meta')
                  : draft.status === 'partially_published'
                    ? t('Sebagian kanal berhasil')
                    : draft.status === 'publish_failed'
                      ? t('Publikasi gagal')
                      : draft.status === 'publish_queued'
                        ? t('Publikasi siap dilanjutkan')
                        : draft.status === 'publishing'
                          ? t('Sedang mengirim')
                          : t('Draf — tinjau sebelum terbit')}
            </span>
            <span className="rounded-full border border-neutral-200 bg-neutral-50 px-2.5 py-0.5 text-sm font-medium text-neutral-700">
              {draft.format === 'short_video'
                ? `Video 9:16 (${draft.videoDurationSeconds || 28} dtk)`
                : draft.format === 'carousel'
                  ? `Carousel (${draft.renderedSlides?.length || draft.slides?.length || 0} slide)`
                  : t('Post Tunggal')}
            </span>
            {draft.format === 'short_video' && draft.reelsStyle && reelsStyles[draft.reelsStyle] && (
              <span className="rounded-full border border-neutral-200 bg-white px-2.5 py-0.5 text-sm font-medium text-neutral-700">
                {t(reelsStyles[draft.reelsStyle].label)}
              </span>
            )}
            {draft.format === 'short_video' && draft.reelsMusic && draft.reelsMusic !== 'none' && (
              <span className="rounded-full border border-neutral-200 bg-white px-2.5 py-0.5 text-sm font-medium text-neutral-700">
                {t(musicStyles[draft.reelsMusic])}
              </span>
            )}
            {draft.format === 'short_video' && (draft.reelsMotionMode === 'hero_ai' || draft.reelsMotionMode === 'full_ai') && (
              <span className="rounded-full border border-pink-200 bg-[#faf2f5] px-2.5 py-0.5 text-sm font-medium text-[#682943]">
                {draft.reelsMotionMode === 'full_ai' ? 'Full Motion AI' : 'Hero Motion AI'}
              </span>
            )}
            {draft.usedRealAssetIds.length > 0 && (
              <span className="rounded-full border border-neutral-200 bg-white px-2.5 py-0.5 text-sm font-medium text-neutral-700">
                {t('Referensi visual:')} {draft.usedRealAssetIds.length} foto
              </span>
            )}
          </div>
          <h3 className="mt-2 text-base font-semibold text-neutral-900">{draft.title}</h3>
        </div>

        <div className="flex flex-wrap gap-2">
          {draft.status !== 'published' && (
            <button
              type="button"
              disabled={
                !!publishingDraftId ||
                !draft.qualityReview.passed ||
                ['needs_attention', 'publishing'].includes(draft.status) ||
                (draft.format === 'short_video'
                  ? !draft.renderedVideo
                  : draft.format === 'carousel'
                    ? draft.renderedSlides?.length !== 5
                    : !draft.renderedMedia)
              }
              onClick={() => onPublish(draft.id)}
              className="veloxa-button-primary"
            >
              <Send className="mr-1.5 inline h-3.5 w-3.5" />
              {draft.status === 'publish_queued'
                ? t('Tinjau & lanjutkan publikasi')
                : draft.status === 'partially_published'
                  ? t('Tinjau akun yang gagal')
                  : t('Tinjau & terbitkan')}
            </button>
          )}
          <button
            type="button"
            data-testid={`download-poster-btn-${draft.id}`}
            onClick={() => onOpenMedia(draft)}
            className="rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-sm font-medium text-neutral-700 hover:border-pink-200 hover:text-[#a92e5d]"
          >
            <Download className="mr-1.5 inline h-3.5 w-3.5 text-[#a92e5d]" />
            {draft.format === 'short_video' ? t('Buka Video MP4') : t('Buka gambar')}
          </button>
          {draft.format !== 'short_video' && (
            <button
              type="button"
              data-testid={`play-voiceover-btn-${draft.id}`}
              onClick={() => onPlayVoiceover(draft)}
              className="rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-sm font-medium text-neutral-700 hover:border-pink-200 hover:text-[#a92e5d]"
            >
              <Volume2 className="mr-1.5 inline h-3.5 w-3.5 text-[#a92e5d]" />
              {playingVoiceoverDraftId === draft.id ? t('Hentikan pembacaan teks') : t('Dengarkan caption')}
            </button>
          )}
          <button
            type="button"
            onClick={() => onDesignAds(draft)}
            className="rounded-xl border border-neutral-200 bg-white px-3.5 py-2 text-sm font-medium text-neutral-700 hover:border-pink-200 hover:text-[#a92e5d]"
          >
            <Megaphone className="mr-1.5 inline h-3.5 w-3.5 text-[#a92e5d]" />
            {t('Rancang iklan')}
          </button>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(280px,480px)_minmax(0,1fr)]">
        <div className="overflow-hidden rounded-xl border border-neutral-200 bg-neutral-50 p-2">
          <StudioMediaPreview draft={draft} fallbackUrl={fallbackUrl} />
        </div>
        <div className="space-y-3">
          {draft.contentSource?.mode === 'offerings' && (
            <p className="rounded-lg border border-pink-100 bg-pink-50/50 p-3 text-sm text-neutral-700">
              <strong>{t('Fokus produk:')}</strong> {draft.contentSource.offeringTitles.join(' · ')}
            </p>
          )}
          <details className="rounded-lg border border-neutral-200 bg-neutral-50 px-4 py-3 text-sm text-neutral-600">
            <summary className="cursor-pointer font-medium text-neutral-800">
              {t('Pemeriksaan kualitas ·')} {draft.qualityReview.score}/100
            </summary>
            <p className="mt-3 leading-relaxed">{draft.qualityReview.summary}</p>
            <p className="mt-2">
              {draft.qualityReview.issues.length} {t('masalah ·')} {draft.qualityReview.repairAttempts} perbaikan
            </p>
          </details>

          {draftCost.items.length > 0 && (
            <details
              data-testid={`draft-cost-${draft.id}`}
              className="rounded-lg border border-neutral-200 bg-white px-4 py-3 text-sm text-neutral-600"
            >
              <summary className="cursor-pointer font-medium text-neutral-800 tabular-nums">
                {t('Estimasi biaya AI ·')} {formatCostIdr(draftCost.totalIdr)} ({formatCostUsd(draftCost.totalUsd)})
              </summary>
              <dl className="mt-3 divide-y divide-neutral-100 border-t border-neutral-100 pt-2">
                {draftCost.items.map(item => (
                  <div key={item.stage} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                    <dt className="min-w-0 text-neutral-700">
                      <span className="font-medium text-neutral-900">{item.label}</span>{' '}
                      <span className="text-xs text-neutral-500">· {item.quantityLabel} · {item.model}</span>
                    </dt>
                    <dd className="shrink-0 font-medium text-neutral-900 tabular-nums">
                      {formatCostIdr(item.idr)} <span className="text-xs font-normal text-neutral-500">({formatCostUsd(item.usd)})</span>
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-xs text-neutral-500">
                {t('Dihitung dari tarif API model aktif (kurs acuan Rp 16.000/USD).')}
              </p>
            </details>
          )}

          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium text-neutral-500">{t('Tujuan publikasi:')}</span>
            {draft.channelStatuses.map(cs => (
              <span
                key={cs.connectionId || cs.channel}
                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${channelMeta[cs.channel].badgeClass}`}
              >
                {channelMeta[cs.channel].shortLabel}{' '}
                {cs.channel === 'facebook' ? cs.accountName || cs.handle || '' : cs.handle || cs.accountName || ''}:{' '}
                <span className="text-[#a92e5d]">
                  {cs.status === 'published'
                    ? t('✓ Sudah Tayang')
                    : cs.status === 'failed'
                      ? t('Gagal dikirim')
                      : cs.status === 'unknown'
                        ? t('Perlu diperiksa')
                        : t('Belum diterbitkan')}
                  {cs.permalink && (
                    <a href={cs.permalink} target="_blank" rel="noopener noreferrer" className="ml-2 underline">
                      {t('Lihat posting ↗')}
                    </a>
                  )}
                  {cs.note && <span className="ml-2 text-red-700">{cs.note}</span>}
                </span>
              </span>
            ))}
          </div>
          <p className="whitespace-pre-line rounded-xl border border-neutral-100 bg-white p-3 text-sm text-neutral-600">
            <strong className="text-neutral-900">{t('Caption:')}</strong>{' '}
            {[draft.caption, draft.hashtags.join(' ')].filter(Boolean).join('\n\n')}
          </p>
        </div>
      </div>

      {draft.videoScenes && (
        <details className="mt-5 border-t border-neutral-100 pt-4">
          <summary className="cursor-pointer text-sm font-medium text-neutral-600">
            {t('Lihat naskah & storyboard')}
          </summary>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {draft.videoScenes.map(scene => (
              <div
                key={scene.sceneNumber}
                className="flex flex-col justify-between rounded-xl border border-neutral-200 bg-white p-4 text-sm text-neutral-900"
              >
                <div>
                  <div className="flex items-center justify-between text-xs font-medium text-[#a92e5d]">
                    <span>{t('ADEGAN')} {scene.sceneNumber}</span>
                    <span className="rounded-full border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-xs text-neutral-600">
                      {scene.timeRange}
                    </span>
                  </div>
                  <p className="mt-2 font-semibold text-neutral-900">{scene.textOverlay}</p>
                  <p className="mt-2 text-xs text-neutral-600">
                    <strong className="text-neutral-800">{t('VO:')}</strong> &ldquo;{scene.voiceover}&rdquo;
                  </p>
                </div>
                <p className="mt-3 border-t border-neutral-100 pt-2 text-xs text-neutral-500">
                  {t('Visual:')} {scene.visualDirection}
                </p>
              </div>
            ))}
          </div>
        </details>
      )}

      {draft.slides && (
        <details className="mt-5 border-t border-neutral-100 pt-4">
          <summary className="cursor-pointer text-sm font-medium text-neutral-600">
            {t('Lihat isi setiap slide')}
          </summary>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {draft.slides.map(slide => (
              <div key={slide.slideNumber} className="rounded-xl border border-neutral-200 bg-white p-4 text-sm">
                <div className="flex items-center justify-between font-medium text-[#a92e5d]">
                  <span>{t('SLIDE 0')}{slide.slideNumber}</span>
                  <span className="rounded border border-neutral-200 bg-neutral-50 px-1.5 py-0.5 text-xs text-neutral-600">
                    {slide.badgeText}
                  </span>
                </div>
                <p className="mt-2 font-semibold text-neutral-900">{slide.headline}</p>
                <p className="mt-1 text-neutral-600">{slide.body}</p>
                <p className="mt-2 border-t border-neutral-100 pt-2 text-xs text-neutral-400">
                  {!draft.renderedMedia && slide.visualDirection}
                </p>
              </div>
            ))}
          </div>
        </details>
      )}
    </article>
  );
});

export function StudioDraftCollection({
  brand,
  businessDraftsCount,
  studioDrafts,
  studioFilter,
  onFilterChange,
  studioCollectionHeading,
  channelMeta,
  publishingDraftId,
  playingVoiceoverDraftId,
  onPublish,
  onOpenMedia,
  onPlayVoiceover,
  onDesignAds,
  t,
}: {
  brand: BrandProfile;
  businessDraftsCount: number;
  studioDrafts: ContentDraft[];
  studioFilter: 'all' | 'draft' | 'published' | 'attention';
  onFilterChange: (next: 'all' | 'draft' | 'published' | 'attention') => void;
  studioCollectionHeading: RefObject<HTMLHeadingElement>;
  channelMeta: Record<SocialChannelId, ChannelMetaDisplay>;
  publishingDraftId: string | null;
  playingVoiceoverDraftId: string | null;
  onPublish: (draftId: string) => void;
  onOpenMedia: (draft: ContentDraft) => void;
  onPlayVoiceover: (draft: ContentDraft) => void;
  onDesignAds: (draft: ContentDraft) => void;
  t: (text: string) => string;
}) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 ref={studioCollectionHeading} tabIndex={-1} className="text-xl font-semibold">
          {t('Koleksi konten')}{' '}
          <span className="ml-1 text-base font-normal text-neutral-400">{businessDraftsCount}</span>
        </h2>
        <div
          role="group"
          aria-label={t('Filter konten')}
          className="flex max-w-full flex-wrap gap-1 rounded-lg border border-neutral-200 bg-white p-1"
        >
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'draft', label: 'Draf' },
              { id: 'published', label: 'Terbit' },
              { id: 'attention', label: 'Perlu perhatian' },
            ] as const
          ).map(item => (
            <button
              type="button"
              key={item.id}
              aria-pressed={studioFilter === item.id}
              onClick={() => onFilterChange(item.id)}
              className={`rounded-md px-3 py-2 text-sm ${
                studioFilter === item.id
                  ? 'bg-neutral-100 font-medium text-neutral-950'
                  : 'text-neutral-500 hover:text-neutral-900'
              }`}
            >
              {t(item.label)}
            </button>
          ))}
        </div>
      </div>

      {studioDrafts.length === 0 && (
        <div className="veloxa-panel px-6 py-12 text-center">
          <p className="text-lg font-medium">
            {businessDraftsCount ? t('Belum ada konten pada filter ini.') : t('Draf pertama Anda dimulai dari sini.')}
          </p>
          <p className="mt-2 text-base text-neutral-500">
            {businessDraftsCount
              ? t('Pilih filter lain untuk melihat koleksi konten.')
              : t('Pilih format dan tulis ide pada formulir di atas.')}
          </p>
        </div>
      )}

      <div className="space-y-4">
        {studioDrafts.map(draft => (
          <StudioDraftCard
            key={draft.id}
            draft={draft}
            brand={brand}
            channelMeta={channelMeta}
            publishingDraftId={publishingDraftId}
            playingVoiceoverDraftId={playingVoiceoverDraftId}
            onPublish={onPublish}
            onOpenMedia={onOpenMedia}
            onPlayVoiceover={onPlayVoiceover}
            onDesignAds={onDesignAds}
            t={t}
          />
        ))}
      </div>
    </>
  );
}
