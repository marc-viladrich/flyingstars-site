// Marcs Feedback vom 17.12.2026 (iPhone, live): Wächter für Bühnen über Pause/Play und die kompakte Kopfzeile am Handy.
// Das Verhalten im Browser (Abschnittshöhen über Pause/Play, kein seitliches Scrollen, Trefferflächen) wurde mit Playwright
// in WebKit-iPhone, Chromium 390 und 1440 gemessen; diese Tests halten die Ursachen fest.
// Aufruf: node --test scripts/header-kompakt.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => readFileSync(join(root, file), 'utf8');
const walk = (dir) => readdirSync(join(root, dir)).flatMap((name) => {
  const rel = join(dir, name);
  return statSync(join(root, rel)).isDirectory() ? walk(rel) : [rel];
});

test('Bühnen hängen an html.stages, nicht an reveal/motion-paused (Pause entfernt reveal, Play setzt es nicht zurück)', () => {
  const offenders = walk('src')
    .filter((file) => /\.(css|astro)$/.test(file))
    .filter((file) => /html:is\(\.reveal, \.motion-paused\)/.test(read(file)));
  assert.deepEqual(offenders, [], 'Platzreservierungen springen sonst nach Pause → Play');
  const head = read('src/layouts/Base.astro');
  assert.match(head, /if\(still\|\|'IntersectionObserver' in window\)document\.documentElement\.classList\.add\('stages'\)/);
  for (const file of walk('src/scripts').filter((f) => /\.(ts|js|mjs)$/.test(f))) {
    assert.doesNotMatch(read(file), /classList\.(remove|toggle)\(\s*['"]stages['"]/, `${file} darf html.stages nicht entfernen`);
  }
});

test('Handy: Sprachwahl ohne Übersetzungssymbol, Kopfknöpfe optisch klein mit 44-px-Trefferfläche', () => {
  const lang = read('src/components/LanguageSwitch.astro');
  const mobile = lang.match(/@media \(--mobile\) \{([\s\S]*?)\n  \}/);
  assert.ok(mobile, 'LanguageSwitch braucht einen --mobile-Block');
  assert.match(mobile[1], /\.lang-btn :global\(\.ico\) \{ display: none; \}/);
  assert.match(mobile[1], /\.lang-btn::after \{ content: ""; position: absolute; inset: -0\.25rem; \}/);
  const css = read('src/styles/global.css');
  assert.match(css, /:is\(\.nav, \.mobile-menu \.top\) :is\(\.motion-btn, \.menu-btn\)::after \{ content: ""; position: absolute; inset: -0\.25rem; \}/);
  // ::after sitzt an der Padding-Box: 2.375rem − 2 × 0.0625rem Kontur + 2 × 0.25rem = 2.75rem = 44 px; der kleinste Abstand (--space-1-5 = 0.375rem) lässt die Flächen nur berühren.
  assert.match(css, /--space-1-5: 0\.375rem;/);
});

test('Kein seitliches Scrollen: Hauptinhalt clippt horizontal, die Reel-Bühne zieht keine Mindestbreite aus aspect-ratio', () => {
  assert.match(read('src/styles/global.css'), /^:where\(main, \.footer\) \{ overflow-x: clip; \}/m);
  // aspect-ratio 3/2 mit min-height 14rem ergäbe sonst eine Mindestbreite von 21rem (336 px) und zöge die Spalte bei 320 px auf.
  const himmel = read('src/styles/himmel.css');
  assert.match(himmel, /html\.stages \.text-media\.has-reel \.tm-stage \{[^}]*min-width: 0;/);
  assert.match(himmel, /html\.stages \.text-media\.has-reel \.tm-stage \{[^}]*aspect-ratio: 3 \/ 2;/);
});
