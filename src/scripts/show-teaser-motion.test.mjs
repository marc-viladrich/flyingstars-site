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
  const { REEL_RATE } = await import('./show-teaser.js');
  const peak = PUMA_JUMP_PHASES.at(-1).to;
  assert.equal(jump.hold, peak + 0.5 * REEL_RATE);
  assert.deepEqual(poseAt(jump, peak), poseAt(jump, jump.hold));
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
    assert.equal(gt.reel.n, 490);
    assert.equal(gt.pts.length, gt.reel.n);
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

test('FlyingStars-Stufen haben Luft zum Rand und Zeit zum Vergleichen', async () => {
  const { REEL_RATE } = await import('./show-teaser.js');
  const { HOME_REEL, buildShot } = await import('./himmel/home-reel.js');
  const original = await buildShot(HOME_REEL.logo, { fade: false });
  for (const { items } of Object.values(REELS)) {
    const logos = items.filter(r => r.kind === 'logo');
    if (!logos.length) continue;
    const { beats } = await buildReel(logos);
    assert.deepEqual(beats.map(b => b.reel.n), [100, 200, 300]);
    for (const b of beats.slice(0, 2)) {
      // Auf schmalen Bühnen beträgt die Projektionsbreite 2 × 1,15 × 40 %.
      assert.ok(b.zoom * 2.3 * 0.4 <= 0.87);
      assert.ok(b.hold / REEL_RATE >= 0.89 && b.hold / REEL_RATE <= 1.05);
    }
    const last = beats.at(-1);
    const extra = last.hold / REEL_RATE - original.hold;
    assert.ok(extra >= 0.35 && extra <= 0.5);
    assert.deepEqual(poseAt(last, original.hold * REEL_RATE), poseAt(last, last.hold));
  }
});

test('Logo-Block, Originalaufnahmen und Abschluss der Startseite', async () => {
  const { REEL_RATE } = await import('./show-teaser.js');
  const { HOME_REEL, buildShot } = await import('./himmel/home-reel.js');
  for (const id of ['start', 'marke']) {
    const items = REELS[id].items;
    const logo = r => r.kind === 'logo' || r.kind === 'showcaseLogo';
    assert.ok(!items.slice(items.findIndex(r => !logo(r))).some(logo));
  }
  const { beats } = await buildReel('start');
  for (const [id, match] of [['logo', r => r.kind === 'logo' && r.n === 300], ['bokkenrijders', r => r.motif === 'teufel']]) {
    const original = await buildShot(HOME_REEL[id]);
    const b = beats.find(b => match(b.reel));
    assert.equal(b.original, true);
    for (const u of [0.2, 0.53, 0.84]) {
      const expected = poseAt(original, original.hold * u);
      const actual = poseAt(b, original.hold * REEL_RATE * u);
      assert.equal(actual.length, expected.length);
      assert.ok(actual.every((p, j) => p.every((v,k) => Math.abs(v - expected[j][k]) < 1e-6)), id);
    }
  }
  const arms = beats.filter(b => b.reel.motif === 'roboter');
  assert.ok(arms.reduce((s,b) => s+b.hold,0) / REEL_RATE < 4);
  const finale = beats.slice(-3);
  assert.deepEqual(finale.map(b => [b.reel.motif, b.reel.n]), [
    ['phoenix', 800], ['weihnachtsmann', 1000], ['lichtwelle', 1200],
  ]);
  assert.ok(finale[0].hold <= 8.8);
  const wave = finale[2];
  assert.equal(wave.pts.length, 1200);
  for (const t of [0, wave.hold / 2, wave.hold]) {
    const points = poseAt(wave, t);
    assert.ok(points.every(p => p.every(Number.isFinite) && p[3] > 0.3));
    assert.equal(new Set(points.map(p => p.slice(0,3).join(','))).size, 1200);
  }
});

