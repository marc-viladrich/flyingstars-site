// Startseite und /referenzen/ zeigen für jede gemeinsame Referenz dasselbe Standbild (Marc, 15.12.2026).
// Böllerciao bleibt überall der rote Böller aus den Showdaten; Karten nur auf /referenzen/ behalten ihr Lichtbild.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import { cardStill, cardTeaser, homeReferenceIds } from '../components/projects/refs.ts';

const ROOT = new URL('../../', import.meta.url);
const read = (path) => readFileSync(new URL(path, ROOT), 'utf8');
const dir = (locale) => (locale === 'de' ? '' : `${locale}/`);
const project = (locale, id) => ({ id: `${dir(locale)}${id}`, data: parseYaml(read(`src/content/projects/${dir(locale)}${id}.md`).split(/^---$/m)[1]) });
const homeIds = (locale) => homeReferenceIds(parseYaml(read(`src/content/pages/${dir(locale)}index.yaml`)).sections);
const stillOnHome = (p) => cardStill(p);
const stillOnReferences = (p, shared) => cardStill(p, cardTeaser(p), shared);

for (const locale of ['de', 'en', 'nl']) {
  test(`${locale}: gemeinsame Referenzkarten zeigen auf Startseite und /referenzen/ dasselbe Standbild`, () => {
    const ids = homeIds(locale);
    assert.ok(ids.size >= 4, 'Startseite zeigt Referenzen');
    for (const id of ids) {
      const p = project(locale, id);
      assert.deepEqual(stillOnReferences(p, true), stillOnHome(p), id);
    }
    // Die Fälle aus Marcs Rückmeldung: Foto statt Lichtbild, Böllerciao bleibt Lichtbild.
    for (const id of ['eon-hamburg', 'hochzeit-recklinghausen']) {
      assert.ok(ids.has(id), id);
      assert.equal(stillOnReferences(project(locale, id), true)?.kind, 'image', id);
      assert.ok(cardTeaser(project(locale, id)), `${id} behält die Lichtvorschau beim Zeigen`);
    }
    assert.deepEqual(stillOnReferences(project(locale, 'boellerciao'), true), { kind: 'poster', src: '/media/referenzen/boellerciao.svg' });
    // Nur auf /referenzen/: das Lichtbild bleibt.
    for (const id of ['fruehlingsshow-triple-z', 'statia-oranjestad', 'ruhrorter-hafenfest']) {
      assert.ok(!ids.has(id), id);
      assert.equal(stillOnReferences(project(locale, id), false)?.kind, 'poster', id);
    }
  });
}

test('/referenzen/ erkennt Startseiten-Karten aus den Inhalten und gibt ihnen weder Filter noch Ruherahmen', () => {
  const refs = read('src/components/sections/References.astro');
  const card = read('src/components/projects/ProjectCard.astro');
  const css = read('src/styles/media-card.css');
  assert.match(refs, /homeReferenceIds\(home\?\.data\.sections/);
  assert.match(refs, /homeStill=\{onHome\.has\(sourceId\(p\.id\)\)\}/);
  assert.match(card, /const still = cardStill\(project, teaser, homeStill\)/);
  assert.match(card, /data-home-still=\{reelTeaser && homeStill/);
  assert.match(css, /\.proj\[data-ref-photo\]:not\(\.has-loop, \[data-home-still\]\) \.img img \{ filter:/);
  assert.match(css, /\.proj\.has-teaser:not\(\[data-home-still\]\) \.img, \.proj\.is-teaser-playing \.img \{ box-shadow/);
  assert.doesNotMatch(css, /data-ref-photo="(eon-hamburg|hochzeit-recklinghausen|boellerciao)"/, 'keine Sonderfilter für gemeinsame Karten');
});
