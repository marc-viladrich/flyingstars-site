import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withHeroCut } from '../content/show-reels.mjs';
import { TEASER_SHOTS, TEASER_SLUGS } from '../content/reference-teasers.mjs';
import { referencePoster } from '../lib/reference-poster.mjs';
import { highlightReel, reelScenes } from './show-sequence-direction.mjs';
import { unpackClip, createTrackSampler } from './show-data.js';
import { decodeTeaserFsb, sampleTeaserFrame } from './reference-teaser-format.mjs';

// Die LED-Kerne sollen bei der Wiedergabe im Bild bleiben, auch zwischen zwei Stützstellen.
// Abstände relativ zur Bildhöhe, unabhängig vom Seitenverhältnis der umgebenden Karte.
test('Kurzvorschauen zeigen bewegte Konturen einschließlich Randpunkten', () => {
  const clipped = [];
  for (const slug of TEASER_SLUGS) {
    const file = new URL('../../public/media/projekte/' + slug + '/showfolge/teaser.fsb', import.meta.url);
    const reel = decodeTeaserFsb(readFileSync(file));
    const out = new Float32Array(reel.maxTracks * 6);
    for (const [i, shot] of reel.shots.entries()) {
      let extent = 0;
      for (let t = shot.start; t < shot.end; t += 1 / 30) {
        const { count } = sampleTeaserFrame(reel, t, out);
        for (let j = 0; j < count * 6; j += 6) {
          if (out[j+5] * Math.max(out[j+2], out[j+3], out[j+4]) < 24) continue;
          extent = Math.max(extent, Math.abs(out[j]) * 9 / 8, Math.abs(out[j+1]) * 2);
        }
      }
      if (!(extent > 0 && extent <= 0.98)) clipped.push([slug, i, extent.toFixed(3)]);
    }
  }
  assert.deepEqual(clipped, []);
});

const tripleZ = 'fruehlingsshow-triple-z';
const essen = 'fruehlingsfest-essen';

test('Im Standbild sitzt der Kolibri etwas links und knapp über der Bildmitte', async () => {
  const svg = await referencePoster(tripleZ);
  const pts = [...svg.matchAll(/M(\d+) (\d+)h0/g)];
  const center = i => {
    const values = pts.map(p => Number(p[i]));
    return (Math.min(...values) + Math.max(...values)) / 2;
  };
  assert.ok(center(1) >= 375 && center(1) <= 390);
  assert.ok(center(2) >= 210 && center(2) <= 225);
});

// Dieselben Flugbahnen in der Hero-Kamera und im kompakten, vorab kodierten Kurzschnitt.
for (const [slug, id] of [[tripleZ, 'f09'], [essen, 'f01']]) {
  test(slug + ' · Kopffreiheit in der Referenzkarte und im Hero, auch beim Flügelschlag und Abheben', () => {
    const src = '/media/projekte/' + slug + '/showfolge.json';
    const index = withHeroCut(src, JSON.parse(readFileSync('public' + src)));
    const file = name => readFileSync('public/media/projekte/' + slug + '/showfolge/' + name + '.fsb');
    const clip = unpackClip(file(id));
    const sample = createTrackSampler(clip, true);
    const scenes = reelScenes(index);
    const reel = highlightReel(index.teaser, scenes);
    const [lo, hi] = scenes.find(s => s.id === id).box ?? clip.box;
    const scale = Math.min(1.6 / (hi[0] - lo[0]), .92 / (hi[1] - lo[1]));
    const card = decodeTeaserFsb(file('teaser'));
    const out = new Float32Array(card.maxTracks * 6), p = new Float32Array(7);
    const cut = index.teaser.reel.findIndex(([scene]) => scene === id);
    const hero = reel.shots[cut];
    const shot = card.shots[TEASER_SHOTS[slug].indexOf(cut)];
    for (let frame = 0; frame < 60; frame++) {
      const u = frame / 60;
      const { count } = sampleTeaserFrame(card, shot.start + u * shot.seconds, out, false);
      for (let i = 0; i < count * 6; i += 6) {
        if (out[i+5] * Math.max(out[i+2], out[i+3], out[i+4]) < 24) continue;
        assert.ok(out[i+1] <= .41 && out[i+1] >= -.47, 'Karte · ' + frame);
      }
      const { tau } = reel.at(hero.start + u * hero.seconds);
      for (let j = 0; j < clip.K; j++) {
        sample(tau, j, p);
        if (p[6] * Math.max(p[3], p[4], p[5]) < 24) continue;
        const y = (p[1] - (lo[1] + hi[1]) / 2) * scale;
        assert.ok(y <= .41 && y >= -.47, 'Hero · ' + frame);
      }
    }
  });
}
