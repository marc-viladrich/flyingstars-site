// Wächter Anfangs-Anfragen (16.12.2026):
// 1. Showfolge im Hero-Reel lädt anfangs höchstens die erste Szene und bestellt die nächste erst kurz vor dem Schnitt.
// 2. Der Schwarm (himmel/index.ts) beobachtet vor dem ersten Scrollen nur den ersten Bildschirm (0px) und weitet erst beim Scrollen aus.
// 3. ChopperPeek.astro zieht für drei Touch-Konstanten nicht das komplette reference-teaser-Modul auf /ueber-uns/.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { highlightReel, reelNextScene, reelScenes } from '../src/scripts/show-sequence-direction.mjs';
import { withHeroCut } from '../src/content/show-reels.mjs';
import { AUTOPLAY_KEEP_RATIO, TOUCH_QUERY, TOUCH_START_RATIO } from '../src/scripts/touch-autoplay.ts';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('Showfolge-Reel: reelNextScene liefert die nächste abweichende Szene samt Vorlaufzeit und Schleifenumbruch', () => {
  const raw = JSON.parse(read('public/media/projekte/bokkenrijders/showfolge.json'));
  const index = withHeroCut('/media/projekte/bokkenrijders/showfolge.json', raw);
  const scenes = reelScenes(index);
  const reel = highlightReel(index.teaser, scenes);

  // b01 hat zwei Einstellungen (1,42 s + 1,02 s = 2,44 s); bei t = 0,2 s bleiben 2,24 s bis b04 (Index 1).
  const atStart = reelNextScene(reel, 0.2);
  assert.equal(atStart.i, 1);
  assert.ok(Math.abs(atStart.remaining - 2.24) < 1e-6, `erwartet 2.24, erhalten ${atStart.remaining}`);

  // Kurz vor dem Schnitt (t = 2,0 s) liegen 0,44 s bis b04 an.
  const beforeCut = reelNextScene(reel, 2.0);
  assert.equal(beforeCut.i, 1);
  assert.ok(Math.abs(beforeCut.remaining - 0.44) < 1e-6, `erwartet 0.44, erhalten ${beforeCut.remaining}`);

  // Am Ende des Reels springt der Vorlauf über die Schleifengrenze zurück auf Szene 0.
  const atWrap = reelNextScene(reel, reel.duration - 0.3);
  assert.equal(atWrap.i, 0);
  assert.ok(Math.abs(atWrap.remaining - 0.3) < 1e-6, `erwartet 0.3, erhalten ${atWrap.remaining}`);
});

test('Showfolge lädt im Hero-Reel anfangs höchstens die erste Szene und prefetcht erst kurz vor dem Schnitt', () => {
  const src = read('src/scripts/show-sequence.js');
  assert.match(src, /if \(!reel && !firstPrefetchPending\) prefetch\(/, 'enter() darf im Reel nicht sofort die nächste Szene vorladen');
  assert.match(src, /REEL_PREFETCH_LEAD\s*=\s*2\.5\b/, 'Vorlauf 2,5 s für das nächste Reel-Motiv (kein Halt am Schnitt)');
  assert.match(src, /if \(allowPrefetch && !motionOff\(\)\)/, 'kein Vorladen bei Start-Still, Pause oder reduzierter Bewegung');
  assert.match(src, /upcoming\.remaining <= REEL_PREFETCH_LEAD \* userK/, 'Vorlauf skaliert mit userK');
  assert.match(src, /stepReel\([^\n]+,\s*false\);/, 'erster Aufruf beim Laden darf nichts vorladen');
});

test('Himmel lädt unterhalb des ersten Bildschirms erst beim Scrollen nach', () => {
  const src = read('src/scripts/himmel/index.ts');
  assert.match(src, /watch\(scrollY > 0 \? '200% 0px 200% 0px' : '0px'\)/, 'ohne Scrollen nur sichtbare Bühnen (z. B. /kontakt/) beobachten');
  assert.match(src, /addEventListener\('scroll',\s*\(\)\s*=>\s*\{\s*if \(!near\) watch\('200% 0px 200% 0px'\);/, 'beim ersten Scrollen Vorlauf auf 200% öffnen');
});

test('ChopperPeek bezieht Touch-Schwellen aus touch-autoplay statt aus reference-teaser', () => {
  const peek = read('src/components/ChopperPeek.astro');
  assert.match(peek, /from ['"]\.\.\/scripts\/touch-autoplay['"]/, 'leichtes Modul statt reference-teaser');
  assert.doesNotMatch(peek, /from ['"]\.\.\/scripts\/reference-teaser['"]/, 'reference-teaser darf nicht auf /ueber-uns/ gezogen werden');
  const teaser = read('src/scripts/reference-teaser.ts');
  assert.match(teaser, new RegExp(`AUTOPLAY_KEEP_RATIO\\s*=\\s*${AUTOPLAY_KEEP_RATIO}`));
  assert.match(teaser, new RegExp(`TOUCH_START_RATIO\\s*=\\s*${TOUCH_START_RATIO}`));
  assert.ok(teaser.includes(`TOUCH_QUERY = '${TOUCH_QUERY}'`));
});
