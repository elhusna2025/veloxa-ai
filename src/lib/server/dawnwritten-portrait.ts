// Kopi Sore. A local, depth-tested character mesh. Coordinates are in stage
// units, so the same actor, including its eyes and hair, works at every zoom.
import type { FilmPlan } from '../dawnwritten-story';
type Point = [number, number, number];
type Vertex = [number, number, number, number, number, number];
type Color = number;
type PointAt = (u: number, v: number) => Point;
type Paint = (u: number, v: number) => Color;
type Project = (p: Point) => Point;
const { cos, sin, sqrt, PI, max, min, abs, exp } = Math;

function tint(a: Color, b: Color, k: number) {
  const t = max(0, min(1, k));
  return (
    (((a >> 16) * (1 - t) + (b >> 16) * t) << 16) |
    ((((a >> 8) & 255) * (1 - t) + ((b >> 8) & 255) * t) << 8) |
    (((a & 255) * (1 - t) + (b & 255) * t) | 0)
  );
}
const gauss = (x: number) => exp(-x * x);
const ramp = (t: number) => {
  const a = max(0, min(1, t));
  return a ** 3 * (10 + a * (-15 + 6 * a));
};

export function portraitPainter(
  width: number,
  height: number,
  pixels: Buffer,
  depth: Float32Array,
  project: Project,
  warm: boolean,
) {
  // Interpolate radiance and depth across triangles. Attribute evaluation
  // runs per vertex rather than per fragment in the CPU-only worker.
  function triangle(a: Vertex, b: Vertex, c: Vertex) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      ex = c[0] - a[0],
      ey = c[1] - a[1];
    const det = dx * ey - dy * ex;
    if (abs(det) < 0.00001) return;
    const x0 = max(0, Math.ceil(min(a[0], b[0], c[0]))),
      x1 = min(width - 1, max(a[0], b[0], c[0]));
    const y0 = max(0, Math.ceil(min(a[1], b[1], c[1]))),
      y1 = min(height - 1, max(a[1], b[1], c[1]));
    if (x0 > x1 || y0 > y1) return;
    const du = ey / det,
      dv = -dy / det;
    for (let y = y0; y <= y1; y++) {
      let u = (x0 - a[0]) * du - ((y - a[1]) * ex) / det;
      let v = (x0 - a[0]) * dv + ((y - a[1]) * dx) / det;
      for (let x = x0, i = y * width + x; x <= x1; x++, i++, u += du, v += dv) {
        const w = 1 - u - v;
        if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
        const z = a[2] * w + b[2] * u + c[2] * v;
        if (z < depth[i]) continue;
        depth[i] = z;
        pixels[3 * i] = a[3] * w + b[3] * u + c[3] * v;
        pixels[3 * i + 1] = a[4] * w + b[4] * u + c[4] * v;
        pixels[3 * i + 2] = a[5] * w + b[5] * u + c[5] * v;
      }
    }
  }
  function mesh(cols: number, rows: number, fn: PointAt, color: Color | Paint, gloss = 0.12) {
    const stride = cols + 1,
      pts: Point[] = [],
      verts: Vertex[] = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) pts.push(fn(i / cols, j / rows));
    for (let j = 0, k = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++, k++) {
        const p = pts[k],
          a = pts[i ? k - 1 : k],
          b = pts[i < cols ? k + 1 : k];
        const c = pts[j ? k - stride : k],
          d = pts[j < rows ? k + stride : k];
        const x = b[0] - a[0],
          y = b[1] - a[1],
          z = b[2] - a[2];
        const l = d[0] - c[0],
          m = d[1] - c[1],
          n = d[2] - c[2];
        let X = y * n - z * m,
          Y = z * l - x * n,
          Z = x * m - y * l;
        const scale = (Z < 0 ? -1 : 1) / (sqrt(X * X + Y * Y + Z * Z) || 1);
        X *= scale;
        Y *= scale;
        Z *= scale;
        const rgb = typeof color === 'number' ? color : color(i / cols, j / rows);
        const diffuse = max(0, -0.5 * X - 0.55 * Y + 0.65 * Z);
        const edge = max(0, 0.89 * X - 0.46 * Y) * (1 - Z) ** 2;
        const spec = max(0, -0.29 * X - 0.31 * Y + 0.905 * Z) ** 32 * gloss;
        const key = gloss < 0 ? 1 : 0.58 + 0.53 * diffuse - 0.102 * Y;
        const rim = gloss < 0 ? 0 : edge * 236;
        const [px, py, pz] = project(p);
        const vertex: Vertex = [
          px,
          py,
          pz,
          min(255, (rgb >> 16) * key + rim + 218 * max(0, spec)),
          min(255, ((rgb >> 8) & 255) * key + rim * 0.77 + 198 * max(0, spec)),
          min(255, (rgb & 255) * (key + (warm ? 0 : 0.106)) + rim * (warm ? 0.41 : 1) + 180 * max(0, spec)),
        ];
        verts.push(vertex);
        if (i && j) {
          triangle(verts[k - stride - 1], verts[k - stride], vertex);
          triangle(verts[k - stride - 1], vertex, verts[k - 1]);
        }
      }
  }
  function oval(
    transform: (x: number, y: number, z: number) => Point,
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
    color: Color,
    gloss = 0.12,
    rot = 0,
    steps = 16,
  ) {
    mesh(
      steps,
      steps / 2,
      (u, v) => {
        const az = (2 * u - 1) * PI,
          rise = (v - 0.5) * 3.137;
        const X = a * sin(az) * cos(rise),
          Y = b * sin(rise);
        return transform(
          x + X * cos(rot) - Y * sin(rot),
          y + Y * cos(rot) + X * sin(rot),
          z + c * cos(az) * cos(rise),
        );
      },
      color,
      gloss,
    );
  }

  function face(
    center: Point,
    actor: FilmPlan['lead'],
    tone: number,
    yaw: number,
    tilt: number,
    nod: number,
    t: number,
    pain: number,
    smile: number,
    look: number,
    tear: number,
    focus: number,
  ) {
    const old = actor.hair === 'silver',
      bun = actor.hair === 'bun' || old,
      curls = actor.hair === 'curls';
    const hair = old ? 0xa99a93 : curls ? 0x271921 : 0x321c22,
      ink = 0x23141c,
      gold = 0xffbc52;
    const ca = cos(yaw),
      sa = sin(yaw),
      cr = cos(tilt),
      sr = sin(tilt),
      cn = cos(nod),
      sn = sin(nod);
    function local(x: number, y: number, z: number): Point {
      const a = x * ca + z * sa,
        b = z * ca - x * sa,
        d = y * cn + b * sn;
      return [center[0] + a * cr - d * sr, center[1] + a * sr + d * cr, center[2] + b * cn - y * sn];
    }
    const rx = bun ? 68 : 72,
      ry = 83;
    const cheek = (y: number) => rx * (1 - (0.115 * y) / ry + 0.075 * gauss((y - 23) / 21));
    const surface = (x: number, y: number, h = 0) =>
      local(x, y, 67 * sqrt(max(0.01, 1 - (x / cheek(y)) ** 2 - (y / ry) ** 2)) + h);
    function stroke(
      path: (u: number) => Point,
      radius: (u: number) => number,
      color: number,
      count = 22,
      gloss = 0.08,
    ) {
      // A tube perpendicular to the curve, including at near-vertical tangents.
      mesh(
        count,
        8,
        (u, v) => {
          const p = path(u),
            a = path(max(0, u - 0.004)),
            b = path(min(1, u + 0.004));
          const x = b[0] - a[0],
            y = b[1] - a[1],
            r = radius(u),
            s = (r * cos(2 * PI * v)) / (sqrt(x * x + y * y) || 1);
          return [p[0] - y * s, p[1] + x * s, p[2] + r * sin(2 * PI * v)];
        },
        color,
        gloss,
      );
    }
    const blush = tint(tone, 0xf1624c, 0.54);
    mesh(
      64,
      44,
      (u, v) => {
        const h = (v - 0.5) * 3.137,
          y = ry * sin(h),
          a = (u - 0.5) * 2 * PI;
        return local(cheek(y) * cos(h) * sin(a), y, 67 * cos(h) * cos(a));
      },
      (u, v) => {
        const x = (u - 0.5) * 2 * PI,
          y = ry * sin((v - 0.5) * PI);
        const blushAmount = gauss((abs(x) - 0.63) / 0.32) * gauss((y - 18) / 14);
        const shadow = 0.29 * gauss((abs(x) - 0.39) / 0.34) * gauss((y + 8) / 13) + 0.3 * ramp((-y - 31) / 29);
        return tint(tint(tone, blush, blushAmount), 0x562432, shadow);
      },
      0.094,
    );
    oval(local, 0, -39, -21, 78, 60, 64, hair, 0.22, 0, 36);
    if (bun) {
      oval(local, -23, -91, -29, 38, 40, 39, hair, 0.21, 0, 28);
      oval(local, -23, -71, -29, 39, 7, 40, 0xc24435, 0.22, 0.13, 24);
    }
    for (const side of [-1, 1]) {
      oval(local, side * rx, 5, 0, 11, 16, 11, tone);
      oval(local, side * (rx + 2), 5, 8, 5.5, 10, 3, blush);
      if (bun)
        stroke(
          (u) => local(side * (rx + 4) + 7 * cos(2 * PI * u), 24 + 9 * sin(2 * PI * u), 17),
          () => 1.48,
          gold,
          30,
          0.55,
        );
      oval(local, side * (rx - 7), -27, -5, 14, 34, 27, hair, 0.16, -side * 0.33, 24);
    }
    // Swept locks cover the temples and cast a dark band along the hairline.
    for (const side of [-1, 1]) {
      const start = bun ? 21 : -25;
      const lock = (u: number, v: number): Point => {
        const x = start + (side * 74 - start) * u - side * 10 * (1 - ramp(u / 0.22));
        const r =
          (side === (bun ? -1 : 1) ? 22 : 17) *
          (0.74 + 0.26 * sin(u * PI)) *
          (1 - 0.89 * ramp((u - 0.85) / 0.15));
        const y = -58 + 40 * u * u + r * cos(v * PI * 2) - 10 * sin(PI * u);
        return local(x, y, 36 + 14 * sin(PI * u) - 39 * u * u + r * sin(v * PI * 2));
      };
      mesh(34, 24, lock, hair, 0.22);
      for (const a of [0.128, 0.245, 0.346])
        stroke(
          (u) => lock(u, a + 0.06 * sin(PI * u)),
          (u) => 0.68 * sin(PI * u),
          tint(hair, 0xffbf88, 0.14),
          20,
          0.14,
        );
    }
    if (curls) for (let j = -3; j <= 3; j++) oval(local, j * 19, -68 + j * j * 2, 40, 20, 22, 19, hair, 0.24);
    const phase = (t + 0.49) % 3.68;
    const blink = ramp((phase - 0.97) / 0.068) * (1 - ramp((phase - 1.06) / 0.126));
    const opened = (1 - blink) * (1 - 0.29 * pain) * (1 - 0.96 * sin(PI * ramp((tear - 0.45) * 3)));
    const gaze =
      look * 3.75 +
      1.27 * sin(2.7 * t) +
      1.43 * ramp((phase - 1.03) / 0.12) * (1 - ramp((phase - 1.58) / 0.09));
    for (const side of [-1, 1]) {
      const x0 = side * 26,
        w = bun ? 17.4 : 16.7,
        h = (bun ? 13.4 : 11.6) * opened;
      const eyelid = (u: number, v: number): Point => {
        const x = 2 * u - 1,
          a = sqrt(max(0, 1 - x * x)),
          y = (1 - opened) * 3 + (v * 2 - 1) * h * a;
        return surface(x0 + x * w, y, 2 + 5.3 * a * a * (1 - (v * 2 - 1) ** 2));
      };
      // Clip the spherical iris against the actual eyelids, never squash it.
      if (h > 0.44)
        mesh(
          66,
          42,
          eyelid,
          (u, v) => {
            const x = u * 2 - 1,
              dx = x * w - gaze + side * 0.8;
            const dy = (1 - opened) * 3 + (v * 2 - 1) * h * sqrt(max(0, 1 - x * x)) - pain * 1.9 - focus;
            const r = sqrt(dx * dx + dy * dy);
            let c = tint(0xfff8ee, 0xa7766b, 0.48 * (1 - v) ** 4 + 0.21 * x * x);
            if (r < 10.8) {
              const iris = tint(0x402122, 0xbb7139, 0.42 + 0.044 * dy + 0.074 * sin(39 * Math.atan2(dy, dx)));
              const ring = tint(tint(0x160f18, iris, ramp((r - 5.5) / 1.3)), 0x28151b, ramp((r - 8.3) / 1.3));
              c = tint(ring, c, ramp((r - 9.55) / 1.25));
            }
            c = tint(c, 0xffffff, ramp((7.5 - ((dx + 3.1) ** 2 + (dy + 4.1) ** 2)) / 4.5));
            c = tint(c, 0xffedcf, ramp((2.6 - ((dx - 3.3) ** 2 + (dy - 1.8) ** 2)) / 2));
            return c;
          },
          -1,
        );
      stroke(
        (u) => eyelid(u, 0),
        (u) => 0.51 + 1.19 * sin(PI * u),
        ink,
        34,
      );
      stroke(
        (u) => eyelid(u, 1),
        (u) => 0.29 + 0.39 * sin(PI * u),
        tint(tone, ink, 0.6),
        32,
      );
      if (bun)
        for (const d of [0, 1, 2]) {
          const a = side === 1 ? 0.94 - d * 0.043 : 0.06 + d * 0.043;
          const p = eyelid(a, 0);
          stroke(
            (u) => [p[0] + side * u * 4, p[1] - u * u * (2.4 + d), p[2] + u],
            (u) => 1 - u * 0.83,
            ink,
            6,
          );
        }
      stroke(
        (u) => {
          const x = 2 * u - 1;
          return surface(
            x0 + 16 * x,
            -21 - 5 * (1 - x * x) + pain * (side * 8 * x - 2) - smile * 2.8 + side * 1.45 * sin(2.7 * t),
            3.2,
          );
        },
        (u) => (bun ? 2.4 : 3.45) * (0.25 + 0.75 * sin(PI * u) ** 0.58),
        hair,
        24,
      );
      if (old)
        stroke(
          (u) => local(x0 + 21 * cos(u * 2 * PI), 21 * sin(u * 2 * PI), 78),
          () => 1.62,
          0x563328,
          44,
          0.5,
        );
      const drop = ramp((tear - (side === 1 ? 0.35 : 0.08)) * 1.65);
      if (drop > 0) {
        const [x, y, z] = surface(x0 * (1 - 0.22 * drop), 14 + 33 * drop, 4);
        oval((a, b, c) => [a + x, b + y, c + z], 0, 0, 0, 3.5 * sqrt(drop), 5 * sqrt(drop), 3, 0x94cfe7, 0.88);
      }
    }
    if (old)
      stroke(
        (u) => local(12 * u - 6, -3 * sin(PI * u), 78),
        () => 1.55,
        0x563328,
        12,
      );
    oval(local, 0, 8, 65, bun ? 5 : 7, 12, 6, tone, 0.09);
    oval(local, 0, 15, 69, bun ? 7 : 9, 6.5, 8, blush, 0.18, 0, 24);
    for (const s of [-1, 1]) {
      oval(local, 3.9 * s, 18, 75, 1.29, 0.85, 1, 0x8c4532);
      if (!old)
        for (const [x, y] of [
          [31, 19],
          [36, 16],
          [40, 20],
        ])
          oval(surface, x * s, y, 1, 0.85, 0.8, 0.66, tint(tone, ink, 0.46), 0, 0, 8);
    }
    const joy = max(0, smile),
      half = 13 + 5.6 * smile + pain * 2;
    const gap = 1 + joy * 5.25 + 1.36 * pain * (1 + sin(5 * t));
    const lips = (u: number, v: number): Point => {
      const x = u * 2 - 1;
      return surface(half * x, 37 - 7.5 * smile * x * x + gap * (2 * v - 1) * (1 - x * x), 1.35);
    };
    mesh(
      32,
      14,
      lips,
      (u, v) => (v < 0.32 && joy > 0.34 ? 0xfff1da : v > 0.63 + 2 * (u - 0.5) ** 2 ? 0xd86763 : 0x491b29),
      -1,
    );
    stroke(
      (u) => lips(u, 0),
      (u) => 0.44 + sin(PI * u) * 0.86,
      0x823130,
    );
    stroke(
      (u) => lips(u, 1),
      (u) => 0.34 + sin(PI * u) * 1.33,
      0xbf5344,
    );
  }
  function tube(a: Point, b: Point, start: number, end: number, color: number) {
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2];
    const len = sqrt(x * x + y * y + z * z) || 1;
    const lateral = sqrt(x * x + y * y);
    const X = lateral ? -y / lateral : 1,
      Y = lateral ? x / lateral : 0;
    const l = (-z * Y) / len,
      m = (z * X) / len,
      n = (x * Y - y * X) / len;
    mesh(
      28,
      6,
      (u, v) => {
        const r = (start + (end - start) * v) * (1 + 0.055 * sin(v * PI));
        const s = r * sin(2 * PI * u),
          c = r * cos(2 * PI * u);
        return [a[0] + x * v + X * s + l * c, a[1] + y * v + Y * s + m * c, a[2] + z * v + n * c];
      },
      color,
      0.058,
    );
  }

  function costume(x: number, y: number, cloth: number, tone: number, trim: number) {
    const at = (a: number, b: number, c: number): Point => [x + a, y + b, c];
    // A fitted shirt, contrast bib, two shoulder straps and a stitched pocket.
    const base = tint(cloth, 0xffe1af, 0.24);
    const bib = tint(cloth, 0x191835, 0.38);
    const radius = (v: number) => 62 + 13 * gauss((v - 0.22) / 0.13) + 11 * v - 35 * gauss(v / 0.095);
    const zAt = (a: number, v: number) =>
      -8 + 51 * sqrt(max(0.04, 1 - (a / radius(v)) ** 2)) * (0.64 + 0.36 * ramp(v / 0.29));
    tube(at(0, -36, 0), at(0, 28, 0), 20, 23, tone);
    mesh(
      46,
      36,
      (u, v) => {
        const theta = (u - 0.5) * 2 * PI;
        return at(radius(v) * sin(theta), v * 190, -8 + 51 * cos(theta) * (0.64 + 0.36 * ramp(v / 0.29)));
      },
      (u, v) => (v < 0.045 ? trim : tint(base, 0xffffff, 0.036 * cos(29 * u))),
      0.04,
    );
    mesh(
      32,
      24,
      (u, v) => {
        const a = (u - 0.5) * (89 + 36 * v),
          b = 0.32 + 0.68 * v;
        return at(a, 190 * b, zAt(a, b) + 2);
      },
      (u, v) => (v < 0.022 || v > 0.97 ? tint(bib, base, 0.6) : bib),
      0.04,
    );
    for (const k of [-1, 1]) {
      mesh(
        10,
        24,
        (u, v) => {
          const a = k * (45 - 12 * v) + (u - 0.5) * 12,
            b = 0.073 + 0.315 * v;
          return at(a, b * 190, zAt(a, b) + 4 + sin(u * PI));
        },
        (u) => (u < 0.14 || u > 0.86 ? tint(cloth, 0xffe2b9, 0.6) : bib),
        0.06,
      );
      oval(at, 34 * k, 67, zAt(34, 0.35) + 5, 4.4, 4.4, 2.6, 0xedaf53, 0.68);
    }
    mesh(
      20,
      8,
      (u, v) => {
        const a = (u - 0.5) * 55,
          b = 91 + v * (34 + 5 * sin(u * PI));
        return at(a, b, zAt(a, b / 190) + 4);
      },
      (u, v) =>
        v < 0.13 || u < 0.04 || u > 0.96 || v > 0.93 ? tint(base, 0xffd38e, 0.37) : tint(bib, base, 0.21),
      0.04,
    );
  }
  return { face, mesh, tube, costume };
}
