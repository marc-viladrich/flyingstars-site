import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleOutline, circle, heartOutline, rings, clock, star, extrude, torusPair, burstSphere, evenSubset } from '../src/scripts/show-geometry.js';
import { OCCASIONS, STEPS, PACKAGE_ORDER, stufeOf } from '../src/content/show-configurator.js';
import * as shapes from '../src/scripts/show-shapes.js';

// The drone count of a package must be the drone count in the picture.
for (const n of [100, 200, 300]) {
  test(`Jede Form hat genau ${n} Punkte`, () => {
    for (const [name, pts] of Object.entries({ heart: heartOutline(n), rings: rings(n), clock: clock(n), star: star(n), torus: torusPair(n), burst: burstSphere(n), extrude: extrude(star(n), n, 0.3) })) {
      assert.equal(pts.length, n, name);
      assert.ok(pts.every((p) => p.every(Number.isFinite)), `${name} has non-finite coordinates`);
    }
  });
}

test('Punkte entlang einer Kontur liegen gleichmäßig', () => {
  const pts = sampleOutline([circle(0, 0, 1, 360)], 60);
  const gaps = pts.map((p, i) => Math.hypot(p[0] - pts[(i + 1) % 60][0], p[1] - pts[(i + 1) % 60][1]));
  assert.ok(Math.max(...gaps) / Math.min(...gaps) < 1.05);
});

test('Gleichmäßige Teilmenge behält die ganze Form', () => {
  const line = Array.from({ length: 600 }, (_, i) => [i, 0, 0]);
  const sub = evenSubset(line, 300);
  assert.equal(sub.length, 300);
  assert.ok(Math.max(...sub.map((p) => p[0])) > 590 && Math.min(...sub.map((p) => p[0])) < 10);
});

test('Motivformen haben genau die verlangte Punktzahl', () => {
  for (const n of [100, 200, 300]) for (const name of ['twoRings', 'shield', 'shield3d', 'tower', 'tower3d', 'waves', 'gate3d', 'rocket', 'rocket3d', 'maskPair', 'maskPair3d', 'mask3d', 'curtain', 'burst2d', 'bursts3d', 'sparkleShell', 'hand3d', 'hand2d', 'flute2d', 'flute3d', 'bubbles', 'trophy2d', 'trophy3d', 'bulb2d', 'bulbGlass', 'filament', 'notes2d', 'notes3d', 'clover2d', 'clover3d', 'brilliant', 'globe', 'rocketSolid', 'launchPad', 'moonHorizon', 'starField']) {
    const raw = shapes[name](n), pts = name.startsWith('maskPair') ? raw.flat() : raw;
    assert.equal(pts.length, n, `${name} ${n}`);
    assert.ok(pts.every((p) => p.every(Number.isFinite)), `${name} ${n} has non-finite coordinates`);
  }
  assert.equal(shapes.curtain(150, 1).length, 150);
  assert.equal(shapes.clockFace(200, 6, 0.3).length, 200);
  for (const n of [90, 100, 200, 300]) {
    assert.equal(shapes.engagementRing(n).flat().length, n, `engagementRing ${n}`);
    assert.equal(shapes.solitaire(n).flat().length, n, `solitaire ${n}`);
    assert.equal(shapes.torusLink(n).flat().length, n, `torusLink ${n}`);
    assert.equal(shapes.flagStar(n).flat().length, n, `flagStar ${n}`);
    assert.equal(shapes.bulb3d(n).flat().length, n, `bulb3d ${n}`);
    assert.equal(shapes.trophy3d(n, 0.2).length, n, `trophy3d base ${n}`);
    assert.equal(shapes.clover3d(n, 3).length, n, `clover3d three leaves ${n}`);
    const m = shapes.melody(n); assert.equal(m.staff.length + m.notes.flat().length, n, `melody ${n}`);
  }
});

