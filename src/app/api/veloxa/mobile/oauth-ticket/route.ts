import { errorResponse, noStoreJson } from '@/lib/server/http';
import { createMobileOAuthTicket } from '@/lib/server/mobile-oauth';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  try {
    return noStoreJson(await createMobileOAuthTicket(request));
  } catch (error) {
    return errorResponse(error);
  }
}
