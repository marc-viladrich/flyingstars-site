// Wächter: eine Fallstudie zeigt in ihrer Geschichte kein Bild zweimal (Marc, 07.12.2026, Hugenpoet: „dreimal das gleiche
// Bild … this is not publishable“). Ein Schritt ohne eigenes Bild lässt das vorige stehen (case.js), statt es zu wiederholen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';

const ROOT = new URL('../src/content/projects/', import.meta.url);
const files = (dir) => readdirSync(dir).flatMap((name) => {
  const url = new URL(name, dir);
  return statSync(url).isDirectory() ? files(new URL(`${name}/`, dir)) : name.endsWith('.md') ? [url] : [];
});

test('keine Fallstudie wiederholt ein Bild in ihrer Geschichte', () => {
  let checked = 0;
  for (const url of files(ROOT)) {
    const data = JSON.parse(readFileSync(url, 'utf8').split('\n---')[0].replace(/^---\n/, ''));
    const story = data.showcase?.story ?? [];
    const srcs = story.map((step) => step.image?.src).filter(Boolean);
    const twice = srcs.filter((src, i) => srcs.indexOf(src) !== i);
    assert.deepEqual(twice, [], `${url.pathname.split('/projects/')[1]}: ${twice.join(', ')}`);
    checked += story.length ? 1 : 0;
  }
  assert.ok(checked > 20, `nur ${checked} Geschichten geprüft`);
});
