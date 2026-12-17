// Marc, 17.12.2026: Auf dem iPhone sprang ein Tipp auf eine FAQ-Kategorie nicht zur Kategorie. Die Sprungmarken laufen
// deshalb über src/scripts/faq-jump.ts statt über den Fragment-Sprung des Browsers. Verhalten im Browser: Tipp in
// WebKit-iPhone und Chromium 390, Klick in Chromium 1440 (Ziel oben unter der Kopfzeile, Adresse mit #Kategorie).
// Aufruf: node --test scripts/faq-jump.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (file) => readFileSync(fileURLToPath(new URL(`../${file}`, import.meta.url)), 'utf8');

test('FAQ-Sprungmarken springen per Skript, nicht über den Fragment-Sprung', () => {
  const faq = read('src/components/sections/Faq.astro');
  assert.match(faq, /import \{ jumpTo \} from '\.\.\/\.\.\/scripts\/faq-jump'/);
  assert.match(faq, /\.faq-jump a\[href\^="#"\]/);
  assert.match(faq, /if \(jumpTo\(link\.hash\)\) event\.preventDefault\(\);/);
  const jump = read('src/scripts/faq-jump.ts');
  assert.match(jump, /scrollIntoView\(\{ behavior: still\(\) \? 'instant' : 'smooth', block: 'start' \}\)/);
  assert.match(jump, /history\.pushState/);
  assert.match(jump, /focus\(\{ preventScroll: true \}\)/);
});
