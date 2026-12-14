import sharp from 'sharp';
import type { Shot } from '../documentary-shots';

export function exterior(shot: Shot) {
  return ['bank', 'estate', 'vineyard', 'city', 'road'].includes(shot.motif);
}

// Out-of-focus scenery behind the focus plane. Drawn once, independent of the moving subjects.
export async function scenery(shot: Shot) {
  let seed = shot.seed;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const outside = exterior(shot);
  const cellar = ['wine', 'table', 'warehouse'].includes(shot.motif);
  let shapes = '';
  function rect(x: number, y: number, w: number, h: number, color: string, o = 1) {
    shapes +=
      '<rect x="' +
      x +
      '" y="' +
      y +
      '" width="' +
      w +
      '" height="' +
      h +
      '" fill="' +
      color +
      '" opacity="' +
      o +
      '"/>';
  }
  function dot(x: number, y: number, r: number, color: string, o = 1) {
    shapes += '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + color + '" opacity="' + o + '"/>';
  }
  rect(0, 0, 1280, 720, 'url(#sky)');
  if (outside) {
    for (let i = 0; i < 22; i++) dot(random() * 1280, random() * 225, random() * 65 + 20, '#fff6e3', 0.13);
    for (let i = 0; i < 3; i++) {
      for (let x = -40; x < 1360; x += 20) {
        const y = 320 + i * 58 + Math.sin(x * 0.006 + i) * 56 + random() * 23;
        rect(x, y, 32, 420, ['#8a8b97', '#536875', '#32484a'][i]);
      }
    }
    for (let i = 0; i < 100; i++) {
      const x = random() * 1280;
      dot(x, 475 + random() * 75, 14 + random() * 54, random() > 0.7 ? '#967044' : '#183735', 0.67);
    }
  } else {
    for (let i = 0; i < 10; i++) {
      const x = i * 155 - 55;
      rect(x, 0, 16, 600, '#1b1420');
      for (let j = 0; j < 5; j++) {
        const y = 22 + j * 118;
        for (let k = 0; k < 6; k++) {
          const c = ['#944a2e', '#41242a', '#1c262a', '#0d1c24', '#644030'][Math.floor(random() * 5)];
          const h = 55 + random() * 45;
          rect(x + 21 + k * 22, y + 106 - h, 18, h, c);
          rect(x + 21 + k * 22, y + 94, 18, 4, '#e29d4f', 0.4);
          if (cellar) rect(x + 26 + k * 22, y + 82 - h, 7, 35, c);
        }
        rect(x + 16, y + 106, 140, 12, '#20151a');
      }
    }
    const left = shot.emphasis ? 450 : 70;
    rect(left, -10, 290, 400, '#ffc485', 0.7);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) rect(left + i * 77, j * 96 - 12, 60, 80, '#ffefce', 0.86);
    for (let i = 0; i < 5; i++) rect(left + i * 75 - 10, -10, 14, 425, '#3c2f31');
    for (let i = 0; i < 5; i++) rect(left - 10, i * 96 - 25, 307, 13, '#30212a');
    for (let i = 0; i < 3; i++) rect(left - 25 + i * 75, 380, 90, 160, '#281d22');
  }
  rect(0, 0, 1280, 720, 'url(#sun)');
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720"><defs><linearGradient id="sky" x2="0%" y2="100%"><stop stop-color="' +
    (outside ? '#466b91' : '#20212c') +
    '"/><stop offset="0.57" stop-color="' +
    (outside ? '#ffdeb0' : '#633b31') +
    '"/></linearGradient><radialGradient id="sun" cx="' +
    (shot.emphasis ? 48 : 20) +
    '%" cy="25%" r="50%"><stop stop-color="#ffe2b5" stop-opacity=".95"/><stop offset="1" stop-color="#fe8a32" stop-opacity="0"/></radialGradient></defs>' +
    shapes +
    '</svg>';
  const bg = await sharp(Buffer.from(svg))
    .flatten()
    .blur(outside ? 13 : 18)
    .raw()
    .toBuffer();
  for (let i = 0; i < 65; i++) {
    const x = Math.floor(random() * 1280),
      y = Math.floor(random() * 480);
    const r = Math.floor(3 + random() * 16),
      a = random() * (outside ? 0.1 : 0.47);
    for (let j = -r; j <= r; j++)
      for (let k = -r; k <= r; k++) {
        if (x + k < 0 || x + k >= 1280 || y + j < 0 || j * j + k * k > r * r) continue;
        const p = ((y + j) * 1280 + x + k) * 3;
        const light = a * Math.min(1, (r * r - j * j - k * k) / (3 * r));
        for (let c = 0; c < 3; c++) bg[p + c] += light * ([255, 206, 135][c] - bg[p + c]);
      }
  }
  for (let y = 0, k = 0; y < 720; y++) {
    for (let x = 0; x < 1280; x++) {
      const v = 1 - 0.28 * ((x - 640) ** 2 / 409600 + (y - 360) ** 2 / 129600);
      const f = v * (shot.emphasis ? 0.09 + 0.88 * Math.min(1, (x / 605) ** 3) : 1);
      const grain = random() * 3;
      for (let c = 0; c < 3; c++) {
        bg[k] = bg[k] * f + grain + [4, 6, 11][c];
        k++;
      }
    }
  }
  return bg;
}
