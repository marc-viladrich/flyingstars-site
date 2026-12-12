// Feedback 12.12.2026 (Marc): In den Konfigurator-Vorschauen auf Startseite, Werbe- und Hochzeitsseite waren zu viele Motive
// über 300 Drohnen und zu wenige im Bereich 100–250, also bei den Größen und Preisen, die die meisten buchen.
// Wächter: In jeder dieser Folgen spielen mindestens drei Viertel der Motive bei 100–250 Drohnen, höchstens drei Motive
// gibt es nur über 250, und jede Folge zeigt mindestens sechs verschiedene Motive. Aufruf: node --test scripts/teaser-range.test.mjs
import './show-node-env.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.location ??= { pathname: '/' };
const { REELS } = await import('../src/scripts/show-teaser.js');

for (const reel of ['start', 'marke', 'hochzeit']) {
  test(`Teaser ${reel}: vor allem Motive im Bereich 100–250 Drohnen`, () => {
    const items = REELS[reel].items;
    const name = (it) => it.motif ?? it.kind;
    const low = items.filter((it) => it.drones.some((n) => n >= 100 && n <= 250));
    const highOnly = items.filter((it) => it.drones.every((n) => n > 250)).map(name);
    assert.ok(low.length / items.length >= 0.75, `${reel}: nur ${low.length} von ${items.length} Motiven im Bereich 100–250`);
    assert.ok(highOnly.length <= 3, `${reel}: nur über 250 Drohnen: ${highOnly.join(', ')}`);
    assert.ok(new Set(items.map(name)).size >= 6, `${reel}: zu wenige Motive`);
  });
}

// still ist ein Index im Ablauf: nach dem Entfernen von Motiven (12.12.: QR, Roboter, Förderband) zeigte die Startseite bei
// reduzierter Bewegung sonst ein falsches Standbild. Die Startseite steht auf dem Höhepunkt (Bokkenrijders), alle im Bereich.
test('Teaser: das Standbild bei reduzierter Bewegung liegt im Ablauf, die Startseite steht auf den Bokkenrijders', () => {
  for (const [reel, { still, items }] of Object.entries(REELS)) assert.ok(still >= 0 && still < items.length, `${reel}: still ${still}`);
  assert.equal(REELS.start.items[REELS.start.still].motif, 'teufel');
});