test('Weihnachtsmann winkt aus dem Handgelenk und behält beide Stiefel am Boden', async () => {
  const { prepareScene } = await import('./scenes/index.js');
  const { beats: [santa] } = await (await prepareScene({ build: 'santaWave' }, 1000))();
  const start = poseAt(santa, 0);
  assert.equal(start.length, 1000);
  let moving = 0;
  for (let frame = 1; frame <= 32; frame++) {
    const current = poseAt(santa, frame * 0.25);
    assert.ok(current.every(p => p.every(Number.isFinite) && p[3] > 0.7));
    let offset = 0;
    for (const [j, p] of start.entries()) {
      if (p[1] < -0.91) assert.deepEqual(current[j].slice(0, 3), p.slice(0, 3));
      if (p[0] > 0.54 && p[1] > 0.6) offset = Math.max(offset, Math.abs(p[0] - current[j][0]));
    }
    if (offset > 0.07) moving++;
  }
  assert.ok(moving >= 16);
  const { beats: [large] } = await (await prepareScene({ build: 'santaWave' }, 1200))();
  assert.equal(poseAt(large, 2).filter(p => p[3] > 0.05).length, 1000);
});

test('Eigene Motive in allen Sprachen, keine doppelte Szene bei Rentier und Skyline', async () => {
  const { getConfiguratorContent, occasionOfMotif } = await import('../content/show-configurator.js');
  const { buildSequence } = await import('./show-scenes.js');
  for (const [id, previous, n] of [['weihnachtsmann', 'rentiersprung', 1000], ['lichtwelle', 'metropole', 1200]]) {
    const item = REELS.start.items.find(r => r.motif === id);
    assert.deepEqual(item?.drones, [n]);
    for (const locale of ['de', 'en', 'nl']) {
      const { OCCASIONS } = getConfiguratorContent(locale);
      const occasion = OCCASIONS.find(o => o.id === item.occasion);
      assert.ok(occasionOfMotif(OCCASIONS, id));
      const m = occasion.motifs.find(m => m.id === id);
      assert.ok(m.label && !m.label.includes('showConfigurator.'));
      assert.ok(m.tiers.ODYSSEY.caption && !m.tiers.ODYSSEY.caption.includes('showConfigurator.'));
      if (locale !== 'de') continue;
      const base = occasion.motifs.find(m => m.id === previous);
      const { beats } = await buildSequence([base, m], 'ODYSSEY', 1200, null, occasion.id);
      assert.deepEqual(beats.map(b => b.segment), [0, 1]);
      assert.equal(beats[0].drones, id === 'weihnachtsmann' ? 700 : 580);
      const solo = await buildSequence([m], 'ODYSSEY', n, null, occasion.id);
      assert.equal(solo.beats.length, 1);
      for (const b of [beats[1], solo.beats[0]]) {
        assert.equal(b.drones, n);
        assert.equal(poseAt(b, 1).filter(p => p[3] > 0.05).length, n);
      }
    }
  }
});

test('Lichtwelle trägt den Impuls durch das Bild, während das Gewebe ruhig schwingt', async () => {
  const { prepareScene } = await import('./scenes/index.js');
  const { beats: [wave] } = await (await prepareScene({ build: 'lightWave' }, 1200))();
  const start = poseAt(wave, 0);
  const span = Math.max(...start.map(p => p[0])) - Math.min(...start.map(p => p[0]));
  let previous = start;
  const centers = [];
  for (let frame = 1; frame <= 48; frame++) {
    const current = poseAt(wave, wave.hold * frame / 48);
    for (const [j, p] of current.entries()) {
      const q = previous[j];
      assert.ok(Math.hypot(p[0]-q[0], p[1]-q[1], p[2]-q[2]) < 0.007*span);
    }
    if ([12, 24, 36].includes(frame)) {
      const warm = current.filter(p => p[4] > 225 && p[5] > 185);
      assert.ok(warm.length > 50 && warm.length < 240);
      centers.push(warm.reduce((x, p) => x + p[0], 0) / warm.length);
    }
    previous = current;
  }
  assert.ok(centers[0] < -0.3*span && Math.abs(centers[1]) < 0.05*span && centers[2] > 0.3*span);
});
