import sharp from 'sharp';
import { CONTENT_TYPOGRAPHY } from '../content-typography';
import {
  fitCompositionText, glyphLayer, luminance, minimumContrast, placeOriginalAsset,
  type Ink, type OriginalVisualAsset, type Rect, type VisualCompositionParams,
} from './content-compositor';
import { ApiError } from './http';

const width = 1080;
const height = 1350;
const margin = 72;
const sampleScale = 4;
const columns = width / sampleScale;
const rows = Math.ceil(height / sampleScale);
type Align = 'left' | 'right' | 'center';
type Text = NonNullable<Awaited<ReturnType<typeof fitCompositionText>>>;

const layouts = [
  { name: 'cover', align: 'left', position: 'upper', brand: 'bottom right',
    scene: 'Lead with a strong subject in the lower-right. Leave the upper-left naturally quiet for an oversized cover headline.' },
  { name: 'detail', align: 'right', position: 'middle', brand: 'top left',
    scene: 'Move the main action, close-up or object to the far left. Leave a naturally quiet, uninterrupted wall or surface on the right.' },
  { name: 'closeup', align: 'center', position: 'split', brand: 'top center',
    scene: 'Frame the key object or action tightly in the central horizontal band, between 35% and 70% of image height. Keep natural quiet surfaces above and below. Any hands must stay in the middle band.' },
  { name: 'context', align: 'left', position: 'lower', brand: 'top right',
    scene: 'Use a wider scene and place the subject and action toward the upper-right. Keep the lower-left as a naturally quiet continuous foreground for the headline and support.' },
  { name: 'closing', align: 'center', position: 'lower', brand: 'bottom center',
    scene: 'Place the subject high in the frame with a generous continuous foreground in the lower half. The foreground must fit a centered headline, supporting text, and the closing line.' },
] as const;

type Copy = Pick<VisualCompositionParams, 'businessName' | 'title' | 'hook' | 'cta' | 'brandPalette'> & { website?: string };
type Block = { text: Text; left: number; top: number };
type Candidate = { copy: Block[]; logo?: Rect };
export type CarouselPhotoLayout = {
  style: typeof layouts[number]['name'];
  direction: string;
  copyBounds: Rect[];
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
  const maxWidth = style.align === 'right' ? 570 : style.align === 'left' ? 780 : 928;
  const fit = (text: string, maxWidth: number, maxHeight: number, size: { max: number; min: number }, bold = false) =>
    fitCompositionText(text, maxWidth, maxHeight, size.max, size.min, '#ffffff', bold, style.align);
  const [headline, body, cta, site, brand] = await Promise.all([
    fit(copy.title, maxWidth, 285, type.feedTitle, true),
    fit(copy.hook, maxWidth, 218, type.body),
    fit(copy.cta, maxWidth, 100, type.cta, true),
    fit(copy.cta ? copy.website || '' : '', maxWidth, 64, type.website),
    logo ? null : fit(copy.businessName, 580, 82, type.brand, true),
  ]);
  if (!headline || !body) throw carouselLayoutRetryError();
  const logoWidth = 180;
  const brandW = brand?.width ?? logoWidth;
  const brandH = brand?.height ?? 78;
  const [brandSide, brandAlign] = style.brand.split(' ') as ['top' | 'bottom', Align];

  const candidates: Candidate[] = [];
  // Try different real regions of the same photo within each composition family.
  for (const shift of [0, -44, 44, -84, 84]) {
    const brandTop = brandSide === 'top' ? margin : height - margin - brandH;
    const placement = (text: Text, top: number): Block => ({
      text, top, left: xPosition(style.align, text.width, Math.abs(shift) > 44 ? margin + 20 : margin),
    });
    const gap = 21;
    const headlineAndBody = headline.height + gap + body.height;
    const closingHeight = cta ? gap + cta.height + (site ? 12 + site.height : 0) : 0;
    const blockHeight = headlineAndBody + closingHeight;
    const brandBottom = brandTop + brandH;
    let headlineTop: number;
    let bodyTop: number;
    if (style.position === 'split') {
      headlineTop = brandBottom + 32 + shift;
      bodyTop = height - margin - body.height - 54 + Math.round(shift / 2);
    } else {
      const top = style.position === 'upper' ? 165 : style.position === 'middle' ? 700 - blockHeight / 2 : 1150 - blockHeight;
      const lowerBound = brandSide === 'bottom' && brandAlign === style.align ? brandTop - 30 : height - margin;
      headlineTop = Math.round(Math.max(brandSide === 'top' ? brandBottom + 36 : margin,
        Math.min(top + shift, lowerBound - blockHeight)));
      bodyTop = headlineTop + headline.height + gap;
    }
    const content = [placement(headline, headlineTop), placement(body, bodyTop)];
    if (cta) content.push(placement(cta, bodyTop + body.height + gap));
    if (site) content.push(placement(site, bodyTop + body.height + gap + cta!.height + 12));
    if (content.some(block => block.top < margin || block.top + block.text.height > height - margin)) continue;
    const brandLeft = xPosition(brandAlign, brandW);
    if (brand) content.push({ text: brand, top: brandTop, left: brandLeft });
    const logoBox = logo ? { left: brandLeft, top: brandTop, width: brandW, height: brandH } : undefined;
    candidates.push({ copy: content, logo: logoBox });
  }
  if (!candidates.length) throw carouselLayoutRetryError();

  const first = candidates[0];
  const sizes = first.copy.map(boxOf);
  const textBounds = style.position === 'split' ? sizes : [union(sizes.slice(0, cta ? site ? 4 : 3 : 2)), ...(brand ? sizes.slice(-1) : [])];
  const plan: CarouselPhotoLayout = {
    style: style.name, direction: style.scene, copyBounds: textBounds, logo: first.logo, screen: screenBox,
  };
  const fitted = [headline, body, cta, site, brand].filter((block): block is Text => !!block);
  const masks = new Map(await Promise.all(fitted.map(async block => [
    block, await sharp(block.data).extractChannel('alpha').raw().toBuffer(),
  ] as const)));
  return { candidates, plan, logo, screen, masks, palette: copy.brandPalette ?? [] };
}

