// Marc, 17.12.2026: Die FAQ-Kategorien springen über den normalen Fragment-Sprung des Browsers (<a href="#kategorie">),
// nicht per Skript; ein Skriptsprung war „voll der Hack“. Am Handy/Tablet landet der Kategorietitel über scroll-margin
// direkt unter der Kopfzeile. Dieser Wächter hält beides fest: keine Klickabfangung, Landung per CSS.
// Aufruf: node --test scripts/faq-jump.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const path = (file) => fileURLToPath(new URL(`../${file}`, import.meta.url));
const read = (file) => readFileSync(path(file), 'utf8');

test('FAQ-Sprungmarken sind native Fragment-Links ohne Skriptsprung', () => {
  const faq = read('src/components/sections/Faq.astro');
  assert.match(faq, /class="faq-jump"[\s\S]*?<a href=\{`#\$\{/);
  const scripts = [...faq.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
  assert.doesNotMatch(scripts, /faq-jump|preventDefault|scrollIntoView|jumpTo|hash/);
  assert.equal(existsSync(path('src/scripts/faq-jump.ts')), false);
});

test('Landung am Handy/Tablet direkt unter der Kopfzeile, per scroll-margin', () => {
  const faq = read('src/components/sections/Faq.astro');
  assert.match(faq, /@media \(--nav-collapsed\) \{[\s\S]*?\.faq-grouped \.faq-group \{ scroll-margin-top: calc\(var\(--nav-h\) - 5\.5rem - clamp\(var\(--space-7\), 4vw, var\(--space-12\)\)\); \}/);
});
