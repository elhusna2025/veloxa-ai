import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { ApiError } from './http';

function keyBytes() {
  const raw = (process.env.META_TOKEN_ENCRYPTION_KEY || '').trim();
  if (raw.length !== 44) throw new ApiError(503, 'Penyimpanan aman koneksi Meta belum dikonfigurasi.', 'meta_not_configured');
  const key = Buffer.from(raw, 'base64');
  if (key.length !== 32 || key.toString('base64') !== raw) {
    throw new ApiError(503, 'Penyimpanan aman koneksi Meta belum dikonfigurasi.', 'meta_not_configured');
  }
  return key;
}

export function encryptMetaToken(token: string, workspaceId: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', keyBytes(), iv);
  cipher.setAAD(Buffer.from(workspaceId));
  const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map(part => part.toString('base64url')).join('.');
}

export function decryptMetaToken(value: string, workspaceId: string) {
  const key = keyBytes();
  try {
    if (typeof value !== 'string' || value.length > 16_384) throw new Error();
    const parts = value.split('.');
    if (parts.length !== 3) throw new Error();
    const [iv, tag, data] = parts.map(part => {
      const bytes = Buffer.from(part, 'base64url');
      if (!bytes.length || bytes.toString('base64url') !== part) throw new Error();
      return bytes;
    });
    if (iv.length !== 12 || tag.length !== 16) throw new Error();
    const decipher = createDecipheriv('aes-256-gcm', key, iv, { authTagLength: 16 });
    decipher.setAAD(Buffer.from(workspaceId));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
  } catch {
    throw new ApiError(409, 'Koneksi Meta perlu dihubungkan ulang.', 'reconnect_required');
  }
}
