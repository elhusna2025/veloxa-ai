import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { animatedReelsStyles, resolveReelsMusic } from '../reels-style';
import { planReelsObjects, reelsObjects } from './reels-style';
import { reelsSoundtrack } from './reels-soundtrack';
import { renderReelsVideo } from './reels-renderer';

const scenes = (...titles: string[]) =>
  titles.map((textOverlay) => ({ textOverlay, voiceover: '', visualDirection: '' }));
const profile = { topic: '', description: '', audience: '' };

test('Reels picks props per scene using the current business, product and voice', () => {
  const retail = scenes('Toko Anda', 'Catat nota', 'Kasir', 'Laba bersih');
  assert.deepEqual(planReelsObjects(retail, { ...profile, topic: 'aplikasi' }, 'pop'), [
    'bag',
    'receipt',
    'cashier',
    'chart',
  ]);
  const cafe = scenes('Kopi sore', 'Mau makan?', 'Ada pertanyaan?', 'Kunjungi kami');
  cafe[2].voiceover = 'Langsung chat kami.';
  assert.deepEqual(planReelsObjects(cafe, profile, 'city'), ['coffee', 'meal', 'chat', 'pin']);
  const plain = scenes('Temukan favoritmu', 'Hari ini', 'Pilihan terbaik', 'Ayo');
  assert.equal(planReelsObjects(plain, { ...profile, category: 'Otomotif' }, 'dawn')[0], 'car');
  assert.equal(
    planReelsObjects(
      plain,
      {
        ...profile,
        category: 'Otomotif',
        topic: 'Promo akhir pekan',
        offerings: [
          { id: 'class', category: 'service', title: 'Kelas daring', highlight: '', priceLabel: '' },
        ],
      },
      'dawn',
    )[0],
    'book',
  );
  assert.equal(planReelsObjects(plain, { ...profile, topic: 'Serum' }, 'dawn')[0], 'bottle');
});

test('music defaults, opt-out and explicit overrides are independent of clip mode', () => {
  assert.equal(resolveReelsMusic('classic'), 'none');
  assert.equal(resolveReelsMusic('city'), 'pop');
  assert.equal(resolveReelsMusic('dawn'), 'funk');
  assert.equal(resolveReelsMusic('pop'), 'electro');
  assert.equal(resolveReelsMusic('pop', 'none'), 'none');
  assert.equal(resolveReelsMusic('classic', 'cinematic'), 'cinematic');
});

test('soundtrack lowers the same stereo track during speech and recovers in silence', () => {
  const voice = Buffer.alloc(4 * 24000 * 2);
  const baseline = reelsSoundtrack('pop', 4, [1, 1, 1, 1], voice);
  voice.fill(40, 48000, 96000);
  const ducked = reelsSoundtrack('pop', 4, [1, 1, 1, 1], voice);
  assert.equal(ducked.length, 4 * 48000 * 4);
  const level = (b: Buffer, t: number) => {
    let sum = 0;
    for (let i = t * 48000 * 4; i < (t + 0.25) * 48000 * 4; i += 2) sum += Math.abs(b.readInt16LE(i));
    return sum;
  };
  assert.ok(!baseline.equals(ducked));
  assert.equal(level(ducked, 0.5), level(baseline, 0.5));
  assert.ok(level(ducked, 1.5) < level(baseline, 1.5) * 0.4);
  assert.ok(level(ducked, 3.25) > level(baseline, 3.25) * 0.95);
});

test('encoder rejects unknown media before reading any files', async () => {
  const input = {
    images: Array(4).fill(Buffer.from('x')),
    pcm: Buffer.alloc(48000 * 20),
    sampleRate: 24000 as const,
  };
  await assert.rejects(
    renderReelsVideo({ ...input, style: 'city', objects: ['bag', 'car', 'book', '../fake' as never] }),
    { code: 'invalid_reels_render_input' },
  );
  await assert.rejects(renderReelsVideo({ ...input, music: '../fake' as never }), {
    code: 'invalid_reels_render_input',
  });
});

test('packaged object loops, backgrounds and preview clips match the encoder contract', () => {
  const probe = createRequire(import.meta.url)('ffprobe-static').path;
  const streams = (file: string) =>
    JSON.parse(
      execFileSync(probe, ['-v', 'error', '-show_streams', '-of', 'json', 'public/reels/' + file], {
        encoding: 'utf8',
      }),
    ).streams;
  for (const obj of reelsObjects) {
    const [s] = streams('motion/' + obj + '.mp4');
    assert.deepEqual([s.width, s.height, s.nb_frames, s.avg_frame_rate], [800, 400, '48', '25/1'], obj);
  }
  for (const key of ['streets', 'stage']) {
    const [s] = streams('motion/' + key + '.mp4');
    assert.deepEqual([s.width, s.height, s.nb_frames], [720, 1280, '50']);
  }
  for (const style of animatedReelsStyles) {
    const list = streams('demo/' + style + '.mp4');
    assert.equal(list.length, 1);
    assert.equal(list[0].width * 16, list[0].height * 9);
    assert.ok(Number(list[0].duration) > 10);
  }
  for (const track of ['pop', 'electro', 'cinematic', 'funk'])
    assert.equal(streams('audio/' + track + '.mp3')[0].codec_name, 'mp3');
});
