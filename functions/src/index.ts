import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { initializeApp, getApps } from 'firebase-admin/app';

if (getApps().length === 0) {
  initializeApp();
}

const REGION = 'asia-southeast2';

function requireAuth(request: { auth?: { uid: string; token?: Record<string, unknown> } }) {
  const provider = request.auth?.token?.firebase as { sign_in_provider?: string } | undefined;
  if (!request.auth?.uid || provider?.sign_in_provider === 'anonymous') {
    throw new HttpsError('unauthenticated', 'Silakan login ke Veloxa AI terlebih dahulu.');
  }
  return request.auth;
}

const MIGRATED_ERROR = 'Layanan ini telah dipindahkan ke endpoint API server Veloxa.';

/**
 * 1. Save or update Brand Brain profile (migrated to Next.js API)
 */
export const saveVeloxaBrandProfile = onCall({ region: REGION, memory: '512MiB' }, async (request) => {
  requireAuth(request);
  throw new HttpsError('failed-precondition', MIGRATED_ERROR);
});

/**
 * 2. Upload Reference Style or Real User Asset (migrated to Next.js API)
 */
export const registerVeloxaVaultAsset = onCall({ region: REGION, memory: '512MiB' }, async (request) => {
  requireAuth(request);
  throw new HttpsError('failed-precondition', MIGRATED_ERROR);
});

/**
 * 3. Studio Konten & Autonomous Content Generator (migrated to Next.js API)
 */
export const generateVeloxaStudioDraft = onCall(
  { region: REGION, memory: '512MiB', timeoutSeconds: 60 },
  async (request) => {
    requireAuth(request);
    throw new HttpsError('failed-precondition', MIGRATED_ERROR);
  },
);

/**
 * 4. Update Flexible Autonomous Schedule (migrated to Next.js API)
 */
export const updateVeloxaAutonomyConfig = onCall({ region: REGION, memory: '512MiB' }, async (request) => {
  requireAuth(request);
  throw new HttpsError('failed-precondition', MIGRATED_ERROR);
});

/**
 * 5. AI Agent Marketing — Meta Ads Architect (migrated to Next.js API)
 */
export const designVeloxaMetaAdCampaign = onCall(
  { region: REGION, memory: '512MiB', timeoutSeconds: 60 },
  async (request) => {
    requireAuth(request);
    throw new HttpsError('failed-precondition', MIGRATED_ERROR);
  },
);

/**
 * 6. Scheduled 24/7 Autonomous Content & Meta Ads Media Buyer Worker
 */
export const processVeloxaAutonomousEngine = onSchedule(
  {
    region: REGION,
    schedule: 'every 15 minutes',
    timeZone: 'Asia/Jakarta',
    memory: '1GiB',
    timeoutSeconds: 300,
  },
  async () => {
    // Live ads execution/optimization is intentionally disabled until a verified provider adapter exists.
    // Organic image publishing is handled by the authenticated Veloxa server.
    return;
  },
);
