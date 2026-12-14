import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TEASER_SLUGS } from '../content/reference-teasers.mjs';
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
