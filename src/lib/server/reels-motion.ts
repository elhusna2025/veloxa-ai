import { GoogleAuth } from 'google-auth-library';
import sharp from 'sharp';
import { DEFAULT_CONTENT_MODELS } from '../admin-settings';
import { ApiError } from './http';

const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] });

const WIDTH = 720;
const HEIGHT = 1280;
const DEFAULT_LOCATION = 'us-central1';
const DEFAULT_PROJECT_ID = 'veloxa-ai-saas';
const DEFAULT_TIMEOUT_MS = 110_000;
const DEFAULT_POLL_INTERVAL_MS = 3_000;
const MAX_INPUT_PIXELS = 30_000_000;
const MIN_VIDEO_BYTES = 256;
const MAX_VIDEO_BYTES = 30 * 1024 * 1024;
const VALID_OPERATION_NAME = /^projects\/[^/]+\/locations\/[^/]+\/(?:publishers\/google\/models\/[^/]+\/)?operations\/[A-Za-z0-9._-]+$/;

type CopyRegion = { left: number; top: number; width: number; height: number };

export interface GenerateReelsHeroMotionParams {
  photo: Buffer;
  visualDirection: string;
  brandName?: string;
  copyBounds?: Record<string, CopyRegion>;
}

export interface ReelsHeroMotionDependencies {
  model?: string;
  projectId?: string;
  location?: string;
  timeoutMs?: number;
  pollIntervalMs?: number;
  requestJson?: (url: string, body: Record<string, unknown>, signal: AbortSignal) => Promise<Record<string, unknown>>;
}

export interface GeneratedReelsHeroMotion {
  mp4: Buffer;
  model: string;
}

const INVALID_MOTION_INPUT = new ApiError(400, 'Foto pembuka untuk Hero Motion AI tidak valid.', 'invalid_reels_motion_input');
const UNAVAILABLE_MOTION_ERROR = new ApiError(503, 'Gerak video AI belum dapat dibuat saat ini. Kuota Hero Motion Anda tidak berkurang; silakan coba lagi atau pilih Standar Sinematik.', 'reels_motion_unavailable');
const PROVIDER_UNCONFIGURED_ERROR = new ApiError(503, 'Layanan gerak video AI (Vertex AI Veo) belum diaktifkan pada proyek cloud. Kuota Hero Motion Anda tidak berkurang; pilih Standar Sinematik.', 'reels_motion_provider_unconfigured');
const FILTERED_MOTION_ERROR = new ApiError(422, 'Adegan pembuka ditolak filter keamanan visual AI. Kuota Hero Motion Anda tidak berkurang; sesuaikan topik atau pilih Standar Sinematik.', 'reels_motion_filtered');

function delay(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason instanceof Error ? signal.reason : new Error('Aborted'));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason instanceof Error ? signal.reason : new Error('Aborted'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function summarizeCopyRegion(copyBounds?: Record<string, CopyRegion>) {
  if (!copyBounds) return undefined;
  const boxes = Object.values(copyBounds).filter(Boolean);
  if (!boxes.length) return undefined;
  const left = Math.max(0, Math.floor(Math.min(...boxes.map(box => box.left)) * 100 / 1080));
  const top = Math.max(0, Math.floor(Math.min(...boxes.map(box => box.top)) * 100 / 1920));
  const right = Math.min(100, Math.ceil(Math.max(...boxes.map(box => box.left + box.width)) * 100 / 1080));
  const bottom = Math.min(100, Math.ceil(Math.max(...boxes.map(box => box.top + box.height)) * 100 / 1920));
  return { left, top, right, bottom };
}

export function buildHeroMotionPrompt(params: GenerateReelsHeroMotionParams): string {
  const region = summarizeCopyRegion(params.copyBounds);
  const direction = params.visualDirection.trim().slice(0, 600);
  return [
    'Animate this exact 9:16 vertical editorial photograph smoothly from the starting frame without cutting scenes.',
    `Scene action and mood: ${direction}.`,
    'Preserve the exact product appearance, packaging details, colors, people, and subject geometry from the reference photograph.',
    'Keep the camera anchored on a steady tripod with minimal micro-parallax and zero upward tilt or wide horizontal pan across locations; animate the people, gestures, and natural environmental motion smoothly in place.',
    ...(region ? [
      `Keep the overlay copy background region calm, evenly lit, and unobstructed across every frame (roughly x ${region.left}–${region.right}%, y ${region.top}–${region.bottom}%), never allowing canopies, tent roofs, trees, heads, or dark background objects to drift into the upper copy zone.`,
    ] : []),
    'Do not render any added text, letters, numbers, captions, watermarks, logos, or sudden camera jumps.',
  ].join(' ');
}

async function defaultRequestJson(url: string, body: Record<string, unknown>, signal: AbortSignal) {
  const client = await auth.getClient();
  const response = await client.request<Record<string, unknown>>({
    method: 'POST',
    url,
    data: body,
    timeout: 30_000,
    signal,
    retry: false,
  });
  return response.data;
}

function isPermissionOrDisabledError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { status?: unknown; code?: unknown; response?: { status?: unknown; data?: unknown }; message?: unknown };
  const httpStatus = candidate.status ?? candidate.response?.status;
  if (httpStatus === 403 || candidate.code === 403) return true;
  const details = `${String(candidate.message ?? '')} ${JSON.stringify(candidate.response?.data ?? '')}`;
  return /PERMISSION_DENIED|SERVICE_DISABLED|API has not been used|Vertex AI/i.test(details);
}

