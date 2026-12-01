import { createHash, randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { hasWorkspaceAccess, requireWorkspace, workspaceIdSchema } from './auth';
import { adminDb } from './firebase';
import { ApiError, readJson } from './http';
import { beginInstagramOAuth } from './instagram-oauth';
import { beginMetaOAuth } from './meta-oauth';
import { attachOAuthBrowserState } from './oauth-browser-state';
import { type YouTubeEnv } from './youtube-config';
import { startYouTube } from './youtube-oauth';
import { startYouTubeUploadPermission } from './youtube-upload-permission';

const ticketTtlMs = 60_000;
const ticketPattern = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const digest = (value: string) => createHash('sha256').update(value).digest('hex');

const createTicketSchema = z.object({
  workspaceId: workspaceIdSchema,
  flow: z.enum(['meta', 'meta_ads', 'instagram', 'youtube', 'youtube_upload']),
  reconnect: z.boolean().optional(),
  businessId: z.string().regex(/^(primary|b_[a-f0-9-]{36})$/).optional(),
  startRevision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).optional(),
  channelId: z.string().min(1).max(128).optional(),
  connectionRevision: z.string().regex(/^[A-Za-z0-9_-]{43}$/).optional(),
}).strict();

type MobileOAuthDeps = {
  authorize?: typeof requireWorkspace;
  database?: ReturnType<typeof adminDb>;
  now?: () => number;
  env?: YouTubeEnv;
};

function mobileAppOrigin(env: NodeJS.ProcessEnv = process.env): string {
  const candidate = env.VELOXA_BILLING_ORIGIN || env.NEXT_PUBLIC_APP_ORIGIN || 'https://veloxa.dafinicode.com';
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new ApiError(503, 'Origin aplikasi Veloxa belum dikonfigurasi.', 'mobile_oauth_not_configured');
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new ApiError(503, 'Origin aplikasi Veloxa harus berupa HTTPS resmi.', 'mobile_oauth_not_configured');
  }
  return url.origin;
}

export async function createMobileOAuthTicket(request: Request, deps: MobileOAuthDeps = {}) {
  const input = createTicketSchema.parse(await readJson(request, 8192));
  const { user, ref, workspace } = await (deps.authorize ?? requireWorkspace)(request, input.workspaceId, true);
  if (['meta_ads', 'youtube', 'youtube_upload'].includes(input.flow) && workspace.ownerUid !== user.uid) {
    throw new ApiError(403, 'Tindakan ini hanya dapat dilakukan oleh pemilik workspace.', 'forbidden');
  }
  if ((input.flow === 'youtube' || input.flow === 'youtube_upload') && (!input.businessId || input.startRevision === undefined)) {
    throw new ApiError(400, 'Data sesi YouTube tidak lengkap.', 'invalid_request');
  }
  if (input.flow === 'youtube_upload' && (!input.channelId || !input.connectionRevision)) {
    throw new ApiError(400, 'Data kanal unggah YouTube tidak lengkap.', 'invalid_request');
  }

  const origin = mobileAppOrigin();
  const ticket = randomBytes(32).toString('base64url');
  const now = (deps.now ?? Date.now)();
  const expiresAt = now + ticketTtlMs;
  await (deps.database ?? adminDb()).collection('_mobile_oauth_tickets').doc(digest(ticket)).create({
    uid: user.uid,
    workspaceId: ref.id,
    flow: input.flow,
    ...(input.reconnect !== undefined ? { reconnect: input.reconnect } : {}),
    ...(input.businessId ? { businessId: input.businessId } : {}),
    ...(input.startRevision !== undefined ? { startRevision: input.startRevision } : {}),
    ...(input.channelId ? { channelId: input.channelId } : {}),
    ...(input.connectionRevision ? { connectionRevision: input.connectionRevision } : {}),
    expiresAt,
    deleteAt: new Date(expiresAt),
  });

  return { ok: true as const, launchUrl: `${origin}/api/veloxa/mobile/oauth-launch?ticket=${ticket}` };
}

function redirectSystemBrowser(url: string): NextResponse {
  return NextResponse.redirect(url, {
    status: 303,
    headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' },
  });
}

