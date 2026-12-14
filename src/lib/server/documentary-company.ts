import { reaction, finger } from './documentary-performance';
import type { DirectedShot } from '../documentary-direction';
import type { Camera, V } from './documentary-camera';
import { unit, cross } from './documentary-camera';

const { sin, cos, PI, max, min, sqrt, abs } = Math;
const brass = 0xe9b352,
  cream = 0xffedcf,
  ink = 0x203245,
  walnut = 0x753b26;
export function bottle(g: Camera, x: number, y: number, z: number, k = 1, red = false) {
  const ring = (b: number, h: number, r: number, c: number, q = r) =>
    g.rod([x, y + k * b, z], [x, y + k * (b + h), z], k * r, c, k * q, 20);
  const color = red ? 0x75323b : 0x15473c;
  ring(0, 0.32, 0.084, color);
  ring(0.32, 0.069, 0.084, color, 0.029);
  ring(0.389, 0.11, 0.029, color);
  ring(0.47, 0.078, 0.032, red ? 0xb44235 : brass);
  ring(0.532, 0.015, 0.035, cream);
  ring(0.063, 0.196, 0.085, cream);
  ring(0.243, 0.01, 0.086, brass);
  g.ball(x, y + 0.164 * k, z + 0.084 * k, 0.035 * k, 0.041 * k, 0.006 * k, 0x942e32, 10);
}
export function crate(g: Camera, x: number, y: number, z: number, s = 1) {
  g.box(x, y, z, 0.68 * s, 0.43 * s, 0.46 * s, 0xb57741);
  for (const side of [-1, 1]) {
    g.box(x + side * 0.31 * s, y, z, 0.045 * s, 0.45 * s, 0.49 * s, 0xe5b26a);
    g.box(x, y + side * 0.18 * s, z + 0.24 * s, 0.67 * s, 0.048 * s, 0.04 * s, 0xedc386);
  }
  g.box(x, y, z + 0.239 * s, 0.24 * s, 0.16 * s, 0.012 * s, cream);
  for (let i = -2; i < 3; i++) g.box(x + 0.027 * i * s, y, z + 0.25 * s, 0.009 * s, 0.085 * s, 0.006 * s, ink);
}
export function book(g: Camera, x: number, y: number, z: number, c: number, k = 1) {
  g.box(x, y, z, 0.41 * k, 0.072 * k, 0.32 * k, cream);
  for (const dir of [-1, 1]) g.box(x, y + dir * 0.044 * k, z, 0.428 * k, 0.018 * k, 0.34 * k, c);
  g.box(x, y, z + 0.164 * k, 0.42 * k, 0.1 * k, 0.025 * k, c);
  g.box(x, y, z + 0.18 * k, 0.23 * k, 0.014 * k, 0.006 * k, brass);
}
export function cup(g: Camera, x: number, y: number, z: number) {
  g.rod([x, y, z], [x, y + 0.016, z], 0.138, cream, 0.142, 20);
  g.rod([x, y + 0.016, z], [x, y + 0.16, z], 0.065, cream, 0.095, 20);
  g.rod([x, y + 0.16, z], [x, y + 0.164, z], 0.087, walnut, 0.087, 20);
  g.ball(x + 0.097, y + 0.084, z, 0.041, 0.048, 0.024, cream);
}
export function papers(g: Camera, x: number, y: number, z: number) {
  g.box(x, y, z, 0.56, 0.016, 0.37, 0xba8543, 0.08);
  g.box(x, y + 0.014, z, 0.51, 0.014, 0.34, cream);
  for (let i = 0; i < 5; i++) g.box(x - 0.028, y + 0.023, z + 0.046 * i - 0.1, i ? 0.34 : 0.2, 0.002, 0.009, 0x867865);
}
const costumes = [0x29476c, 0x13716e, 0x743e2e, 0x993c49, 0xb27732, 0x293e4a];
const skins = [0xf5b090, 0xb36c52, 0xe59b75];
// Roles are recurring fictional staff. Head pose, blinking and arm targets follow the activity.
export function performer(g: Camera, shot: DirectedShot, x: number, z: number, role: number, t: number, extra = false) {
  const { rod, ball, box } = g;
  const a = extra ? 'listen' : shot.action,
    skin = (shot.highlands ? [0x99573b, 0x81402f, 0xb26b48] : skins)[role % 3],
    jacket = costumes[role];
  const phase = role * 2.31 + (shot.seed % 7),
    breath = sin(phase + t * 12) * 0.009,
    beat = sin(t * PI) ** 2;
  const sign = x > 0 ? -1 : 1,
    look = sign * 0.21;
  const handwork = [
    'write',
    'sign',
    'make',
    'price',
    'file',
    'survey',
    'pack',
    'serve',
    'pick',
    'read',
    'sample',
    'inspect',
  ].includes(a);
  const walking = a === 'pack',
    stride = t * PI * 8,
    step = walking ? 0.025 * abs(sin(stride)) : 0;
  const eyeY = 1.61 + breath + step,
    lean = handwork ? 0.045 * beat : 0;
  const theta = look + (handwork ? 0.145 : 0.29) * sin(t * 5 + phase) * 0.63 + (extra ? 0.29 * sign : 0);
  const nod = (handwork ? 0.11 : 0.01) + 0.072 * sin(phase + 13 * t) + 0.133 * beat;
  const performance = reaction(shot, t, role, handwork);
  for (const side of [-1, 1]) {
    const swing = walking ? 0.155 * side * cos(stride) : 0;
    const lift = walking ? 0.081 * max(0, -side * sin(stride)) : 0;
    const ankle: V = [x + 0.123 * side + swing, 0.08 + lift, z],
      knee: V = [x + 0.118 * side + 0.6 * swing, 0.48 + lift, z + 0.05 + lift];
    rod(ankle, knee, 0.083, ink, 0.091);
    rod(knee, [x + 0.101 * side, 0.876, z], 0.094, ink, 0.115);
    ball(...knee, 0.092, 0.092, 0.099, ink);
    ball(ankle[0], 0.075 + lift, z + 0.042, 0.105, 0.074, 0.17, 0x351e1c);
  }
  rod([x, 0.79, z], [x, 1.255 + breath, z + lean], 0.214, jacket, 0.244, 24);
  ball(x, 1.247 + breath, z + lean, 0.294, 0.14, 0.195, jacket, 20);
  rod([x, 1.24, z + lean], [x, 1.51, z + lean], 0.083, skin, 0.074);
  rod([x, 1.254 + breath, z + lean], [x, 1.393 + breath, z + lean], 0.15, cream, 0.104, 20);
  for (let i = 0; i < 3; i++) ball(x, 1.04 + i * 0.079 + breath, z + 0.238 + lean, 0.015, 0.015, 0.012, brass, 8);
  if (['serve', 'make', 'pack', 'pick', 'inspect'].includes(a)) {
    box(x, 1.068, z + 0.236 + lean, 0.35, 0.404, 0.032, role % 2 ? 0x3c5159 : 0xc79a61);
    for (const d of [-1, 1])
      rod([x + d * 0.146, 1.27, z + 0.249 + lean], [x + d * 0.13, 1.356, z + 0.111 + lean], 0.016, walnut);
    box(x, 1.089, z + 0.258 + lean, 0.227, 0.09, 0.01, walnut);
  }
  g.face(x, eyeY, z + lean, 0.247, theta, nod, performance.blink, role, performance, shot.highlands);
  if (role % 3 === 2) {
    // A short close beard and cap distinguish the porter from the other staff.
    const dx = sin(theta),
      dz = cos(theta);
    ball(x + dx * 0.093, eyeY - 0.209, z + lean + 0.093 * dz, 0.141, 0.069, 0.106, 0x593628, 16);
    ball(x, eyeY + 0.213, z + lean, 0.276, 0.133, 0.267, jacket, 20);
    ball(x + dx * 0.13, eyeY + 0.176, z + lean + 0.13 * dz, 0.287, 0.022, 0.22, jacket, 18);
  }
  if (role === 1 || role === 4) ball(x - 0.08 * sin(theta), eyeY + 0.085, z - 0.211, 0.178, 0.19, 0.154, 0x3f231e, 16);
  if (role === 3)
    for (const d of [-1, 1]) {
      const dx = 0.18 * d * cos(theta);
      ball(x + dx, eyeY - 0.126, z + lean - 0.11 - d * 0.18 * sin(theta), 0.128, 0.28, 0.129, 0x88432e, 16);
    }
  const hand = (side: number, p: V, closed = false) => {
    const root: V = [x + side * 0.237, 1.27 + breath, z + lean];
    const delta: V = [p[0] - root[0], p[1] - root[1], p[2] - root[2]];
    const axis = unit(...delta),
      bend = unit(...cross(cross(axis, [side * 0.53, -1, -0.3]), axis));
    const h = sqrt(max(0.001, 0.328 ** 2 - (delta[0] ** 2 + delta[1] ** 2 + delta[2] ** 2) / 4));
    const elbow: V = [
      root[0] + delta[0] / 2 + h * bend[0],
      root[1] + delta[1] / 2 + h * bend[1],
      root[2] + delta[2] / 2 + h * bend[2],
    ];
    const wrist: V = [p[0] * 0.8 + elbow[0] * 0.2, p[1] * 0.8 + elbow[1] * 0.2, p[2] * 0.8 + elbow[2] * 0.2];
    ball(...root, 0.098, 0.101, 0.099, jacket);
    rod(root, elbow, 0.1, jacket, 0.077);
    ball(...elbow, 0.078, 0.078, 0.078, jacket);
    rod(elbow, wrist, 0.079, jacket, 0.064);
    rod(wrist, p, 0.062, cream, 0.046);
    ball(...p, 0.063, 0.055, 0.067, skin);
    const gripping =
      ['pack', 'read', 'brief', 'file'].includes(a) ||
      (closed && handwork && a !== 'price') ||
      (closed && (a === 'bid' || a === 'call')) ||
      (side < 0 && a === 'teach');
    const tilt = a === 'price' ? -0.63 : a === 'listen' ? 0.34 * performance.curl : -0.06;
    for (let i = 0; i < 4; i++) {
      const grip =
        a === 'price' && i === 0
          ? 0.02
          : gripping
            ? 0.8 + 0.08 * performance.curl
            : 0.17 + i * 0.063 + 0.27 * performance.curl;
      const { knuckle, joint, tip } = finger(p, side, i, grip, tilt);
      rod(knuckle, joint, 0.013, skin, 0.012, 8);
      ball(...joint, 0.012, 0.012, 0.012, skin, 8);
      rod(joint, tip, 0.012, skin, 0.0095, 8);
      ball(...tip, 0.0095, 0.0095, 0.0095, skin, 8);
    }
    const thumb: V = [p[0] - side * 0.037, p[1] + 0.036, p[2] - 0.019];
    const pad: V = [p[0] - side * 0.078, p[1] + 0.055, p[2] + (gripping ? 0.015 : -0.032)];
    rod(thumb, pad, 0.023, skin, 0.016, 8);
    ball(...pad, 0.016, 0.016, 0.016, skin, 8);
  };
  const y = 1.02,
    front = z + 0.523;
  let left: V = [x - 0.294, y, front],
    right: V = [x + 0.267, y, front];
  if ((extra && shot.action === 'bid') || a === 'bid' || a === 'pick' || a === 'teach') {
    left = [x - 0.31, 0.757, z + 0.151];
    right = [x + 0.31, 0.763, z + 0.158];
  }
  if (extra && shot.action === 'bid') {
    right = [x + 0.161, 0.944 + 0.026 * sin(t * 5), z + 0.313];
  } else if (a === 'bid') {
    const lift = min(1, max(0, (t - 0.11) * 4)) * min(1, max(0, (0.94 - t) * 5));
    const arm = lift * lift * (3 - 2 * lift);
    right = [x + 0.394, 1.12 + arm * 0.553, front - 0.2 * arm];
    const [u, v, w] = right;
    rod([u, v - 0.07, w], [u, v + 0.286, w], 0.018, walnut);
    rod([u, v + 0.237, w], [u, v + 0.237, w + 0.034], 0.157, brass, 0.157, 28);
    rod([u, v + 0.237, w + 0.034], [u, v + 0.237, w + 0.04], 0.143, cream, 0.143, 28);
    for (const d of [-1, 1]) box(u + d * 0.032, v + 0.237, w + 0.046, 0.024, 0.123, 0.008, ink);
  } else if (a === 'pack') {
    const center = x + 0.022 * cos(stride),
      h = 1.11 + step;
    left = [center - 0.257, h, front];
    right = [center + 0.257, h, front];
    crate(g, center, h, front, 0.7);
  } else if (a === 'call') {
    right = [x + 0.258, eyeY - 0.08, z + 0.117 + lean];
    box(right[0] - 0.02, right[1], right[2], 0.058, 0.26, 0.115, ink);
  } else if (a === 'write' || a === 'sign' || a === 'survey') {
    const pen = x + 0.082 + 0.11 * sin(t * 5) + 0.009 * sin(83 * t);
    right = [pen + 0.09, 1.054, front + 0.027 * sin(t * 17)];
    papers(g, x, 0.96, front + 0.015);
    rod([pen, 0.985, right[2]], [pen + 0.145, 1.174, right[2]], 0.012, ink);
    ball(pen, 0.985, right[2], 0.013, 0.013, 0.013, brass, 8);
  } else if (a === 'read' || a === 'file' || a === 'brief') {
    const h = 1.184 + 0.082 * beat + 0.018 * sin(t * 10);
    left = [x - 0.239, h, front];
    right = [x + 0.239, h, front];
    box(x, h, front, 0.447, 0.309, 0.024, a === 'file' ? 0x985938 : cream, 0, -0.24);
    if (a !== 'file')
      for (let j = -2; j <= 2; j++) box(x, h + 0.038 * j, front + 0.016 - j * 0.009, 0.276, 0.008, 0.008, 0x806453);
  } else if (a === 'sample' && shot.wineStory) {
    // Lift the stem, circle the glass and set it back down.
    const lift = beat * (0.33 + 0.012 * sin(16 * t));
    right = [x + 0.358 + beat * 0.056 * cos(21 * t), 1.057 + lift, front + beat * 0.043 * sin(21 * t)];
    const [u, h, w] = right;
    const stem = u - 0.053;
    rod([stem, h - 0.101, w], [stem, h - 0.09, w], 0.083, cream, 0.065, 24);
    rod([stem, h - 0.09, w], [stem, h + 0.078, w], 0.012, cream);
    rod([stem, h + 0.078, w], [stem, h + 0.15, w], 0.024, 0x6e1635, 0.106, 24);
    rod([stem, h + 0.15, w], [stem, h + 0.238, w], 0.106, 0xa41d43, 0.093, 24);
    rod([stem, h + 0.238, w], [stem, h + 0.246, w], 0.095, cream, 0.094, 24);
    rod([stem, h + 0.246, w], [stem, h + 0.248, w], 0.086, 0x591432, 0.086, 24);
    ball(stem + 0.038, h + 0.183, w + 0.092, 0.009, 0.035, 0.007, cream);
  } else if (a === 'inspect' || a === 'sample' || a === 'serve') {
    right = [x + 0.371 + 0.048 * beat, 1.102 + beat * (a === 'serve' ? 0.12 : 0.19), front - 0.043 * beat];
    if (shot.wineStory && (a !== 'serve' || /wine|glass|bottle|pour|dinner/i.test(shot.words))) {
      bottle(g, right[0] - 0.111, right[1] - 0.121, right[2], 0.78, role === 1);
    } else cup(g, right[0] - 0.142, right[1] - 0.08, right[2]);
  } else if (a === 'make' || a === 'pick') {
    right = [x + 0.217 - 0.102 * beat, y + 0.13 + 0.108 * beat, front];
    const col = a === 'pick' ? 0x569256 : brass;
    if (shot.forest === 'nursery') {
      const px = right[0] - 0.115,
        py = right[1] - 0.103;
      rod([px, py, front], [px, py + 0.18, front], 0.067, 0xc26b41, 0.096, 16);
      ball(px, py + 0.18, front, 0.094, 0.013, 0.094, 0x673827);
      sapling(g, px, py + 0.184, front, t, 0.223);
    } else {
      ball(right[0] - 0.112, right[1], front, 0.083, 0.08, 0.061, col);
      if (a === 'pick') ball(right[0] - 0.145, right[1] + 0.077, front, 0.044, 0.035, 0.019, 0x96bf4a);
    }
  } else if (a === 'price') {
    box(x, 0.998, front + 0.081, 0.39, 0.102, 0.268, ink);
    for (let i = -1; i <= 1; i++)
      for (let j = 0; j < 4; j++)
        box(x + i * 0.083, 1.056, front + j * 0.055, 0.057, 0.012, 0.041, i === 1 ? brass : cream);
    right = [x + 0.126 + sin(t * 14) * 0.073, 1.121 + 0.031 * cos(t * 36), front + 0.063];
  } else if (a === 'teach') {
    left = [x - 0.632, 1.35 + 0.198 * sin(PI * t), z + 0.169];
    rod(left, [left[0] - 0.47, left[1] + 0.33, z - 0.51], 0.012, walnut);
  } else {
    const v = extra ? 0.081 : 0.187;
    left = [x - 0.254 - 0.07 * beat, 1.022 + beat * v, front + 0.01 * sin(9 * t)];
    right = [x + 0.26 + 0.076 * beat, 1.026 + v * (1 + sin(12 * t)) * 0.48, front - 0.07 * beat];
  }
  hand(-1, left);
  hand(1, right, true);
}

export function sapling(g: Camera, x: number, y: number, z: number, t: number, h: number) {
  const sway = 0.055 * sin(t * 6 + x * 9);
  g.rod([x, y, z], [x + sway * h, y + h, z], h * 0.029, 0x4b702b, 0.009 * h, 8);
  for (let j = 0; j < 6; j++) {
    const d = j % 2 ? 1 : -1,
      k = 0.36 + 0.12 * j;
    const base: V = [x + sway * h * k, y + h * k, z];
    const tip: V = [base[0] + h * d * 0.29, base[1] + h * (0.13 + 0.055 * sin(t * 8 + j)), z + 0.065 * h * cos(j)];
    const middle: V = [(base[0] + tip[0]) * 0.5, (base[1] + tip[1]) * 0.5, (base[2] + tip[2]) * 0.5];
    const color = [0x39723c, 0x679632, 0xb4ca45][j >> 1];
    g.rod(base, middle, 0.008 * h, color, 0.08 * h, 8);
    g.rod(middle, tip, 0.08 * h, color, 0.002 * h, 8);
    g.rod([base[0], base[1], z + 0.01 * h], [middle[0], middle[1], middle[2] + 0.08 * h], 0.006 * h, 0xd7db81);
  }
}
