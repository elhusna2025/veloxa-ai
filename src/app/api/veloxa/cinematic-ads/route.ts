import { cinematicAdApi } from '@/lib/server/cinematic-ads';
export const runtime = 'nodejs';
export const maxDuration = 120;
export function POST(request: Request) {
  return cinematicAdApi(request);
}
