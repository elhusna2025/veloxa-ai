'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, Clapperboard, Clock3, Film, LoaderCircle, Pause, Play, RotateCw, VolumeX } from 'lucide-react';
import { filmProgress } from '@/lib/dawnwritten-progress';
import { shotOptions } from '@/lib/dawnwritten-story';
import type { YouTubeProduction } from '@/lib/youtube-production';

const stages = ['Naskah', 'Animasi 3D', 'Musik & MP4', 'Tinjau'];
const clock = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZone: 'Asia/Jakarta',
});
const wib = (time: number) => clock.format(time) + ' WIB';
const timecode = (seconds: number) => new Date(seconds * 1000).toISOString().slice(14, 19);
type Props = { job: YouTubeProduction; media?: (name: string) => string };

function SavedClip({ number, url, active }: { number: number; url?: string; active: boolean }) {
  const player = useRef<HTMLVideoElement>(null);
  const [preference, setPreference] = useState<boolean>();
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState('');
  const broken = url && failed === url;
  useEffect(() => {
    const video = player.current;
    if (!video || !url) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const dataSaver = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    let visible = false;
    function sync() {
      if (!video) return;
      const play = preference ?? (active && !reduced.matches && !dataSaver);
      if (play && visible && !document.hidden) void video.play().catch(() => {});
      else video.pause();
    }
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(video);
    reduced.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      observer.disconnect();
      reduced.removeEventListener('change', sync);
      document.removeEventListener('visibilitychange', sync);
      video.pause();
    };
  }, [url, active, preference, broken]);

  return (
    <figure className="w-full min-w-0">
      <div className="relative aspect-[9/16] overflow-hidden rounded-lg bg-gradient-to-br from-[#59253e] via-[#331c30] to-[#17101d] text-white">
        {!url || broken ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-2 text-center text-xs">
            <Clapperboard aria-hidden size={32} className="text-[#f2afc8]" />
            {broken ? (
              <button type="button" className="min-h-11 underline" onClick={() => setFailed('')}>
                Muat ulang cuplikan
              </button>
            ) : number ? (
              'Menyiapkan cuplikan'
            ) : (
              'Menunggu adegan pertama'
            )}
          </div>
        ) : (
          <>
            <video
              ref={player}
              src={url + '#t=0.5'}
              muted
              playsInline
              loop
              preload="metadata"
              aria-label={'Cuplikan adegan ' + number + ' tanpa suara'}
              className="h-full w-full object-contain"
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onError={() => {
                setFailed(url);
                setPlaying(false);
              }}
            />
            <button
              type="button"
              aria-label={playing ? 'Jeda cuplikan' : 'Putar cuplikan'}
              className="absolute inset-x-0 top-0 flex min-h-11 w-full items-center justify-between bg-gradient-to-b from-black/80 to-transparent px-2 focus-visible:outline-offset-[-3px]"
              onClick={() => {
                if (playing) player.current?.pause();
                else void player.current?.play().catch(() => {});
                setPreference(!playing);
              }}
            >
              <VolumeX aria-hidden size={16} />
              {playing ? (
                <Pause aria-hidden size={18} fill="currentColor" />
              ) : (
                <Play aria-hidden size={18} fill="currentColor" />
              )}
            </button>
          </>
        )}
      </div>
      <figcaption className="mt-1.5 text-center text-xs font-medium text-neutral-600">
        {number ? 'Cuplikan ' + String(number).padStart(2, '0') : 'Pratinjau'}
      </figcaption>
    </figure>
  );
}