test('Jeder Anlass hat vier bis fünfzig Motive (Runde 24/10: Katalog-, Show- und Wahrzeichenmotive), SPARK mindestens drei; Fassungen je Stufe; jede Fassung hat ihre Mindestzahl', () => {
  assert.deepEqual(STEPS.map((s) => s.pkg), PACKAGE_ORDER);
  for (const occasion of OCCASIONS) {
    // 12.12.2026: Stadtfest mit Wahrzeichen, Flaggen und High-Drone-Step-Ups bis 1.500 Drohnen hat knapp 55 Motive; Obergrenze 60
    assert.ok(occasion.motifs.length >= 4 && occasion.motifs.length <= 60, `${occasion.id}: ${occasion.motifs.length} Motive`);
    assert.ok(occasion.motifs.filter((m) => m.tiers.SPARK).length >= 3, `${occasion.id}: SPARK keeps at least three motifs`);
    for (const motif of occasion.motifs) {
      // SPARK may leave out a motif that its drones cannot draw; every motif has an ODYSSEY version, a package that has
      // the motif keeps it in every larger package (sechzehnte Fassung: Freischalt-Leiter, minDrones je Fassung)
      const builds = PACKAGE_ORDER.map((pkg) => motif.tiers[pkg]?.build).filter(Boolean);
      // 12.12.2026 (Marc): Ohne 3D/3D+-Trennung spielen alle eingestuften 3D-Motive (Stufe '3D' und '3D+') ab dem ersten
      // Paket lückenlos bis ODYSSEY; Katalogmotive ohne 3D-Fassung bleiben nur SPARK; reine Geschichten nur ODYSSEY.
      // HORIZON (200–290) darf dieselbe starke Umbau-/Story-Fassung spielen wie ODYSSEY (300+), nur SPARK (2D) bleibt eigen.
      const stufe = stufeOf(motif), first = PACKAGE_ORDER.findIndex((pkg) => motif.tiers[pkg]), id = `${occasion.id}/${motif.id}`;
      assert.ok(first >= 0, `${id}: keine Fassung`);
      const covered = (pkg) => (pkg === 'ODYSSEY' || pkg === 'HORIZON') && motif.coveredBy && occasion.motifs.some((x) => x.id === motif.coveredBy && x.tiers[pkg]);
      if (stufe === '3D' || stufe === '3D+') PACKAGE_ORDER.slice(first).forEach((pkg) => assert.ok(motif.tiers[pkg] || covered(pkg), `${id}: ${pkg} fehlt nach ${PACKAGE_ORDER[first]}`));
      else if ('flat' in motif) assert.deepEqual(Object.keys(motif.tiers), ['SPARK'], `${id}: ohne 3D-Fassung nur SPARK`);
      else assert.deepEqual(Object.keys(motif.tiers), ['ODYSSEY'], `${id}: eigene Geschichte ohne Stufe nur ODYSSEY`);
      for (const pkg of PACKAGE_ORDER) if (motif.tiers[pkg]) assert.ok(Number.isFinite(motif.tiers[pkg].minDrones), `${occasion.id}/${motif.id} ${pkg}: minDrones`);
      if (motif.tiers.SPARK && motif.tiers.HORIZON) assert.notEqual(motif.tiers.SPARK.build, motif.tiers.HORIZON.build, `${id}: 2D und 3D brauchen eigene Fassungen`);
      if (motif.tiers.SPARK && motif.tiers.ODYSSEY) assert.notEqual(motif.tiers.SPARK.build, motif.tiers.ODYSSEY.build, `${id}: 2D und 3D+ brauchen eigene Fassungen`);
    }
  }
  // Runde 10b: eine Show (Anlass × Paket) zeigt keine Fassung doppelt. Über Anlässe hinweg teilen sich nur ausdrücklich
  // gewollte Fassungen (Marc: der gemischte Fernsehturm ersetzt auch das Jubiläums-Motiv); der Drache nutzt dragonRise in 3D
  // als „drache“ und in 3D+ als „drachenflug“, also nie zweimal in derselben Show.
  // 02.12.2026: der Equalizer (Bühne) gehört zu Stadtfest und Kultur
  const SHARED = new Set([
    'fernsehturm2d', 'fernsehturm3d', 'fernsehturmPlus', 'cyclist3d', 'cyclistStory', 'marketSquare3d', 'marketSquareStory',
    'soundField3d', 'soundFieldStory', 'equalizer2d', 'equalizer3d', 'equalizerStory',
    'starDome3d', 'starDomeStory', 'wineGlass3d', 'wineGlassStory', 'compassRose3d', 'compassRoseStory',
    'zeppelin3d', 'zeppelinStory', 'steamTrain3d', 'steamTrainStory', 'phoenix3d', 'phoenixStory',
    'soccerBall3d', 'soccerBallStory', 'harborMetropolis3d', 'harborMetropolisStory',
    'celestialClockwork3d', 'celestialClockworkStory',
    'castle3d', 'castleStory',
    'astronaut3d', 'astronautStory', 'ferrisWheel3d', 'ferrisWheelStory', 'earthGlobe3d', 'earthGlobeStory',
    'showclip:st-wal', 'showclip:st-wal:swing', 'showclip:st-vogelflug', 'showclip:st-vogelflug:swing',
  ]);
  for (const o of OCCASIONS) for (const pkg of PACKAGE_ORDER) {
    const builds = o.motifs.map((m) => m.tiers[pkg]?.build).filter(Boolean);
    assert.equal(new Set(builds).size, builds.length, `${o.id} ${pkg}: eine Fassung doppelt in derselben Show`);
  }
  const owner = new Map();
  for (const o of OCCASIONS) for (const m of o.motifs) for (const t of Object.values(m.tiers)) {
    const prev = owner.get(t.build);
    if (prev && prev !== o.id) assert.ok(SHARED.has(t.build), `${t.build}: zwischen ${prev} und ${o.id} geteilt`);
    owner.set(t.build, o.id);
  }
});

test('Übergänge: höchstens zwei pro Runde in jedem Paket, Figuren nur bei SPARK und nur mit Bezug zum Anlass', async () => {
  const { transitions } = await import('../src/scripts/scenes/interludes.js');
  const withFigure = new Set(['kultur', 'festival']); // Marc, round 12: the fan for culture, the gate for a city festival
  for (const pkg of PACKAGE_ORDER) for (const occasion of [...OCCASIONS.map((o) => o.id), 'unbekannt']) for (let k = 1; k <= 6; k++) {
    const plan = transitions(occasion, k, pkg);
    assert.ok(plan.length <= 2, `${pkg} ${occasion}/${k}: at most two transitions`);
    if (k >= 2) assert.ok(plan.length >= 1 && plan[0].before === 1 && !plan[0].figure, `${pkg} ${occasion}/${k}: the living cloud comes first`);
    assert.ok(plan.every((q) => q.before >= 1 && q.before < k), `${occasion}/${k}: transitions sit between motifs (vierzehnte Fassung: nie vor dem Neustart, der läuft durch die Wolke)`);
    for (const q of plan.filter((x) => x.figure)) {
      assert.equal(pkg, 'SPARK', 'figures only in SPARK');
      assert.ok(withFigure.has(occasion), `${occasion}: figure without a link to the occasion`);
      const b = q.figure(100);
      assert.equal(b.pts.length, 100); assert.ok(b.interlude && b.pts.every((p) => p.every(Number.isFinite)));
    }
  }
});
