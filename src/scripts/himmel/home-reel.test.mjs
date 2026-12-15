import '../../../scripts/show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { HOME_REEL, buildShot } from './home-reel.js';
import { GROSS } from '../scenes/gross/index.js';
import { tasks } from '../scenes/compute-tasks.js';

test('Feuerwerk, Logo, Phönix schließen ohne zweite Blüte an den Schwarm an', async () => {
  assert.deepEqual(Object.keys(HOME_REEL).slice(0, 3), ['feuerwerk', 'logo', 'phoenix']);
  for (const id of ['feuerwerk', 'logo', 'phoenix']) {
    const shot = await buildShot(HOME_REEL[id]);
    const o = [];
    const lit = t => shot.pts.filter((p, j) => {
      shot.live(p, j, t, o);
      return o[3] > 0.08;
    }).length;
    assert.equal(lit(shot.stillAt), 0, 'verdeckter Anflug startet vor der Zündung');
    for (let t = 0.25; t < shot.hold - 0.25; t += 0.10)
      assert.ok(lit(t) > 0.25 * shot.pts.length, id + ' bei ' + t);
  }
});

test('Phönix-Geometrie lässt sich aus dem Worker übernehmen', async () => {
  const { builders } = await GROSS.phoenixStory();
  const calls = [];
  const scene = await builders.phoenixStory(623, '', {}, async (key, n) => {
    calls.push([key, n]);
    return structuredClone(await tasks[key](n));
  });
  assert.deepEqual(calls, [['phoenixModel', 623]]);
  assert.equal(scene.beats[0].pts.length, 623);
});

test('Bei später Lieferung läuft die Bewegung über den geplanten Schnitt hinaus weiter', async () => {
  const { cutShot } = await import('./home-reel.js');
  const pts = [[-1, 0, 0, 255, 255, 255], [1, 0, 0, 255, 255, 255]];
  const shot = cutShot({ ranges: [[0, 0, 2, 2]] }, [{ pts, live(_p, _j, t, o) { o[1] = t; } }]);
  function y(t) {
    const o = [];
    shot.live(pts[0], 0, t, o);
    return o[1];
  }
  shot.defer(1.6);
  assert.equal(y(1.6), 1.6);
  assert.ok(y(2.15) > y(2) && y(2.15) < 2);
  assert.equal(shot.hold, 2.5);
});

test('Kürzere Runde, mehr Zeit für das lila Gesicht und die Belichtung der Originalspuren', async () => {
  const duration = Object.values(HOME_REEL).flatMap(s => s.ranges).reduce((sum, r) => sum + r[3], 0);
  assert.ok(duration > 65 && duration < 71);
  const led = HOME_REEL.display;
  const face = led.ranges.at(-1);
  assert.ok(face[1] >= 4 && face[2] <= 8.6 && face[3] >= 2.6);
  assert.equal((await buildShot(led)).original, true);
  assert.equal((await buildShot(HOME_REEL.bokkenrijders)).original, true);
  assert.equal((await buildShot(HOME_REEL.gt)).original, false);
});

test('Das Rentier zeigt mit dem Weihnachtsmann genau einen Sprung', async () => {
  const shot = await buildShot(HOME_REEL.rentier);
  assert.equal(shot.drones, 800);
  const [, from, to] = HOME_REEL.rentier.ranges[0];
  assert.ok(Math.abs(to - from - 3.2) < 1e-6);
});
