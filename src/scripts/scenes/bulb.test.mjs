import '../../../scripts/show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSequence } from '../show-scenes.js';
import { OCCASIONS } from '../../content/show-configurator.js';

const idea = OCCASIONS.find(o => o.id === 'launch').motifs.find(m => m.id === 'idee');
const show = async (n, pkg = 'ODYSSEY') => (await buildSequence([idea], pkg, n)).beats;
function pose(b, t) {
  return b.pts.map((p, j) => {
    const out = [...p.slice(0, 3), 1, ...p.slice(3)];
    b.live(p, j, t, out);
    return out;
  });
}

test('Glühbirne · ab 300 zündet der Faden von links nach rechts, dann erst leuchten Glas und Strahlen', async () => {
  assert.deepEqual((await show(250, 'HORIZON'))[1].cloud, ['glass']);
  const [wire, glass, light] = await show(300);
  const mid = pose(wire, wire.hold / 2);
  const count = wire.groups[0].count;
  assert.ok(mid[0][3] > 1 && mid[count - 1][3] < 0.6);
  assert.ok(mid.slice(count).every(p => p[3] === 0));
  const rays = glass.groups.at(-1).count;
  assert.ok(pose(glass, glass.hold).slice(-rays).every(p => p[3] === 0));
  assert.ok(pose(light, light.hold).every(p => p[3] >= 1));
});

test('Glühbirne · nahtlose Akte einschließlich dunkler Reserve, auch bei großen Flotten', async () => {
  for (const n of [300, 350, 360, 1000]) {
    const beats = await show(n);
    for (const [i, beat] of beats.entries()) {
      assert.equal(beat.pts.length, n);
      assert.equal(beat.fitPts, beats[0].fitPts);
      assert.equal(beat.clock, 'authored');
      if (!i) continue;
      assert.equal(beat.seamless, true);
      assert.ok(!beat.cloud);
      const prev = beats[i - 1];
      assert.deepEqual(pose(prev, prev.hold + 1 / 30), pose(beat, 0));
      assert.deepEqual(pose(beat, 0).map(p => p.slice(0, 3)), beat.pts.map(p => p.slice(0, 3)));
    }
    const last = beats.at(-1);
    assert.equal(pose(last, last.hold).filter(p => p[3] > 0).length, Math.min(n, 360));
  }
});

test('Glühbirne · die Bewegung läuft durch alle Akte ohne Pause', async () => {
  for (const beat of await show(300)) {
    let prev = pose(beat, 0);
    for (let t = 0.25; t <= beat.hold; t += 0.25) {
      const next = pose(beat, t);
      const path = next.reduce((sum, [x, y], j) => sum + Math.hypot(x - prev[j][0], y - prev[j][1]), 0);
      assert.ok(path / next.length > 0.005);
      prev = next;
    }
  }
});

test('Glühbirne · die Konturen bleiben in der geneigten Bühnenprojektion getrennt', async () => {
  for (const n of [300, 360]) {
    const last = (await show(n)).at(-1);
    for (const t of [0, last.hold / 2, last.hold]) {
      const pts = pose(last, t).map(([x, y, z]) => [x, y * Math.cos(0.14) - z * Math.sin(0.14)]);
      const close = pts.filter(([x, y], i) => pts.some(([a, b], j) => i !== j && (a-x)**2 + (b-y)**2 < 0.015**2));
      assert.ok(close.length < n * 0.04, close.length + ' überlagerte Punkte bei ' + n);
    }
  }
});
