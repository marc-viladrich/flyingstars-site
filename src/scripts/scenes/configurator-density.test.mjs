import '../../../scripts/show-node-env.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { OCCASIONS } from '../../content/show-configurator.js';
import { DRONES_MAX } from '../../content/preview-slider.mjs';
import { GOLD, WARM } from '../show-motion.js';
import { prepareScene, SCENE_MAX } from './index.js';

const versions = new Map(OCCASIONS.flatMap(({ motifs }) => motifs.flatMap(({ tiers }) =>
  Object.values(tiers).map((version) => [version.build, version]))));
const scene = async (build, n) => (await prepareScene(versions.get(build), n))();
function sample(beat, j, t) {
  const b = beat.pts[j];
  const out = [b[0], b[1], b[2] || 0, 1, ...b.slice(3)];
  beat.live?.(b, j, t, out);
  return out;
}

const clockVersions = [
  { build: 'clock', cap: 156, count: 390, start: 0, midnight: (beat) => beat.hold },
  { build: 'clock3d', cap: 208, count: DRONES_MAX, start: 3, midnight: () => 0 },
  { build: 'clockStory', cap: 280, count: DRONES_MAX, start: 0, midnight: (beat) => beat.hold },
];

for (const { build, cap, count, start, midnight } of clockVersions) {
  test(build + ' · klare Stundenstriche und eine leuchtende Zeigerlinie um zwölf', async () => {
    const { beats } = await scene(build, count);
    assert.equal(SCENE_MAX.get(build), cap);
    const first = beats[0];
    const faceCount = first.groups?.find(({ name }) => name === 'clock')?.count ?? cap;
    const face = first.pts.slice(0, faceCount);
    const marks = face.filter((p) => p.slice(3).every((component, i) => component === WARM[i]));
    assert.equal(marks.length, 25);
    assert.equal(new Set(marks.map((p) => p[2])).size, 1);
    const hub = marks.at(-1), ticks = new Map();
    for (const [x, y] of marks.slice(0, -1)) {
      const hour = Math.round(Math.atan2(x - hub[0], y - hub[1]) / (Math.PI / 6));
      const key = (hour + 12) % 12;
      const radii = ticks.get(key) ?? [];
      radii.push(Math.hypot(x - hub[0], y - hub[1]));
      ticks.set(key, radii);
    }
    assert.equal(ticks.size, 12);
    for (const radii of ticks.values()) {
      assert.equal(radii.length, 2);
      assert.ok(radii[1] - radii[0] > 0.05);
    }

    const hands = face.slice(-20);
    assert.ok(hands.every((p) => p.slice(3).every((component, i) => component === GOLD[i])));
    assert.ok(hands.slice(-8).some((_, j) => sample(first, faceCount - 8 + j, start)[3] > 0.95));
    for (const [i, beat] of beats.entries()) {
      const t = i === 0 ? midnight(beat) : 0;
      for (let j = 0; j < 8; j++) {
        const minute = sample(beat, faceCount - 20 + j, t);
        const hour = sample(beat, faceCount - 8 + j, t);
        assert.equal(minute[3], 1);
        assert.equal(hour[3], 0);
        assert.ok(Math.hypot(minute[0] - hour[0], minute[1] - hour[1], minute[2] - hour[2]) > 0.05);
      }
    }
    if (build === 'clock3d') {
      const nextMidnight = 240 / 11;
      assert.equal(sample(first, faceCount - 1, nextMidnight)[3], 0);
      assert.ok(sample(first, faceCount - 1, nextMidnight + 1)[3] > 0.95);
    }
  });
}

test('Begrenzte Motive behalten bei großer Flotte Bildausschnitt und eine dunkle Reserve', async () => {
  const caps = [
    ...clockVersions.map(({ build, cap }) => [build, cap]),
    ['fernsehturm2d', 250], ['rheinturm2d', 250], ['champagne3d', 270],
    ['champagneStory', 280], ['trophyStory', 280], ['dolphin2d', 280],
    ['rheinturm3d', 280], ['rheinturmPlus', 280], ['fernsehturm3d', 300], ['fernsehturmPlus', 300],
    ['pralinen3d', 600], ['pralinenStory', 600], ['satellite3d', 600], ['satelliteStory', 600],
    ['factoryCampus3d', 640], ['factoryCampusStory', 640],
    ['celestialClockwork3d', 850], ['celestialClockworkStory', 850],
    ['conveyor3d', 900], ['conveyorStory', 900], ['headquarters3d', 950], ['headquartersStory', 950],
  ];
  for (const [build, cap] of caps) {
    const name = build + ' @ ' + cap;
    assert.equal(SCENE_MAX.get(build), cap, name);
    const a = await scene(build, cap);
    const b = await scene(build, DRONES_MAX);
    assert.equal(a.beats.length, b.beats.length, name);
    for (const [i, beat] of b.beats.entries()) {
      const atCap = a.beats[i];
      assert.ok(beat.pts.length + (beat.offstageDrones ?? 0) === DRONES_MAX, name);
      assert.deepEqual(beat.pts.slice(0, cap), atCap.pts.slice(0, cap), name);
      const fit = (f) => f.fitPts ?? f.pts.map((p) => p.slice(0, 3));
      assert.deepEqual(fit(beat), fit(atCap), name);
      for (const t of [0, (beat.hold ?? 3) / 2, beat.hold ?? 3]) {
        for (let j = cap; j < beat.pts.length; j++) assert.equal(sample(beat, j, t)[3], 0, name);
      }
    }
  }
});