function extractEncodedVideo(response: Record<string, unknown>): string | null {
  const videos = Array.isArray(response.videos) ? response.videos : [];
  for (const item of videos) {
    if (item && typeof item === 'object') {
      const candidate = (item as { bytesBase64Encoded?: unknown }).bytesBase64Encoded;
      if (typeof candidate === 'string' && candidate.length > 0) return candidate;
    }
  }
  const predictions = Array.isArray(response.predictions) ? response.predictions : [];
  for (const item of predictions) {
    if (item && typeof item === 'object') {
      const obj = item as { bytesBase64Encoded?: unknown; video?: { bytesBase64Encoded?: unknown } };
      if (typeof obj.bytesBase64Encoded === 'string' && obj.bytesBase64Encoded.length > 0) return obj.bytesBase64Encoded;
      if (typeof obj.video?.bytesBase64Encoded === 'string' && obj.video.bytesBase64Encoded.length > 0) return obj.video.bytesBase64Encoded;
    }
  }
  return null;
}

export async function generateReelsHeroMotion(
  params: GenerateReelsHeroMotionParams,
  deps: ReelsHeroMotionDependencies = {},
): Promise<GeneratedReelsHeroMotion> {
  if (!params || !Buffer.isBuffer(params.photo) || params.photo.length === 0 || !params.visualDirection.trim()) {
    throw INVALID_MOTION_INPUT;
  }

  let normalizedJpeg: Buffer;
  try {
    normalizedJpeg = await sharp(params.photo, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize(WIDTH, HEIGHT, { fit: 'cover', position: 'centre' })
      .jpeg({ quality: 92 })
      .toBuffer();
  } catch {
    throw INVALID_MOTION_INPUT;
  }

  const model = deps.model?.trim() || DEFAULT_CONTENT_MODELS.videoModel;
  const projectId = deps.projectId?.trim() || process.env.GOOGLE_CLOUD_PROJECT || process.env.FIREBASE_PROJECT_ID || DEFAULT_PROJECT_ID;
  const location = deps.location?.trim() || process.env.VELOXA_VEO_LOCATION || DEFAULT_LOCATION;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const pollIntervalMs = Math.max(5, deps.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS);
  const requestJson = deps.requestJson ?? defaultRequestJson;

  const baseModelPath = `https://${encodeURIComponent(location)}-aiplatform.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/locations/${encodeURIComponent(location)}/publishers/google/models/${encodeURIComponent(model)}`;
  const startUrl = `${baseModelPath}:predictLongRunning`;
  const pollUrl = `${baseModelPath}:fetchPredictOperation`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(UNAVAILABLE_MOTION_ERROR), timeoutMs);

  try {
    const startPayload = {
      instances: [{
        prompt: buildHeroMotionPrompt(params),
        image: {
          bytesBase64Encoded: normalizedJpeg.toString('base64'),
          mimeType: 'image/jpeg',
        },
      }],
      parameters: {
        aspectRatio: '9:16',
        durationSeconds: 6,
        sampleCount: 1,
        generateAudio: false,
        resolution: '720p',
      },
    };

    const started = await requestJson(startUrl, startPayload, controller.signal);
    const operationName = typeof started?.name === 'string' ? started.name : '';
    if (!VALID_OPERATION_NAME.test(operationName)) {
      throw UNAVAILABLE_MOTION_ERROR;
    }

    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await delay(Math.min(pollIntervalMs, Math.max(5, deadline - Date.now())), controller.signal);
      const status = await requestJson(pollUrl, { operationName }, controller.signal);
      if (status?.error) {
        if (isPermissionOrDisabledError({ response: { data: status.error } })) {
          throw PROVIDER_UNCONFIGURED_ERROR;
        }
        throw UNAVAILABLE_MOTION_ERROR;
      }
      if (status?.done !== true) continue;

      const response = status.response && typeof status.response === 'object'
        ? status.response as Record<string, unknown>
        : null;
      if (!response) throw UNAVAILABLE_MOTION_ERROR;
      const base64 = extractEncodedVideo(response);
      if (!base64) {
        if (typeof response.raiMediaFilteredCount === 'number' && response.raiMediaFilteredCount > 0) {
          throw FILTERED_MOTION_ERROR;
        }
        throw UNAVAILABLE_MOTION_ERROR;
      }
      const mp4 = Buffer.from(base64, 'base64');
      if (mp4.length < MIN_VIDEO_BYTES || mp4.length > MAX_VIDEO_BYTES || mp4.subarray(4, 8).toString('ascii') !== 'ftyp') {
        throw UNAVAILABLE_MOTION_ERROR;
      }
      return { mp4, model };
    }
    throw UNAVAILABLE_MOTION_ERROR;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (isPermissionOrDisabledError(error)) throw PROVIDER_UNCONFIGURED_ERROR;
    console.warn(JSON.stringify({
      event: 'reels_hero_motion_failed',
      model,
      location,
      aborted: controller.signal.aborted,
    }));
    throw UNAVAILABLE_MOTION_ERROR;
  } finally {
    clearTimeout(timeout);
  }
}
