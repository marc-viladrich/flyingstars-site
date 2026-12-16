// Runde 11 (Marc, 16.12.2026: „die Hover-Effekte auf den Paketkarten funktionieren gar nicht“): Text und Listen einer ganz
// klickbaren Karte liegen über dem Link-Overlay. Ohne Karten-Regel bleibt der Hover darüber unsichtbar. Wächter: jede
// .clickable-parent-Karte zeigt beim Hover den Zustand ihres Hauptknopfs, und die Paketstufen heben sich wie die Anlasskarten.
// Aufruf: node --test scripts/card-hover.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');

test('Hover irgendwo auf einer ganz klickbaren Karte zeigt den Hover ihres Hauptknopfs', () => {
  assert.match(css, /\.clickable-parent:hover \.card-main\.btn \{[^}]*border-color/);
  assert.match(css, /\.clickable-parent:hover \.card-main\.btn\.primary \{[^}]*background: var\(--white\)/);
  // Links als Hauptziel: Unterstreichung über die gemeinsame Regel
  assert.match(css, /\.clickable-parent:is\(:hover, :has\(\.card-main:focus-visible\)\) :is\(\.hover-line, \.card-main\.link\)/);
});

test('Paketstufen der Preisseite heben sich beim Hover, die empfohlene behält ihren Verlaufsrahmen', () => {
  assert.match(css, /\.tier\.clickable-parent:hover \{ transform: translateY\(-0\.125rem\); \}/);
  assert.match(css, /\.tier\.clickable-parent:not\(\.is-rec\):hover \{ border-color/);
});
