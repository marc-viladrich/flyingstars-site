import '../../scripts/show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { poseAt } from './scenes/umbau.js';

globalThis.location ??= { pathname: '/' };
const { heroShots } = await import('../lib/hero-shots.mjs');
const { shotBeats, HERO_ZOOM } = await import('./hero-show.js');
const { buildReel } = await import('./show-teaser.js');

test('Seitenkopf der Hochzeitsseite: die beim Bauen aufgelöste Liste zeigt dieselben Bilder wie der Ablauf-Baukasten des Teasers', async () => {
  const { beats: expected } = await buildReel('hochzeitHero', { zoom: HERO_ZOOM });
  // wie im Browser: die Liste kommt als JSON aus dem HTML
  const shots = JSON.parse(JSON.stringify(heroShots('hochzeitHero')));
  const beats = [];
  for (const shot of shots) beats.push(...await shotBeats(shot));
  assert.equal(beats.length, expected.length);
  for (const [i, beat] of beats.entries()) {
    const want = expected[i];
    for (const key of ['frame', 'segment', 'zoom', 'cloud', 'drones', 'hold', 'run']) assert.deepEqual(beat[key], want[key], `Bild ${i}: ${key}`);
    assert.equal(beat.reel.pkg, want.reel.pkg);
    assert.deepEqual(beat.pts, want.pts, `Bild ${i}: Punkte`);
    for (const t of [0, 1.3]) assert.deepEqual(poseAt(beat, t), poseAt(want, t), `Bild ${i}: Lage nach ${t} s`);
  }
});
