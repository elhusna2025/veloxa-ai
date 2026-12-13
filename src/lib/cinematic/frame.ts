import {
  type Ctx,
  type Point,
  grad,
  halo,
  oval,
  path,
  rect,
  sin,
  cos,
  PI,
  rand,
  mist,
  bloom,
  ivory,
  gold,
  mint,
  ink,
  coral,
  ease,
  withView,
  text,
  wrap,
} from './paint';
import { acting, prop } from './actors';
import { city, shop } from './space';
import type { Film, Cut } from './director';

function street(c: Ctx, w: number, h: number, u: number, cut: Cut) {
  const wet = ['rain', 'shadow'].includes(cut.style) || cut.place === 'stop';
  const x0 = (u - 0.5) * 76;
  for (let j = 0; j < 2; j++)
    for (let k = -9; k < 10; k++) {
      const x = k * 116 + x0 * (1 + j) + (j ? 47 : 0),
        y = -390 + rand(k + j * 22) * 310 + 110 * j;
      rect(c, x, y, 108, 520, grad(c, y, 260, j ? '#0c293a' : '#234459', '#131727'));
      for (let f = 0; f < 30; f++) {
        const a = x + 14 + (f % 4) * 23,
          b = y + 18 + Math.floor(f / 4) * 36;
        if (rand(k * 40 + f + j) > 0.56) rect(c, a, b, 10, 16, f % 3 ? '#f6ae6666' : '#7cd8d954');
      }
    }
  rect(c, -w / 2, 184, w, h, '#102336');
  for (let j = 0; j < 45; j++) {
    const x = (rand(j) - 0.5) * (w + 80) + x0 * 2.1,
      y = 120 + rand(j + 15) * 65;
    const col = j % 3 ? gold : mint;
    halo(c, x, y, 38, col + '46');
    oval(c, x, y, 4 + (j % 9), 4 + (j % 9), col + '96');
    if (wet)
      for (let k = 0; k < 13; k++) {
        const a = 208 + k * 24 + 4 * cos(u * 24 + j + k);
        rect(c, x + sin(31 * u + j + k) * 6, a, rand(j) * 25 + 5, 3, col + '3a');
      }
  }
  if (cut.place === 'stop') {
    rect(c, -327, -255, 654, 428, '#49738260');
    for (const i of [-1, 1]) rect(c, i * 310, -255, 15, 479, ink);
    rect(c, -344, -273, 688, 28, ink);
    rect(c, -302, -249, 604, 4, gold);
    rect(c, -272, 131, 544, 24, '#6b5244');
  } else if (!wet) {
    for (const side of [-1, 1]) {
      rect(c, side * 315 - 18, -h / 2, 36, h, '#1a1927');
      rect(c, side * 315, -h / 2, 4, h, '#c67640');
    }
    for (let i = -3; i <= 3; i++) {
      const x = i * 188,
        y = -263 - 48 * cos(i * 21) + 6 * sin(u * 5 + i);
      path(
        c,
        [
          [x, -h / 2],
          [x, y],
        ],
        '#1c1720',
        4,
      );
      halo(c, x, y, 142, '#ffb35a66');
      bloom(c, x, y, 12, gold);
      path(
        c,
        [
          [x - 39, y],
          [x - 14, y - 29],
          [x + 14, y - 29],
          [x + 39, y],
        ],
        '#673a36',
      );
    }
  }
  if (wet) mist(c, w, h, cut.seconds * u);
}
function route(c: Ctx, cut: Cut, u: number) {
  // Schematic transit path, not geocoded geography.
  c.save();
  c.rotate(-0.28 + 0.07 * u);
  for (let i = -8; i <= 8; i++)
    for (let j = -7; j <= 7; j++) {
      const n = rand(i * 30 + j),
        x = i * 80,
        y = j * 62;
      rect(c, x, y, 72, 53, n > 0.55 ? '#214152' : '#193643', 3);
      if (n > 0.43) {
        rect(c, x + 6, y + 7, 46, 16, '#345566', 1);
        rect(c, x + 6, y + 28, 61, 14, '#284958', 2);
      }
    }
  path(
    c,
    [
      [-536, 159],
      [-95, 155],
      [0, 66],
      [96, -91],
      [467, -97],
    ],
    '#0a1a32',
    43,
  );
  c.restore();
  const points: Point[] = [
    [-199, 117],
    [-130, 99],
    [-149, 23],
    [-17, -12],
    [8, 60],
    [101, 35],
    [65, -98],
    [184, -130],
  ];
  const n = ease((u - 0.07) * 1.24) * (points.length - 1),
    j = Math.min(points.length - 2, Math.floor(n));
  const p: Point = [
    points[j][0] + (points[j + 1][0] - points[j][0]) * (n - j),
    points[j][1] + (points[j + 1][1] - points[j][1]) * (n - j),
  ];
  path(c, points, '#489c9c', 4);
  c.save();
  c.shadowBlur = 12;
  c.shadowColor = gold;
  path(c, [...points.slice(0, j + 1), p], gold, 6);
  c.restore();
  bloom(c, ...p, 8, ivory);
  for (const [i, [x, y]] of [points[0], points.at(-1)!].entries()) {
    bloom(c, x, y, 11, i ? mint : gold);
    const a = i ? 128 : -144,
      b = y + (i ? -57 : 60);
    rect(c, a - 141, b - 28, 282, 52, ink, 8);
    text(c, i ? cut.detail : cut.headline, a, b, 26, i ? mint : ivory, 259);
  }
}
function graphics(c: Ctx, cut: Cut, u: number) {
  const { values, style, headline, detail } = cut,
    v = ease(u * 1.32);
  const low = Math.min(0, ...values),
    high = Math.max(0, ...values);
  if (style === 'graph') {
    const y = (n: number) => 117 - ((n - low) / (high - low || 1)) * 250;
    const step = 472 / Math.max(1, values.length - 1);
    for (let j = 0; j <= 4; j++)
      path(
        c,
        [
          [-295, 117 - j * 62.5],
          [295, 117 - j * 62.5],
        ],
        '#89c9c937',
        1,
      );
    path(
      c,
      [
        [-295, y(0)],
        [295, y(0)],
      ],
      '#6fa0a8',
      2,
    );
    const pts: Point[] = [];
    const color = values[0] > values[values.length - 1] ? coral : mint;
    values.forEach((n, i) => {
      const x = -236 + step * i,
        f = ease(u * 2.2 - i / values.length),
        a = y(n * f);
      const w = Math.min(86, step * 0.68);
      rect(
        c,
        x - w / 2,
        Math.min(a, y(0)),
        w,
        Math.abs(y(0) - a),
        grad(c, a, y(0), color + 'ad', color + '13'),
        4,
      );
      pts.push([x, a]);
      c.save();
      c.globalAlpha = f;
      text(c, String(n), x, a + (n < 0 ? 32 : -34), 44, ivory, Math.min(step * 0.92, 160));
      c.restore();
    });
    path(c, pts, color, 3);
    pts.forEach((p) => bloom(c, ...p, 7, gold));
    text(c, headline, 0, 202, 28, gold, 570);
  } else if (style === 'time') {
    const years = values.length ? values.map(String) : [headline];
    path(
      c,
      [
        [-290, 0],
        [290, 0],
      ],
      '#50747c',
      3,
    );
    path(
      c,
      [
        [-290, 0],
        [-290 + v * 580, 0],
      ],
      gold,
      4,
    );
    years.forEach((year, i) => {
      const x = years.length === 1 ? 0 : -240 + (480 * i) / (years.length - 1);
      bloom(c, x, 0, 8, gold);
      text(c, year, x, i % 2 ? 60 : -60, 60, x < -290 + v * 580 ? ivory : mint, 540 / years.length);
    });
  } else {
    for (let i = 0; i < 92; i++) {
      const a = (i * 2 * PI) / 92 - PI / 2;
      path(
        c,
        [
          [184 * cos(a), 184 * sin(a)],
          [200 * cos(a), 200 * sin(a)],
        ],
        i < 92 * v ? gold : '#33505b',
        4,
      );
    }
    text(c, String(values[0] ?? ''), 0, -10 + 28 * (1 - v), 112, ivory, 324);
    text(c, headline, 0, 64, 26, mint, 300);
  }
  if (detail) text(c, detail, 0, -237, 24, ivory, 560);
}
function lettering(c: Ctx, cut: Cut, u: number) {
  const board = cut.style === 'board',
    paper = cut.style === 'paper',
    light = paper || board;
  if (paper) {
    for (let i = 2; i >= 0; i--) {
      c.save();
      c.rotate((i + 1) * 0.072 - 0.11 + u * 0.04);
      rect(c, -270 + i * 21, -188 + i * 17, 540, 361, ['#f9deac', '#bd784e', '#753b3b'][i]);
      for (let j = 0; j < 19; j++) rect(c, -243, -165 + 17 * j, 470, 1, '#a6794d40');
      c.restore();
    }
  } else if (board) {
    rect(c, -293, -210, 586, 382, '#ddc196', 15);
    rect(c, -284, -201, 568, 364, '#faf2db', 8);
  }
  const label = cut.headline || cut.text;
  const size = label.length < 22 ? 76 : label.length < 55 ? 54 : 35;
  const lines = wrap(c, label, 480, size, true);
  lines.forEach((line, i) => {
    const a = ease((u - (0.34 * i) / lines.length) * 3.4);
    c.save();
    c.globalAlpha = a;
    if (board) {
      c.beginPath();
      c.rect(-250, -240, 520 * a, 485);
      c.clip();
    }
    text(
      c,
      line,
      0,
      (i - (lines.length - 1) * 0.5) * size * 1.08 - 27 + (1 - a) * 32,
      size,
      light ? ink : i === lines.length - 1 ? gold : ivory,
      488,
      'italic',
    );
    c.restore();
  });
  const y = Math.min(145, lines.length * size * 0.55 + 7);
  path(
    c,
    [
      [-125, y],
      [ease(u * 2) * 250 - 125, y],
    ],
    light ? coral : gold,
    board ? 5 : 2,
  );
  if (cut.detail) text(c, cut.detail, 0, -255, 24, gold, 533);
}
function frame(c: Ctx, film: Film, cut: Cut, seconds: number) {
  const u = Math.min(1, Math.max(0, seconds / cut.seconds)),
    t = u * cut.seconds;
  const scale = Math.min(c.canvas.width, c.canvas.height) / 720,
    w = c.canvas.width / scale,
    h = c.canvas.height / scale;
  const port = h > w * 1.35,
    wide = w > h * 1.35;
  const { style, mood } = cut;
  c.save();
  c.setTransform(scale, 0, 0, scale, c.canvas.width / 2, c.canvas.height / 2);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  rect(
    c,
    -w / 2,
    -h / 2,
    w,
    h,
    grad(c, -h / 2, h / 2, '#060f21', mood === 'bright' ? '#795048' : '#17384a', '#050d1c'),
  );
  halo(c, 0, -18, 434, mood === 'tense' ? '#a9473348' : '#26838150');
  if (['acting', 'rain', 'shadow', 'cartoon'].includes(style)) street(c, w, h, u, cut);
  if (style === 'city') city(c, cut, u, w, h);
  else if (style === 'map') withView(c, 0, -48, wide ? 1.16 : 1, () => route(c, cut, u));
  else if (style === 'shop') {
    withView(c, 0, wide ? 2 : -40, wide ? 1.035 : 1, () => shop(c, cut, u));
  } else if (style === 'acting') {
    withView(c, 0, -4, port ? 1.14 : 0.94, () => acting(c, film, cut, u));
    if (cut.action !== 'walk' && cut.place === 'cafe') {
      const counter = port ? 274 : 224;
      rect(c, -w / 2, counter, w, h / 2, grad(c, counter, counter + 94, '#a75b3a', '#4a292a', '#321c22'));
      for (let j = 0; j < 5; j++) rect(c, -w / 2, counter + j * 9, w, 1, '#ffbb7744');
      rect(c, -w / 2, counter + 37, w, 5, gold);
      for (const k of [-1, 1]) {
        const x = k * w * 0.39;
        oval(c, x, counter + 18, 45, 8, '#42242a');
        for (let n = 0; n < 3; n++) oval(c, x, counter + 13 - 6 * n, 40, 6, n % 2 ? gold : ivory);
      }
    }
  } else if (style === 'shadow' || style === 'cartoon') {
    withView(c, 0, -18, 1, () => {
      const shadow = style === 'shadow';
      halo(c, 0, -70, 280, shadow ? '#f6884cbb' : '#79c1d988');
      oval(c, 0, -66, 152, 152, shadow ? '#ffcf8b' : '#97cec4');
      for (const k of [-1, 1]) {
        const x = k * (120 - 44 * ease(u * 2)),
          y = sin(t * 2 + k) * 6;
        const color = shadow ? ink : k === 1 ? mint : coral;
        rect(c, x - 55, y + 11, 110, 292, color, 55);
        oval(c, x, y - 43, 66, 76, shadow ? ink : '#e99e6a');
        oval(c, x + k * 16, y - 94, 67, 44, ink);
        if (!shadow) {
          oval(c, x - 23 * k, y - 39, 6, 9, ink);
          oval(c, x - 38 * k, y - 21, 10, 6, coral);
        }
        path(
          c,
          [
            [x, 56],
            [x * 0.72, 121],
            [x * (1 - ease(u * 2)), 75 + 9 * k],
          ],
          color,
          26,
        );
      }
    });
  } else if (style === 'product') {
    halo(c, 0, -62, 276, '#ffb76c47');
    oval(c, 0, 88, 171, 20, '#050d19aa');
    withView(c, -17, -53 + sin(u * PI * 2) * 7, 2.65 + 0.21 * ease(u), () => prop(c, cut.prop, u));
    if (cut.headline) text(c, cut.headline, 0, 153, 55, gold, 576, 'italic');
  } else if (['info', 'graph', 'time'].includes(style))
    withView(c, 0, -34, wide ? 1.04 : 0.96, () => graphics(c, cut, u));
  else if (style !== 'rain') withView(c, 0, -38, 1, () => lettering(c, cut, u));
  // Floating motes, vignette and a short dip to deep blue between cuts.
  for (let j = 0; j < 85; j++) {
    const x = rand(j + cut.index * 83) * w - w / 2 + 18 * cos(j + t * 0.6),
      y = ((rand(j + 120) * h + h - t * (5 + (j % 9))) % h) - h / 2;
    oval(c, x, y, 1 + (j % 3), 1 + (j % 3), j % 3 ? '#ffd68745' : '#f0f9ff40');
  }
  const rim = c.createRadialGradient(0, 0, 240, 0, 0, Math.hypot(w, h) * 0.52);
  rim.addColorStop(0, '#03061600');
  rim.addColorStop(1, '#020514bc');
  rect(c, -w / 2, -h / 2, w, h, rim);
  const remaining = cut.seconds - t,
    last = cut.index === film.scenes.length - 1;
  const area = port ? 596 : wide ? 1060 : 614;
  const size = port ? 36 : wide ? 32 : 32;
  const lines = wrap(c, cut.text, area, size);
  if (lines.length && !(style === 'type' && !cut.headline)) {
    const y = h / 2 - (port ? 225 : wide ? 67 : 81) - (lines.length - 1) * size * 1.26;
    rect(c, -w / 2, y - 120, w, h / 2 - y + 120, grad(c, y - 120, y + 30, '#030b1700', '#030b17e3'));
    c.save();
    c.globalAlpha = ease((t - 0.08) * 3.6) * ease(remaining * 3.5);
    c.shadowBlur = 6;
    c.shadowColor = ink;
    lines.forEach((line, i) => text(c, line, 0, y + i * size * 1.26, size, '#fff8ec', area, '600'));
    c.restore();
  }
  const fade = (cut.index ? 1 : ease(t / 0.68)) * (last ? ease(remaining / 1.24) : 1);
  c.globalAlpha = 1 - fade;
  rect(c, -w / 2, -h / 2, w, h, '#030917');
  c.restore();
}

// Hold the clean outgoing plate (no subtitle) during the incoming dissolve.
// One cached frame per player, independent of the length of the edit.
export function player(c: Ctx, film: Film, cuts: Cut[]) {
  const plate = document.createElement('canvas');
  plate.width = c.canvas.width;
  plate.height = c.canvas.height;
  let cached = -1;
  return (cut: Cut, t: number) => {
    frame(c, film, cut, t);
    if (cut.index > 0 && t < 0.54) {
      const prev = cuts[cut.index - 1];
      if (cached !== prev.index) {
        frame(plate.getContext('2d')!, film, prev, prev.seconds);
        cached = prev.index;
      }
      c.save();
      c.globalAlpha = 1 - ease(t / 0.54);
      c.drawImage(plate, 0, 0);
      c.restore();
    }
  };
}
