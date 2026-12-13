import {
  type Ctx,
  rect,
  grad,
  oval,
  text,
  path,
  halo,
  ease,
  wrap,
  rand,
  withView,
  ivory,
  ink,
} from '../cinematic/paint';
import { city } from '../cinematic/space';
import { acting } from '../cinematic/actors';
import { example } from '../cinematic/director';
import { type Brief, type Timed, type Media, type Screen, fps } from './plan';

const cast = example();
const clamp = (v: number, max: number) => Math.max(0, Math.min(v, max));
const white = '#ffffff';
function contain(c: Ctx, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const k = Math.min(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * k,
    dh = img.naturalHeight * k;
  c.drawImage(img, x - dw / 2, y - dh / 2, dw, dh);
  return { dw, dh };
}
function device(c: Ctx, s: Screen, m: Media, u: number, width: number, height: number, focus: boolean) {
  const phone = m.device === 'phone',
    laptop = m.device === 'laptop';
  const ratio = phone ? 0.49 : laptop ? 1.62 : 1.79;
  const w = Math.min(width, height * ratio),
    h = w / ratio;
  const pad = phone ? 11 : 8;
  const show = ease((u - 0.36) * (focus ? 6 : 4));
  const grow = 0.86 + 0.1 * ease(u * 3) + 0.04 * ease(u);
  c.save();
  c.scale(grow, grow);
  c.translate(0, 12 * (1 - ease(u * 4)));
  oval(c, 0, h / 2 + 30, w * 0.51, 12, '#0107168c');
  if (!phone && !laptop) {
    rect(c, -w * 0.07, h / 2, w * 0.14, 31, grad(c, h / 2, h / 2 + 30, '#606e7f', '#c7d9df'));
    rect(c, -w * 0.18, h / 2 + 29, w * 0.36, 5, '#98a7b4', 3);
  }
  const r = phone ? 32 : 15;
  rect(
    c,
    -w / 2 - pad - 3,
    -h / 2 - pad - 3,
    w + 2 * pad + 6,
    h + 2 * pad + 6,
    grad(c, -h / 2, h / 2, '#eaf2ff', '#718699', '#e3ebff'),
    r + 3,
  );
  rect(c, -w / 2 - pad, -h / 2 - pad, w + 2 * pad, h + 2 * pad, ink, r);
  if (laptop) {
    rect(
      c,
      -w * 0.554,
      h / 2 + pad,
      w * 1.108,
      14,
      grad(c, h / 2 + pad, h / 2 + pad + 14, '#ffffff', '#7e97ad', '#354858'),
      6,
    );
    rect(c, -w * 0.08, h / 2 + pad, w * 0.16, 4, '#728292', 2);
  }
  const z = show * (1 - ease((u - 0.86) * 8));
  const iw = s.image.naturalWidth,
    ih = s.image.naturalHeight;
  const sw = iw / s.zoom,
    sh = Math.min(ih, (sw * h) / w);
  const sx = clamp(iw * s.x - sw / 2, iw - sw),
    sy = clamp(ih * s.y - sh / 2, ih - sh);
  const full = Math.min(w / iw, h / ih),
    dw = iw * full,
    dh = ih * full;
  const scale = full + (Math.min(w / sw, h / sh) - full) * z;
  c.save();
  c.beginPath();
  c.roundRect(-w / 2, -h / 2, w, h, phone ? 22 : 2);
  c.clip();
  c.translate(-(sx + sw / 2 - iw / 2) * z * scale, -(sy + sh / 2 - ih / 2) * z * scale);
  c.drawImage(s.image, (-iw * scale) / 2, (-ih * scale) / 2, iw * scale, ih * scale);
  c.restore();
  const x = dw * (s.x - 0.5),
    y = dh * (s.y - 0.5);
  const click = ease((u - 0.08) / 0.24);
  const px = x * click + dw * 0.29 * (1 - click),
    py = y * click + dh * 0.33 * (1 - click);
  if (u > 0.08 && u < 0.47) {
    c.save();
    c.translate(px, py);
    c.globalAlpha = ease((u - 0.08) * 12) * (1 - ease((u - 0.35) * 9));
    oval(c, 0, 0, 11 + ease((u - 0.27) * 9) * 23, 11 + ease((u - 0.27) * 9) * 23, '#1676ff66');
    const pointer: [number, number][] = [
      [0, 0],
      [21, 16],
      [11, 17],
      [16, 27],
      [10, 30],
      [5, 19],
      [-1, 24],
      [0, 0],
    ];
    path(c, pointer, white, 5);
    path(c, pointer, ink);
    c.restore();
  }
  c.restore();
}
function shopInterior(c: Ctx, w: number, h: number, bright: boolean, u: number) {
  const hue = bright ? '#eeb476' : '#6589a4';
  halo(c, w * 0.28, -80, w * 0.66, bright ? '#ec8a5bac' : '#1a68ad80');
  for (const side of [-1, 1]) {
    c.save();
    c.translate(side * (w * 0.355 + u * 16), 0);
    const shelf = w * 0.32;
    rect(c, -shelf / 2, -230, shelf, 460, '#081522b3', 7);
    for (let j = 0; j < 4; j++) {
      const y = 196 - j * 102;
      for (let k = 0; k < 8; k++) {
        const index = j * 8 + k,
          x = -shelf / 2 + 5 + (k * shelf) / 8,
          bh = 35 + rand(index) * 43;
        rect(c, x, y - bh, shelf / 8 - 5, bh, ['#b96640', '#41959c', '#bf935b', '#a6acb2'][index % 4], 4);
        rect(c, x, y - bh * 0.68, shelf / 8 - 5, 10, '#ffead890');
      }
      rect(c, -shelf / 2, y, shelf, 9, hue);
    }
    rect(c, -shelf / 2, -230, shelf, 465, '#08132b73');
    c.restore();
  }
  rect(c, -w / 2, -h / 2, w, h, grad(c, -h / 2, h / 2, '#071223de', '#07122314', '#07122390'));
}
function receipts(c: Ctx, u: number, wide: boolean) {
  for (let i = 0; i < 5; i++) {
    const shift = i - 2,
      enter = ease((u - 0.055 * i) * 4);
    c.save();
    c.translate(shift * (wide ? 124 : 78), 130 * (1 - enter) + Math.abs(shift) * 18);
    c.rotate(shift * 0.15 + 0.05 * Math.sin(7 * u + i));
    c.globalAlpha = enter;
    c.shadowBlur = 28;
    c.shadowColor = '#000811ca';
    rect(c, -98, -133, 196, 275, i === 4 ? '#fff0cf' : '#e1e9ed', 4);
    c.shadowBlur = 0;
    for (let k = 0; k < 7; k++) {
      rect(c, -77, -64 + 25 * k, 38 + rand(5 * i + k) * 46, 5, '#738394');
      rect(c, 31, -64 + 25 * k, 46, 5, '#62798d');
    }
    rect(c, -77, -105, 110, 13, ink);
    rect(c, -77, 107, 155, 4, i === 4 ? '#ee5427' : '#526279');
    c.restore();
  }
}
function lineSet(c: Ctx, s: string, width: number, font: number, max: number) {
  const lines = wrap(c, s, width, font);
  if (lines.length > max || lines.some((l) => c.measureText(l).width > width))
    throw Error('Teks terlalu lebar. Ringkas “' + s.slice(0, 34) + '…”.');
  return lines;
}
export function captions(c: Ctx, r: Timed, width: number, size: number) {
  const groups: string[] = [];
  let str = '';
  for (const word of r.line.trim().split(/\s+/)) {
    const next = (str + ' ' + word).trim();
    if (str && (wrap(c, next, width, size).length > 2 || str.split(' ').length >= 7)) {
      groups.push(str);
      str = word;
    } else str = next;
  }
  if (str) groups.push(str);
  const chars = groups.reduce((n, g) => n + g.length, 0);
  let at = r.voiceStart;
  return groups.map((g) => {
    const start = at;
    at += ((r.voiceEnd - r.voiceStart) * g.length) / chars;
    return { start, end: at, lines: lineSet(c, g, width, size, 2) };
  });
}

export function adPlayer(c: Ctx, rows: Timed[], brief: Brief, m: Media) {
  const scale = c.canvas.width / 1080,
    w = 1080,
    h = c.canvas.height / scale,
    wide = w > h,
    port = h > 1500;
  const limit = wide ? 926 : 913,
    size = wide ? 28 : 46,
    titleSize = wide ? 40 : 64;
  const capY = h * (port ? 0.824 : 0.904) - size * 1.24;
  const top = port ? 245 : wide ? 38 : 90;
  const headY = top + titleSize * 0.58;
  const pictures = rows.map((r) => {
    const groups = captions(c, r, limit, size);
    const title = lineSet(c, r.headline, limit, titleSize, 2);
    if (r.kind === 'end') {
      lineSet(c, brief.cta, limit - 92, wide ? 29 : 46, 2);
      if (brief.destination) lineSet(c, brief.destination, limit, wide ? 23 : 38, 1);
      lineSet(c, brief.name, limit, wide ? 41 : 64, 2);
    }
    return { groups, title };
  });
  function plate(ctx: Ctx, index: number, t: number, sub: boolean) {
    const row = rows[index],
      d = row.frames / fps,
      u = clamp(t / d, 1),
      p = pictures[index];
    const at = t + row.startFrame / fps;
    const bright = row.kind === 'relief';
    ctx.save();
    ctx.scale(scale, scale);
    rect(ctx, 0, 0, w, h, grad(ctx, 0, h, '#050e20', '#172944', '#050d1c'));
    halo(ctx, w * 0.42, h * 0.4, w * 0.84, m.color + 'a3');
    for (let i = 0; i < 54; i++) {
      const x = rand(i + 2) * w,
        y = (rand(i + 82) * h + h - u * 85) % h;
      oval(ctx, x, y, 1 + (i % 3), 1 + (i % 3), i % 3 ? '#ffffff22' : m.accent + '75');
    }
    const titleEnd = headY + (p.title.length - 1) * titleSize * 1.07 + titleSize * 0.6;
    const bottom = capY - size * 0.88;
    const center = (titleEnd + bottom) / 2,
      room = bottom - titleEnd;
    ctx.save();
    ctx.translate(w / 2, center);
    if (row.kind === 'opener') {
      ctx.translate(0, h / 2 - center);
      city(ctx, { ...row.cut, headline: ' ', detail: '' }, u, w, h);
    } else if (row.kind === 'owner' || bright) {
      shopInterior(ctx, w, h * 1.6, bright, u);
      withView(ctx, 0, bright ? room * 0.082 : room * 0.09, Math.min(2.35, room / (bright ? 531 : 463)), () =>
        acting(ctx, cast, row.cut, u),
      );
      rect(
        ctx,
        -w / 2,
        room * 0.37,
        w,
        h,
        grad(ctx, room * 0.37, room * 0.37 + 70, '#b57747', '#291c21', '#050d1c'),
      );
    } else if (row.kind === 'chart' && row.chart) {
      const values = row.chart.map((d) => Number(d.amount.replace(',', '.')));
      const bar = Math.min(room / 5, 122);
      const font = wide ? 23 : 35;
      row.chart.forEach(({ label, amount }, i) => {
        const y = (i - 1) * bar * 1.55;
        lineSet(ctx, label, 365, font, 1);
        text(ctx, label, -425, y, font, white, 365, '600', 'left');
        rect(ctx, -42, y - bar * 0.24, 280, bar * 0.48, '#ffffff23', 8);
        const extent = ((280 * values[i]) / Math.max(...values)) * ease(u * 2.6 - i * 0.24);
        if (extent > 0) rect(ctx, -42, y - bar * 0.24, extent, bar * 0.48, m.accent, 8);
        text(ctx, amount, 435, y, font, white, 180, '600', 'right');
      });
    } else if (row.kind === 'pressure') {
      withView(ctx, 0, -10, Math.min(1.56, room / 413), () => receipts(ctx, u, wide));
    } else if (row.kind === 'demo' || row.kind === 'focus') {
      const source = m.screens[row.screen];
      if (!source) throw Error('Layar demo tidak tersedia.');
      device(ctx, source, m, u, wide ? 840 : 919, room - 62, row.kind === 'focus');
    } else if (row.kind === 'end' || row.kind === 'reveal') {
      const end = row.kind === 'end';
      const blockHeight = end ? (wide ? 142 : 248) : 0;
      const title = lineSet(ctx, brief.name, limit, wide ? 41 : 64, 2);
      const brandSpace = title.length * (wide ? 48 : 76);
      const logoH = Math.min(room - blockHeight - brandSpace - 12, wide ? 178 : 384);
      if (logoH < (wide ? 60 : 130)) throw Error('Ringkas nama atau judul penutup agar logo terbaca.');
      const yy = -(blockHeight + brandSpace) / 2;
      const ratio = m.logo.naturalWidth / m.logo.naturalHeight;
      const logoW = Math.min(540, logoH * ratio);
      const hh = logoW / ratio;
      withView(ctx, 0, yy, 0.78 + 0.22 * ease(u * 3.6), () => {
        halo(ctx, 0, 0, 220, m.accent + '60');
        contain(ctx, m.logo, 0, 0, logoW, hh);
      });
      const base = yy + logoH / 2;
      title.forEach((l, i) =>
        text(ctx, l, 0, base + (i + 0.6) * (wide ? 48 : 76), wide ? 41 : 64, white, limit),
      );
      if (end) {
        const fs = wide ? 29 : 46;
        const lines = lineSet(ctx, brief.cta, limit - 92, fs, 2);
        const y = base + brandSpace + (wide ? 14 : 26),
          bh = lines.length * fs * 1.14 + fs;
        rect(ctx, -limit * 0.48, y, limit * 0.96, bh, white, 12);
        lines.forEach((l, i) => text(ctx, l, 0, y + fs * (1.08 + i * 1.14), fs, ink, limit - 92));
        if (brief.destination)
          text(ctx, brief.destination, 0, y + bh + (wide ? 26 : 49), wide ? 23 : 38, white, limit);
      }
    }
    ctx.restore();
    const opener = row.kind === 'opener';
    const y = opener ? h * 0.42 : headY + (p.title.length - 1) * titleSize * 0.535;
    if (!opener)
      rect(ctx, 0, 0, w, titleEnd + 38, grad(ctx, 0, titleEnd + 38, '#020919', '#020919da', '#02091900'));
    p.title.forEach((l, i) =>
      text(
        ctx,
        l,
        w / 2,
        y + (i - (p.title.length - 1) / 2) * titleSize * 1.07 + (1 - ease(u * 5)) * 14,
        titleSize,
        ivory,
        limit,
        '600',
      ),
    );
    if (!opener) rect(ctx, w * 0.46, titleEnd + 5, w * 0.08 * ease(u * 5), 4, m.accent, 2);
    if (sub) {
      const cue = p.groups.find((g) => at >= g.start && at < g.end);
      if (cue) {
        rect(
          ctx,
          0,
          capY - size * 1.25,
          w,
          h - capY + size * 1.25,
          grad(ctx, capY - size * 1.25, capY + size * 1.68, '#02091700', '#020917f5', '#020917'),
        );
        cue.lines.forEach((l, i) => {
          ctx.shadowColor = '#000';
          ctx.shadowBlur = 7;
          text(ctx, l, w / 2, capY + i * size * 1.24, size, white, limit, '600');
        });
      }
    }
    ctx.restore();
  }
  const prev = document.createElement('canvas');
  prev.width = c.canvas.width;
  prev.height = c.canvas.height;
  let cached = -1;
  return (index: number, t: number) => {
    plate(c, index, t, true);
    if (index && t < 0.38) {
      if (cached !== index) {
        plate(prev.getContext('2d')!, index - 1, rows[index - 1].frames / fps, false);
        cached = index;
      }
      c.save();
      c.globalAlpha = 1 - ease(t / 0.38);
      c.drawImage(prev, 0, 0);
      c.restore();
    }
    if (index === 0 || index === rows.length - 1) {
      c.save();
      c.globalAlpha = index === 0 ? 1 - ease(t / 0.34) : 1 - ease((rows[index].frames / fps - t) / 0.6);
      rect(c, 0, 0, c.canvas.width, c.canvas.height, ink);
      c.restore();
    }
  };
}
