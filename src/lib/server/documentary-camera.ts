// Software camera for the server. Metres, Y up, +Z toward the audience.
// Scanline depth and interpolated vertex lighting keep the cast smooth without a GPU.
import type { reaction } from './documentary-performance';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { width as W, height as H } from './documentary-stage';
const { max, min, sin, cos, PI, sqrt } = Math;
export type V = [number, number, number];
type Vertex = [number, number, number, number, number, number];
type Surface = { kind: number; cols: number; rows: number; v: number[][] };
let head: Promise<Surface[]> | undefined;
export function studioHead() {
  return (head ??= readFile(join(process.cwd(), 'src/lib/server/dawnwritten/studio-head.bin')).then((b) => {
    const out: Surface[] = [];
    for (let p = 0; p < b.length;) {
      const kind = b[p++],
        cols = b[p++],
        rows = b[p++],
        v = [];
      for (let i = 0; i < cols * rows; i++, p += 12)
        v.push([
          b.readInt16LE(p) / 16000,
          b.readInt16LE(p + 2) / 16000,
          b.readInt16LE(p + 4) / 16000,
          b.readInt8(p + 6) / 127,
          b.readInt8(p + 7) / 127,
          b.readInt8(p + 8) / 127,
          b[p + 9],
          b[p + 10],
          b[p + 11],
        ]);
      out.push({ kind, cols, rows, v });
    }
    if (out.length !== 62) throw Error('Model pemeran tidak lengkap.');
    return out;
  }));
}
export const unit = (x: number, y: number, z: number): V => {
  const s = 1 / (sqrt(x * x + y * y + z * z) || 1);
  return [x * s, y * s, z * s];
};
export const cross = ([x, y, z]: V, [a, b, c]: V): V => [y * c - z * b, z * a - x * c, x * b - y * a];
const clamp = (x: number) => min(255, max(0, x));
const circle = Array.from({ length: 41 }, (_, n) =>
  Array.from({ length: n + 1 }, (_, i) => [sin((i * 2 * PI) / n), cos((i * 2 * PI) / n)]),
);
let kernel: WebAssembly.Module | undefined;
export function camera(model: Surface[], sky: Buffer) {
  kernel ??= new WebAssembly.Module(readFileSync(join(process.cwd(), 'src/lib/server/dawnwritten/frame.wasm')));
  const {
    memory,
    triangle,
    defocus,
    finish: grade,
  } = new WebAssembly.Instance(kernel).exports as {
    memory: WebAssembly.Memory;
    triangle: (...points: number[]) => void;
    defocus: (radius: number) => void;
    finish: (warm: number, distance: number) => void;
  };
  const image = Buffer.from(memory.buffer, 0, W * H * 3),
    depth = new Float32Array(memory.buffer, 3 * W * H, W * H);
  function finish(warm: number) {
    grade(warm, distance);
    return image;
  }
  let ca = 1,
    sa = 0,
    cp = 1,
    sp = 0,
    tx = 0,
    ty = 0,
    tz = 0,
    distance = 5,
    focal = 1100;
  function begin(target: V, radius: number, yaw: number, tilt: number, lens: number) {
    [tx, ty, tz] = target;
    distance = radius;
    ca = cos(yaw);
    sa = sin(yaw);
    cp = cos(tilt);
    sp = sin(tilt);
    focal = lens;
    depth.fill(0);
    sky.copy(image);
  }
  function vertex(x: number, y: number, z: number, r: number, g: number, b: number): Vertex {
    x -= tx;
    y -= ty;
    z -= tz;
    const a = x * ca - z * sa,
      d = z * ca + x * sa,
      inv = 1 / (distance - d * cp - y * sp);
    const haze = min(0.68, max(0, (distance - 1 / inv - 2) * 0.039));
    return [
      W * 0.5 + focal * a * inv,
      H * 0.5 - focal * (y * cp - d * sp) * inv,
      inv,
      clamp(r + (189 - r) * haze),
      clamp(g + (182 - g) * haze),
      clamp(b + (165 - b) * haze),
    ];
  }
  function tri(a: Vertex, b: Vertex, c: Vertex) {
    if (a[2] <= 0 || b[2] <= 0 || c[2] <= 0) return;
    if (a[1] > b[1]) [a, b] = [b, a];
    if (a[1] > c[1]) [a, c] = [c, a];
    if (b[1] > c[1]) [b, c] = [c, b];
    if (c[1] <= 0 || a[1] >= H || c[1] - a[1] < 1e-6) return;
    triangle(
      a[0],
      a[1],
      a[2],
      a[3],
      a[4],
      a[5],
      b[0],
      b[1],
      b[2],
      b[3],
      b[4],
      b[5],
      c[0],
      c[1],
      c[2],
      c[3],
      c[4],
      c[5],
    );
  }
  function point(x: number, y: number, z: number, col: number, light: number, rim = 0) {
    return vertex(
      x,
      y,
      z,
      (col >> 16) * light + rim,
      ((col >> 8) & 255) * light + rim * 0.74,
      (col & 255) * (0.88 * light + 0.12) + rim * 0.45,
    );
  }
  function quad(a: Vertex, b: Vertex, c: Vertex, d: Vertex) {
    tri(a, b, c);
    tri(a, c, d);
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, col: number, yaw = 0, tilt = 0) {
    const cc = cos(yaw),
      ss = sin(yaw),
      ct = cos(tilt),
      st = sin(tilt);
    const corner = (a: number, b: number, c: number, k: number) => {
      const dx = w * a * 0.5,
        dy = h * b * 0.5,
        dz = d * c * 0.5;
      const q = dy * st + dz * ct;
      return point(x + dx * cc + q * ss, y + dy * ct - dz * st, z + q * cc - dx * ss, col, k * (b > 0 ? 1.05 : 0.88));
    };
    function face(k: number, ...ids: number[]) {
      const p = ids.map((i) => corner(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1, k));
      quad(p[0], p[1], p[2], p[3]);
    }
    const dx = tx + distance * sa * cp - x,
      dy = ty + distance * sp - y,
      dz = tz + distance * ca * cp - z;
    const localZ = dx * ss + dz * cc;
    if (localZ * ct - dy * st > 0) face(1 - 0.29 * ss, 4, 5, 7, 6);
    else face(0.67 + 0.29 * ss, 0, 1, 3, 2);
    if (dx * cc - dz * ss < 0) face(1.13 - 0.16 * ss, 0, 4, 6, 2);
    else face(0.69 + 0.16 * ss, 1, 5, 7, 3);
    if (localZ * st + dy * ct > 0) face(1.19, 2, 3, 7, 6);
    else face(0.5, 0, 1, 5, 4);
  }
  function grid(points: Vertex[], cols: number) {
    for (let i = cols; i < points.length; i++)
      if (i % cols) quad(points[i - cols - 1], points[i - cols], points[i], points[i - 1]);
  }
  function ball(x: number, y: number, z: number, w: number, h: number, d: number, col: number, n = 12) {
    const pts: Vertex[] = [];
    for (let j = 0; j <= n / 2; j++) {
      const theta = PI * (j / (n / 2) - 0.5),
        ny = sin(theta),
        k = cos(theta);
      for (const [a, b] of circle[n]) {
        const nx = k * a,
          nz = k * b,
          l = max(0, -0.62 * nx + 0.58 * ny + 0.5 * nz);
        pts.push(
          point(
            x + w * nx,
            y + h * ny,
            z + d * nz,
            col,
            0.57 + 0.55 * l + 0.12 * ny,
            55 * max(0, 0.72 * nx + 0.61 * ny - 0.38 * nz) ** 3,
          ),
        );
      }
    }
    grid(pts, n + 1);
  }
  function rod(a: V, b: V, r: number, col: number, q = r, n = 12) {
    const axis = unit(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const u = unit(...cross(axis, Math.abs(axis[2]) > 0.94 ? [0, 1, 0] : [0, 0, 1])),
      v = cross(axis, u);
    const top = point(...b, col, 1.14),
      bottom = point(...a, col, 0.62);
    let prev: Vertex | undefined, last: Vertex | undefined;
    for (const [s, c] of circle[n]) {
      const x = u[0] * s + v[0] * c,
        y = u[1] * s + v[1] * c,
        z = u[2] * s + v[2] * c;
      const light = 0.64 + 0.48 * max(0, -x * 0.74 + y * 0.53 + z * 0.4),
        spec = 35 * max(0, -x * 0.45 + y * 0.18 + z * 0.87) ** 12;
      const p = point(a[0] + x * r, a[1] + y * r, a[2] + z * r, col, light, spec),
        t = point(b[0] + x * q, b[1] + y * q, b[2] + z * q, col, light + 0.07, spec);
      if (prev && last) {
        quad(prev, p, t, last);
        tri(top, t, last);
        tri(bottom, p, prev);
      }
      prev = p;
      last = t;
    }
  }
  function face(
    x: number,
    y: number,
    z: number,
    s: number,
    yaw: number,
    nod: number,
    blink: number,
    role: number,
    expression?: ReturnType<typeof reaction>,
    localCast = false,
  ) {
    const ct = cos(yaw),
      st = sin(yaw),
      cn = cos(nod),
      sn = sin(nod);
    const dark = role % 3 === 1,
      man = role % 3 === 2;
    for (const { kind, cols, v } of model) {
      if (kind === 5 && man) continue;
      const pts: Vertex[] = [];
      for (let j = 0; j < v.length; j++) {
        let [a, b, c, nx, ny, nz, r, g, blue] = v[j];
        if (expression) {
          // Move the skin and lips together, tapering the displacement into the cheeks.
          if (kind === 2 || (kind === 0 && c > 0.4 && b < -0.28 && b > -0.71)) {
            const influence = max(0, 1 - Math.abs(b + 0.48) * 4.6) * min(1, max(0, (0.5 - Math.abs(a)) * 4.2));
            const lift = expression.smile * min(1, (a / 0.255) ** 2) * influence;
            b += lift;
            c += 0.6 * lift;
          }
          if (kind === 4 && b > 0.165) {
            const lift = expression.brow * max(0, 1.22 - 1.96 * Math.abs(a));
            b += lift;
            c -= 0.26 * lift;
          }
          if (kind === 1) {
            const center = max(0, 1 - ((Math.abs(a) - 0.347) / 0.197) ** 2);
            a += expression.gaze * center;
            b -= expression.down * center * max(0, 1 - ((b + 0.035) / 0.116) ** 2);
          }
        }
        if (kind === 1 || (kind === 4 && b < 0.104 && b > -0.23)) {
          b += (-0.054 - b) * blink;
          c -= 0.129 * blink;
        }
        if (kind === 3 || kind === 4) {
          const tint = localCast ? 0.205 : dark ? 0.29 : man ? 0.43 : 1;
          r *= tint;
          g *= tint;
          blue *= localCast ? 0.265 : dark ? 0.43 : tint;
        } else if (kind === 0 || kind === 2) {
          if (localCast) {
            const tone = [0.62, 0.53, 0.71][role % 3];
            r *= tone;
            g *= tone * 0.72;
            blue *= tone * 0.63;
          } else if (dark) {
            r *= 0.76;
            g *= 0.61;
            blue *= 0.57;
          }
          if (man && !localCast) {
            r *= 0.92;
            g *= 0.87;
            blue *= 0.8;
            a *= 1 + 0.085 * max(0, -b);
          }
        }
        const zz = b * sn + c * cn,
          nn = ny * sn + nz * cn;
        let X = nx * ct + nn * st,
          Y = ny * cn - nz * sn,
          Z = nn * ct - nx * st;
        if (X * sa + Z * ca + Y * sp < 0) {
          X = -X;
          Y = -Y;
          Z = -Z;
        }
        const key = max(0, -0.65 * X + 0.49 * Y + 0.58 * Z),
          rim = max(0, 0.81 * X + 0.47 * Y - 0.34 * Z);
        const light = 0.72 + 0.4 * key + 0.09 * Y;
        const shine = kind === 3 ? 48 * max(0, -0.31 * X + 0.28 * Y + 0.907 * Z) ** 24 : 0;
        const edge = shine + 95 * rim ** 3;
        pts.push(
          vertex(
            x + s * (a * ct + zz * st),
            y + s * (b * cn - c * sn),
            z + s * (zz * ct - a * st),
            r * light + edge,
            g * light + 0.78 * edge,
            blue * (0.9 * light + 0.1) + 0.5 * edge,
          ),
        );
      }
      grid(pts, cols);
    }
  }
  return { begin, image, box, rod, ball, face, finish, defocus };
}
export type Camera = ReturnType<typeof camera>;
