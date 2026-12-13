export type Ctx = CanvasRenderingContext2D;
export type Paint = string | CanvasGradient;
export type Point = [number, number];
export const { sin, cos, PI, abs } = Math;
export const gold = '#ffcc7e',
  ivory = '#fff1d3',
  mint = '#75dfce',
  ink = '#0c1b2b',
  coral = '#f18455';
export function ease(t: number) {
  t = Math.min(1, Math.max(0, t));
  return t * t * (3 - 2 * t);
}
export function rand(n: number) {
  const x = sin(n * 13.417 + 34.24) * 10244;
  return x - Math.floor(x);
}
export function rect(c: Ctx, x: number, y: number, w: number, h: number, color: Paint, r = 0) {
  c.fillStyle = color;
  if (!r) c.fillRect(x, y, w, h);
  else {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
}
export function oval(c: Ctx, x: number, y: number, w: number, h: number, color: Paint, angle = 0) {
  c.beginPath();
  c.ellipse(x, y, w, h, angle, 0, PI * 2);
  c.fillStyle = color;
  c.fill();
}
export function grad(c: Ctx, y1: number, y2: number, ...colors: string[]) {
  const g = c.createLinearGradient(0, y1, 0, y2);
  colors.forEach((col, i) => g.addColorStop(i / (colors.length - 1), col));
  return g;
}
export function halo(c: Ctx, x: number, y: number, r: number, color: string) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  rect(c, x - r, y - r, 2 * r, 2 * r, g);
}
export function path(c: Ctx, p: Point[], col: Paint, w = 0) {
  c.beginPath();
  for (const [x, y] of p) c.lineTo(x, y);
  if (w) {
    c.lineWidth = w;
    c.strokeStyle = col;
    c.stroke();
  } else {
    c.closePath();
    c.fillStyle = col;
    c.fill();
  }
}
export function text(
  c: Ctx,
  value: string,
  x: number,
  y: number,
  size: number,
  col: Paint = ivory,
  max = 600,
  style = 'bold',
  align: CanvasTextAlign = 'center',
) {
  c.font =
    style +
    ' ' +
    size +
    'px ' +
    (style.includes('italic') ? 'Georgia, "Times New Roman", serif' : 'Inter, Arial, sans-serif');
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillStyle = col;
  c.fillText(value, x, y, max);
}
export function wrap(c: Ctx, str: string, width: number, size: number, serif = false) {
  c.font =
    (serif ? 'italic ' : '600 ') +
    size +
    'px ' +
    (serif ? 'Georgia, "Times New Roman", serif' : 'Inter, Arial, sans-serif');
  const lines: string[] = [];
  let line = '';
  for (const word of str.trim().split(/\s+/)) {
    if (line && c.measureText(line + ' ' + word).width > width) {
      lines.push(line);
      line = '';
    }
    line += (line ? ' ' : '') + word;
  }
  if (line) lines.push(line);
  return lines;
}
export function withView(c: Ctx, x: number, y: number, s: number, draw: () => void) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  draw();
  c.restore();
}
export function bloom(c: Ctx, x: number, y: number, r: number, col: string) {
  halo(c, x, y, r * 6, col + '4d');
  oval(c, x, y, r, r, col);
  oval(c, x, y, r * 0.42, r * 0.42, '#fffde5');
}
export function mist(c: Ctx, w: number, h: number, t: number) {
  for (let j = 0; j < 260; j++) {
    const y = ((rand(j + 112) * h + t * (570 + rand(j) * 380)) % (h + 40)) - h / 2 - 20,
      x = rand(j + 45) * (w + 160) - w / 2 - y * 0.13 - 80;
    path(
      c,
      [
        [x, y],
        [x - 3, y + 23],
      ],
      j % 6 ? '#a2d6fd32' : '#bde4ff60',
      j % 9 ? 1 : 2,
    );
  }
}
