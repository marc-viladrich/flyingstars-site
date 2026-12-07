// Wächter: eine metrische Ersatzschrift (local Arial) deckt nur die Zeichen ihrer Webschrift ab. Ohne unicode-range zeichnet
// sie jedes Zeichen, das der Webschrift fehlt (→ im Pfeil zur nächsten Referenz), in Arial (Marc, 07.12.2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('Ersatzschriften haben den Zeichenbereich ihrer Webschrift', () => {
  const css = readFileSync(new URL('../src/styles/fonts.css', import.meta.url), 'utf8');
  const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(([, body]) => ({
    family: body.match(/font-family:\s*'([^']+)'/)?.[1], range: body.match(/unicode-range:\s*([^;]+);/)?.[1]?.trim(),
  }));
  const fallbacks = faces.filter((face) => face.family?.endsWith(' Fallback'));
  assert.ok(fallbacks.length >= 2);
  for (const fallback of fallbacks) {
    const web = faces.find((face) => face.family === fallback.family.replace(/ Fallback$/, ''));
    assert.ok(web?.range, `${fallback.family}: Webschrift ohne unicode-range`);
    assert.equal(fallback.range, web.range, `${fallback.family}: unicode-range weicht von der Webschrift ab`);
  }
});
