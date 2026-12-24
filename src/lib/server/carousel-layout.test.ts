import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { composeCarouselPhoto, prepareCarouselLayout } from './carousel-layout';

const copy = {
  businessName: 'Berez ERP',
  title: 'Catat Barang Masuk',
  hook: 'Simpan catatan stok agar mudah diperiksa.',
  cta: '',
};

test('a batch has distinct copy and brand positions with safe phone-sized type', async () => {
  const results = await Promise.all(Array.from({ length: 5 }, (_, index) => prepareCarouselLayout(
    { ...copy, ...(index === 4 ? { cta: 'Pelajari selengkapnya', website: 'berez.dafinicode.com' } : {}) },
    index, [],
  )));
  assert.deepEqual(results.map(item => item.plan.style), ['cover', 'detail', 'closeup', 'context', 'closing']);
  assert.equal(new Set(results.map(item => JSON.stringify(item.brandBoxes[0]))).size, 5);
  for (const layout of results) {
    for (const choice of layout.candidates) {
      assert.ok(choice.copy[0].text.fontSize >= 64);
      assert.ok(choice.copy[1].text.fontSize >= 42);
      assert.ok(choice.copy.every(({ left, top, text }) => left >= 72 && top >= 72
        && left + text.width <= 1008 && top + text.height <= 1278));
    }
  }
});

test('moves text off a mixed-contrast area while preserving the focal pixels and crop', async () => {
  const layout = await prepareCarouselLayout({ ...copy, title: 'Stok', hook: 'Periksa stok.' }, 0, []);
  const first = layout.candidates[0].copy[0];
  const stripes = Buffer.from('<svg width="1080" height="1350"><defs><pattern id="p" width="16" height="20" patternUnits="userSpaceOnUse"><path d="M0 0h8v20H0z" fill="white"/></pattern></defs><rect width="1080" height="1350" fill="#101010"/><rect x="60" y="153" width="315" height="31" fill="url(#p)"/><circle cx="805" cy="817" r="140" fill="#b24327"/></svg>');
  const result = await composeCarouselPhoto(stripes, layout);
  const { data, info } = await sharp(result.image).raw().toBuffer({ resolveWithObject: true });
  const rawOriginal = await sharp(result.photo).raw().toBuffer();
  assert.deepEqual([info.width, info.height], [1080, 1350]);
  const offset = (x: number, y: number) => (y * info.width + x) * 3;
  const focalPoint = offset(805, 817);
  assert.ok(data.subarray(focalPoint, focalPoint + 3).every((v, i) => Math.abs(v - rawOriginal[focalPoint + i]) < 5));
  const atOriginalText = offset(first.left + Math.floor(first.text.width / 2), 166);
  assert.ok(data.subarray(atOriginalText, atOriginalText + 3).every((v, i) => Math.abs(v - rawOriginal[atOriginalText + i]) < 16));
  const thumb = await sharp(result.image).resize(390).toBuffer({ resolveWithObject: true });
  assert.deepEqual([thumb.info.width, thumb.info.height], [390, 488]);
});

test('rejects a photo with no safe contrasting region', async () => {
  const layout = await prepareCarouselLayout(copy, 1, []);
  const photo = Buffer.from('<svg width="1080" height="1350"><defs><pattern id="p" width="20" height="16" patternUnits="userSpaceOnUse"><rect width="10" height="16" fill="#000"/></pattern></defs><rect width="1080" height="1350" fill="#fff"/><rect width="1080" height="1350" fill="url(#p)"/></svg>');
  await assert.rejects(composeCarouselPhoto(photo, layout), { code: 'carousel_photo_layout_unreadable' });
});

test('moves a brand label out of an occupied corner without sacrificing a usable cover photo', async () => {
  const layout = await prepareCarouselLayout(copy, 0, []);
  const source = Buffer.from('<svg width="1080" height="1350"><defs><pattern id="p" width="24" height="16" patternUnits="userSpaceOnUse"><rect width="12" height="16" fill="#fff"/></pattern></defs><rect width="1080" height="1350" fill="#191919"/><rect x="590" y="1050" width="490" height="300" fill="url(#p)"/></svg>');
  const { image, photo } = await composeCarouselPhoto(source, layout);
  const preferred = layout.brandBoxes[0];
  const tolerance = async (bytes: Buffer) => sharp(bytes).extract(preferred).raw().toBuffer();
  const [after, before] = await Promise.all([tolerance(image), tolerance(photo)]);
  assert.ok(after.every((byte, index) => Math.abs(byte - before[index]) < 20));
  assert.notDeepEqual(image, photo);
});

test('sets a short question in one line and assesses space around the final lettering', async () => {
  const cover = await prepareCarouselLayout({ ...copy, title: 'Stok Sering Selisih?' }, 0, []);
  const headline = cover.candidates[0].copy[0].text;
  assert.ok(headline.height <= Math.ceil(headline.fontSize * 1.12));
  assert.equal(cover.plan.copyClearance, 28);
  const bareWall = await sharp({ create: { width: 1080, height: 1350, channels: 3, background: '#ffffff' } }).png().toBuffer();
  const result = await composeCarouselPhoto(bareWall, cover);
  assert.ok(result.copyBounds.every(box => box.left >= 72 && box.top >= 72));
  assert.deepEqual(result.copyBounds.map(({ width, height }) => [width, height]).slice(0, 2),
    cover.candidates[0].copy.map(block => [block.text.width, block.text.height]));
});

test('uses the rupiah result as the display headline above its unit and explanation', async () => {
  const layout = await prepareCarouselLayout({
    ...copy, title: 'Rp6.000 per potong', hook: 'Rp300.000 ÷ 50 potong siap jual.',
    brandPalette: ['#0061AD', '#FFFFFF'],
  }, 3, []);
  const { copy: blocks, accent } = layout.candidates[0];
  const [amount, unit, explanation] = blocks;
  assert.ok(amount.text.fontSize >= unit.text.fontSize * 1.8);
  assert.equal(amount.tone, 'display');
  assert.equal(explanation.tone, 'support');
  assert.ok(accent.top >= unit.top + unit.text.height);
  assert.ok(accent.top + accent.height <= explanation.top);
  const surface = await sharp({ create: { width: 1080, height: 1350, channels: 3, background: '#ffffff' } }).png().toBuffer();
  const frame = await composeCarouselPhoto(surface, layout);
  assert.equal(frame.accentBounds.height, 7);
  assert.equal(frame.copyBounds.length, 4);
});
