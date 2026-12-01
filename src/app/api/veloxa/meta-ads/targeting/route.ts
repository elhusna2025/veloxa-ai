import { errorResponse, noStoreJson } from '@/lib/server/http';
import { searchMetaAdsTargeting } from '@/lib/server/meta-ads';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    return noStoreJson(await searchMetaAdsTargeting(request));
  } catch (error) {
    return errorResponse(error);
  }
}
