// Feedback-Dokument K21 (Moritz und Flo, 11./12.12.2026, „Dann machen wir 7.900 €“): Deutsche Beträge und
// Drohnenzahlen tragen den Tausenderpunkt auch bei vier Stellen, einheitlich mit den Paketpreisen. Wächter für formatNumber (alle berechneten Beträge laufen darüber), für die
// handgeschriebenen deutschen Inhalte (Seiten, FAQ, Oberflächentexte) und für den Zähler der großen Drohnenzahl im
// Startseiten-Teaser (count-to.js: Zielwert sofort in data-n, Zwischenwerte nur im Text, reduzierte Bewegung springt).
// Aufruf: node --test scripts/zahlenformat.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { formatNumber } from '../src/i18n/routing.mjs';

test('formatNumber: Deutsch mit Punkt ab vier Stellen, Englisch und Niederländisch unverändert', () => {
  assert.equal(formatNumber(900), '900');
  assert.equal(formatNumber(7900), '7.900');
  assert.equal(formatNumber(9999), '9.999');
  assert.equal(formatNumber(15000), '15.000');
  assert.equal(formatNumber(1300000), '1.300.000');
  assert.equal(formatNumber(7900, 'de'), '7.900');
  assert.equal(formatNumber(7900, 'en-GB'), '7,900');
  assert.equal(formatNumber(7900, 'nl-NL'), '7.900');
});

// Vierstelliger Betrag oder vierstellige Drohnenzahl ohne Punkt (Jahreszahlen und Koordinaten bleiben frei).
const FOUR_WITH_DOT = /(^|[^0-9.,])[1-9][0-9]{3}(?=( |\u00a0)?(€|Euro|Drohnen))/;
const root = new URL('../src/', import.meta.url);
const deFiles = [
  ...readdirSync(new URL('content/pages/', root)).filter(f => f.endsWith('.yaml')).map(f => `content/pages/${f}`),
  ...readdirSync(new URL('content/faq/', root)).filter(f => f.endsWith('.md')).map(f => `content/faq/${f}`),
];

test('deutsche Seiten und FAQ schreiben vierstellige Beträge und Drohnenzahlen mit Tausenderpunkt', () => {
  const hits = [];
  for (const file of deFiles) {
    readFileSync(new URL(file, root), 'utf8').split('\n').forEach((line, i) => {
      if (/^\s*#/.test(line) || /\b(lat|lon):/.test(line)) return;
      if (FOUR_WITH_DOT.test(line)) hits.push(`${file}:${i + 1}: ${line.trim()}`);
    });
  }
  assert.deepEqual(hits, []);
});

test('deutsche Oberflächentexte schreiben vierstellige Beträge und Drohnenzahlen mit Tausenderpunkt', () => {
  const ui = JSON.parse(readFileSync(new URL('i18n/ui.json', root), 'utf8'));
  const hits = [];
  const walk = (node, path) => {
    for (const [k, v] of Object.entries(node)) {
      if (!v || typeof v !== 'object') continue;
      if (typeof v.de === 'string') { if (FOUR_WITH_DOT.test(v.de)) hits.push(`${path}${k}: ${v.de}`); }
      else walk(v, `${path}${k}.`);
    }
  };
  walk(ui, '');
  assert.deepEqual(hits, []);
});

// Minimale Browser-Umgebung für count-to.js: steuerbare Zeit und Frames, schaltbare reduzierte Bewegung.
function browser({ reduce = false } = {}) {
  let now = 0, id = 0;
  const frames = new Map();
  globalThis.performance = { now: () => now };
  globalThis.requestAnimationFrame = (fn) => { frames.set(++id, fn); return id; };
  globalThis.cancelAnimationFrame = (n) => frames.delete(n);
  globalThis.matchMedia = () => ({ matches: reduce });
  globalThis.document = { documentElement: { classList: { contains: () => false } } };
  return {
    tick(ms) { now += ms; const due = [...frames]; frames.clear(); for (const [, fn] of due) fn(now); },
    get pending() { return frames.size; },
  };
}

test('count-to: erster Wert steht sofort, ein Wechsel zählt durch Zwischenwerte zum Ziel', async () => {
  const env = browser();
  const { counter, COUNT_MS } = await import('../src/scripts/count-to.js');
  const el = { dataset: {}, textContent: '' };
  const set = counter(el);
  set(100);
  assert.equal(el.textContent, '100');
  set(300);
  assert.equal(el.dataset.n, '300', 'Zielwert sofort in data-n');
  assert.equal(el.textContent, '100', 'Text zählt erst mit dem nächsten Frame');
  const seen = new Set();
  for (let t = 0; t <= COUNT_MS + 32 && env.pending; t += 16) { env.tick(16); seen.add(el.textContent); }
  assert.equal(el.textContent, '300');
  assert.ok([...seen].some(s => +s > 100 && +s < 300), `Zwischenwerte gesehen: ${[...seen].join(', ')}`);
  assert.equal(env.pending, 0, 'nach dem Ziel läuft kein Frame mehr');
});

test('count-to: reduzierte Bewegung springt ohne Frame', async () => {
  const env = browser({ reduce: true });
  const { counter } = await import('../src/scripts/count-to.js');
  const el = { dataset: {}, textContent: '' };
  const set = counter(el);
  set(100); set(500);
  assert.equal(el.textContent, '500');
  assert.equal(env.pending, 0);
});
