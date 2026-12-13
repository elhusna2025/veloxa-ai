import type { YouTubeProduction } from './youtube-production';

export function filmProgress(job: YouTubeProduction) {
  const total = job.shortFilm?.shots.length ?? 0;
  const count = Number.isSafeInteger(job.completedScenes) ? job.completedScenes : 0;
  const saved = Math.min(total, Math.max(0, count));
  const merging = saved === total;
  const ready = job.state === 'ready';
  const paused = job.state === 'attention' || job.state === 'cancelled';
  const retry =
    job.state === 'producing' &&
    !job.progress?.working &&
    job.retryAt &&
    job.retryAt > (job.progress?.checkedAt ?? Date.now())
      ? job.retryAt
      : null;
  const stage = ready ? 3 : merging ? 2 : 1;
  const task = merging
    ? 'Menggabungkan animasi dan musik'
    : 'Menganimasikan adegan ' + (saved + 1) + ' dari ' + total;
  const title = ready
    ? 'Film siap ditinjau'
    : retry
      ? 'Menunggu percobaan ulang'
      : job.state === 'attention'
        ? 'Produksi tertahan'
        : paused
          ? 'Produksi dihentikan'
          : task;
  return {
    total,
    saved,
    stage,
    title,
    merging,
    paused,
    retry,
    running: job.state === 'producing' && !retry,
    percent: total ? Math.floor((100 * saved) / total) : 0,
  };
}

// The server storage index starts at zero. Only expose completed clips through
// the existing signed, owner-scoped media route, never by arbitrary filename.
export function isSavedFilmClip(
  job: {
    filmPlan?: { shots: unknown[] };
    renderIndex?: number;
    state?: string;
  },
  name: string,
) {
  const match = /^film-(0|[1-9]\d?)\.mp4$/.exec(name);
  return (
    !!match &&
    !!job.filmPlan &&
    Array.isArray(job.filmPlan.shots) &&
    ['producing', 'attention', 'cancelled'].includes(job.state ?? '') &&
    Number.isSafeInteger(job.renderIndex) &&
    Number(match[1]) < (job.renderIndex ?? 0) &&
    Number(match[1]) < job.filmPlan.shots.length
  );
}
