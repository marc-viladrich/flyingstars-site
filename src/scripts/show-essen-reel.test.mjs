import test from 'node:test';
import assert from 'node:assert/strict';
import { loadShow } from '../../tools/showfolge-takt/messen.mjs';
import { selection } from '../content/show-reels.mjs';
import { createTrackSampler } from './show-data.js';
import { createEssenEffect } from './show-essen-reel.mjs';
import { highlightReel } from './show-sequence-direction.mjs';

const slug = 'fruehlingsfest-essen';
const { clips, scenes, index } = loadShow(slug);
const reel = highlightReel(selection(slug, index), scenes);

function sample(clip) {
  const track = createTrackSampler(clip, true),
    tmp = new Float32Array(7);
  const effect = createEssenEffect(clip);
  return (t) => {
    const raw = new Float32Array(clip.K * 6);
    for (let j = 0, o = 0; j < clip.K; j++, o += 6) {
      const lit = track(t, j, tmp, 1);
      raw[o] = tmp[0];
      raw[o + 1] = tmp[1];
      if (lit) {
        raw[o + 2] = tmp[3];
        raw[o + 3] = tmp[4];
        raw[o + 4] = tmp[5];
        raw[o + 5] = tmp[6];
      }
    }
    const result = raw.slice();
    effect(t, result);
    return { raw, result };
  };
}

// Gesamte Änderung der sichtbaren RGB-Kanäle je Spur über die Einstellung.
function delta(a, b) {
  let total = 0;
  for (let o = 0; o < a.length; o += 6)
    for (let k = o + 2; k < o + 5; k++) {
      total += Math.abs(a[k] * a[o + 5] - b[k] * b[o + 5]);
    }
  return total;
}

test('Essen · 12,28 Sekunden, unveränderte Flugbahnen und deutlich weniger Lichtwechsel', () => {
  assert.ok(Math.abs(reel.duration - 12.28) < 1e-6);
  let before = 0,
    after = 0;
  for (const shot of reel.shots) {
    const clip = clips[shot.i],
      frame = sample(clip);
    let prev,
      original = 0,
      changed = 0;
    for (let k = 0; k < shot.seconds * 60; k++) {
      const { tau } = reel.at(shot.start + k / 60);
      const { raw, result } = frame(tau);
      let lit = 0;
      for (let o = 0; o < raw.length; o += 6) {
        assert.equal(result[o], raw[o]);
        assert.equal(result[o + 1], raw[o + 1]);
        assert.ok(result[o + 5] >= 0 && result[o + 5] <= 1);
        if (result[o + 5] * Math.max(result[o + 2], result[o + 3], result[o + 4]) > 50) lit++;
      }
      if (clip.id !== 'f08') assert.ok(lit >= 30, clip.id);
      if (prev) {
        original += delta(prev.raw, raw);
        changed += delta(prev.result, result);
      }
      prev = { raw, result };
    }
    if (['f02', 'f04', 'f05', 'f11'].includes(clip.id)) assert.ok(changed < original * 0.4, clip.id);
    assert.ok(changed > 0, clip.id);
    before += original;
    after += changed;
  }
  assert.ok(after < before * 0.4);
});

test('Essen · Blick nach links und rechts, einmal blinzeln, dann zerfällt die Iris', () => {
  const clip = clips.find((c) => c.id === 'f08');
  const eye = sample(clip),
    shot = reel.shots.find((s) => clips[s.i] === clip);
  assert.ok(shot.seconds >= 2.6 && shot.to > 21);
  const center = eye(0).result;
  function describe(t) {
    const { result: p } = eye(t);
    let dark = 0,
      x = 0,
      scattered = 0;
    for (let o = 0; o < p.length; o += 6) {
      if (p[o + 5] < 0.25) {
        dark++;
        x += p[o];
      } else if (Math.hypot(p[o] - center[o], p[o + 1] - center[o + 1]) > 0.05) scattered++;
    }
    return { dark, x: x / dark, scattered };
  }
  assert.ok(describe(5).x < describe(0).x - 0.08);
  assert.ok(describe(9).x > describe(0).x + 0.08);
  const closed = [];
  for (let k = 0; k < shot.seconds * 60; k++) {
    const { tau } = reel.at(shot.start + k / 60);
    if (describe(tau).dark > 200) closed.push(k);
  }
  assert.ok(closed.length >= 4 && closed.length <= 10);
  assert.equal(closed.at(-1) - closed[0] + 1, closed.length);
  assert.ok(describe(20).scattered > 50);
});
