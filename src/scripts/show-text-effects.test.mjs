import assert from 'node:assert/strict';
import test from 'node:test';
import { createField } from './show-field.js';
import { buildSequence } from './show-scenes.js';
import { composeShow, TOUR_STYLES } from './show-tempo.js';
import { textFormationAsync } from './text-formation.js';
import { textScene } from './scenes/text.js';

const sample = (beat, j, t) => {
  const p = beat.pts[j];
  const out = [...p.slice(0, 3), 1, ...p.slice(3)];
  beat.live(p, j, t, out);
  return out;
};

for (const [n, plannerStyle] of [[100, 'Einstrich'], [250, 'Umriss']]) {
  test(`DANKE uses coherent, staggered glyphs in ${plannerStyle}`, async () => {
    const planned = await textFormationAsync('DANKE', n);
    assert.equal(planned.style, plannerStyle);
    const { beats: [beat] } = await textScene(n, 'Mein Text', { value: 'DANKE', style: 'print' }, 'SPARK');
    const offsets = Array.from({ length: 5 }, () => []);
    const visibility = Array.from({ length: 5 }, () => []);
    for (const [j, glyph] of planned.glyphs.entries()) {
      const p = beat.pts[j];
      const first = sample(beat, j, 0.6);
      assert.equal(first[0], p[0]);
      assert.equal(first[2], p[2]);
      offsets[glyph].push(first[1] - p[1]);
      visibility[glyph].push(first[3]);
      assert.deepEqual(sample(beat, j, 4).slice(0, 3), p.slice(0, 3));
    }
    for (const [i, group] of offsets.entries()) {
      assert.ok(group.length > 0);
      assert.equal(Math.sign(group[0]), i % 2 ? 1 : -1);
      assert.ok(group.every((dy) => Math.abs(dy - group[0]) < 1e-10));
    }
    assert.ok(visibility[0].some((alpha) => alpha > 0.6));
    assert.ok(visibility[4].every((alpha) => alpha === 0));
  });
}

const motif = (pkg, style, value) => ({
  label: 'Mein Text',
  tiers: { [pkg]: { build: `text${pkg}`, caption: 'Mein Text', value, style, occasion: 'hochzeit' } },
});

function stage(t) {
  const ctx = { setTransform() {}, clearRect() {}, fillRect() {}, drawImage() {}, createRadialGradient: () => ({ addColorStop() {} }) };
  const root = { lang: 'de', classList: { contains: () => false } };
  const doc = { documentElement: root, hidden: false, addEventListener() {}, createElement: () => ({ getContext: () => ctx }) };
  const globals = { window: {}, document: doc, devicePixelRatio: 1, matchMedia: () => ({ matches: true, addEventListener() {} }), IntersectionObserver: class { observe() {} } };
  const saved = new Map(Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, value });
  t.after(() => { for (const [key, old] of saved) if (old) Object.defineProperty(globalThis, key, old); else delete globalThis[key]; });
  const canvas = { dataset: {}, getContext: () => ctx, getBoundingClientRect: () => ({ width: 380, height: 565 }) };
  const field = createField(canvas, { fitProjected: true, fitWhenUsed: true, view: () => ({ top: 60, bottom: 150 }) });
  return field;
}

test('all packages and styles use a stationary projected frame with continuous colour and a readable reduced-motion pose', async (t) => {
  const field = stage(t);
  const value = 'DANKE FÜR EURE HILFE';
  const playback = { continuousPlayback: true };
  let frame;
  for (const [pkg, count] of [['SPARK', 150], ['HORIZON', 220], ['ODYSSEY', 700]]) {
    const tour = await buildSequence(TOUR_STYLES.map((style) => motif(pkg, style, value)), pkg, count, undefined, 'hochzeit', playback);
    const main = await buildSequence([motif(pkg, 'print', value)], pkg, count, undefined, 'hochzeit', playback);
    const show = composeShow({ main, tour, textStyle: 'print', textSegment: 0 });
    assert.deepEqual(show.beats.slice(0, show.loopTo).map((b) => b.textStyle), TOUR_STYLES);
    for (const [i, beat] of show.beats.entries()) {
      assert.equal(beat.run, false);
      const lit = beat.groups.filter((g) => g.name !== 'reserve').reduce((n, g) => n + g.count, 0);
      const endPose = Math.min(beat.hold, beat.stillAt);
      assert.ok(beat.pts.slice(0, lit).every((_, j) => sample(beat, j, endPose)[3] >= 0.99));
      assert.ok(beat.pts.slice(lit).every((_, j) => sample(beat, lit + j, endPose)[3] === 0));
      const probe = [0, Math.floor(beat.groups[0].count / 2), beat.groups[0].count - 1];
      for (let at = beat.hold - 2; at < beat.hold - 0.5; at += 0.25) {
        const colorMotion = probe.flatMap((j) => {
          const a = sample(beat, j, at), b = sample(beat, j, at + 0.25);
          assert.ok(a[3] >= 0.99 && b[3] >= 0.99, 'fully written glyphs stay bright');
          assert.equal(a[0], beat.pts[j][0]);
          assert.equal(a[2], 0);
          return b.slice(4).map((v, k) => Math.abs(v - a[4 + k]));
        });
        assert.ok(Math.max(...colorMotion) > 0.1, 'colour continues moving after the reveal');
      }
      for (let j = 0; j < lit; j += 3) {
        let last = sample(beat, j, 0);
        for (let at = 1 / 30; at < beat.hold; at += 1 / 30) {
          const now = sample(beat, j, at);
          assert.ok(Math.abs(now[3] - last[3]) < 0.12, 'no abrupt LED change');
          assert.ok(now.slice(4).every((rgb, k) => Math.abs(rgb - last[4 + k]) < 12), 'no abrupt colour change');
          last = now;
        }
      }
      // A one-beat scene lets reduced motion show the pose of every act, including the first act of the finale.
      field.show({ beats: [beat] }, count);
      frame ??= beat.fit;
      assert.deepEqual(beat.fit, frame, `${pkg} beat ${i} uses the same fitted camera`);
      const drones = field.drones(count);
      assert.equal(drones.filter((d) => d[2] >= 0.99).length, lit);
      assert.ok(drones.slice(0, lit).every(([x, y]) => x >= 0 && x <= 380 && y >= 60 && y <= 415));
    }
  }
});
