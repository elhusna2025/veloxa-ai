import sharp from 'sharp';
import { CONTENT_TYPOGRAPHY } from '../content-typography';
import {
  fitVideoText, glyphLayer, luminance, minimumContrast, placeOriginalAsset,
  type Ink, type OriginalVisualAsset, type Rect, type VisualCompositionParams,
} from './content-compositor';
import { ApiError } from './http';

const width = 1080;
const height = 1350;
const margin = 72;
const copyClearance = 28;
const sampleScale = 4;
const columns = width / sampleScale;
const rows = Math.ceil(height / sampleScale);
type Align = 'left' | 'right' | 'center';
type Text = NonNullable<Awaited<ReturnType<typeof fitVideoText>>>;

const layouts = [
  { name: 'cover', align: 'left', position: 'upper', brand: 'bottom right', headlineMax: 104,
    scene: 'Lead with a strong subject in the lower-right. Leave the upper-left naturally quiet for an oversized cover headline.' },
  { name: 'detail', align: 'right', position: 'middle', brand: 'top left', headlineMax: 90,
    scene: 'Move the main action, close-up or object to the far left. Leave a naturally quiet, uninterrupted wall or surface on the right.' },
  { name: 'closeup', align: 'center', position: 'split', brand: 'top center', headlineMax: 96,
    scene: 'Frame the key object or action tightly in the central horizontal band, between 35% and 70% of image height. Keep natural quiet surfaces above and below. Any hands must stay in the middle band.' },
  { name: 'context', align: 'left', position: 'lower', brand: 'bottom left', headlineMax: 94,
    scene: 'Use a wider scene and place the subject and action toward the upper-right. Keep the lower-left as a naturally quiet continuous foreground for the headline and support.' },
  { name: 'closing', align: 'center', position: 'lower', brand: 'bottom center', headlineMax: 88,
    scene: 'Place the subject high in the frame with a generous continuous foreground in the lower half. The foreground must fit a centered headline, supporting text, and the closing line.' },
] as const;

type Copy = Pick<VisualCompositionParams, 'businessName' | 'title' | 'hook' | 'cta' | 'brandPalette'> & { website?: string };
type Block = { text: Text; left: number; top: number; tone: 'display' | 'support' };
type Candidate = { copy: Block[]; accent: Rect; rank: number };
export type CarouselPhotoLayout = {
  style: typeof layouts[number]['name'];
  direction: string;
  copyBounds: Rect[];
  copyClearance: number;
  accent?: Rect;
  adjacentDirection?: string;
  brand?: Rect;
  logo?: Rect;
  screen?: Rect;
};
export const carouselLayoutRetryError = () => new ApiError(422,
  'Teks dan objek pada salah satu slide belum mendapat ruang yang jelas. Coba lagi dengan arahan foto yang lebih sederhana.',
  'carousel_photo_layout_unreadable');

function union(boxes: Rect[]) {
  const left = Math.min(...boxes.map(box => box.left));
  const top = Math.min(...boxes.map(box => box.top));
  const right = Math.max(...boxes.map(box => box.left + box.width));
  const bottom = Math.max(...boxes.map(box => box.top + box.height));
  return { left, top, width: right - left, height: bottom - top };
}

function xPosition(align: Align, w: number, inset = margin) {
  if (align === 'center') return Math.round((width - w) / 2);
  return align === 'left' ? inset : width - inset - w;
}

function boxOf(block: Block): Rect {
  return { left: block.left, top: block.top, width: block.text.width, height: block.text.height };
}

/** Prefer one readable line, then two lines without a lone word at the end. */
async function fitCarouselHeadline(title: string, lineWidth: number, align: Align, max: number) {
  const { min } = CONTENT_TYPOGRAPHY.feedTitle;
  const words = title.trim().split(/\s+/u);
  const fitLine = (text: string, size: number) =>
    fitVideoText(text, lineWidth, Math.ceil(size * 1.12), size, size, '#ffffff', true).catch(error => {
      if (!(error instanceof ApiError) || error.code !== 'visual_composition_invalid') throw error;
      return null;
    });
  for (let size = max; size >= min; size -= 4) {
    const single = await fitLine(words.join(' '), size);
    if (single) return single;
  }
  if (words.length >= 3) {
    const firstSplit = words.length === 3 ? 1 : 2;
    for (let size = max; size >= min; size -= 4) {
      const splits = await Promise.all(Array.from({ length: words.length - firstSplit - 1 }, async (_, index) => {
        const at = index + firstSplit;
        const lines = [words.slice(0, at).join(' '), words.slice(at).join(' ')];
        const [left, right] = await Promise.all(lines.map(line => fitLine(line, size)));
        return left && right ? { lines, imbalance: Math.abs(left.width - right.width) } : null;
      }));
      const best = splits.flatMap(split => split ? [split] : []).sort((a, b) => a.imbalance - b.imbalance)[0];
      if (best) return fitVideoText(best.lines.join('\n'), lineWidth, 285, size, size, '#ffffff', true, align);
    }
  }
  return fitVideoText(title, lineWidth, 285, max, min, '#ffffff', true, align);
}

