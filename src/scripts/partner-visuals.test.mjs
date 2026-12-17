// Partnerschaften (/nachhaltigkeit/ #referenzen): Foto, Formation und Reel hängen an der Kennung `id`, nicht am Titel.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'yaml';
import {partnerVisual, PARTNER_IDS} from '../components/engagement/partners.mjs';

test('id wins over the title; renaming a title keeps the motif', () => {
  const renamed = partnerVisual({id: 'boellerciao', title: 'Silvester ohne Böller'});
  assert.equal(renamed.caseRoute, '/referenzen/boellerciao/');
  assert.ok(renamed.photo && renamed.formation && renamed.reel);
});

test('Entries without id keep working through the uppercase title', () => {
  assert.deepEqual(partnerVisual({title: '#böllerciao'}), partnerVisual({id: 'boellerciao', title: 'x'}));
  assert.deepEqual(partnerVisual('Kein Bock auf Nazis'), partnerVisual({id: 'kein-bock-auf-nazis', title: 'x'}));
  assert.deepEqual(partnerVisual({title: 'Unbekannt'}), {});
});

test('An unknown id is an error, not a silent empty motif', () => {
  assert.throws(() => partnerVisual({id: 'tippfehler', title: '#BÖLLERCIAO'}), /Unbekannte Partnerschafts-Kennung/);
});

test('Every partnership entry in all languages names a known id', () => {
  for (const locale of ['', 'en/', 'nl/']) {
    const page = parse(readFileSync(new URL(`../content/pages/${locale}nachhaltigkeit.yaml`, import.meta.url), 'utf8'));
    const entries = page.sections.filter((s) => s.type === 'landingSpotlight' && s.look).flatMap((s) => s.entries);
    assert.ok(entries.length, locale);
    for (const entry of entries) assert.ok(PARTNER_IDS.includes(entry.id), `${locale}${entry.title}: id ${entry.id}`);
  }
});
