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

test('Die fliegenden Logo-Punkte behalten bis zum Abflug ihre laufende LED-Spur und Belichtung', async () => {
  const { REEL_RATE } = await import('./show-teaser.js');
  const { beats: [,, logo, morph] } = await buildReel(REELS.start.items.slice(0, 2));
  const end = poseAt(logo, logo.hold);
  const t = REEL_RATE * 0.12;
  const start = poseAt(morph, 0), current = poseAt(morph, t);
  const { buildShot, HOME_REEL } = await import('./himmel/home-reel.js');
  const { ranges: [[index, from, to, seconds]] } = HOME_REEL.logo;
  const extended = await buildShot({ ...HOME_REEL.logo, ranges: [[index, from, to + (to-from)/seconds, seconds+1]] }, { fade: false });
  const expected = poseAt(extended, seconds + t/REEL_RATE);
  let moving = 0;
  for (const [j, p] of start.entries()) {
    assert.ok(p.every((v,k) => Math.abs(v-end[j][k]) < 1e-6));
    assert.equal(morph.originalMix(j, 0), 1);
    if (morph.umbau.slotOf[j] >= 0) assert.ok(Math.abs(morph.originalMix(j, morph.hold)) < 1e-10);
    if (morph.umbau.leave[j] <= t || p[3] < 0.05) continue;
    assert.equal(morph.originalMix(j, t), 1);
    if (Math.hypot(...p.slice(0,3).map((v,k) => v-current[j][k])) > 0.0001) moving++;
    assert.ok(current[j].every((v,k) => Math.abs(v-expected[j][k]) < 1e-5), 'Position, Helligkeit und Farbe aus der laufenden Spur');
  }
  assert.ok(moving > 170);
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

test('Der Teaser zeigt beide Flaggen jeweils für höchstens 1,6 Sekunden', async () => {
  const { REEL_RATE } = await import('./show-teaser.js');
  const { beats } = await buildReel(REELS.start.items.filter(r => r.motif?.endsWith('fahne')));
  assert.equal(beats.length, 2);
  for (const beat of beats) {
    assert.ok(beat.hold / REEL_RATE >= 1 && beat.hold / REEL_RATE < 1.6);
    assert.notDeepEqual(poseAt(beat, 0), poseAt(beat, beat.hold));
  }
});

test('Deutschland zeichnet erst die Grenze, dann die Landesfarben in beiden Fassungen und im Teaser', async () => {
  const { REEL_RATE } = await import('./show-teaser.js');
  const { prepareScene } = await import('./scenes/index.js');
  const { beats: [teaser] } = await buildReel(REELS.start.items.filter(r => r.motif === 'deutschlandfahne'));
  const visible = (b, t) => poseAt(b, t).filter(p => p[3] > 0.05);
  for (const build of ['germanyFlag3d', 'germanyFlagStory', null]) {
    const b = build ? (await (await prepareScene({ build }, 1200))()).beats[0] : teaser;
    const light = t => poseAt(b, t).reduce((sum, p) => sum + p[3], 0);
    const before = light(-0.15), at = light(0), after = light(0.15);
    assert.ok(before > 0 && before < at && at < after, 'Die Küste leuchtet über die Ankunft hinweg weiter auf');
    assert.ok(after - at < 2 * (at - before), 'keine zweite Anlauframpe');
    const edge = visible(b, 2.5);
    assert.ok(edge.length >= 70 && edge.length < 105, 'nur der Umriss leuchtet');
    assert.ok(edge.every(p => p[5] > 200 && p[6] > 150));
    const partial = visible(b, 1);
    assert.ok(partial.length > 30 && partial.length < 55);
    assert.ok(partial.some(p => p[3] > 0.1 && p[3] < 0.9), 'weiche Vorderkante');
    const mid = visible(b, 3.8);
    assert.ok(mid.length > edge.length && mid.length < 230);
    const full = visible(b, b.stillAt);
    assert.equal(full.length, 230);
    assert.ok(full.some(p => p[6] > p[4]) && full.some(p => p[5] < 10) && full.some(p => p[5] > 100 && p[6] < 5));
    assert.ok(b.stillAt <= b.hold);
    if (build) assert.ok(b.hold / (teaser.hold / REEL_RATE) > 5);
  }
});

test('BMW bleibt knapp 0,9 Sekunden sichtbar', async () => {
  const { REEL_RATE } = await import('./show-teaser.js');
  const { beats: [bmw] } = await buildReel(REELS.start.items.filter(r => r.logoId === 'bmw'));
  assert.ok(bmw.hold / REEL_RATE >= 0.8 && bmw.hold / REEL_RATE < 1);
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
    assert.equal(last.hold, original.hold * REEL_RATE);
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
  const { beats, loopJoined } = await buildReel('start');
  assert.ok(loopJoined);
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
  const finale = beats.slice(-4, -1);
  assert.deepEqual(finale.map(b => [b.reel.motif, b.reel.n]), [
    ['phoenix', 800], ['weihnachtsmann', 1000], ['lichtwelle', 1200],
  ]);
  assert.ok(finale[0].hold <= 8.8);
  const wave = finale[2], close = beats.at(-1);
  assert.ok(close.seamless && !close.cloud && close.umbau);
  assert.equal(close.umbau.from, 1200);
  assert.equal(close.umbau.to, 100);
  assert.equal(close.drones, wave.drones, 'kein Aufblähen der Welle');
  const end = poseAt(wave, wave.hold);
  const mark = poseAt(beats[0], 0);
  const near = (a, b) => a.every((v, k) => Math.abs(v - b[k]) < 1e-5);
  assert.ok(poseAt(close, 0).every((p, j) => near(p, end[j])));
  const flowing = poseAt(close, 0.5);
  assert.ok(flowing.filter((p, j) => close.umbau.leave[j] > 0.5 && !near(p.slice(0, 3), end[j])).length > 500);
  let count = end.length;
  const frames = Math.round(close.hold * 60 / REEL_RATE);
  for (let f = 1; f <= frames; f++) {
    const next = poseAt(close, close.hold * f / frames).filter(p => p[3] > 0.05).length;
    assert.ok(Math.abs(count - next) <= 35, 'gestaffelt ausblenden');
    count = next;
  }
  assert.equal(count, 100);
  poseAt(close, close.hold).forEach((p, j) => {
    const i = close.umbau.slotOf[j];
    if (i >= 0) assert.ok(near(p, mark[i]), 'Logo ohne zweiten Anflug');
  });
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
  // Der Abstand zur Wange blendet die gemeinsame Bewegung des Kopfes aus.
  const cheek = start.findIndex(([x,y,z]) => x < -0.045 && x > -0.12 && y > 0.62 && y < 0.7 && z > 0.19);
  const tips = start.flatMap(([x,y,z], j) => Math.abs(x) < 0.075 && y > 0.205 && y < 0.31 && z > 0.31 ? [j] : []);
  const pom = start.flatMap(([x,y,z], j) => x < -0.24 && y > 0.52 && y < 0.7 && z < 0.02 ? [j] : []);
  assert.ok(cheek >= 0 && tips.length > 3);
  assert.equal(pom.length, 11);
  const length = (frame, j) => Math.hypot(...frame[j].slice(0, 3).map((v, k) => v - frame[cheek][k]));
  let moving = 0;
  for (let frame = 1; frame <= 32; frame++) {
    const current = poseAt(santa, frame * 0.25);
    for (const j of pom) assert.ok(Math.abs(length(current, j) - length(start, j)) < 0.012);
    for (const j of tips) assert.ok(Math.abs(length(current, j) - length(start, j)) < 0.004);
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
      assert.equal(beats[0].drones, id === 'weihnachtsmann' ? 1000 : 580);
      const solo = await buildSequence([m], 'ODYSSEY', n, null, occasion.id);
      assert.equal(solo.beats.length, 1);
      for (const b of [beats[1], solo.beats[0]]) {
        assert.equal(b.drones, n);
        assert.equal(poseAt(b, 1).filter(p => p[3] > 0.05).length, n);
      }
    }
  }
});

test('Teaser zeigt in derselben Zeit nur die erste Hälfte der Lichtwelle', async () => {
  const { REEL_RATE } = await import('./show-teaser.js');
  const { prepareScene } = await import('./scenes/index.js');
  const { beats: [full] } = await (await prepareScene({ build: 'lightWave' }, 1200))();
  const { beats: [cut] } = await buildReel(REELS.start.items.filter(r => r.motif === 'lichtwelle'));
  assert.equal(full.hold, 12);
  assert.equal(cut.hold, full.hold);
  assert.ok(cut.hold / REEL_RATE > 2.6);
  for (const fraction of [0, 0.25, 0.5, 0.75, 1]) {
    assert.deepEqual(poseAt(cut, cut.hold * fraction), poseAt(full, full.hold * fraction / 2));
  }
});

test('Lichtwelle trägt den Impuls durch das Bild, während das Gewebe ruhig schwingt', async () => {
  const { prepareScene } = await import('./scenes/index.js');
  const { beats: [wave] } = await (await prepareScene({ build: 'lightWave' }, 1200))();
  const start = poseAt(wave, 0);
  const span = Math.max(...start.map(p => p[0])) - Math.min(...start.map(p => p[0]));
  let previous = start;
  const end = poseAt(wave, wave.hold);
  const height = new Float64Array(start.length), peak = new Uint8Array(start.length);
  const rising = new Uint8Array(start.length), passes = new Uint8Array(start.length);
  const centers = [];
  for (let frame = 1; frame <= 48; frame++) {
    const current = poseAt(wave, wave.hold * frame / 48);
    for (const [j, p] of current.entries()) {
      const q = previous[j];
      const step = Math.hypot(p[0]-q[0], p[1]-q[1], p[2]-q[2]);
      assert.ok(step < 0.019*span);
      // Den langsamen Grundschwenk aus der Höhe herausrechnen.
      const dy = p[1] - (start[j][1] + (end[j][1] - start[j][1])*frame/48);
      if (dy > height[j]) { height[j] = dy; peak[j] = frame; }
      if (dy > 0.09 && !rising[j]) passes[j]++;
      rising[j] = dy > 0.09 ? 1 : 0;
    }
    if ([12, 24, 36].includes(frame)) {
      const warm = current.filter(p => p[4] > 225 && p[5] > 185);
      assert.ok(warm.length > 50 && warm.length < 240);
      centers.push(warm.reduce((x, p) => x + p[0], 0) / warm.length);
    }
    previous = current;
  }
  // Jede einzelne Drohne hebt sich genau einmal. Die Enden des Bandes
  // erreichen den Scheitel nacheinander, auch auf den äußeren Bahnen.
  assert.ok(passes.every(n => n === 1));
  assert.ok(height.every(y => y > 0.1 && y < 0.24));
  for (const [j, p] of start.entries()) {
    if (p[0] < -1.2) assert.ok(peak[j] < 16);
    if (p[0] > 1.2) assert.ok(peak[j] > 32);
  }
  assert.ok(centers[0] < -0.3*span && Math.abs(centers[1]) < 0.05*span && centers[2] > 0.3*span);
});