function padded(box: Rect, padding = copyClearance): Rect {
  const left = Math.max(0, box.left - padding);
  const top = Math.max(0, box.top - padding);
  return { left, top, width: Math.min(width, box.left + box.width + padding) - left,
    height: Math.min(height, box.top + box.height + padding) - top };
}

export async function prepareCarouselLayout(copy: Copy, index: number, assets: OriginalVisualAsset[]) {
  const style = layouts[index];
  if (!style) throw new RangeError('Slide carousel di luar urutan.');
  const logo = assets.find(asset => asset.role === 'logo');
  const screen = assets.find(asset => asset.role === 'screenshot');
  // The devices occupy the visual half of the composition. Padding includes the frame.
  const screenBox = screen && ({
    cover: { left: 554, top: 810, width: 420, height: 230 },
    detail: { left: 88, top: 575, width: 310, height: 270 },
    closeup: { left: 318, top: 530, width: 444, height: 265 },
    context: { left: 548, top: 328, width: 430, height: 230 },
    closing: { left: 314, top: 258, width: 452, height: 245 },
  })[style.name];
  const type = CONTENT_TYPOGRAPHY;
  const maxWidth = style.align === 'right' ? 580 : style.align === 'left' ? 810 : 928;
  const fit = (text: string, maxWidth: number, maxHeight: number, size: { max: number; min: number }, bold = false) =>
    fitVideoText(text, maxWidth, maxHeight, size.max, size.min, '#ffffff', bold, style.align);
  const brand = logo ? null : await fit(copy.businessName, 580, 82, type.brand, true);
  const brandW = brand?.width ?? 180;
  const brandH = brand?.height ?? 78;
  const anchors = [style.brand, 'top left', 'top center', 'top right', 'bottom left', 'bottom center', 'bottom right'];
  const brandBoxes = [...new Set(anchors)].map(anchor => {
    const [side, align] = anchor.split(' ') as ['top' | 'bottom', Align];
    return { left: xPosition(align, brandW), top: side === 'top' ? margin : height - margin - brandH, width: brandW, height: brandH };
  });

  const candidates: Candidate[] = [];
  const fitted: Text[] = brand ? [brand] : [];
  const resultTitle = style.name === 'context' ? /^(Rp\s?\d[\d.,]*)\s+(.+)$/iu.exec(copy.title.trim()) : null;
  for (const [widthRank, factor] of [1, .87, .75].entries()) {
    const lineWidth = Math.round(maxWidth * factor);
    const fitCopy = () => Promise.all([
      resultTitle
        ? fit(resultTitle[1], lineWidth, 176, { max: 164, min: 96 }, true)
        : fitCarouselHeadline(copy.title, lineWidth, style.align, style.headlineMax),
      fit(resultTitle?.[2] ?? '', lineWidth, 104, { max: 62, min: 46 }, true),
      fit(copy.hook, lineWidth, 218, { ...type.body, max: 48 }),
      fit(copy.cta, lineWidth, 100, type.cta, true),
      fit(copy.cta ? copy.website || '' : '', lineWidth, 64, type.website),
    ]);
    const parts = widthRank === 0 ? await fitCopy() : await fitCopy().catch(error => {
      if (!(error instanceof ApiError) || error.code !== 'visual_composition_invalid') throw error;
      return null;
    });
    if (!parts) continue;
    const [headline, qualifier, body, cta, site] = parts;
    if (!headline || !body) throw carouselLayoutRetryError();
    fitted.push(headline, body);
    if (qualifier) fitted.push(qualifier);
    if (cta) fitted.push(cta);
    if (site) fitted.push(site);

    const gap = 34;
    const headlineHeight = headline.height + (qualifier ? 8 + qualifier.height : 0);
    const blockHeight = headlineHeight + gap + body.height + (cta ? 26 + cta.height + (site ? 10 + site.height : 0) : 0);
    for (const [shiftRank, shift] of [0, -44, 44, -92, 92, -154, 154, -210, 210].entries()) {
      const placement = (text: Text, top: number, tone: Block['tone'] = 'support'): Block =>
        ({ text, top, tone, left: xPosition(style.align, text.width) });
      let headlineTop: number;
      let bodyTop: number;
      if (style.position === 'split') {
        headlineTop = Math.max(margin, margin + brandH + 32 + Math.round(shift / 2));
        bodyTop = Math.min(height - margin - body.height, height - margin - body.height - 54 + Math.round(shift / 2));
      } else {
        const top = style.position === 'upper' ? 165 : style.position === 'middle' ? 700 - blockHeight / 2 : 1150 - blockHeight;
        headlineTop = Math.round(Math.max(margin, Math.min(top + shift, height - margin - blockHeight)));
        bodyTop = headlineTop + headlineHeight + gap;
      }
      const blocks = [placement(headline, headlineTop, 'display')];
      if (qualifier) blocks.push(placement(qualifier, headlineTop + headline.height + 8));
      blocks.push(placement(body, bodyTop));
      if (cta) blocks.push(placement(cta, bodyTop + body.height + 26, 'display'));
      if (site && cta) blocks.push(placement(site, bodyTop + body.height + 26 + cta.height + 10));
      if (blocks.some(block => block.top < margin || block.top + block.text.height > height - margin)) continue;
      const ruleWidth = style.name === 'cover' || resultTitle ? 128 : 76;
      const accent = { left: xPosition(style.align, ruleWidth), top: headlineTop + headlineHeight + 11, width: ruleWidth, height: 7 };
      if (blocks.some(block => intersects(boxOf(block), accent))) continue;
      candidates.push({ copy: blocks, accent, rank: widthRank * .22 + shiftRank * .12 });
    }
  }
  if (!candidates.length) throw carouselLayoutRetryError();

  const { copy: primary, accent } = candidates[0];
  const sizes = primary.map(boxOf);
  const textBounds = style.position === 'split' ? [union([sizes[0], accent]), sizes[1]] : [union([...sizes, accent])];
  const plan: CarouselPhotoLayout = {
    style: style.name, direction: style.scene, copyBounds: textBounds, copyClearance, logo: logo ? brandBoxes[0] : undefined, screen: screenBox,
  };
  const masks = new Map(await Promise.all(fitted.map(async block => [
    block, await sharp(block.data).extractChannel('alpha').raw().toBuffer(),
  ] as const)));
  return { candidates, plan, logo, screen, masks, brand, brandBoxes, palette: copy.brandPalette ?? [] };
}

