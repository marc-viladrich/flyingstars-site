import test from 'node:test';
import assert from 'node:assert/strict';
import { GROSS } from './gross/index.js';

const { builders, octoModel } = await GROSS.octopusStory();
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const spread = a => Math.max(...a) - Math.min(...a);

// Abstände am selben Arm bleiben von Aufstieg und Kameradrehung unberührt.
function contours(n, beat) {
  const { slots } = octoModel(n);
  const arms = Array.from({ length: 8 }, (_, k) => slots.flatMap((slot, j) =>
    slot.k === k && slot.edge === 'aboral' ? [j] : []));
  return t => arms.map(indices => indices.map(j => {
    const p = beat.pts[j], out = [...p.slice(0, 3), 1];
    beat.live(p, j, t, out);
    return out;
  }));
}

test('Der Krake bewegt im Versteck mehr als eine Spitze und hält die Körperwelle bis zum Aufstieg', () => {
  for (const n of [400, 680]) {
    const { beats } = builders.octopusStory(n);
    for (const [act, start, end] of [[0, 0, 2.4], [2, 4.5, 5.5]]) {
      const sample = contours(n, beats[act]);
      const lengths = Array.from({ length: 13 }, (_, j) =>
        sample(start + (end - start) * j / 12).map(arm => distance(arm[0], arm.at(-1))));
      const moving = lengths[0].filter((_, k) => spread(lengths.map(r => r[k])) > 0.02);
      assert.ok(moving.length >= 5, `${n}, Akt ${act + 1}: ${moving.length} bewegte Arme`);
    }
  }
});

test('Beim Ausfächern folgen die Spitzen den Ansätzen und die acht Arme arbeiten zeitversetzt', () => {
  for (const n of [400, 680]) {
    const sample = contours(n, builders.octopusStory(n).beats.at(-1));
    for (const t of [2.7, 6.9]) {
      const frames = Array.from({ length: 43 }, (_, j) => sample(t + j / 20));
      // Halber Weg entlang der 3D-Bahn relativ zum ersten Punkt. Die
      // Bildschirmbreite allein verliert den Bogen beim Einrollen.
      const halfTimes = fraction => frames[0].map((arm, k) => {
        const i = Math.round(fraction * (arm.length - 1));
        const path = frames.map(row => [0, 1, 2].map(c => row[k][i][c] - row[k][0][c]));
        const length = [0];
        for (let j = 1; j < path.length; j++) length.push(length[j - 1] + distance(path[j], path[j - 1]));
        return length.findIndex(x => x >= length.at(-1) / 2);
      });
      const base = halfTimes(0.3), tips = halfTimes(1);
      assert.ok(spread(base) >= 5, `Gemeinsamer Start bei ${t}: ${base}`);
      assert.ok(tips.filter((x, i) => x - base[i] >= 2).length >= 5, `Zu wenig Nachlauf bei ${t}: ${base} → ${tips}`);
    }
  }
});

test('Die Arme schließen den Schwimmzyklus ohne Positions- oder Geschwindigkeitssprung', () => {
  const { beats: [beat] } = builders.octopus3d(520);
  const sample = contours(520, beat);
  const dt = 1 / 120;
  const [start, after, before, end] = [0, dt, beat.hold - dt, beat.hold].map(t => sample(t).flat());
  const velocity = (a, b) => [0, 1, 2].map(c => (b[c] - a[c]) / dt);
  for (const [j, p] of start.entries()) {
    assert.ok(distance(p, end[j]) < 1e-8);
    assert.ok(distance(velocity(p, after[j]), velocity(before[j], end[j])) < 0.03);
  }
});

test('Der Krake bleibt groß im Bild, der Tintenstrahl darf den unteren Rand verlassen', () => {
  for (const n of [400, 680]) for (const build of [builders.octopus3d, builders.octopusStory]) {
    const { beats } = build(n);
    const { fitPts, fitCount } = beats[0];
    const y = fitPts.map(p => p[1]), low = Math.min(...y), high = Math.max(...y);
    const room = high - low;
    let tail = Infinity;
    for (const beat of beats) {
      assert.equal(beat.fitPts, fitPts);
      assert.equal(beat.fitCount, n - beat.groups.find(g => g.name === 'tinte').count);
      for (let t = 0; t <= beat.hold; t += 0.125) {
        let bottom = Infinity, top = -Infinity;
        for (const [j, p] of beat.pts.entries()) {
          const o = [p[0], p[1], p[2], 1];
          beat.live(p, j, t, o);
          if (j < fitCount) {
            bottom = Math.min(bottom, o[1]);
            top = Math.max(top, o[1]);
          } else if (o[3] > 0.25) tail = Math.min(tail, o[1]);
        }
        if (beat === beats[0] && t === 0) assert.ok((top - bottom) / room > 0.68, build.name + ' zu klein');
        assert.ok(bottom >= low - 0.035 * room && top <= high + 0.035 * room, build.name + ' angeschnitten');
      }
    }
    assert.ok(tail < low - 0.06 * room, build.name + ' reserviert Platz für die Tinte');
  }
});
