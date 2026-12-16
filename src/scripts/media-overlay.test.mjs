import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Bei schnellen Dokumentwechseln in Chrome Dev 161 auf dem Mac blieben hinter
// weichgezeichneten Bedienelementen für einzelne Frames weiße Flächen stehen.
for (const [file, selectors] of [
  ['components/MediaFrame.astro', ['.lh-toggle']],
  ['components/sections/FlightHero.astro', ['.hero-toggle']],
  ['styles/media-card.css', ['.rf-teaser-btn', '.proj .count', '.ls-badge']],
  ['components/gallery/Gallery.astro', ['.g-cap']],
  ['styles/global.css', ['.slider-nav.on-media .slider-btn']],
]) {
  const source = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  const css = file.endsWith('.astro')
    ? [...source.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n')
    : source;
  const rules = [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  for (const selector of selectors) {
    test(`${file} – ${selector} nutzt eine getönte Fläche ohne Hintergrundfilter`, () => {
      const blocks = rules.filter(([, head]) => head.includes(selector)).map(([, , body]) => body).join('\n');
      assert.match(blocks, /background:\s*var\(--overlay-(media|heavy)\)/);
      assert.doesNotMatch(blocks, /backdrop-filter\s*:/);
    });
  }
}
