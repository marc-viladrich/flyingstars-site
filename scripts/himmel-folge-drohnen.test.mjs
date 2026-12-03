// Runde 11 (Marc 21.11.2026: „auf der Startseite nicht übertreiben und maximal 400 Drohnen, um performance nicht zu sehr zu
// belasten“): kein Stück der Show-Folge in „Feuerwerk? War gestern“ nutzt mehr als 400 Drohnen, und jedes Stück aus FIRST
// steht im Repertoire. Liest den Quelltext (folge.js braucht einen Browser). Aufruf: node --test scripts/himmel-folge-drohnen.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync('src/scripts/himmel/folge.js', 'utf8');
const MAX = 400;

test('Startseite: höchstens 400 Drohnen je Stück', () => {
  const n = Number(src.match(/export const N = (\d+);/)[1]);
  assert.ok(n <= MAX, `N = ${n}`);
  const pieces = src.slice(src.indexOf('const PIECES = {'), src.indexOf('const OPENING'));
  for (const m of pieces.matchAll(/\bn: (\d+)/g)) assert.ok(Number(m[1]) <= MAX, `Stück mit ${m[1]} Drohnen`);
  for (const m of pieces.matchAll(/\b[SH]\("[^"]+", (\d+)/g)) assert.ok(Number(m[1]) <= MAX, `Schritt mit ${m[1]} Drohnen`);
});

test('jedes Stück der ersten Runde steht im Repertoire', () => {
  const first = JSON.parse(src.match(/const FIRST = (\[[^\]]+\]);/)[1]);
  const pieces = src.slice(src.indexOf('const PIECES = {'), src.indexOf('const OPENING'));
  for (const id of first) assert.match(pieces, new RegExp(`\\n\\s*${id}: \\{`), `${id} fehlt in PIECES`);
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

// Formular Runde 8 (Marc 03.12.2026): „Weiß ich noch nicht“ zeigt das LED-Display der Frühlingsshow statt des Drachenkopfs:
// 3, 2, 1, dann das Gesicht, dann der Schriftzug FlyingStars, aus den echten Showspuren (fs-led-321.fsb).
test('„Weiß ich noch nicht“: LED-Display 3, 2, 1 → Gesicht → Schriftzug, 300 Drohnen, kein Drachenkopf mehr', async () => {
  const schwarm = readFileSync('src/scripts/himmel/schwarm.ts', 'utf8');
  assert.match(schwarm, /el\.value === 'offen'\) return \{ led: true \}/);
  assert.doesNotMatch(schwarm, /dragon: true|catalog-3d\/drache/);
  const led = src.slice(src.indexOf('const LED_PIECES = {'), src.indexOf('/** Varianten:'));
  assert.match(led, /build: "showclip:fs-led-321", pkg: "ODYSSEY", n: N/);
  assert.match(src, /led: \{ n: N, pieces: LED_PIECES, first: \["display"\][^\n]*handover: "first"/);
  const { unpackClip, sampleTrack } = await import('../src/scripts/show-data.js');
  const buf = readFileSync('public/media/szenen/showclips/fs-led-321.fsb');
  const clip = unpackClip(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  assert.equal(clip.K, 300);
  const hold = Number(led.match(/hold: ([\d.]+)/)[1]);
  assert.ok(clip.duration >= hold && clip.duration <= hold + 0.9, `Dauer ${clip.duration} s, Standzeit ${hold} s`); // restage: H = hold + 0,9
  const o = new Float32Array(7), lit = (t) => { let n = 0; for (let j = 0; j < clip.K; j++) if (sampleTrack(clip, j, t, o) && o[6] > 0.5) n++; return n; };
  // Ziffern: volles Display mit dunkler Ziffer (3 bei 0,5 s, 2 bei 1,5 s, 1 bei 2,5 s), dann das Gesicht, dann die Laufschrift
  for (const t of [0.5, 1.5, 2.5]) { const n = lit(t); assert.ok(n > 200 && n < 296, `Ziffer bei ${t} s: ${n} leuchtend`); }
  const face = lit(6.5); assert.ok(face > 200 && face < 290, `Gesicht: ${face}`);
  for (const t of [11, 14]) { const n = lit(t); assert.ok(n > 30 && n < 130, `Laufschrift bei ${t} s: ${n}`); }
});