function samples(pixels: Buffer, box: Rect, tail = .02) {
  // Lightly filter at phone scale. A 2% tolerance avoids single-pixel JPEG artifacts.
  const histogram = new Uint32Array(101);
  let texture = 0;
  let count = 0;
  const x1 = Math.max(0, Math.floor((box.left - 4) / sampleScale));
  const x2 = Math.min(columns, Math.ceil((box.left + box.width + 4) / sampleScale));
  const y1 = Math.max(0, Math.floor((box.top - 4) / sampleScale));
  const y2 = Math.min(rows, Math.ceil((box.top + box.height + 4) / sampleScale));
  for (let y = y1; y < y2; y++) for (let x = x1; x < x2; x++) {
    const offset = 3 * (y * columns + x);
    const value = luminance(pixels[offset], pixels[offset + 1], pixels[offset + 2]);
    histogram[Math.round(100 * value)]++;
    count++;
    if (x > x1) texture += Math.abs(value - luminance(pixels[offset - 3], pixels[offset - 2], pixels[offset - 1]));
    if (y > y1) {
      const above = offset - 3 * columns;
      texture += Math.abs(value - luminance(pixels[above], pixels[above + 1], pixels[above + 2]));
    }
  }
  const percentile = (p: number) => {
    let sum = 0;
    for (let i = 0; i < histogram.length; i++) {
      sum += histogram[i];
      if (sum >= count * p) return i / 100;
    }
    return 1;
  };
  return { darkest: percentile(tail), brightest: percentile(1 - tail), texture: texture / Math.max(1, count * 2) };
}

function intersects(a: Rect, b: Rect) {
  return a.left < b.left + b.width && b.left < a.left + a.width
    && a.top < b.top + b.height && b.top < a.top + a.height;
}

