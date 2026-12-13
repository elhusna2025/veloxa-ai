import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  audit,
  bind,
  genres,
  layout,
  lengths,
  platforms,
  scoped,
  timing,
  variant,
  fps,
  type Brief,
} from './cinematic-ads/plan';
import { prepare, mixAdAudio } from './cinematic-ads/render';
import { adMusic } from './cinematic-ads/music';
import { score, sampleRate } from './cinematic/music';
import type { BrandVaultAsset } from './veloxa-types';
const b: Brief = {
  name: 'Shop',
  audience: 'Merchants',
  features: 'Stock and cash',
  cta: 'Get started',
  destination: '',
  genre: 'problem',
  screens: ['Stock', 'Cash'],
  language: 'en-US',
  duration: 60,
};
const story = (brief: Brief) =>
  bind(
    brief,
    layout(brief).map((_, i) => ({ headline: 'Scene ' + i, line: 'Hello ' + i })),
  );
test('ad templates and shorter cuts keep the hook, product and CTA', () => {
  for (const duration of lengths)
    for (const genre of Object.keys(genres) as Brief['genre'][]) {
      const brief = { ...b, duration, genre },
        rows = story(brief);
      assert.deepEqual(audit(rows, brief), []);
      for (const [, , , seconds] of Object.values(platforms)) {
        const short = variant(rows, Math.min(duration, seconds), duration);
        assert.equal(short[0], rows[0]);
        assert.equal(short.at(-1), rows.at(-1));
        assert.ok(short.some((r) => r.kind === 'demo' || r.kind === 'focus'));
        const times = timing(
          short,
          Math.min(duration, seconds),
          short.map(() => 1.4),
        );
        assert.equal(
          times.reduce((s, t) => s + t.frames, 0),
          Math.min(duration, seconds) * fps - 5,
        );
        times.forEach((r, i) => {
          assert.ok(r.voiceStart >= r.cut.start && r.voiceEnd < r.cut.start + r.cut.seconds);
          if (i) assert.equal(r.startFrame, times[i - 1].startFrame + times[i - 1].frames);
        });
      }
    }
});
test('no trimmed speech, missing audio, silence, repeated scripts or dangling screen index', () => {
  const rows = story(b);
  assert.throws(
    () =>
      timing(
        rows,
        60,
        rows.map(() => 9),
      ),
    /panjang/,
  );
  assert.throws(() => prepare(b, rows, [], 'youtube', false), /rekaman/);
  assert.throws(
    () =>
      prepare(
        b,
        rows,
        rows.map(() => btoa('00'.replaceAll('0', '\0'))),
        'youtube',
        false,
      ),
    /pelan/,
  );
  rows[3].line = rows[1].line.toUpperCase() + ' !';
  rows[4].screen = 9;
  assert.match(audit(rows, b).join(' '), /berulang.*layar/);
});
test('the dashboard can only suggest photos for the current business', () => {
  const a = { id: 'a', workspaceId: 'w', mediaType: 'photo' } as BrandVaultAsset;
  const assets = [a, { ...a, businessId: 'else' }, { ...a, workspaceId: 'x' }, { ...a, trashedAt: 'now' }];
  assert.deepEqual(scoped(assets, 'w', 'primary'), [a]);
});
test('charts require explicit comparable values, and a focus shot survives a short cut', () => {
  const rows = story(b);
  rows[2].kind = 'chart';
  assert.match(audit(rows, b).join(' '), /label/);
  rows[2].chart = ['10,5', '7', '0'].map((amount, i) => ({ amount, label: 'Month ' + i }));
  rows[4].kind = 'pressure';
  assert.deepEqual(audit(rows, b), []);
  assert.deepEqual(
    variant(rows, 15, 60).map((r) => r.kind),
    ['opener', 'focus', 'end'],
  );
});

test('ad music is distinct, continuous at shot boundaries and compatible with the original score', () => {
  const brief = { ...b, duration: 15 as const };
  const rows = timing(story(brief), 15, [2.5, 4, 2]);
  const cuts = rows.map((r) => r.cut);
  const fingerprints = new Set<string>();
  for (const style of ['pop', 'funk', 'electro'] as const) {
    const all = adMusic(style, cuts, 0, 15 - 5 / fps);
    fingerprints.add(all[0].slice(4000, 4010).join(','));
    for (const { cut } of rows) {
      const tracks = adMusic(style, cuts, cut.start, cut.seconds);
      const start = Math.round(cut.start * sampleRate);
      tracks.forEach((track, k) => {
        assert.equal(track.length, Math.round(cut.seconds * sampleRate));
        assert.ok(
          Buffer.from(track.buffer).equals(Buffer.from(all[k].buffer, start * 4, track.byteLength)),
          style,
        );
        assert.ok(track.every((v) => Math.abs(v) < 1));
        assert.ok(track.some((v) => Math.abs(v) > 0.12));
      });
    }
    assert.ok(Math.abs(all[0].at(-1)!) < 0.001);
    const voice = new Float32Array(sampleRate).fill(0.12);
    const spoken = mixAdAudio(rows, rows[0], style, voice);
    const duringSpeech = Math.round((rows[0].voiceStart + 0.5) * sampleRate);
    assert.ok(
      Math.abs(spoken.tracks[0][duringSpeech] - 0.94 * Math.tanh(0.12 + 0.157 * all[0][duringSpeech])) < 1e-6,
    );
  }
  assert.equal(fingerprints.size, 3);
  assert.deepEqual(adMusic('cinematic', cuts, 0, 0.25), score(cuts, 0, 0.25));
});
