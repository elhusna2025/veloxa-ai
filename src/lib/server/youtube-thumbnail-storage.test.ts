import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { saveYouTubeThumbnail } from './youtube-thumbnail-storage';

const jpeg = Buffer.from('generated image');
const md5 = createHash('md5').update(jpeg).digest('base64');
function storage(errors: (number | string)[], hash = md5) {
  let writes = 0;
  const file = {
    save: async (data: Buffer, opts: { preconditionOpts: { ifGenerationMatch: number } }) => {
      assert.equal(data, jpeg);
      assert.equal(opts.preconditionOpts.ifGenerationMatch, 0);
      const code = errors[writes++];
      if (code) throw Object.assign(new Error(String(code)), { code });
    },
    getMetadata: async () => [{ md5Hash: hash, size: String(jpeg.length) }],
  } as unknown as Parameters<typeof saveYouTubeThumbnail>[0];
  return { file, writes: () => writes };
}
test('recovers a disconnected thumbnail save both before and after object creation', async () => {
  for (const errors of [['ECONNRESET'], ['ECONNRESET', 412]]) {
    const s = storage(errors);
    await saveYouTubeThumbnail(s.file, jpeg);
    assert.equal(s.writes(), 2);
  }
});
test('rejects mismatched objects, repeated network failures and permission errors', async () => {
  for (const errors of [[412], ['ECONNRESET', 'ECONNRESET'], [403]]) {
    const s = storage(errors, 'different');
    await assert.rejects(saveYouTubeThumbnail(s.file, jpeg));
    assert.equal(s.writes(), errors.length);
  }
});