export async function composeCarouselPhoto(
  source: Buffer,
  prepared: Awaited<ReturnType<typeof prepareCarouselLayout>>,
  moreClearance = false,
) {
  const { candidates, logo, screen, masks, palette, plan } = prepared;
  const clearance = moreClearance ? 64 : plan.copyClearance;
  const photo = await sharp(source, { limitInputPixels: 30_000_000 }).rotate().resize(width, height, { fit: 'cover' }).jpeg({ quality: 94 }).toBuffer();
  const pixels = await sharp(photo).resize(columns, rows, { fit: 'fill' }).toColourspace('srgb').removeAlpha().raw().toBuffer();
  const branded = palette.find(color => /^#[a-f\d]{6}$/i.test(color));
  const accent: Ink | undefined = branded ? [
    parseInt(branded.slice(1, 3), 16), parseInt(branded.slice(3, 5), 16), parseInt(branded.slice(5, 7), 16),
  ] : undefined;
  const supportInks: Ink[] = [[18, 32, 50], [255, 255, 255], [0, 0, 0]];
  const displayInks = accent ? [accent, ...supportInks] : supportInks;
  const device = plan.screen && { left: plan.screen.left - 24, top: plan.screen.top - 12, width: plan.screen.width + 48, height: plan.screen.height + 42 };
  const { brand, brandBoxes } = prepared;
  const inksAt = (box: Rect, gap = clearance, inks = displayInks) => {
    const region = samples(pixels, box);
    const surround = samples(pixels, padded(box, gap), gap >= 42 ? .03 : .10);
    const ink = inks.find(ink => minimumContrast(ink, region) >= 4.5 && minimumContrast(ink, surround) >= 3);
    return { ink, region, surround };
  };
  // The brand must be assessed independently. For example, the corner across
  // from a clean headline might contain products, even on a good photograph.
  const brands = brandBoxes.flatMap((box, index) => {
    if (device && intersects(box, device)) return [];
    const { ink, region, surround } = inksAt(box, Math.max(42, clearance));
    if (!ink || region.texture > .08 || surround.texture > .09) return [];
    const score = Math.min(8, minimumContrast(ink, region)) * .08 - index * .14;
    return [{ box, ink, score }];
  });
  let best: { layers: ReturnType<typeof glyphLayer>[]; identity: Rect; accent: Rect; score: number; copyBounds: Rect[] } | undefined;
  for (const candidate of candidates) {
    const boxes = candidate.copy.map(boxOf);
    const reserved = [...boxes, candidate.accent];
    if (reserved.some(box => device && intersects(padded(box, clearance), device))) continue;
    const identity = brands.find(({ box }) => reserved.every(other => !intersects(box, padded(other, 12))));
    if (!identity) continue;
    const mark = inksAt(candidate.accent);
    if (!mark.ink || mark.region.texture > .08 || mark.surround.texture > .09) continue;
    const layers: ReturnType<typeof glyphLayer>[] = [];
    let score = identity.score - candidate.rank;
    for (const block of candidate.copy) {
      const { ink, region, surround } = inksAt(boxOf(block), clearance, block.tone === 'display' ? displayInks : supportInks);
      if (!ink || region.texture > .08 || surround.texture > .09) break;
      score += Math.min(9, minimumContrast(ink, region)) / candidate.copy.length - (region.texture + surround.texture) * 4;
      layers.push(glyphLayer(masks.get(block.text)!, block.text.width, block.text.height, block.left, block.top, ink));
    }
    if (layers.length !== candidate.copy.length || best && score <= best.score) continue;
    const { left, top, width, height } = candidate.accent;
    layers.push(glyphLayer(Buffer.alloc(width * height, 255), width, height, left, top, mark.ink));
    if (brand) {
      layers.push(glyphLayer(masks.get(brand)!, brand.width, brand.height, identity.box.left, identity.box.top, identity.ink));
    }
    best = { layers, identity: identity.box, accent: candidate.accent, score, copyBounds: [...boxes, ...(brand ? [identity.box] : [])] };
  }
  if (!best) throw carouselLayoutRetryError();
  const assetLayers = [
    ...(logo ? await placeOriginalAsset(logo, best.identity, false) : []),
    ...(screen && plan.screen ? await placeOriginalAsset(screen, plan.screen, true) : []),
  ];
  return {
    image: await sharp(photo).composite([...best.layers, ...assetLayers]).jpeg({ quality: 94 }).toBuffer(),
    photo, copyBounds: best.copyBounds, accentBounds: best.accent, logoBounds: logo ? best.identity : undefined, brandBounds: best.identity,
  };
}
