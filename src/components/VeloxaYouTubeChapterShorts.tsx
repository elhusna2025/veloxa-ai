'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { YouTubeProduction } from '@/lib/youtube-production';
import { chapterShorts } from '@/lib/youtube-chapter-shorts';
import { exportChapter } from '@/lib/youtube-chapter-export';

const secondary = 'veloxa-button-secondary min-h-11 text-base disabled:opacity-50';
const clock = (seconds: number) => [Math.floor(seconds / 60), Math.floor(seconds % 60)].map(n => String(n).padStart(2, '0')).join(':');

type Props = { production: YouTubeProduction; src: string; onBusy: (value: boolean) => void };

export function VeloxaYouTubeChapterShorts({ production, src, onBusy }: Props) {
  const clips = useMemo(() => chapterShorts(production), [production]);
  const task = useRef<AbortController | null>(null);
  const urls = useRef(new Map<number, string>());
  const [results, setResults] = useState(new Map<number, string>());
  const [preview, setPreview] = useState<number>();
  const [active, setActive] = useState<number>();
  const [percent, setPercent] = useState(0);
  const [message, setMessage] = useState('');
  const running = active !== undefined;
  useEffect(() => {
    const links = urls.current;
    return () => {
      task.current?.abort();
      task.current = null;
      links.forEach(url => URL.revokeObjectURL(url));
      links.clear();
      onBusy(false);
    };
  }, [onBusy]);

  if (!clips.length) return null;
  const todo = clips.map((_, i) => i).filter(i => !results.has(i));
  async function generate(indices: number[]) {
    if (task.current || !indices.length) return;
    const controller = new AbortController();
    task.current = controller;
    onBusy(true);
    setMessage('');
    try {
      for (const i of indices) {
        setActive(i);
        setPercent(0);
        const blob = await exportChapter(src, clips[i], i + 1, production.settings.language === 'en-US', controller.signal, setPercent);
        controller.signal.throwIfAborted();
        urls.current.set(i, URL.createObjectURL(blob));
        setResults(new Map(urls.current));
        setPreview(value => value ?? i);
      }
    } catch (error) {
      if (task.current !== controller) return;
      setMessage(controller.signal.aborted ? 'Proses dihentikan. Klip yang selesai tetap bisa diunduh.'
        : error instanceof Error && error.message.startsWith('Perlu dukungan') ? error.message
        : 'Klip belum selesai. Periksa koneksi dan pratinjau video, lalu coba lagi.');
    } finally {
      if (task.current === controller) {
        task.current = null;
        setActive(undefined);
        onBusy(false);
      }
    }
  }

  return <details className="min-w-0 border-t pt-4">
    <summary className="min-h-11 cursor-pointer py-2 font-semibold text-[#682943]">Shorts per bab · {clips.length} klip</summary>
    <div className="mt-3 space-y-4" role="region" aria-label="Shorts per bab">
      <p>Veloxa memotong video dan suara asli menjadi MP4 vertikal 9:16. Bab panjang dibagi di batas adegan. Periksa waktu subtitle dan konteks tiap klip sebelum mengunggah.</p>
      <p className="text-sm text-neutral-600">Hasil hanya tersedia di tab ini. Unduh sebelum berpindah produksi. Tidak ada unggahan otomatis.</p>
      <div className="flex flex-wrap items-center gap-3">
        {running ? <button type="button" className={secondary} onClick={() => task.current?.abort()}>Hentikan</button>
          : todo.length > 0 && <button type="button" className="veloxa-button-primary min-h-11 text-base" onClick={() => generate(todo)}>
            {results.size ? 'Lanjutkan sisa klip' : 'Buat semua Shorts'}
          </button>}
        <span role="status" className="text-sm font-medium">{results.size} dari {clips.length} siap{running && ' · Memproses klip ' + (active + 1)}</span>
      </div>
      {running && <progress className="w-full accent-[#a92e5d]" aria-label="Progres klip" max={100} value={percent} />}
      {message && <p role="alert" className="text-[#682943]">{message}</p>}
      {preview !== undefined && <video key={preview} controls playsInline preload="metadata"
        aria-label={'Pratinjau klip ' + (preview + 1)} src={results.get(preview)} className="mx-auto aspect-[9/16] w-full max-w-xs rounded-lg bg-neutral-950" />}
      <ol className="max-h-96 divide-y overflow-y-auto rounded-lg border px-3">
        {clips.map((clip, i) => {
          const url = results.get(i);
          const name = String(i + 1).padStart(2, '0') + ' - ' + clip.title.replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 80);
          return <li key={clip.start} className="flex flex-wrap items-center gap-3 py-3">
            <div className="min-w-0 flex-1 basis-48">
              <p className="break-words font-medium">{i + 1}. {clip.title}</p>
              <p className="text-sm tabular-nums text-neutral-600">{clock(clip.start)}–{clock(clip.end)} · {Math.round(clip.end - clip.start)} detik</p>
            </div>
            {url ? <>
              <button type="button" aria-pressed={preview === i} className={secondary} onClick={() => setPreview(i)}>Tinjau {i + 1}</button>
              <a className={secondary} href={url} download={name + '.mp4'}>Unduh {i + 1}</a>
            </> : <button type="button" disabled={running} className={secondary} onClick={() => generate([i])}>Buat klip {i + 1}</button>}
          </li>;
        })}
      </ol>
    </div>
  </details>;
}
