import { NextResponse } from 'next/server';
import { finishInstagramOAuth } from '@/lib/server/instagram-oauth';
import { instagramLoginConfig } from '@/lib/server/instagram-config';
import { errorResponse } from '@/lib/server/http';
import { verifyOAuthBrowserState, clearOAuthBrowserState } from '@/lib/server/oauth-browser-state';
import { ApiError } from '@/lib/server/http';
export const runtime = 'nodejs';
export const maxDuration = 120;
export async function GET(request: Request) {
  let mobileReturn = false;
  try {
    verifyOAuthBrowserState(request, 'instagram');
    const result = await finishInstagramOAuth(new URL(request.url), { onMobileReturn: () => { mobileReturn = true; } });
    const destination = result.mobileReturn ? new URL('veloxa://oauth-callback?instagram=authorized') : new URL('/?instagram=authorized', result.origin);
    return clearOAuthBrowserState(NextResponse.redirect(destination, { status: 303, headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } }), 'instagram');
  } catch (error) {
    console.warn('veloxa_instagram_callback_failed', { code: error instanceof ApiError ? error.code : 'invalid_callback' });
    try {
      const destination = mobileReturn ? new URL('veloxa://oauth-callback?instagram=failed') : new URL('/?instagram=failed', instagramLoginConfig().origin);
      return clearOAuthBrowserState(NextResponse.redirect(destination, { status: 303, headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } }), 'instagram');
    }
    catch { return clearOAuthBrowserState(errorResponse(error), 'instagram'); }
  }
}
