'use client';
import { useRef, useState } from 'react';
import { youtubeChapters } from '@/lib/youtube-chapters';
import type { YouTubeProduction } from '@/lib/youtube-production';

export function VeloxaYouTubeChapters({ production }: { production: YouTubeProduction }) {
  const [status, setStatus] = useState('');
  const field = useRef<HTMLTextAreaElement>(null);
  const chapters = youtubeChapters(production);
  if (!chapters) return null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(chapters);
      setStatus('Daftar bab disalin.');
    } catch {
      field.current?.focus();
      field.current?.select();
      setStatus('Teks sudah dipilih. Gunakan perintah Salin di perangkat Anda.');
    }
  }
  return <section className="space-y-3 border-t pt-4">
    <h4 className="font-semibold"><label htmlFor="youtube-chapters">Bab video YouTube</label></h4>
    <p className="text-sm text-neutral-600">Tempel daftar ini di akhir deskripsi YouTube. Waktu mengikuti video akhir.</p>
    <textarea ref={field} id="youtube-chapters" readOnly value={chapters} rows={Math.min(8, chapters.split('\n').length)}
      className="w-full min-w-0 rounded-lg border border-neutral-200 p-3 text-base" />
    <button type="button" className="veloxa-button-secondary min-h-11 text-base" onClick={copy}>Salin bab video</button>
    <p role="status" className="text-sm text-neutral-600">{status}</p>
  </section>;
}
