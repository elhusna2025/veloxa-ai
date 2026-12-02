import { readPublicPlanPricing } from '@/lib/server/admin-settings';
import { noStoreJson } from '@/lib/server/http';

export const runtime = 'nodejs';

export async function GET() {
  const plans = await readPublicPlanPricing();
  return noStoreJson({ ok: true, plans });
}
