import '../../../scripts/show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalogScene } from './catalog.js';
import { prepareScene } from './index.js';
import { orbit } from './galaxy-motion.js';
import { caseThumbnail } from '../show-ring-case.mjs';
import { createProposalEffect } from '../show-wedding-reel.mjs';
import { loadClip } from './showclip.js';
import { unpackClip } from '../show-data.js';
import { readFileSync } from 'node:fs';

function frame(beat, t) {
  return beat.pts.map((p, j) => {
    const o = [...p.slice(0, 3), 1, ...p.slice(3)];
    beat.live(p, j, t, o);
    assert.ok(o.every(Number.isFinite));
    return o;
  });
}
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const build = async (name, n) => (await prepareScene({ build: name, caption: '' }, n))();

test('Taube: versetzte Flügelbewegung, ruhiger Kopf und erhaltener Umriss', async () => {
  for (const n of [100, 150, 300]) {
    const [beat] = (await catalogScene('taube', 'SPARK', n, '')).beats;
    const a = frame(beat, 0),
      b = frame(beat, 1.18);
    const travel = a.map((p, j) => distance(p, b[j]));
    const wings = a.flatMap(([x, y, , alpha], j) => (alpha && y > 0.45 ? [travel[j]] : []));
    assert.ok(wings.length > 10 && Math.max(...wings) > 0.21);
    assert.ok(travel[a.findIndex(([x, , , alpha]) => x > 0.8 && alpha)] < 0.12);
  }
});

test('Elefant: Auge, vier Beine, beweglicher Rüssel und ruhiger Rücken', async () => {
  for (const n of [150, 200, 390, 1200]) {
    const [beat] = (await catalogScene('elefant', 'SPARK', n, '')).beats;
    const a = frame(beat, 0).filter((p) => p[3] > 0.3),
      b = frame(beat, 1).filter((p) => p[3] > 0.3);
    assert.equal(a.length, Math.min(n, 158));
    assert.equal(a.filter((p) => p[4] === 255 && p[5] === 177).length, 1);
    for (const x of [-0.35, -0.06, 0.28, 0.7]) assert.ok(a.some((p) => Math.abs(p[0] - x) < 0.13 && p[1] < -0.525));
    assert.ok(a.some((p, j) => p[0] < -0.87 && distance(p, b[j]) > 0.04));
    assert.ok(a.every((p, j) => p[1] < 0.53 || distance(p, b[j]) < 0.025));
  }
});

test('Galaxie: beschränkte radiale Drift, zeitversetzte Winkel und eigene Farben pro Fassung', async () => {
  const inner = [0.18, 0, 0],
    rim = [0.96, 0, 0];
  orbit(inner, 1);
  orbit(rim, 1);
  assert.ok(Math.atan2(inner[1], inner[0]) > Math.atan2(rim[1], rim[0]) + 0.07);
  for (const [tier, n] of [['SPARK', 100], ['HORIZON', 200], ['ODYSSEY', 300]]) {
    const [beat] = (await catalogScene('galaxie', tier, n, '')).beats;
    let prev = frame(beat, 0);
    for (let k = 1; k <= 36; k++) {
      const now = frame(beat, k * 0.2);
      if (tier !== 'SPARK') {
        assert.ok(now.some(p => p[4] > p[6] + 35));
        assert.ok(now.some(p => p[6] > p[4] + 35));
      }
      now.forEach((p, j) => {
        if (tier === 'SPARK') assert.ok(p[4] >= p[5] && p[5] >= p[6]);
        assert.ok(Math.abs(p[5] - prev[j][5]) < 15);
        assert.ok(distance(p, prev[j]) < 0.1);
      });
      prev = now;
    }
  }
});

test('Originalgalaxie: Rot und Blau wechseln ohne Aussetzer auf den trägen Umlaufbahnen', async () => {
  const clip = await loadClip('fs-galaxie');
  for (const [name, n] of [['showclip:fs-galaxie', 300], ['showclip:fs-galaxie|swing', 1200]]) {
    const [beat] = (await build(name, n)).beats;
    let prev = frame(beat, 0);
    const blue = points => points.filter(p => p[3] && p[6] > p[4] + 35).length;
    assert.ok(blue(prev) > 0 && blue(prev) < clip.K / 2);
    for (let k = 1; k <= clip.duration * 10; k++) {
      const now = frame(beat, k / 10);
      assert.equal(now.filter(p => p[3] > 0).length, clip.K);
      now.forEach((p, j) => {
        if (!p[3]) return;
        assert.ok(Math.hypot(p[0], p[1]) < 1.1 && distance(p, prev[j]) < 0.04);
        assert.ok(Math.max(p[4], p[5], p[6]) > 120);
        for (let i = 4; i <= 6; i++) assert.ok(Math.abs(p[i] - prev[j][i]) < 52);
      });
      prev = now;
    }
    assert.ok(blue(prev) > clip.K / 2);
  }
});

test('Hugenpoet: Scharnier und Ring schließen in der langen Fassung nahtlos an', () => {
  function sample(id, short, u) {
    const clip = unpackClip(
      readFileSync(
        new URL('../../../public/media/projekte/heiratsantrag-hugenpoet/showfolge/' + id + '.fsb', import.meta.url),
      ),
    );
    const out = new Float32Array(clip.K * 6);
    createProposalEffect(clip, short)(u * clip.duration, out);
    assert.ok(out.every(Number.isFinite));
    for (let i = 0; i < clip.K; i++) {
      if (out[i * 6 + 5] <= 0.18) continue;
      assert.ok(Math.abs(out[i * 6]) <= 0.816 && Math.abs(out[i * 6 + 1]) <= 1);
    }
    return out;
  }
  const a = sample('a02', false, 1),
    b = sample('a03', false, 0);
  assert.deepEqual(a, b);
  assert.ok(sample('a02', true, 1)[1] > a[1] + 0.33);
  for (let k = 0; k <= 20; k++) sample('a02', true, k / 20);
  assert.equal(createProposalEffect({ id: 'a05' }, false), null);
});

test('Schatulle, Schneeflocke, Ringe und Ball bleiben bei großer Flotte lesbar', async () => {
  for (const name of [
    'ringStory',
    'snowTreeStarStory',
    'weddingRings2d',
    'kick2d',
    'wheel2d',
    'marketSquareStory',
    'rocketStory',
  ]) {
    const { beats } = await build(name, 1200);
    for (const b of beats)
      for (const t of [0, (b.hold ?? 3) / 2, b.hold ?? 3]) {
        const lit = frame(b, t).filter((p) => p[3] > 0.25);
        assert.ok(lit.length <= 680);
        if (name === 'snowTreeStarStory' && b === beats[0]) assert.ok(lit.length <= 180);
        if (name === 'weddingRings2d')
          for (let j = 0; j < lit.length; j++) for (let i = 0; i < j; i++) assert.ok(distance(lit[i], lit[j]) > 0.016);
      }
  }
});

test('Hugenpoet: Die Szenenleiste zeigt die neue Schatulle aus der Showfolge', () => {
  const index = JSON.parse(
    readFileSync(new URL('../../../public/media/projekte/heiratsantrag-hugenpoet/showfolge.json', import.meta.url)),
  );
  const thumb = caseThumbnail({ ...index.scenes.find((s) => s.id === 'a02'), K: index.tracks });
  assert.match(thumb, /^data:image\/svg\+xml,/);
  const svg = decodeURIComponent(thumb);
  assert.ok(!/NaN|undefined|<script/.test(svg));
  assert.ok(svg.match(/h0/g).length > index.tracks);
});
