// Der runde Spielen/Pause-Knopf der Referenzkarten geht bei Hover/Fokus weich zur Pille auf und wieder zu
// (Marc, 15.12.2026: sprang sofort auf und zu). Wächter gegen den Rückfall auf display:none-Umschalten.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../styles/media-card.css', import.meta.url), 'utf8');
const rule = (selector) => {
  const at = css.indexOf(`${selector} {`);
  assert.ok(at >= 0, `Regel fehlt: ${selector}`);
  return css.slice(at, css.indexOf('}', at));
};
const BTN = '.ref-item .rf-teaser-btn';
const LABEL = `${BTN} [data-teaser-label]`;

test('Beschriftung wird über die Grid-Spalte animiert, nicht per display umgeschaltet', () => {
  assert.doesNotMatch(css, /:not\(:hover[^{]*\[data-teaser-label\][^{]*\{[^}]*display:\s*none/, 'kein hartes Ein-/Ausblenden bei Hover');
  const closed = rule(LABEL);
  assert.match(closed, /grid-template-columns:\s*minmax\(0,\s*0fr\)/);
  assert.match(closed, /overflow:\s*hidden/);
  assert.match(closed, /white-space:\s*nowrap/);
  assert.match(closed, /opacity:\s*0/);
  assert.match(closed, /transition:[^;]*grid-template-columns/, 'Zuklappen ist animiert');
  const open = rule(`${BTN}:is(:hover, :focus-visible) [data-teaser-label]`);
  assert.match(open, /grid-template-columns:\s*minmax\(0,\s*1fr\)/);
  assert.match(open, /opacity:\s*1/);
  assert.match(open, /transition:[^;]*grid-template-columns/, 'Aufklappen ist animiert');
});

test('Icon steht fest: kein Gap, Innenabstand macht den geschlossenen Knopf genau rund', () => {
  const btn = rule(BTN);
  assert.match(btn, /gap:\s*0/);
  assert.match(btn, /justify-content:\s*flex-start/);
  assert.match(btn, /padding-inline:\s*calc\(\(var\(--rf-btn\) - var\(--rf-ico\) - 2px\) \/ 2\)/);
  assert.match(rule(`${BTN} .ico`), /width:\s*var\(--rf-ico\)/);
});

test('Reduzierte Bewegung, Seitenpause und Touch werden respektiert', () => {
  assert.match(css, /prefers-reduced-motion: reduce\)\s*\{[^}]*\.rf-teaser-btn \[data-teaser-label\][^}]*transition:\s*none !important/);
  assert.match(css, /html\.motion-paused :is\([^)]*\.rf-teaser-btn \[data-teaser-label\]\)\s*\{\s*transition:\s*none !important/);
  assert.match(css, /\(pointer: coarse\)\s*\{[^}]*\.ref-item \.rf-teaser-btn \[data-teaser-label\]\s*\{\s*display:\s*none/);
});
