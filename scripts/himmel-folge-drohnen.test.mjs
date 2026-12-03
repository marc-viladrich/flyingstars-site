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
