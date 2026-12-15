import '../../../scripts/show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSequence } from '../show-scenes.js';
import { GROSS } from './gross/index.js';

const { satModel, storyModel, builders } = await GROSS.satelliteStory();
const { builders: squid } = await GROSS.octopusStory();

function points(beat, time) {
  return beat.pts.map((p, j) => {
    const out = [...p.slice(0, 3), 1, ...p.slice(3)];
    beat.live(p, j, time, out);
    return out;
  });
}

// In der Wiedergabe kommt die letzte Stichprobe oft einen Frame zu spät.
// Auch die dunkle Reserve zählt beim Vergleich mit der nächsten Startpose.
for (const build of ['satelliteStory', 'octopusStory']) {
  test(build + ' wechselt ohne erneuten Anflug, Abbremsen oder Lichtwechsel in den nächsten Akt', async () => {
    for (const n of [400, 1000]) {
      const { beats } = await buildSequence([{ tiers: { ODYSSEY: { build } } }], 'ODYSSEY', n);
      for (let i = 1; i < beats.length; i++) {
        const a = beats[i - 1], b = beats[i];
        assert.equal(a.clock, 'authored');
        assert.equal(b.clock, 'authored');
        assert.equal(b.seamless, true);
        assert.ok(!b.cloud);
        assert.deepEqual(b.groups, a.groups);
        assert.equal(b.fitPts, a.fitPts);
        const end = points(a, a.hold + 1 / 30), start = points(b, 0);
        const before = points(a, a.hold - 1 / 60), after = points(b, 1 / 60);
        for (let j = 0; j < n; j++) {
          assert.deepEqual(end[j], start[j]);
          for (let c = 0; c < 3; c++) {
            assert.equal(end[j][c], b.pts[j][c]);
            const change = after[j][c] - 2 * end[j][c] + before[j][c];
            assert.ok(Math.abs(change) < 0.002, build + ' Geschwindigkeitswechsel bei Akt ' + i);
          }
        }
      }
    }
  });
}

test('Beide Solarflügel haben ein vollständiges spiegelgleiches Raster mit gemeinsamen Scharnieren', () => {
  for (const n of [400, 450, 500, 550, 600, 800, 1000]) {
    for (const m of [satModel(n), storyModel(n).sat]) {
      const wing = s => m.pts.filter((_, j) => m.wing[j]?.s === s).map(([x, y]) => [Math.abs(x), y]);
      const right = wing(1);
      assert.deepEqual(wing(-1), right);
      const xs = new Set(right.map(p => p[0])), ys = new Set(right.map(p => p[1]));
      assert.equal(new Set(right.map(p => p.join())).size, xs.size * ys.size);
      assert.equal(right.length, xs.size * ys.size);
      assert.equal((xs.size - 1) % m.K, 0);
      assert.ok(ys.size >= 6 && xs.size > 2 * m.K);
    }
  }
});

test('Die Bewegung trägt auch über die ruhigen Stellen zwischen zwei Gesten', () => {
  for (const build of [builders.satellite3d, builders.satelliteStory, squid.octopusStory]) {
    for (const b of build(400).beats) {
      // Nur das Motiv selbst messen, ohne Sterne, Impulsringe und Tinte.
      const count = b.groups?.[0].count ?? b.pts.length;
      let prev = points(b, 0);
      for (let t = 0.25; t <= b.hold; t += 0.25) {
        const next = points(b, t);
        let path = 0;
        for (let j = 0; j < count; j++) path += Math.hypot(next[j][0] - prev[j][0], next[j][1] - prev[j][1]);
        assert.ok(path / count > 0.005, build.name + ' ' + b.caption + ' bei ' + t);
        prev = next;
      }
    }
  }
});

test('Die Solarzellen leuchten erst beim Öffnen auf und der Sternenhimmel bleibt außerhalb der Flügel', () => {
  for (const n of [400, 500, 600]) {
    const { sat, ST } = storyModel(n), { beats } = builders.satelliteStory(n);
    const panels = sat.tags.flatMap((tag, j) => tag.startsWith('puls') ? [] : [sat.wing[j]]);
    for (const [i, beat] of beats.entries()) {
      for (let t = 0; t <= beat.hold; t += 0.5) {
        const pose = points(beat, t), stars = pose.slice(-ST);
        panels.forEach((w, j) => {
          if (!w) return;
          const [x, y, , brightness] = pose[j];
          if (i === 0 && t === 0) assert.ok(brightness < 0.6);
          if (i === 3) assert.ok(brightness >= 1);
          assert.ok(stars.every(p => Math.hypot(p[0] - x, p[1] - y) > 0.08));
        });
      }
    }
  }
});
