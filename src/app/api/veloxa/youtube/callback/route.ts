import { finishSeries } from '@/lib/server/youtube-series';
import { dispatchYouTubeCallback } from '@/lib/server/youtube-upload-permission';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET(request: Request) {
  if (new URL(request.url).searchParams.get('state')?.startsWith('series_')) return finishSeries(request);
  return dispatchYouTubeCallback(request);
}
