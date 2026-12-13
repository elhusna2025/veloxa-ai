import { DawnwrittenProgress } from './DawnwrittenProgress';
import { filmProgress } from '@/lib/dawnwritten-progress';
import { productionStageLabel, type YouTubeProduction } from '@/lib/youtube-production';

export function shortStatus(job: YouTubeProduction) {
  if (job.shortFilm && job.state === 'script_review') return 'Siap ditinjau';
  if (job.filmPlan && job.shortFilm && job.state === 'producing') return filmProgress(job).title;
  if (job.shortFilm && job.state === 'producing') return 'Menggabungkan animasi dan musik';
  return productionStageLabel[job.state];
}

type Props = {
  production: YouTubeProduction;
  busy: boolean;
  media?: (name: string) => string;
  children?: React.ReactNode;
  action: (name: 'approve_film' | 'resume' | 'retry_now' | 'stop') => void;
};

export function DawnwrittenShort({ production, busy, action, children, media }: Props) {
  const { shortFilm, state, outline, message, progress } = production;
  if (!shortFilm) return null;
  const review = state === 'script_review';
  const tracking = production.filmPlan && (state === 'producing' || state === 'attention' ||
    (state === 'cancelled' && production.completedScenes > 0));
  return <section className="veloxa-panel min-w-0 space-y-5 p-4 sm:p-6">
    <header className="space-y-2">
      <p className="text-sm font-medium text-[#a92e5d]">Dawnwritten · Film pendek 3D</p>
      <h3 className="break-words text-xl font-semibold">{outline?.title}</h3>
      <p>{shortFilm.seconds} detik · 9:16 · {shortFilm.shots.length} adegan · Stereo</p>
    </header>
    {tracking && <DawnwrittenProgress job={production} media={media} />}
    {children ?? (state !== 'ready' && <details open={review} className="border-y py-3">
      <summary className="min-h-11 cursor-pointer py-2 font-medium">Urutan adegan</summary>
      <ol className="space-y-2 py-2">{shortFilm.shots.map(shot =>
        <li key={shot.at} className="flex gap-4">
          <span className="shrink-0 tabular-nums text-neutral-600">00:{String(Math.floor(shot.at)).padStart(2, '0')}</span>
          <span className="min-w-0 break-words">{shot.label}</span>
        </li>)}</ol>
    </details>)}
    {!tracking && <div role="status" className="space-y-2">
      <p className="font-medium">{shortStatus(production)}</p>
      {review && <p>Veloxa akan menggabungkan animasi 3D dengan musik dan efek suara asli. Film tanpa narator ini tetap privat sampai Anda memilih untuk menerbitkannya.</p>}
      {message && <p>{message}</p>}
    </div>}
    <div className="flex flex-wrap gap-3">
      {review && <button type="button" className="veloxa-button-primary min-h-11 disabled:opacity-50" disabled={busy}
        onClick={() => action('approve_film')}>Produksi film pendek 3D</button>}
      {review && production.filmPlan && <button type="button" className="veloxa-button-secondary min-h-11" disabled={busy}
        onClick={() => action('stop')}>Tunda draf</button>}
      {(state === 'attention' || state === 'cancelled') && <button type="button" className="veloxa-button-primary min-h-11" disabled={busy}
        onClick={() => action('resume')}>Lanjutkan produksi</button>}
      {state === 'producing' && <>
        {!!progress?.attempts && !progress.working && <button type="button" className="veloxa-button-secondary min-h-11" disabled={busy}
          onClick={() => action('retry_now')}>Coba lagi sekarang</button>}
        <button type="button" className="veloxa-button-secondary min-h-11" disabled={busy}
          onClick={() => action('stop')}>Hentikan produksi</button>
      </>}
    </div>
  </section>;
}
