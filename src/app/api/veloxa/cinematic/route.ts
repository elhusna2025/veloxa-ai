import { cinematicIdea } from '@/lib/server/cinematic-idea';
export const runtime = 'nodejs';
export const maxDuration = 120;
export function POST(request: Request) {
  return cinematicIdea(request);
}
