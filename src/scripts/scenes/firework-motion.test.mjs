import '../../../scripts/show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSequence } from '../show-scenes.js';

async function sequence(build, n, whole = false) {
  const pkg = build === 'fireworkSpark' ? 'SPARK' : build === 'fireworkHorizon' ? 'HORIZON' : 'ODYSSEY';
  const { beats } = await buildSequence([{ tiers: { [pkg]: { build, whole } } }], pkg, n);
  return beats;
}

const pose = (beat, t) => beat.pts.map((p, j) => {
  const out = [...p.slice(0, 3), 1, ...p.slice(3)];
  beat.live(p, j, t, out);
  return out;
});

test('Feuerwerk und Goldregen übernehmen Position, Licht und Reserve ohne Flugpause', async () => {
  for (const n of [300, 480, 1200]) {
    for (const [build, whole] of [['fireworkStory', false], ['fireworkFinale', false], ['fireworkStory', true]]) {
      const beats = await sequence(build, n, whole);
      assert.equal(beats.length, whole ? 5 : build === 'fireworkFinale' ? 2 : 3);
      for (let i = 1; i < beats.length; i++) {
        const a = beats[i - 1], b = beats[i];
        assert.equal(b.seamless, true);
        assert.ok(!b.cloud);
        assert.equal(a.fitPts, b.fitPts);
        assert.deepEqual(a.groups, b.groups);
        const end = pose(a, a.hold + 1 / 30), start = pose(b, 0);
        assert.deepEqual(end, start);
        for (let j = 0; j < n; j++) assert.deepEqual(end[j].slice(0, 3), b.pts[j].slice(0, 3));
      }
    }
  }
});

test('Die Feuerwerkssterne breiten sich sichtbar aus, die Lichtspur steigt ohne Wartezeit', async () => {
  for (const [build, n] of [['fireworkSpark', 100], ['fireworkHorizon', 200], ['fireworkStory', 300], ['fireworkFinale', 800]]) {
    for (const b of await sequence(build, n)) {
      let last = pose(b, 0);
      assert.equal(b.clock, 'authored');
      assert.ok(last.filter(p => p[3] > 0.45).length >= 4, 'Kein Dunkelbild beim Einstieg');
      assert.ok(pose(b, b.stillAt).filter(p => p[3] > 0.45).length >= 5);
      for (let t = 0.2; t <= b.hold + 1e-8; t += 0.2) {
        const now = pose(b, t);
        const lit = now.filter(p => p[3] > 0.45);
        assert.ok(lit.length >= 4 && lit.length <= 480, build + ' Licht bei ' + t);
        let moving = 0;
        now.forEach(([x, y, z, a], j) => {
          const p = last[j];
          if (a > 0.45 && (Math.hypot(x - p[0], y - p[1]) > 0.003 || a - p[3] > 0.3)) moving++;
        });
        assert.ok(moving >= Math.min(3, lit.length / 2), build + ' steht bei ' + t);
        last = now;
      }
    }
  }
});
