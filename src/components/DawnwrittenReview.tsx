'use client';
import { useEffect, useRef, useState } from 'react';
import type { YouTubeProduction } from '@/lib/youtube-production';

type Film = NonNullable<YouTubeProduction['shortFilm']>;
type Props = {
  film: Film;
  title: string;
  src: string;
  sheet: string;
  busy: boolean;
  onDirty: (dirty: boolean) => void;
  onSave: (notes: string[]) => void;
};

const time = (seconds: number) => {
  const stamp = new Date(Math.round(seconds * 1000)).toISOString().slice(14, 23);
  return stamp.endsWith('.000') ? stamp.slice(0, 5) : stamp.replace(/0+$/, '');
};
const button = 'veloxa-button-secondary min-h-11 disabled:opacity-50';

export function DawnwrittenReview({ film, title, src, sheet, busy, onDirty, onSave }: Props) {
  const { shots, review } = film;
  const list = useRef<HTMLOListElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const [current, setCurrent] = useState(0);
  const [loop, setLoop] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [recovery, setRecovery] = useState<'idle' | 'retrying' | 'failed'>('idle');
  const restoreAt = useRef<number | null>(null);
  const retried = useRef(false);
  const [notes, setNotes] = useState(() => shots.map((_, i) => film.notes?.[i] ?? ''));
  const [copy, setCopy] = useState('');
  const dirty = notes.some((note, i) => note.trim() !== (film.notes?.[i] ?? ''));
  const shot = shots[current], end = shots[current + 1]?.at ?? film.seconds;
  const count = notes.filter(text => text.trim()).length;

  useEffect(() => {
    const menu = list.current;
    const entry = menu?.children[current];
    if (!menu || !entry || menu.contains(document.activeElement)) return;
    const area = menu.getBoundingClientRect(), row = entry.getBoundingClientRect();
    if (row.top < area.top || row.bottom > area.bottom) menu.scrollTop += row.top - area.top - 4;
  }, [current]);
  useEffect(() => { onDirty(dirty); return () => onDirty(false); }, [dirty, onDirty]);
  useEffect(() => {
    if (recovery !== 'retrying') return;
    const timer = setTimeout(() => player.current?.load(), 1000);
    return () => clearTimeout(timer);
  }, [recovery]);
  useEffect(() => {
    const video = player.current;
    if (!loop || !video) return;
    let frame = 0;
    const check = () => {
      if (video.paused) return;
      if (!video.seeking && (video.currentTime >= end || video.currentTime < shot.at - .03)) video.currentTime = shot.at;
      frame = requestAnimationFrame(check);
    };
    const start = () => { cancelAnimationFrame(frame); check(); };
    video.addEventListener('play', start);
    start();
    return () => { cancelAnimationFrame(frame); video.removeEventListener('play', start); };
  }, [loop, end, shot.at]);

  function seek(i: number) {
    const video = player.current;
    if (!video || !loaded) return;
    video.pause();
    video.currentTime = shots[i].at;
    setCurrent(i);
  }
  function follow() {
    const video = player.current;
    if (!video || loop || video.seeking || video.error || restoreAt.current !== null) return;
    const next = shots.findIndex(s => s.at > video.currentTime);
    setCurrent(next === -1 ? shots.length - 1 : Math.max(0, next - 1));
  }
  async function copyNotes() {
    const text = shots.flatMap((s, i) => notes[i].trim() ? [time(s.at) + ' · ' + s.label + '\n' + notes[i].trim()] : []);
    try {
      await navigator.clipboard.writeText([title, ...text].join('\n\n'));
      setCopy('Catatan disalin.');
    } catch { setCopy('Clipboard tidak tersedia. Salin teks dari kolom catatan.'); }
  }
  return <div className="min-w-0 space-y-4">
    <div className="grid min-w-0 items-start gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <div className="min-w-0 space-y-3">
        <video ref={player} controls playsInline preload="metadata" aria-label={title} src={src}
          className="mx-auto aspect-[9/16] max-h-[52vh] w-full max-w-sm rounded-lg bg-neutral-950 object-contain md:max-h-[65vh]"
          onLoadedMetadata={event => {
            if (restoreAt.current !== null) event.currentTarget.currentTime = restoreAt.current;
            else setLoaded(true);
          }}
          onCanPlay={event => {
            const video = event.currentTarget;
            if (video.error || video.seeking) return;
            restoreAt.current = null;
            retried.current = false;
            setRecovery('idle');
            setLoaded(true);
          }}
          onError={event => {
            restoreAt.current ??= shot.at;
            setLoaded(false);
            setLoop(false);
            const retry = !retried.current && event.currentTarget.error?.code === MediaError.MEDIA_ERR_NETWORK;
            retried.current = true;
            setRecovery(retry ? 'retrying' : 'failed');
          }}
          onTimeUpdate={follow} onSeeked={follow}
          onEnded={() => {
            if (loop && player.current) {
              player.current.currentTime = shot.at;
              void player.current.play().catch(() => setLoop(false));
            }
          }} />
        {recovery === 'retrying' && <p role="status">Memuat ulang adegan…</p>}
        {recovery === 'failed' && <div className="space-y-2">
          <p role="alert">Video belum dapat dimuat. Catatan tetap ada di halaman ini.</p>
          <button type="button" className={button} onClick={() => setRecovery('retrying')}>Coba muat ulang adegan</button>
        </div>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-medium tabular-nums">{time(shot.at)} – {time(end)}</span>
          <button type="button" disabled={!loaded} aria-pressed={loop} className={button}
            onClick={() => {
              if (!loop && player.current) {
                player.current.currentTime = shot.at;
                void player.current.play().catch(() => setLoop(false));
              }
              setLoop(!loop);
            }}>{loop ? 'Matikan pengulangan' : 'Ulang adegan'}</button>
        </div>
      </div>
      <div className="min-w-0 space-y-3">
        <h4 className="font-semibold">Urutan adegan</h4>
        <ol ref={list} className="max-h-56 space-y-1 overflow-y-auto overscroll-contain p-1 md:max-h-80">
          {shots.map((item, i) => <li key={item.at}>
            <button type="button" disabled={!loaded} onClick={() => seek(i)} aria-current={current === i ? 'true' : undefined}
              className={'flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg border px-3 py-2 text-left focus-visible:outline-2 focus-visible:outline-[#a92e5d] ' +
                (i === current ? 'border-[#bd416e] bg-[#faf2f5] text-[#682943]' : 'border-transparent hover:bg-neutral-50')}>
              {review && <span aria-hidden className="shrink-0 rounded" style={{ width: 36, height: 64,
                backgroundImage: 'url("' + sheet + '")', backgroundSize: '216px auto',
                backgroundPosition: -(i % 6) * 36 + 'px ' + -Math.floor(i / 6) * 64 + 'px' }} />}
              <span className="min-w-0 break-words">
                <span className="block text-sm tabular-nums">{time(item.at)}{notes[i].trim() && ' · Ada catatan'}</span>
                {item.label}
                {review?.warnings[i]?.length ? <span className="block text-sm text-amber-800">{review.warnings[i]}</span> : null}
              </span>
            </button>
          </li>)}
        </ol>
        <label className="block space-y-2">
          <span className="block break-words text-sm font-medium">Catatan adegan {current + 1} · {shot.label}</span>
          <textarea rows={2} maxLength={250} value={notes[current]} disabled={busy} onFocus={() => player.current?.pause()}
            placeholder="Misalnya, tahan ekspresi sebentar sebelum kamera beralih."
            className="w-full rounded-lg border border-neutral-300 p-3 text-base"
            onChange={event => {
              const text = event.target.value;
              setNotes(values => values.map((value, i) => i === current ? text : value));
              setCopy('');
            }} />
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} disabled={!dirty || busy} onClick={() => onSave(notes.map(text => text.trim()))}>Simpan catatan</button>
          {!!count && <button type="button" className={button} onClick={copyNotes}>Salin catatan ({count})</button>}
          {dirty && <button type="button" className={button} disabled={busy} onClick={() => {
            setNotes(shots.map((_, i) => film.notes?.[i] ?? '')); setCopy('');
          }}>Batalkan perubahan</button>}
        </div>
        <p role="status" className="text-sm text-neutral-600">{dirty ? 'Perubahan belum disimpan.' :
          film.notes ? 'Catatan tersimpan.' : 'Catatan untuk revisi tidak mengubah film.'} {copy}</p>
      </div>
    </div>
    {review && <p className="text-sm text-neutral-600">Audio · {review.loudness} LUFS · Puncak {review.peak} dBTP
      {(review.loudness < -20 || review.loudness > -12 || review.peak > -.5) && ' · Periksa volume sebelum menerbitkan.'}
      {review.warnings.some(row => row.length) && ' · Tinjau adegan bertanda untuk memastikan gerak dan pengulangan sesuai cerita.'}</p>}
  </div>;
}
