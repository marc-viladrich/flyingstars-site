// Wächter Ladezeit Himmel (docs/himmel.md → Performance): Der Schwarm darf den Seitenstart nicht wieder mitladen,
// das Hero-Standbild lädt zuerst, das Canvas darf beim Mitwandern keinen CLS erzeugen.
// Quelltext-Prüfung ohne Build, Laufzeit wenige Millisekunden. Die Messung am Build: npm run perf:start.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const staticImports = (src) => [...src.matchAll(/^\s*import(?!\s+type\b)\s+(?:[^'"()]+\s+from\s+)?['"]([^'"]+)['"]/gm)].map((m) => m[1]);

test('himmel/index.ts lädt den Schwarm nur dynamisch und bleibt klein', () => {
  const src = read('src/scripts/himmel/index.ts');
  const imports = staticImports(src);
  assert.ok(!imports.some((p) => /schwarm|folge|text-formation|catalog/.test(p)), `statischer Import im Erstbildschirm-Skript: ${imports.join(', ')}`);
  assert.match(src, /import\(\s*['"]\.\/schwarm['"]\s*\)/, 'Schwarm muss per import() nachladen');
  // Alles, was index.ts statisch zieht, gehört zum Skript des ersten Bildschirms: höchstens 8 KB Quelltext
  const bytes = ['index.ts', ...imports.map((p) => p.replace(/^\.\//, '') + '.ts')].reduce((s, f) => s + statSync(new URL(`../src/scripts/himmel/${f}`, import.meta.url)).size, 0);
  // 23.11.: 9000 statt 8000 für die Bühnenprüfung (buehnen.ts + Beobachter, ~0,3 kB gzip), die Seiten ohne Bühne 30 kB Schwarm erspart
  assert.ok(bytes < 9000, `Himmel im Erstbildschirm-Skript: ${bytes} Bytes Quelltext (Budget 9000)`);
});

test('23.11.: Schwarm lädt nur auf Seiten mit Bühne, nah an der Bühne; buehnen.ts kennt jede Bühne aus plan()', () => {
  const index = read('src/scripts/himmel/index.ts'), stages = read('src/scripts/himmel/buehnen.ts');
  assert.match(index, /querySelectorAll\(STAGES\)/);
  assert.match(index, /if \(!stages\.length\) return;/, 'ohne Bühne kein Import');
  assert.match(index, /new IntersectionObserver/, 'Import erst nahe einer Bühne');
  const sels = [...read('src/scripts/himmel/schwarm.ts').matchAll(/sel: '([^']+)'/g)].map((m) => m[1]);
  assert.ok(sels.length > 5);
  for (const sel of sels) assert.ok(stages.split(/['\s,]+/).includes(sel), `${sel} fehlt in buehnen.ts`);
});

test('Base.astro lädt Himmel nur über index.ts', () => {
  const src = read('src/layouts/Base.astro');
  assert.doesNotMatch(src, /scripts\/himmel\/(schwarm|folge)/);
});

test('Hero: Standbild ist das erste Bild mit hoher Ladepriorität, das Video ohne poster', () => {
  const src = read('src/components/sections/FlightHero.astro');
  const video = src.match(/<video class="reel"[^>]*>/)?.[0] ?? '';
  assert.ok(video, 'Hero-Video fehlt');
  assert.doesNotMatch(video, /\bposter=/, 'poster lädt ein zweites Standbild im kritischen Pfad');
  assert.match(src, /<img [^>]*fetchpriority="high"/, 'Standbild ohne fetchpriority="high"');
  // Der 1-px-Inset gegen die LCP-Einstufung des Videos ist seit 27.11.2026 bewusst entfernt (0f2210e2, docs/himmel.md → Performance).
  assert.doesNotMatch(src, /\.hero > \.reel\s*\{\s*clip-path:\s*inset\(/, 'kein künstlicher Inset am Hero-Video');
});

test('Schwarm-Canvas wandert per transform (kein CLS beim Scrollen)', () => {
  const src = read('src/scripts/himmel/schwarm.ts');
  assert.match(src, /\.transform\s*=\s*'translate\('/);
  assert.doesNotMatch(src, /style\.(left|top)\s*=\s*(this\.|f\.)?(left|top|L|T)\b/, 'left/top am Canvas zählt als Layout-Verschiebung');
});

test('Runde 5: Zeichenflächen werden nur bei neuer Pixelgröße angelegt, Flug in Pixeldichte 1', () => {
  // WebKit-Messung 18.11.: Jedes Neuanlegen der seitenbreiten Fläche (gut 5 Mio. Pixel) beim Abflug, bei der Landung und beim
  // Mitwandern kostete Frames bis 200–700 ms an den Section-Grenzen (docs/himmel.md → Performance)
  const src = read('src/scripts/himmel/schwarm.ts');
  assert.match(src, /fly = surface\(\); stand = surface\(\)/, 'zwei feste Flächen');
  assert.match(src, /if \(f\.pw !== pw \|\| f\.ph !== ph\) \{ f\.cv\.width = /, 'width/height nur bei neuer Pixelgröße setzen');
  assert.equal((src.match(/\.cv\.width\s*=/g) ?? []).length, 1, 'kein weiteres Neuanlegen');
  assert.match(src, /const d = f === this\.stand \|\| crisp \? full : 1;/, 'Flugfläche in Pixeldichte 1');
});

test('Runde 5: Zeiger verdrängt (Feder wie Scrollstory), kein Aufleuchten; Himmelszeile entfernt', () => {
  const src = read('src/scripts/himmel/schwarm.ts');
  assert.match(src, /const f = \(1 - md \/ reach\) \*\* 2 \* push \*/);
  assert.doesNotMatch(src, /near \* Math\.exp/, 'Glow-Hover ist ersetzt');
  for (const f of ['src/scripts/himmel/index.ts', 'src/scripts/himmel/schwarm.ts', 'src/styles/himmel.css']) assert.doesNotMatch(read(f), /hm-zeile|zeileVorab|from '\.\/zeile'/, `${f}: Reste der Himmelszeile`);
});

test('Schwarm bestellt Bilder erst nahe ihrer Bühne', () => {
  const src = read('src/scripts/himmel/schwarm.ts');
  const ctor = src.slice(src.indexOf('constructor(defs: SlotDef[]'), src.indexOf('loadFolge(slot: Slot'));
  assert.match(ctor, /new IntersectionObserver/);
  assert.doesNotMatch(ctor.split('def.react?.')[0], /this\.want\(/, 'want() direkt im Konstruktor lädt alle Motive beim Start');
});

test('Runde 6: Punktübergänge an jeder Farbfläche, ohne Trennlinien, Masken vorhanden', () => {
  // Browserprüfung über alle Seiten: npm run check:uebergaenge (in npm run perf:start für sechs Seiten)
  // .c-setlist gehört seit Audit 4 (C2) der Fallstudien-Datei case.css, .team-sec der Komponente Team.astro
  const css = read('src/styles/himmel.css'), global = [read('src/styles/global.css'), read('src/styles/case.css'), read('src/components/sections/Team.astro')].join('\n');
  // Der Footer (Runde 7) läuft nur nach oben aus: in der ::before-Liste, nicht in der ::after-Liste (sein unteres Band läge unter dem Seitenende)
  const list = css.match(/:is\(\.section\.alt, \.c-setlist, \.team-sec, \.footer\)::before, :is\(\.section\.alt, \.c-setlist, \.team-sec\)::after \{[^}]*\}/)?.[0] ?? '';
  assert.match(list, /background-color: inherit/, 'Punkte tragen die Farbe der eigenen Fläche');
  assert.match(list, /mask: var\(--ueb-maske\)/);
  for (const sel of ['.section.alt', '.c-setlist', '.team-sec']) {
    const rule = global.split('\n').map((l) => l.trim()).find((l) => l.startsWith(`${sel} {`)) ?? '';
    assert.ok(rule, `${sel} fehlt in global.css/case.css/Team.astro`);
    assert.doesNotMatch(rule, /border-(top|bottom)/, `${sel}: Trennlinie an einer Farbkante bricht den Punktübergang`);
  }
  const footer = global.split('\n').map((l) => l.trim()).find((l) => l.startsWith('.footer {')) ?? '';
  assert.doesNotMatch(footer, /border-top/, '.footer: Punktübergang statt Linie (Runde 7)');
  assert.match(footer, /background: var\(--night\)/, '.footer: eigene Fläche, sonst ist der Übergang unsichtbar');
  for (const f of ['public/media/uebergang.svg', 'public/media/uebergang-schmal.svg']) assert.ok(statSync(new URL(`../${f}`, import.meta.url)).size > 1000, f);
});

test('Runde 6: Verdrängung sanft (kleiner Radius, Ausschlag rund ein Viertel, weich gesättigt, kritisch gedämpft)', () => {
  const src = read('src/scripts/himmel/schwarm.ts');
  assert.match(src, /const K = 5, C = 2 \* Math\.sqrt\(K\), reach = clamp\(Math\.min\(slot\.box\.w, slot\.box\.h\) \* 0\.32, 44, 84\), most = reach \* 0\.3,/);
  assert.match(src, /push \* Math\.max\(0, 1 - Math\.hypot\(this\.ox\[i\], this\.oy\[i\]\) \/ most\)/, 'Stoß sättigt weich am Höchstausschlag');
});

test('Formular und FAQ: Seitenhöhe ist keine neue Bühnengeometrie', () => {
  const src = read('src/scripts/himmel/schwarm.ts');
  assert.match(src, /new ResizeObserver\(\(\) => this\.invalidateLayout\(\)\)/);
  assert.match(src, /const bounds = this\.slots\.map\(\(slot\) => page\(slot\.def\.place === 'form' \? slot\.own! : slot\.host\)\)/);
  const layout = src.slice(src.indexOf('  layout() {'), src.indexOf('  anchor('));
  assert.match(layout, /if \(force \|\| !prev \|\| prev\.w !== next\.w \|\| prev\.h !== next\.h\) measure\(slot, page, this\.viewW\)/);
  assert.doesNotMatch(layout, /this\.(?:go|want|put)\(|this\.(?:fly|stand)\.H = 0|\.cv\.(?:width|height)\s*=/);
  const anchor = src.slice(src.indexOf('  anchor('), src.indexOf('  inRange('));
  assert.match(anchor, /f\.top \+ H <= doc/);
  assert.doesNotMatch(anchor, /offsetHeight|scrollHeight/);
});

test('Zeichnen und Scroll-Handler lesen nur gemeldete Geometrie', () => {
  const src = read('src/scripts/himmel/schwarm.ts');
  const render = src.slice(src.indexOf('  anchor('), src.indexOf('  /** Die Show-Folge gibt ihre Drohnen zurück'));
  assert.doesNotMatch(render, /getBoundingClientRect|getComputedStyle|\.offset(?:Width|Height)|\.client(?:Width|Height)|\b(?:scrollX|scrollY|innerWidth|innerHeight)\b/);
  assert.match(src, /new IntersectionObserver\(\(\[entry\]\) => \{[\s\S]*?this\.viewY = -entry\.boundingClientRect\.top/);
  assert.match(src, /addEventListener\('scroll', readScroll,/);
});
