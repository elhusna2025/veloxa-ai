import { errorResponse } from '@/lib/server/http';
import { launchMobileOAuth } from '@/lib/server/mobile-oauth';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  try {
    return await launchMobileOAuth(request);
  } catch (error) {
    return errorResponse(error);
  }
}
