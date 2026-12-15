import '../../scripts/show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { poseAt } from './scenes/umbau.js';
import { PUMA_JUMP_PHASES } from './puma-jump.mjs';

globalThis.location ??= { pathname: '/' };
const { buildReel, REELS } = await import('./show-teaser.js');

test('Teaser · der Puma springt direkt aus dem Umbau und endet am Scheitel', async () => {
  const { beats } = await buildReel(REELS.start.items.filter(r => r.kind === 'logo' || r.logoId === 'puma'));
  const [morph, jump] = beats.slice(-2);
  assert.ok(morph.umbau && jump.seamless);
  const target = poseAt(jump, 0);
  // show-field teilt die Drohnen den Plätzen in pts zu. Eine abweichende
  // Live-Pose an dieser Stelle würde einen zweiten Anflug erzwingen.
  assert.deepEqual(jump.pts.map(p => p.slice(0, 3)), target.map(p => p.slice(0, 3)));
  assert.equal(morph.hold, Math.max(...morph.umbau.leave) + morph.umbau.fly);
  assert.equal(jump.hold, PUMA_JUMP_PHASES.at(-1).to);
  const end = poseAt(jump, jump.hold);
  assert.ok(end.some((p, j) => Math.abs(p[1] - target[j][1]) > 0.3));
});

test('Teaser · der Stream lädt zwei Abschnitte im Voraus, auch bei mehrteiligen Logos', { timeout: 3000 }, async () => {
  const { openReel } = await import('./show-teaser.js');
  const batches = [], ready = Promise.withResolvers();
  const field = {
    beat: () => 0,
    isShowing: () => true,
    extend(scene, beats) {
      scene.beats.push(...beats);
      batches.push(beats);
      if (batches.length === 2) ready.resolve();
    },
  };
  const stream = await openReel(field, 'start');
  stream.advance(0);
  await ready.promise;
  assert.deepEqual(batches.map(batch => batch.map(b => b.reel.n)), [[200, 300], [96, 96]]);
  assert.ok(batches[1][0].umbau && batches[1][1].seamless);
});

test('Teaser · die Eheringe laden in beiden Größen und lassen die Show weiterlaufen', async () => {
  const { beats } = await buildReel(REELS.hochzeit.items.filter(r => r.motif === 'ring'));
  assert.deepEqual([...new Set(beats.map(b => b.reel.n))], [100, 200]);
  for (const b of beats) assert.ok(b.pts.length > 0);
});

test('Auf den kleinen Sportwagen folgt direkt der detaillierte GT ohne zweiten Drehzahlmesser', async () => {
  for (const id of ['start', 'marke']) {
    const cars = REELS[id].items.filter(r => ['drehzahl', 'sportwagen'].includes(r.motif));
    const { beats } = await buildReel(cars);
    const [tacho, morph, coupe, gt] = beats.slice(-4);
    // Ein Frame kann über das Ende hinauslaufen. Die Nadel muss exakt
    // auf dem Startpunkt des Umbaus landen, sonst startet ein zweiter Anflug.
    assert.deepEqual(poseAt(tacho, tacho.hold + 0.1).map(p => p.slice(0, 3)), morph.pts.map(p => p.slice(0, 3)));
    assert.equal(coupe.reel.n, 200);
    assert.ok(!coupe.umbau && coupe.live);
    assert.equal(gt.reel.pkg, 'ODYSSEY');
    assert.ok(gt.reel.n >= 660 && gt.pts.length === gt.reel.n);
    assert.ok(gt.live && !gt.cloud && !gt.umbau);
    assert.equal(beats.filter(b => b.umbau).length, 1);
    const flat = await buildReel(cars, { art: '2d' });
    assert.ok(flat.beats.every(b => b.reel.n <= 300 && b.reel.motif !== 'sportwagen'));
  }
});

test('Die Flaggen zeigen jeweils nur einen kurzen Ausschnitt der Welle', async () => {
  const { REEL_RATE } = await import('./show-teaser.js');
  const { beats } = await buildReel(REELS.start.items.filter(r => r.motif?.endsWith('fahne')));
  assert.equal(beats.length, 2);
  for (const beat of beats) {
    assert.ok(beat.hold / REEL_RATE >= 1 && beat.hold / REEL_RATE < 1.6);
    assert.notDeepEqual(poseAt(beat, 0), poseAt(beat, beat.hold));
  }
});
