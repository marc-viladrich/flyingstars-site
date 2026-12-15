// Die Startseite schneidet die großen Szenen einzeln. Der Seitenschwarm
// übergibt weiterhin 300 Lichter, das Formular behält seine eigene Obergrenze.
import './show-node-env.mjs';
import { HOME_REEL, buildShot } from '../src/scripts/himmel/home-reel.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync('src/scripts/himmel/folge.js', 'utf8');
const MAX = 400;

test('Startseite: 300 bei der Übergabe, bis 800 im Highlight-Reel', () => {
  assert.match(src, /export const N = 300;/);
  for (const id of ['phoenix', 'astronaut', 'gt', 'fledermaeuse', 'bokkenrijders', 'logo']) assert.ok(HOME_REEL[id], id);
  assert.equal(HOME_REEL.phoenix.n, 800);
  for (const [id, shot] of Object.entries(HOME_REEL)) {
    assert.ok(shot.n > 0 && shot.n <= 800, id);
    for (const [act, from, to, seconds] of shot.ranges) {
      assert.ok(act >= 0 && from >= 0 && to > from && seconds > 0, id);
    }
  }
});

test('Jeder Ausschnitt spielt im Budget, ist lesbar und wechselt im Dunkeln', async () => {
  for (const [id, shot] of Object.entries(HOME_REEL)) {
    const b = await buildShot(shot);
    assert.ok(b.pts.length <= shot.n, id);
    assert.ok(b.hold >= 1.5 && b.hold <= 5, id);
    const out = [];
    let brightest = 0;
    for (let k = 0; k <= 16; k++) {
      let lit = 0;
      for (let j = 0; j < b.pts.length; j++) {
        b.live(b.pts[j], j, k * b.hold / 16, out);
        assert.ok(out.every(Number.isFinite), id);
        if (out[3] > 0.05) lit++;
      }
      if (!k || k === 16) assert.equal(lit, 0, id);
      brightest = Math.max(brightest, lit);
    }
    assert.ok(brightest > 0.5 * shot.n, id);
  }
});

// Formular Runde 7 (Marc 03.12.2026): die 3D+-Folge im Himmelsfenster des Anfrageformulars hält dieselbe Grenze, jedes Stück
// ihrer Runde steht in FORM_PIECES, und jeder Bauname ist in der Engine registriert (scenes/index.js oder scenes/gross).
test('Formular bei 3D+: höchstens 400 Drohnen, Runde vollständig, Baunamen registriert', () => {
  const pieces = src.slice(src.indexOf('const FORM_PIECES = {'), src.indexOf('/** Varianten:'));
  for (const m of pieces.matchAll(/\bn: (\d+)/g)) assert.ok(Number(m[1]) <= MAX, `Stück mit ${m[1]} Drohnen`);
  const first = JSON.parse(src.match(/form: \{[^\n]*first: (\[[^\]]+\])/)[1]);
  for (const id of first) assert.match(pieces, new RegExp(`\\n\\s*${id}: \\{`), `${id} fehlt in FORM_PIECES`);
  const registry = readFileSync('src/scripts/scenes/index.js', 'utf8') + readFileSync('src/scripts/scenes/gross/index.js', 'utf8');
  for (const [, build] of pieces.matchAll(/O\("([^"]+)"/g)) assert.match(registry, new RegExp(`\\b${build}\\b`), `${build} nicht registriert`);
});

// Das Display beginnt mit dem Gesicht; die Laufschrift und die frontale Ebene bleiben erhalten.
test('„Weiß ich noch nicht“: frontales Gesicht und Laufschrift, 300 Drohnen', async () => {
  const schwarm = readFileSync('src/scripts/himmel/schwarm.ts', 'utf8');
  // Seit dem Preismodell 2027 (12.12.2026, Marc: keine Show-Art mehr im Formular) gibt es „Weiß ich noch nicht“ nicht mehr und
  // damit keinen Auslöser; Display und Ausschnitt bleiben, bis Marc entscheidet, wo das LED-Display künftig erscheint.
  assert.match(schwarm, /'led' in spec\) return \(await ledLoad\(\)\)\.face/);
  assert.doesNotMatch(schwarm, /dragon: true|catalog-3d\/drache/);
  const led = src.slice(src.indexOf('const LED_PIECES = {'), src.indexOf('/** Varianten:'));
  assert.ok(led.includes('build: `showclip:${LED_CLIP}`'));
  assert.match(src, /led: \{ n: N, pieces: LED_PIECES, first: \["display"\][^\n]*handover: "first"/);
  const { LED_CLIP, LED_DURATION, LED_FACE_T } = await import('../src/scripts/himmel/led-display.js');
  const { unpackClip, sampleTrack } = await import('../src/scripts/show-data.js');
  const buf = readFileSync(`public/media/szenen/showclips/${LED_CLIP}.fsb`);
  const clip = unpackClip(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  assert.equal(clip.K, 300);
  assert.equal(clip.duration, LED_DURATION);
  const o = new Float32Array(7);
  const sample = (t) => {
    const points = [];
    for (let j = 0; j < clip.K; j++) if (sampleTrack(clip, j, t, o) && o[6] > 0.5) points.push([...o]);
    return points;
  };
  assert.ok(sample(0).length < 150, 'Der Ausschnitt beginnt mit dem Aufbau des Gesichts');
  const face = sample(LED_FACE_T);
  assert.ok(face.length > 200 && face.length < 290, `Gesicht: ${face.length}`);
  const mean = (axis) => face.reduce((sum, p) => sum + p[axis], 0) / face.length;
  const [x, z] = [mean(0), mean(2)];
  const slope = face.reduce((sum, p) => sum + (p[0] - x) * (p[2] - z), 0)
    / face.reduce((sum, p) => sum + (p[0] - x) ** 2, 0);
  assert.ok(Math.abs(slope) < 0.02, `LED-Ebene in der Tiefe geneigt: ${slope}`);
  for (const t of [7.25, 10.25]) {
    const n = sample(t).length;
    assert.ok(n > 30 && n < 130, `Laufschrift bei ${t} s: ${n}`);
  }
});
