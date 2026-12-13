'use client';

import { Check, Clapperboard, Play, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { animatedReelsStyles, reelsStyles, type ReelsStyle } from '@/lib/reels-style';
import { useWorkspaceCopy } from '@/lib/veloxa-workspace-copy';
import { workspaceCatalog } from '@/lib/workspace-catalog';

interface Props {
  value: ReelsStyle;
  disabled: boolean;
  onChange: (style: ReelsStyle) => void;
}

export function ReelsStylePicker({ value, disabled, onChange }: Props) {
  const { t } = useWorkspaceCopy(workspaceCatalog);
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const selected = reelsStyles[value];

  return (
    <div className="border-t border-neutral-200/80 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h3 className="text-sm font-semibold text-neutral-900">{t('Gaya visual Reels')}</h3>
        <span className="text-xs text-neutral-600">{t('Tanpa tambahan kredit klip')}</span>
      </div>
      <div
        role="group"
        aria-label={t('Gaya visual Reels')}
        className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-4"
      >
        {(['classic', ...animatedReelsStyles] as const).map((style) => {
          const active = value === style;
          return (
            <button
              key={style}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() => onChange(style)}
              className={`relative flex min-w-0 flex-col overflow-hidden rounded-lg border text-start text-sm font-semibold disabled:opacity-60 ${
                active
                  ? 'border-[#ad6685] bg-[var(--ws-soft,#faeff4)] text-[var(--ws-action,#682943)]'
                  : 'border-neutral-200 bg-white text-neutral-700 hover:border-neutral-400'
              }`}
            >
              <span
                aria-hidden="true"
                className="flex aspect-[3/2] w-full items-center justify-center bg-[#f2e7ed] bg-cover text-[#682943]"
                style={style === 'classic' ? undefined : {
                  backgroundImage: 'url(/reels/' + style + '.jpg)',
                  backgroundPosition: style === 'pop' ? '50% 58%' : '50% 40%',
                }}
              >
                {style === 'classic' && <Clapperboard size={34} strokeWidth={1.5} />}
              </span>
              {active && (
                <span
                  className="absolute end-2 top-2 rounded-full bg-[#682943] p-1 text-white"
                  aria-hidden="true"
                >
                  <Check size={15} strokeWidth={3} />
                </span>
              )}
              <span className="px-2.5 py-2">{t(reelsStyles[style].label)}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 basis-56 text-sm leading-relaxed text-neutral-600" aria-live="polite">
          {t(selected.description)}
        </p>
        {value !== 'classic' && (
          <button
            type="button"
            className="veloxa-button-secondary inline-flex min-h-11 items-center justify-center gap-2"
            disabled={disabled}
            onClick={() => {
              dialog.current?.showModal();
              const player = video.current;
              if (!player) return;
              setFailed(false);
              player.load();
              void player.play().catch(() => {
                if (player.error) setFailed(true);
              });
            }}
          >
            <Play size={16} /> {t('Lihat pembuka')}
          </button>
        )}
      </div>
      {value !== 'classic' && (
        <dialog
          ref={dialog}
          aria-label={t(selected.label)}
          className="m-auto w-[min(90vw,350px)] rounded-xl bg-white p-3 shadow-xl backdrop:bg-black/60"
          onClose={() => video.current?.pause()}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <strong>{t(selected.label)}</strong>
            <button
              type="button"
              className="grid size-11 place-items-center rounded-lg"
              aria-label={t('Tutup')}
              onClick={() => dialog.current?.close()}
            >
              <X size={20} />
            </button>
          </div>
          <video
            key={value}
            ref={video}
            muted
            playsInline
            controls
            preload="none"
            poster={'/reels/' + value + '.jpg'}
            src={'/reels/' + value + '.mp4'}
            className="mx-auto aspect-[9/16] max-h-[64dvh] max-w-full rounded-lg bg-black"
            aria-label={t(selected.label)}
            onError={() => setFailed(true)}
          />
          <p className="mt-2 text-sm text-neutral-600" role="status">
            {failed
              ? t('Pratinjau belum tersedia.')
              : t('Contoh tanpa suara. Durasi pembuka mengikuti adegan pertama, maksimal dua detik.')}
          </p>
        </dialog>
      )}
    </div>
  );
}
