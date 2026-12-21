'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { YouTubeProduction } from '@/lib/youtube-production';
import { chapterShorts, storySources } from '@/lib/youtube-chapter-shorts';
import { exportChapter } from '@/lib/youtube-chapter-export';

const secondary = 'veloxa-button-secondary min-h-11 text-base disabled:opacity-50';
const clock = (seconds: number) => [Math.floor(seconds / 60), Math.floor(seconds % 60)].map(n => String(n).padStart(2, '0')).join(':');

type Props = { maxMinutes: number; locked: boolean; onSeries: (parts: number) => void; production: YouTubeProduction; src: string; onBusy: (value: boolean) => void };

export function VeloxaYouTubeChapterShorts({ production, src, onBusy, maxMinutes, locked, onSeries }: Props) {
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
  const parts = storySources(clips, maxMinutes, production.animation3d).length;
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
      {parts > 0 && <div className="space-y-3 rounded-lg border p-4">
        <h4 className="font-semibold">Narasi baru · {parts} Part · 75–90 detik per Part</h4>
        <p>{parts > 1 ? 'Narator menghubungkan setiap Part lewat pertanyaan dan jawaban. Video terakhir menuntaskan cerita.' : 'Narator membawakan satu cerita utuh dari pembuka sampai penyelesaian.'}</p>
        {parts < clips.length && <p>Veloxa menggabungkan bab berurutan sesuai jumlah adegan dan batas durasi paket.</p>}
        <p className="text-sm text-neutral-600">Penyusunan dengan AI memakai kuota. Tinjau naskah sebelum produksi suara dan {production.animation3d ? 'penggunaan ulang klip 3D' : 'gambar baru'}. Hasil disimpan di Studio.</p>
        <button type="button" className="veloxa-button-primary min-h-11 text-base disabled:opacity-50" disabled={locked || running}
          onClick={() => onSeries(parts)}>Susun seri Shorts dengan AI</button>
        {results.size > 0 && <p className="text-sm">Unduh potongan yang ingin disimpan sebelum menyusun seri baru. Potongan lokal hilang saat berpindah produksi.</p>}
      </div>}
      <h4 className="font-semibold">Potongan asli tanpa AI</h4>
      <p>Veloxa memotong video dan suara asli menjadi MP4 vertikal 9:16. Bab panjang dibagi di batas adegan. Periksa waktu subtitle dan konteks tiap klip sebelum mengunggah.</p>
      <p className="text-sm text-neutral-600">Hasil hanya tersedia di tab ini. Unduh sebelum berpindah produksi. Tidak ada unggahan otomatis.</p>
      <div className="flex flex-wrap items-center gap-3">
        {running ? <button type="button" className={secondary} onClick={() => task.current?.abort()}>Hentikan</button>
          : todo.length > 0 && <button type="button" className={secondary} onClick={() => generate(todo)}>
            {results.size ? 'Lanjutkan sisa klip' : 'Potong semua bab'}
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


export function ShortSeriesPlayer({ production, media }: { production: YouTubeProduction; media: (name: string) => string }) {
  const [selected, setSelected] = useState(0);
  const file = (index: number) => media('part-' + (index + 1) + '.mp4');
  return <section className="space-y-4" aria-label="Seri Shorts">
    <video key={selected} controls playsInline preload="metadata" className="mx-auto aspect-[9/16] w-full max-w-xs rounded-lg bg-neutral-950"
      aria-label={'Pratinjau Part ' + (selected + 1)} src={file(selected)} />
    <ol className="divide-y">
      {production.episodeSeconds?.map((duration, i) => <li key={i} className="flex flex-wrap items-center gap-3 py-2">
        <button type="button" className={secondary + ' min-w-0 flex-1 text-left [overflow-wrap:anywhere] aria-pressed:bg-[#faf2f5]'}
          aria-pressed={i === selected} onClick={() => setSelected(i)}>Part {i + 1} · {production.blocks[i].chapter} · {clock(duration)}</button>
        <a className={secondary} href={file(i) + '&download=1'}>Unduh Part {i + 1}</a>
      </li>)}
    </ol>
  </section>;
}
