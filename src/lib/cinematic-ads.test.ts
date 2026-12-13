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
import { prepare } from './cinematic-ads/render';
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
