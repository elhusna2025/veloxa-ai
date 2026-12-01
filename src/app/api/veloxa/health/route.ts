import { noStoreJson } from '@/lib/server/http';

export const runtime = 'nodejs';

export async function GET() {
  const maintenance = process.env.VELOXA_MAINTENANCE_MODE === 'true';
  return noStoreJson(
    {
      ok: true,
      status: maintenance ? 'maintenance' : 'ready',
      maintenance,
      checkedAt: Date.now(),
    },
    maintenance ? 503 : 200,
  );
}
