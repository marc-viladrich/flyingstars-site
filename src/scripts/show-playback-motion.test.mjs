import '../../scripts/show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { OCCASIONS } from '../content/show-configurator.js';
import { buildSequence } from './show-scenes.js';
import { prepareQuietLight, quietLightBoost, quietLightStrength } from './show-playback-motion.js';

const pts = Array.from({ length: 10 }, (_, j) => [j / 10, 0, 0, 240, 150, 100]);
const sample = (beat, hold, t, j) => {
  const p = beat.pts[j];
  const out = [p[0], p[1], p[2], 1, NaN, 0, 0];
  beat.live?.(p, j, t, out);
  const a = out[3];
  out[3] += quietLightBoost(beat.quietLight, j, t, quietLightStrength(beat.quietLight, t, hold), a);
  return out;
};

test('a quiet interval receives a travelling light wave and dark drones stay dark', () => {
  const beat = {
    pts, hold: 3, drones: 12,
    live(p, j, t, out) { if (j === 0) out[3] = 0; out[1] = Math.min(t, 1); },
  };
  beat.quietLight = prepareQuietLight(beat);
  assert.deepEqual(beat.quietLight.windows, [[1, 3]]);
  assert.equal(quietLightStrength(beat.quietLight, 0.5, 3), 0);
  assert.equal(quietLightStrength(beat.quietLight, 3, 3), 0);
  assert.equal(sample(beat, 3, 2, 0)[3], 0);
  assert.equal(sample(beat, 3, 2, 5)[1], 1);
  assert.notEqual(sample(beat, 3, 1.5, 5)[3], sample(beat, 3, 2, 5)[3]);
  assert.notEqual(sample(beat, 3, 2, 5)[3], sample(beat, 3, 2, 7)[3]);
});

test('moving and light-only scenes do not get a second light effect', () => {
  for (const live of [
    (p, j, t, out) => { out[1] += t / 4; },
    (p, j, t, out) => { out[3] = 1 + t / 8; },
  ]) assert.equal(prepareQuietLight({ pts, live, hold: 3 }), undefined);
});

test('a normal configurator scene adds light during a quiet part of its animation', async () => {
  const occasion = OCCASIONS.find((o) => o.id === 'silvester');
  const motif = occasion.motifs.find((m) => m.tiers.SPARK?.build.startsWith('catalog:konfetti:'));
  assert.ok(motif);
  const { beats: [beat] } = await buildSequence([motif], 'SPARK', 190, undefined, occasion.id, { continuousPlayback: true });
  assert.ok(beat.quietLight.windows.some(([from, to]) => to === beat.hold && to - from > 0.4));
});

test('both skater variants keep the pair in motion and the story chapter poses meet', async () => {
  const occasion = OCCASIONS.find((o) => o.id === 'silvester');
  const motif = occasion.motifs.find((m) => m.id === 'eislaeufer');
  for (const [tier, n] of [['HORIZON', 250], ['ODYSSEY', 300], ['ODYSSEY', 1200]]) {
    const { beats } = await buildSequence([motif], tier, n, undefined, occasion.id, { continuousPlayback: true });
    for (const [k, beat] of beats.entries()) {
      const pair = beat.groups[0].count;
      const steps = Math.ceil(beat.hold * 5);
      assert.equal(beat.steady, undefined);
      for (let i = 1; i <= steps; i++) {
        const a = (i - 1) * beat.hold / steps, b = i * beat.hold / steps;
        let move = 0;
        for (let j = 0; j < pair; j += 3) {
          const p = sample(beat, beat.hold, a, j), q = sample(beat, beat.hold, b, j);
          move = Math.max(move, Math.hypot(p[0] - q[0], p[1] - q[1]));
        }
        assert.ok(move > 0.008, `${tier} ${n}, chapter ${k} at ${a.toFixed(2)} s`);
      }
      if (!k) continue;
      assert.equal(beat.seamless, true);
      const previous = beats[k - 1];
      for (const [j, p] of beat.pts.entries()) {
        const q = sample(previous, previous.hold, previous.hold, j);
        assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 1e-8);
      }
    }
  }
});
