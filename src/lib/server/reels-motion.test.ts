import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { DEFAULT_CONTENT_MODELS } from '../admin-settings';
import { buildHeroMotionPrompt, generateReelsHeroMotion } from './reels-motion';
import { ApiError } from './http';

const fakeMp4 = Buffer.concat([Buffer.from('00000018', 'hex'), Buffer.from('ftypmp42'), Buffer.alloc(512, 1)]);

test('Hero Motion prompt preserves subject identity, quiet copy region, and bans added text', () => {
  const prompt = buildHeroMotionPrompt({
    photo: Buffer.from('x'),
    visualDirection: 'Barista menuang espresso ke gelas es kopi susu di meja kayu hangat.',
    brandName: 'Rona Coffee',
    copyBounds: { headline: { left: 70, top: 230, width: 700, height: 180 } },
  });
  assert.match(prompt, /Barista menuang espresso/);
  assert.match(prompt, /x 6–72%, y 11–22%/);
  assert.match(prompt, /Do not render any added text/i);
});

test('Vertex AI Veo image-to-video submits normalized 720x1280 JPEG, polls LRO, and returns validated MP4', async () => {
  const inputPhoto = await sharp({ create: { width: 1200, height: 1200, channels: 3, background: '#944a62' } }).png().toBuffer();
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
  let pollCount = 0;
  const result = await generateReelsHeroMotion(
    {
      photo: inputPhoto,
      visualDirection: 'Uap hangat naik perlahan dari cangkir kopi di pagi hari.',
      copyBounds: { headline: { left: 70, top: 230, width: 650, height: 150 } },
    },
    {
      projectId: 'veloxa-ai-saas',
      location: 'us-central1',
      pollIntervalMs: 5,
      requestJson: async (url, body) => {
        calls.push({ url, body });
        if (url.endsWith(':predictLongRunning')) {
          return {
            name: 'projects/veloxa-ai-saas/locations/us-central1/publishers/google/models/veo-3.1-fast-generate-001/operations/op-123',
          };
        }
        pollCount += 1;
        if (pollCount === 1) return { done: false };
        return {
          done: true,
          response: {
            raiMediaFilteredCount: 0,
            videos: [{ bytesBase64Encoded: fakeMp4.toString('base64'), mimeType: 'video/mp4' }],
          },
        };
      },
    },
  );

  assert.equal(result.model, DEFAULT_CONTENT_MODELS.videoModel);
  assert.deepEqual(result.mp4, fakeMp4);
  assert.equal(calls.length, 3);
  assert.match(calls[0].url, /veo-3\.1-fast-generate-001:predictLongRunning$/);
  const instance = (calls[0].body.instances as Array<Record<string, any>>)[0];
  assert.equal(instance.image.mimeType, 'image/jpeg');
  const uploadedMeta = await sharp(Buffer.from(instance.image.bytesBase64Encoded, 'base64')).metadata();
  assert.equal(uploadedMeta.width, 720);
  assert.equal(uploadedMeta.height, 1280);
  assert.deepEqual(calls[0].body.parameters, {
    aspectRatio: '9:16',
    durationSeconds: 6,
    sampleCount: 1,
    generateAudio: false,
    resolution: '720p',
  });
  assert.match(calls[1].url, /:fetchPredictOperation$/);
  assert.equal(
    calls[1].body.operationName,
    'projects/veloxa-ai-saas/locations/us-central1/publishers/google/models/veo-3.1-fast-generate-001/operations/op-123',
  );
});

test('Vertex AI Veo failures map to safe non-quota-consuming ApiErrors and validate malformed MP4s', async () => {
  const photo = await sharp({ create: { width: 720, height: 1280, channels: 3, background: '#112233' } }).jpeg().toBuffer();

  await assert.rejects(
    generateReelsHeroMotion({ photo: Buffer.alloc(0), visualDirection: 'Tes' }),
    (err: unknown) => err instanceof ApiError && err.code === 'invalid_reels_motion_input',
  );

  await assert.rejects(
    generateReelsHeroMotion(
      { photo, visualDirection: 'Kamera bergeser halus' },
      {
        requestJson: async () => {
          const err = new Error('Permission denied: PERMISSION_DENIED on aiplatform.googleapis.com');
          (err as Error & { status: number }).status = 403;
          throw err;
        },
      },
    ),
    (err: unknown) => err instanceof ApiError && err.code === 'reels_motion_provider_unconfigured',
  );

  await assert.rejects(
    generateReelsHeroMotion(
      { photo, visualDirection: 'Kamera bergeser halus' },
      {
        pollIntervalMs: 5,
        requestJson: async url => url.endsWith(':predictLongRunning')
          ? { name: 'projects/p/locations/us-central1/operations/op-rai' }
          : { done: true, response: { raiMediaFilteredCount: 1, videos: [] } },
      },
    ),
    (err: unknown) => err instanceof ApiError && err.code === 'reels_motion_filtered' && err.status === 422,
  );

  const originalWarn = console.warn;
  console.warn = () => {};
  try {
    await assert.rejects(
      generateReelsHeroMotion(
        { photo, visualDirection: 'Kamera bergeser halus' },
        {
          pollIntervalMs: 5,
          requestJson: async url => url.endsWith(':predictLongRunning')
            ? { name: 'projects/p/locations/us-central1/operations/op-bad' }
            : { done: true, response: { videos: [{ bytesBase64Encoded: Buffer.from('not-an-mp4-box').toString('base64') }] } },
        },
      ),
      (err: unknown) => err instanceof ApiError && err.code === 'reels_motion_unavailable',
    );
  } finally {
    console.warn = originalWarn;
  }
});
