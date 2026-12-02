// Showdaten aus echten FlyingStars-Shows (src/scripts/show-data.js): Format der Ausschnitte für Fallstudien und Konfigurator.
// Aufruf: node --test scripts/show-data.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { unpackClip, sampleTrack } from '../src/scripts/show-data.js';

test('Differenzen ab dem zweiten Bild werden aufsummiert, Farbe 0 heißt aus, An- und Ausgehen weich', () => {
  // 2 Spuren, 2 Positionsbilder, 2 Farbbilder; Spur 1 geht im zweiten Farbbild aus
  const clip = unpackClip({ id: 't', tracks: 2, q: 250, posFps: 1, colFps: 1, duration: 1, box: [[-250, -250, 0], [250, 250, 0]], lit: 2,
    p: [0, 0, 0, 250, 0, 0, /* Bild 2 als Änderung */ 250, 0, 0, 0, 0, 0], c: [0xf00, 0x0f0, /* Bild 2 */ 0, -0x0f0] });
  const o = new Float32Array(7);
  assert.equal(sampleTrack(clip, 0, 1, o), true); assert.equal(o[0], 1); assert.deepEqual([o[3], o[4], o[5]], [255, 0, 0]);
  assert.equal(sampleTrack(clip, 0, 0.5, o), true); assert.equal(o[0], 0.5);
  assert.equal(sampleTrack(clip, 1, 0.5, o), true); assert.ok(Math.abs(o[6] - 0.5) < 1e-6, 'geht weich aus');
  sampleTrack(clip, 1, 1, o); assert.equal(o[6], 0, 'am Ende aus');
});

test('jede Showfolge einer Fallstudie hat je Szene Daten und Vorschaubild, die Daten passen zur Spurzahl', () => {
  const root = new URL('../public/media/projekte/', import.meta.url);
  for (const slug of readdirSync(root)) {
    const index = new URL(`${slug}/showfolge.json`, root);
    if (!existsSync(index)) continue;
    const { tracks, scenes } = JSON.parse(readFileSync(index, 'utf8'));
    assert.ok(scenes.length >= 3, `${slug}: zu wenige Szenen`);
    for (const { id, storyOnly } of scenes) {
      const data = JSON.parse(readFileSync(new URL(`${slug}/showfolge/${id}.json`, root), 'utf8'));
      assert.equal(data.tracks, tracks, `${slug}/${id}: Spurzahl`);
      assert.equal(data.p.length % (3 * tracks), 0, `${slug}/${id}: Positionen`);
      assert.equal(data.c.length % tracks, 0, `${slug}/${id}: Farben`);
      // Szenen nur für die Geschichte stehen auf keiner Karte und brauchen kein Vorschaubild
      if (!storyOnly) assert.ok(existsSync(new URL(`${slug}/showfolge/${id}.webp`, root)), `${slug}/${id}: Vorschaubild fehlt`);
    }
  }
});