export function DawnwrittenProgress({ job, media }: Props) {
  const { shortFilm, filmPlan, progress } = job;
  if (!shortFilm || !filmPlan) return null;
  const { total, saved, stage, title, merging, paused, retry, running, percent } = filmProgress(job);
  const shot = !merging ? filmPlan.shots[saved] : undefined;
  const start = shortFilm.shots[saved]?.at ?? 0;
  const end = shortFilm.shots[saved + 1]?.at ?? shortFilm.seconds;
  const url = media && saved ? media('film-' + (saved - 1) + '.mp4') : undefined;
  const attempts = progress?.attempts ?? 0;
  return (
    <section
      aria-label="Progres film pendek"
      className="overflow-hidden rounded-xl border border-[#ebdce3] bg-white"
    >
      <ol aria-label="Tahap produksi" className="flex items-start border-b border-[#ebdce3] px-2 py-4 sm:px-5">
        {stages.map((label, i) => {
          const done = i < stage,
            current = i === stage;
          return (
            <li
              key={label}
              aria-current={current ? 'step' : undefined}
              className="relative flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center"
            >
              {i > 0 && (
                <span
                  aria-hidden
                  className={
                    'absolute right-1/2 top-3.5 h-0.5 w-full ' + (i <= stage ? 'bg-[#cd83a1]' : 'bg-neutral-200')
                  }
                />
              )}
              <span
                aria-hidden
                className={
                  'relative z-10 grid h-7 w-7 place-items-center rounded-full text-sm font-semibold ring-4 ring-white ' +
                  (done
                    ? 'bg-[#f8e4ed] text-[#852046]'
                    : current
                      ? running
                        ? 'bg-[#a92e5d] text-white'
                        : 'bg-amber-100 text-amber-900'
                      : 'bg-neutral-100 text-neutral-500')
                }
              >
                {done ? (
                  <Check size={16} strokeWidth={3} />
                ) : current && running ? (
                  <LoaderCircle size={17} className="motion-safe:animate-spin" />
                ) : (
                  i + 1
                )}
              </span>
              <span
                className={
                  'text-xs sm:text-sm ' +
                  (current ? 'font-semibold text-[#852046]' : 'font-medium text-neutral-600')
                }
              >
                {label}
                <span className="sr-only">
                  {done ? ', selesai' : current ? (running ? ', aktif' : ', tertunda') : ', menunggu'}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="grid grid-cols-[minmax(0,1fr)_96px] items-center gap-4 bg-gradient-to-br from-white via-[#fffafd] to-[#fbf0e9] p-4 sm:grid-cols-[minmax(0,1fr)_144px] sm:gap-x-7 sm:p-6">
        <div className="min-w-0 space-y-3 sm:self-end">
          <p className="flex items-center gap-2 text-sm font-medium text-[#92234f]">
            {merging ? <Film aria-hidden size={17} /> : <Clapperboard aria-hidden size={17} />}
            {merging ? 'Video akhir' : timecode(start) + ' – ' + timecode(end)}
          </p>
          <h4
            role="status"
            className="text-lg font-semibold leading-tight tracking-tight text-neutral-900 sm:text-2xl"
          >
            {title}
          </h4>
          {shot ? (
            <div className="space-y-1.5">
              {shot.caption && <p className="break-words leading-snug text-[#4d3041]">{shot.caption}</p>}
              <p className="break-words text-sm text-neutral-600">
                {shot.actor === 'both'
                  ? filmPlan.lead.name + ' & ' + filmPlan.partner.name
                  : filmPlan[shot.actor].name}
                {' · ' + shotOptions.place[shot.place] + ' · ' + shotOptions.action[shot.action]}
              </p>
            </div>
          ) : (
            <p className="text-sm text-neutral-600">
              Tahap ini menyatukan semua adegan, menambahkan suara, dan memeriksa MP4 sebelum ditinjau.
            </p>
          )}
        </div>
        <div className="sm:row-span-2 sm:col-start-2 sm:row-start-1">
          <SavedClip number={saved} url={url} active={running} />
        </div>
        <div className="col-span-2 min-w-0 space-y-2 sm:col-span-1 sm:self-start">
          <div className="flex flex-wrap items-baseline justify-between gap-1 text-sm font-medium text-neutral-700">
            <span>
              {saved} dari {total} adegan tersimpan
            </span>
            <span className="font-semibold tabular-nums text-[#92234f]">{percent}% animasi</span>
          </div>
          <div
            role="progressbar"
            aria-label="Animasi tersimpan"
            aria-valuenow={saved}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuetext={saved + ' dari ' + total + ' adegan tersimpan'}
            className="flex gap-1"
          >
            {shortFilm.shots.map((s, i) => (
              <div
                key={s.at}
                className={
                  'h-2.5 flex-1 rounded-sm ' +
                  (i < saved
                    ? 'bg-[#a92e5d]'
                    : i === saved && running
                      ? 'bg-[#ec9cbf] motion-safe:animate-pulse'
                      : 'bg-[#eadfe3]')
                }
              />
            ))}
          </div>
          <p className="text-sm text-neutral-600">
            {merging ? 'Berikutnya · Tinjau film privat' : 'Berikutnya · Musik dan video akhir'}
          </p>
        </div>
      </div>
      {(paused || retry || attempts > 0 || job.message) && (
        <div
          role="status"
          className="space-y-1 border-t border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 sm:px-6"
        >
          {(paused || retry) && (
            <p className="font-medium">
              {merging ? 'Tahap penggabungan animasi dan musik' : 'Adegan ' + (saved + 1) + ' dari ' + total}
            </p>
          )}
          {attempts > 0 && <p>{attempts} percobaan belum berhasil.</p>}
          {retry ? (
            <p className="flex items-center gap-2">
              <RotateCw aria-hidden size={16} />
              Dicoba lagi otomatis pukul {wib(retry)}.
            </p>
          ) : (
            <p>
              {job.message ||
                (paused ? 'Adegan yang tersimpan tetap tersedia saat Anda melanjutkan.' : 'Mencoba kembali…')}
            </p>
          )}
        </div>
      )}
      {progress?.checkedAt && (
        <p className="flex flex-wrap items-center gap-x-2 border-t border-[#ebdce3] px-4 py-3 text-sm text-neutral-600 sm:px-6">
          <Clock3 size={15} aria-hidden />
          Diperiksa {wib(progress.checkedAt)}
          {!paused && <span className="sm:ml-auto">Produksi berlanjut di latar belakang.</span>}
        </p>
      )}
    </section>
  );
}
