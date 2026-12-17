// Markierungen in Überschriften (src/components/accent.ts): *Verlauf* bleibt wie bisher, ~Kontur~ kommt dazu.
import assert from 'node:assert/strict';
import test from 'node:test';
const {accentParts, plain, accentClass} = await import('../src/components/accent.ts');
const shape = (text) => accentParts(text).map((p) => [p.t, accentClass(p) ?? '']);

test('Verlauf mit *Sternchen* bleibt unverändert', () => {
  assert.deepEqual(shape('Kinder und *Hunde* willkommen'), [['Kinder und ', ''], ['Hunde', 'grad'], [' willkommen', '']]);
  assert.deepEqual(shape('*Kein Müll.*'), [['Kein Müll.', 'grad']]);
  assert.equal(plain('Kinder und *Hunde* willkommen'), 'Kinder und Hunde willkommen');
});

test('~Tilde~ setzt einen Begriff als Kontur', () => {
  assert.deepEqual(shape('Kein Knall. ~Kein Rauch.~'), [['Kein Knall. ', ''], ['Kein Rauch.', 'o']]);
  assert.equal(plain('Kein Knall. ~Kein Rauch.~'), 'Kein Knall. Kein Rauch.');
});

test('Verlauf und Kontur gemischt in einer Zeile', () => {
  assert.deepEqual(shape('~Leise~, *sauber* und ~sicher~'), [['Leise', 'o'], [', ', ''], ['sauber', 'grad'], [' und ', ''], ['sicher', 'o']]);
  assert.equal(plain('~Leise~, *sauber* und ~sicher~'), 'Leise, sauber und sicher');
});

test('**Fett** lässt sich mit *Verlauf* und ~Kontur~ mischen', () => {
  const parts = accentParts('**Stark**, *bunt* und ~klar~');
  assert.deepEqual(parts.map((p) => [p.t, p.b ? 'b' : accentClass(p) ?? '']), [['Stark', 'b'], [', ', ''], ['bunt', 'grad'], [' und ', ''], ['klar', 'o']]);
  assert.equal(plain('**Stark**, *bunt* und ~klar~'), 'Stark, bunt und klar');
});

test('Text ohne oder mit unvollständiger Markierung bleibt wörtlich', () => {
  for (const text of ['Drohnenshows', 'ab ~17 € im Jahr', 'ein * Stern', '', '**']) {
    assert.equal(accentParts(text).map((p) => p.t).join(''), text);
    assert.ok(accentParts(text).every((p) => !p.g && !p.o && !p.b), text);
    assert.equal(plain(text), text);
  }
  assert.deepEqual(accentParts(), []);
});