export async function launchMobileOAuth(request: Request, deps: MobileOAuthDeps = {}): Promise<NextResponse> {
  const parsedTicket = ticketPattern.safeParse(new URL(request.url).searchParams.get('ticket'));
  if (!parsedTicket.success) {
    throw new ApiError(400, 'Tiket sesi mobile tidak valid.', 'invalid_mobile_ticket');
  }
  const db = deps.database ?? adminDb();
  const now = (deps.now ?? Date.now)();
  const ticketRef = db.collection('_mobile_oauth_tickets').doc(digest(parsedTicket.data));
  const ticket = await db.runTransaction(async tx => {
    const data = (await tx.get(ticketRef)).data();
    const parsed = createTicketSchema.extend({ uid: z.string().min(1).max(128), expiresAt: z.number().int().nonnegative(), deleteAt: z.unknown().optional() }).safeParse(data);
    if (!parsed.success || parsed.data.expiresAt <= now) {
      throw new ApiError(400, 'Tiket login mobile telah kedaluwarsa atau sudah dipakai.', 'expired_mobile_ticket');
    }
    tx.delete(ticketRef);
    return parsed.data;
  });

  const wsRef = db.collection('workspaces').doc(ticket.workspaceId);
  const wsData = (await wsRef.get()).data();
  if (!wsData || !hasWorkspaceAccess(ticket.uid, wsData, false) || wsData.ownerUid !== ticket.uid) {
    throw new ApiError(403, 'Akses workspace telah berubah.', 'forbidden');
  }

  const ticketAuthorize: typeof requireWorkspace = async () => ({
    user: { uid: ticket.uid } as never,
    workspace: wsData,
    workspaceId: ticket.workspaceId,
    ref: wsRef,
  });

  if (ticket.flow === 'meta' || ticket.flow === 'meta_ads') {
    const { url } = await beginMetaOAuth(
      request,
      ticket.workspaceId,
      { authorize: ticketAuthorize, database: db, rerequest: ticket.reconnect === true, mobileReturn: true },
      ticket.flow === 'meta_ads' ? 'ads' : 'organic',
    );
    return attachOAuthBrowserState(redirectSystemBrowser(url), url, ticket.flow);
  }

  if (ticket.flow === 'instagram') {
    const { url } = await beginInstagramOAuth(request, ticket.workspaceId, {
      authorize: ticketAuthorize,
      database: db,
      mobileReturn: true,
    });
    return attachOAuthBrowserState(redirectSystemBrowser(url), url, 'instagram');
  }

  if (ticket.flow === 'youtube') {
    const synthetic = new Request('https://veloxa.local/api/veloxa/youtube/start', {
      method: 'POST',
      body: JSON.stringify({
        workspaceId: ticket.workspaceId,
        businessId: ticket.businessId,
        startRevision: ticket.startRevision,
      }),
    });
    const res = await startYouTube(synthetic, {
      authorize: ticketAuthorize,
      database: db,
      env: deps.env,
      now: deps.now,
      mobileReturn: true,
    });
    if (!res.ok) return res;
    const { url } = (await res.json()) as { url: string };
    const redirectRes = redirectSystemBrowser(url);
    for (const cookie of res.headers.getSetCookie()) {
      redirectRes.headers.append('set-cookie', cookie);
    }
    return redirectRes;
  }

  const syntheticUpload = new Request('https://veloxa.local/api/veloxa/youtube/upload-permission/start', {
    method: 'POST',
    body: JSON.stringify({
      workspaceId: ticket.workspaceId,
      businessId: ticket.businessId,
      channelId: ticket.channelId,
      connectionRevision: ticket.connectionRevision,
      startRevision: ticket.startRevision,
    }),
  });
  const res = await startYouTubeUploadPermission(syntheticUpload, {
    authorize: ticketAuthorize,
    database: db,
    env: deps.env,
    now: deps.now,
    mobileReturn: true,
  });
  if (!res.ok) return res;
  const { url } = (await res.json()) as { url: string };
  const redirectRes = redirectSystemBrowser(url);
  for (const cookie of res.headers.getSetCookie()) {
    redirectRes.headers.append('set-cookie', cookie);
  }
  return redirectRes;
}
