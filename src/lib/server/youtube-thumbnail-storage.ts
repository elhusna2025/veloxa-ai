import { createHash } from 'node:crypto';
import type { File } from '@google-cloud/storage';

export async function saveYouTubeThumbnail(file: Pick<File, 'save' | 'getMetadata'>, jpeg: Buffer) {
  // Each attempt owns a unique object name. Reuse its bytes if the write's acknowledgement is lost.
  for (let attempt = 0; ; attempt++) {
    try {
      await file.save(jpeg, { resumable: false, timeout: 30_000, preconditionOpts: { ifGenerationMatch: 0 },
        metadata: { contentType: 'image/jpeg', cacheControl: 'private, no-store' } });
      return;
    } catch (error) {
      const code = String((error as { code?: unknown } | null)?.code ?? '');
      if (code === '412') {
        const [saved] = await file.getMetadata();
        if (saved.md5Hash === createHash('md5').update(jpeg).digest('base64') && Number(saved.size) === jpeg.length) return;
      }
      if (attempt >= 1 || !['ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'EAI_AGAIN', '408', '429', '500', '502', '503', '504'].includes(code)) throw error;
    }
  }
}
