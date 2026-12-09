// Blitz-Wächter der Showfolgen (tools/showfolge-takt/blitz.mjs). Aufruf: node --test src/scripts/show-sequence-flash.test.mjs
// Marc, 09.12.2026 zur Pyramide im Frühlingsfest Essen: „epileptikerunfreundlich“. Kein Motiv darf über die Player-Uhr mehr
// als dreimal je Sekunde blitzen (WCAG 2.3.1). Geprüft werden alle Showfolgen, alle Szenen, so wie der Player sie abspielt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allSlugs, flashCheck } from '../../tools/showfolge-takt/blitz.mjs';
import { loadShow } from '../../tools/showfolge-takt/messen.mjs';

// Bekannte Treffer in Showfolgen, die nicht in dieser Runde behandelt wurden (Entscheidung bei Marc, Bericht 09.12.2026).
// Die Liste darf nur kürzer werden: neue Treffer, auch in diesen Shows, lassen den Test scheitern.
const KNOWN = {
  'extraschicht-duisburg': ['u01'],
  'fruehlingsshow-triple-z': ['f07', 'f07-2'],
};

// Künstliche Szene im Quelltempo: Raster aus 24 Spalten × 4 Zeilen, light(t, x, y) gibt 0 oder 1
function synthetic(light, D = 6) {
  const W = 24, H = 4, K = W * H, posFps = 5, colFps = 24, FP = D * posFps + 1, FC = D * colFps + 1;
  const pos = new Float32Array(FP * K * 3), col = new Int32Array(FC * K);
  for (let f = 0; f < FP; f++) for (let j = 0; j < K; j++) { pos[3 * (f * K + j)] = (j % W) / 12 - 1; pos[3 * (f * K + j) + 1] = Math.floor(j / W) / 12 - 0.15; }
  for (let f = 0; f < FC; f++) for (let j = 0; j < K; j++) col[f * K + j] = light(f / colFps, j % W, Math.floor(j / W)) ? 0xffffff : 0;
  return { K, FP, FC, posFps, colFps, duration: D, pos, col, box: [[-1, -0.15], [0.92, 0.1]], gain: 1, is2d: true };
}
const atSource = { time: { pacedRate: () => 1 }, legacy: true };
const hitsOf = (clip) => {
  const calm = synthetic(() => 1);
  const show = { index: { speed: 1 }, scenes: [{ id: 'x', from: 0, to: 6 }, { id: 'ruhig', from: 20, to: 26 }], clips: [clip, calm] };
  return flashCheck(show, atSource).hits.filter((h) => h.scene === 'x');
};

test('ein flächiges Blinken mit 5 Hz ist ein Treffer, mit 2 Hz nicht', () => {
  assert.ok(hitsOf(synthetic((t) => Math.floor(t * 10) % 2 === 0)).length > 0, '5 Hz');
  assert.equal(hitsOf(synthetic((t) => Math.floor(t * 4) % 2 === 0)).length, 0, '2 Hz');
  // nur eine Hälfte blinkt mit 5 Hz: nicht mehr als die Hälfte des Lichts, kein Treffer
  assert.equal(hitsOf(synthetic((t, x) => x < 12 || Math.floor(t * 10) % 2 === 0)).length, 0, 'halbe Fläche');
});

test('eine Laufschrift schaltet jede Drohne oft, blitzt aber nicht', () => {
  // Schrift aus festen Spaltenmustern (etwa 40 % leuchtend), läuft mit 24 Spalten je Sekunde durch (Lichtmatrix in Essen)
  const glyph = (c, y) => ((c * 7 + y * 3) % 5 < 2) !== (c % 6 === 5);
  assert.equal(hitsOf(synthetic((t, x, y) => glyph(x + Math.floor(t * 24), y))).length, 0);
});

test('keine Showfolge blitzt über die Player-Uhr öfter als dreimal je Sekunde (außer bekannten Treffern)', () => {
  const found = {};
  for (const slug of allSlugs()) {
    const { hits } = flashCheck(loadShow(slug));
    const fresh = hits.filter((h) => !(KNOWN[slug] ?? []).includes(h.scene));
    if (fresh.length) found[slug] = fresh.map((h) => `${h.scene} ${h.from.toFixed(2)}–${h.to.toFixed(2)} s (${Math.round(h.share * 100)} %)`);
  }
  assert.deepEqual(found, {});
});
