import {
  type Ctx,
  type Point,
  rect,
  oval,
  path,
  grad,
  text,
  halo,
  bloom,
  rand,
  sin,
  cos,
  PI,
  ease,
  gold,
  ivory,
  mint,
  ink,
  coral,
} from './paint';
import type { Cut } from './director';
type XYZ = [number, number, number];
// Right-handed scene, Y up. Sort back to front after yaw; each box has two visible walls and a roof.
function camera(c: Ctx, yaw: number, tilt: number, distance: number, scale: number) {
  const ca = cos(yaw),
    sa = sin(yaw),
    ct = cos(tilt),
    st = sin(tilt);
  const depth = (x: number, y: number, z: number) => (x * sa + z * ca) * ct + y * st;
  function project([x, y, z]: XYZ): Point {
    const k = (scale * distance) / (distance - depth(x, y, z));
    return [(x * ca - z * sa) * k, ((x * sa + z * ca) * st - y * ct) * k];
  }
  function face(points: XYZ[], color: string, stroke?: string) {
    const p = points.map(project);
    path(c, p, color);
    if (stroke) path(c, [...p, p[0]], stroke, 1);
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    top: string,
    front: string,
    side: string,
  ) {
    const a = x - w / 2,
      b = x + w / 2,
      l = z - d / 2,
      r = z + d / 2,
      H = y + h;
    const edge = sa > 0 ? b : a;
    face(
      [
        [edge, y, l],
        [edge, y, r],
        [edge, H, r],
        [edge, H, l],
      ],
      side,
    );
    face(
      [
        [a, y, r],
        [b, y, r],
        [b, H, r],
        [a, H, r],
      ],
      front,
    );
    face(
      [
        [a, H, l],
        [b, H, l],
        [b, H, r],
        [a, H, r],
      ],
      top,
    );
  }
  return { depth, project, box, face };
}
export function city(c: Ctx, cut: Cut, u: number, w: number, h: number) {
  const rising = cut.mood !== 'tense' && cut.mood !== 'sad',
    v = ease(u);
  const port = w < h;
  const { depth, project, box } = camera(c, 0.24 - 0.36 * v, 0.24 + 0.19 * v, 1650, 1.03 - 0.12 * v);
  c.save();
  c.translate(0, port ? 104 : 86);
  const blocks = [];
  for (let i = -9; i <= 9; i++)
    for (let j = -6; j <= 4; j++) {
      if (i === 0 || j === 1) continue;
      blocks.push({ x: i * 88, z: j * 86, n: 1000 + (i + 10) * 17 + j + cut.index * 521 });
    }
  blocks.sort((a, b) => depth(a.x, 0, a.z) - depth(b.x, 0, b.z));
  for (let i = -10; i <= 10; i++) {
    const a = i * 88 + 40;
    path(c, [project([a, 0, -720]), project([a, 0, 580])], '#517e884d', 1);
    path(c, [project([-1080, 0, a]), project([1080, 0, a])], '#6a989b60', 1);
  }
  for (const { x, z, n } of blocks) {
    const ht =
      (35 + rand(n) * rand(n + 6) * 470) *
      (z > 64 ? 0.38 : 1) *
      (0.36 + 0.64 * ease(u * 2.7 - rand(n + 2) * 0.65));
    const [X, Y] = project([x, ht, z]);
    if (Math.abs(X) > w / 2 + 110) continue;
    box(x, 0, z, 64, ht, 57, '#417583', '#122537', '#234052');
    if (ht > 150) {
      box(x, ht, z, 49, 9, 42, '#649493', '#173948', '#325664');
      path(c, [project([x, ht, z]), project([x, ht + 38, z])], '#95b2ac', 1);
      bloom(c, ...project([x, ht + 38, z]), 1.8, gold);
    }
    for (let row = 0; row < Math.floor(ht / 13); row++)
      for (let col = -2; col <= 2; col++) {
        const p = rand(n * 8 + row * 8 + col);
        if (p > 0.65) continue;
        const [a, b] = project([x + col * 11, ht - 7 - row * 13, z + 29]);
        const lit = p < (rising ? 0.15 + 0.5 * v : 0.65 - 0.55 * v);
        rect(c, a, b, 5, 2.8, lit ? (p > 0.22 ? '#e6a45e' : '#ffdc94') : '#376278');
      }
  }
  for (let i = 0; i < 33; i++) {
    const z = ((rand(i) * 1200 + u * 740) % 1200) - 700;
    bloom(c, ...project([rand(i + 4) * 45 - 22, 0, z]), 2.6, i % 3 ? gold : mint);
  }
  c.restore();
  rect(c, -w / 2, -h / 2, w, h, grad(c, -h / 2, h / 2, '#101d3480', '#06122436', '#040f21ed'));
  halo(c, 0, -40, 420, '#0d2134fc');
  const title = cut.headline || cut.text.split(' ').slice(0, 4).join(' ');
  if (cut.detail) text(c, cut.detail, 0, -128, port ? 18 : 20, gold, w * 0.82);
  c.save();
  c.globalAlpha = ease(u * 4);
  text(c, title, 0, -36 + 22 * (1 - ease(u * 3)), port ? 88 : 108, ivory, w * 0.84, 'italic');
  c.restore();
  const l = ease(u * 2) * Math.min(w * 0.33, 276);
  path(
    c,
    [
      [-l, 54],
      [l, 54],
    ],
    gold,
    1.5,
  );
  bloom(c, l, 54, 3, gold);
}
export function shop(c: Ctx, cut: Cut, u: number) {
  const lit = cut.mood === 'bright' || cut.mood === 'light',
    closed = cut.mood === 'sad' || cut.mood === 'tense';
  const v = ease(u),
    reveal = ease(u * 3.8),
    cafe = cut.place === 'cafe';
  const { project, box, face, depth } = camera(c, 0.74 - 0.21 * v, 0.56 - 0.13 * v, 2300, 0.92 + 0.055 * v);
  const floor = '#e99958',
    edge = '#9a4436',
    dark = '#342034',
    wall = lit ? '#177271' : '#275166';
  oval(c, 0, 168, 274, 58, '#06152299');
  halo(c, 0, 0, 360, lit ? '#ffb15a66' : '#40869255');
  box(0, -40, 0, 430, 35, 374, '#9a5041', '#733337', dark);
  box(0, -10, 0, 438, 12, 382, '#ffdc9f', '#efa765', '#a85737');
  for (let x = 0; x < 10; x++)
    for (let z = 0; z < 9; z++)
      box(-189 + x * 42, 2, -160 + z * 40, 41, 2, 39, (x + z) % 2 ? '#ffd493' : '#dd955b', floor, edge);
  const ht = 182 * (0.6 + 0.4 * reveal);
  box(-205, 4, 0, 14, ht, 365, ivory, edge, wall);
  box(0, 4, -175, 425, ht, 15, ivory, wall, dark);
  for (let j = 0; j < 4; j++) {
    const z = -123 + j * 82;
    box(-196, 48, z, 6, ht - 67, 72, gold, edge, lit ? '#ffc96a' : '#508391');
    box(-192, 48, z, 3, ht - 67, 3, ivory, ivory, '#1e3944');
    box(-190, 43, z, 14, 6, 80, ivory, '#663434', edge);
  }
  box(-205, ht, 0, 24, 9, 380, gold, edge, edge);
  box(0, ht, -175, 435, 9, 24, gold, edge, edge);
  // Espresso bar, equipment, crockery & warm sconces
  box(-23, 4, -114, 320, 59, 65, floor, edge, dark);
  for (let i = -165; i < 137; i += 13) box(i, 6, -80, 6, 55, 4, floor, '#cf7343', edge);
  box(-23, 61, -114, 330, 7, 76, '#ffe5bc', '#f29959', edge);
  if (cafe) {
    box(-107, 68, -114, 91, 55, 40, '#ffbb64', '#264957', '#122635');
    box(-107, 76, -91, 79, 29, 10, edge, '#15192c', gold);
    for (const x of [-130, -96]) {
      box(x, 76, -80, 16, 12, 12, ivory, ivory, '#ca6750');
      bloom(c, ...project([x, 117, -91]), 2, gold);
    }
    for (let j = 0; j < 7; j++) box(j * 22 - 37, 68, -90, 14, 16 + 3 * (j % 3), 14, ivory, '#fae5bf', edge);
  } else for (let j = 0; j < 6; j++) box(j * 47 - 143, 68, -112, 37, 31, 28, gold, j % 2 ? wall : coral, edge);
  for (let i = 0; i < 3; i++) {
    const x = -140 + i * 138;
    path(c, [project([x, ht, -113]), project([x, ht - 40, -113])], ink, 2);
    const p = project([x, ht - 44, -113]);
    oval(c, ...p, 17, 10, '#bd5b2b');
    bloom(c, p[0], p[1] + 5, 7, gold);
  }
  const tables = [];
  for (let i = 0; i < 6; i++) tables.push({ x: (i % 3) * 127 - 135, z: Math.floor(i / 3) * 102 - 5, i });
  tables.sort((a, b) => depth(a.x, 0, a.z) - depth(b.x, 0, b.z));
  for (const { x, z, i } of tables) {
    const h = 42 * (0.3 + 0.7 * ease(u * 4 - i * 0.24));
    box(x, 4, z, 10, h, 10, ivory, dark, edge);
    box(x, h + 4, z, 62, 6, 52, '#ffdf9f', edge, '#ba5832');
    for (const side of [-1, 1]) {
      const a = x + side * 43;
      box(a, 4, z, 14, h * 0.5, 14, edge, dark, dark);
      box(a, 4 + h * 0.5, z, 26, 6, 28, wall, ink, wall);
      box(a + side * 11, 4 + h * 0.5, z, 5, 22, 28, wall, wall, ink);
    }
    if (lit || i === 1) {
      box(x, h + 10, z, 10, 12, 10, ivory, ivory, coral);
      oval(c, ...project([x, h + 23, z]), 4, 2, dark);
    }
    if (lit && u > 0.22 + i * 0.05) {
      const p = project([x - 42, h + 45, z]);
      const y = p[1] - 7 * ease(5 * u - i * 0.25);
      oval(c, p[0], y + 22, 13, 18, i % 2 ? coral : mint);
      oval(c, p[0], y, 13, 14, '#dfa16a');
      oval(c, p[0], y - 7, 14, 10, dark);
    }
  }
  // Architectural sign, drawn in the storefront plane
  const a = project([-189, 226, -172]),
    b = project([196, 226, -172]),
    d = project([-189, 167, -172]);
  c.save();
  c.transform((b[0] - a[0]) / 385, (b[1] - a[1]) / 385, (d[0] - a[0]) / 59, (d[1] - a[1]) / 59, a[0], a[1]);
  rect(c, 0, 0, 385, 59, gold, 6);
  rect(c, 3, 3, 379, 53, '#11333d', 5);
  c.shadowBlur = lit ? 12 : 0;
  c.shadowColor = gold;
  text(c, cut.headline || '', 192, 31, 34, lit ? ivory : gold, 360, cut.headline.length < 9 ? 'italic' : 'bold');
  c.restore();
  if (closed || lit) {
    const n = lit ? ease(u * 2) : 1 - ease(u * 1.38);
    c.save();
    c.globalAlpha = n;
    halo(c, 36, -76, 240, '#ffbc5e43');
    c.restore();
  }
}
export function packageBox(c: Ctx, u: number) {
  const { box } = camera(c, -0.85 + 1.7 * ease(u), 0.34 + 0.13 * sin(u * PI), 1300, 1);
  box(0, -96, 0, 196, 175, 166, gold, '#b44041', '#782e3e');
  box(0, 79, 0, 210, 30, 182, coral, '#cb6550', '#893944');
  box(0, -96, 0, 26, 206, 184, ivory, gold, '#d88b47');
  box(0, 108, 0, 210, 3, 24, ivory, gold, gold);
}