function samples(pixels: Buffer, box: Rect) {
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
  return { darkest: percentile(.02), brightest: percentile(.98), texture: texture / Math.max(1, count * 2) };
}

function intersects(a: Rect, b: Rect) {
  return a.left < b.left + b.width && b.left < a.left + a.width
    && a.top < b.top + b.height && b.top < a.top + a.height;
}

export async function composeCarouselPhoto(source: Buffer, prepared: Awaited<ReturnType<typeof prepareCarouselLayout>>) {
  const { candidates, logo, screen, masks, palette, plan } = prepared;
  const photo = await sharp(source, { limitInputPixels: 30_000_000 }).rotate().resize(width, height, { fit: 'cover' }).jpeg({ quality: 94 }).toBuffer();
  const pixels = await sharp(photo).resize(columns, rows, { fit: 'fill' }).toColourspace('srgb').removeAlpha().raw().toBuffer();
  const branded = palette.find(color => /^#[a-f\d]{6}$/i.test(color));
  const accent: Ink | undefined = branded ? [
    parseInt(branded.slice(1, 3), 16), parseInt(branded.slice(3, 5), 16), parseInt(branded.slice(5, 7), 16),
  ] : undefined;
  const inks: Ink[] = [[18, 22, 27], [255, 255, 255], [0, 0, 0]];
  if (accent) inks.unshift(accent);
  const device = plan.screen && { left: plan.screen.left - 24, top: plan.screen.top - 12, width: plan.screen.width + 48, height: plan.screen.height + 42 };
  let best: { layers: ReturnType<typeof glyphLayer>[]; logo?: Rect; score: number } | undefined;
  for (const [index, candidate] of candidates.entries()) {
    const boxes = candidate.copy.map(boxOf);
    const regions = candidate.logo ? [...boxes, candidate.logo] : boxes;
    if (regions.some((box, i) => (device && intersects(box, device) || regions.slice(0, i).some(other => intersects(box, other))))) continue;
    const layers: ReturnType<typeof glyphLayer>[] = [];
    let score = -index * .09;
    for (const block of candidate.copy) {
      const region = samples(pixels, boxOf(block));
      const ink = inks.find(ink => minimumContrast(ink, region) >= 4.5);
      if (!ink || region.texture > .08) break;
      score += Math.min(9, minimumContrast(ink, region)) / candidate.copy.length - region.texture * 6;
      layers.push(glyphLayer(masks.get(block.text)!, block.text.width, block.text.height, block.left, block.top, ink));
    }
    if (layers.length === candidate.copy.length && (!best || score > best.score)) best = { layers, logo: candidate.logo, score };
  }
  if (!best) throw carouselLayoutRetryError();
  const assetLayers = [
    ...(logo && best.logo ? await placeOriginalAsset(logo, best.logo, false) : []),
    ...(screen && plan.screen ? await placeOriginalAsset(screen, plan.screen, true) : []),
  ];
  return { image: await sharp(photo).composite([...best.layers, ...assetLayers]).jpeg({ quality: 94 }).toBuffer(), photo };
}
