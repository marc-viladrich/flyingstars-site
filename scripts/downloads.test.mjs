import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { LOCALIZED_ASSETS, LOCALES, localizedHref } from '../src/i18n/routing.mjs';

const root = new URL('../', import.meta.url);
const DE = '/media/downloads/FlyingStars-Technik-Datenblatt.pdf';

// Hetzner-Umzug 08.12.2026: EN- und NL-Seiten verlinken ihr eigenes Datenblatt, DE bleibt unverändert. Die Inhalte
// tragen weiter den deutschen Pfad (gemeinsames Feld), die Sprachfassung setzt localizedHref beim Ausgeben.
test('jede Sprachfassung eines Downloads liegt in public/ und ist ein PDF', () => {
  for (const [source, targets] of Object.entries(LOCALIZED_ASSETS)) {
    for (const path of [source, ...Object.values(targets)]) {
      const file = new URL(`public${path}`, root);
      assert.ok(existsSync(file), path);
      assert.equal(readFileSync(file).subarray(0, 5).toString('latin1'), '%PDF-', path);
    }
    assert.equal(new Set([source, ...Object.values(targets)]).size, 1 + Object.keys(targets).length, 'jede Sprache eine eigene Datei');
  }
});

test('Datenblatt: DE bleibt, EN und NL bekommen ihre Fassung', () => {
  assert.equal(localizedHref(DE, 'de'), DE);
  assert.equal(localizedHref(DE, 'en'), '/media/downloads/FlyingStars-Technical-Data-Sheet.pdf');
  assert.equal(localizedHref(DE, 'nl'), '/media/downloads/FlyingStars-Technisch-Informatieblad.pdf');
  // Andere Dateien und Prototyp-Schlüssel bleiben unberührt
  assert.equal(localizedHref('/media/downloads/anderes.pdf', 'en'), '/media/downloads/anderes.pdf');
  assert.equal(localizedHref('/__proto__.pdf', 'en'), '/__proto__.pdf');
});

test('alle Inhaltsstellen mit dem Datenblatt laufen über die Zuordnung (7 Stellen, Stand 08.12.2026)', () => {
  const dir = new URL('src/content/pages/', root);
  const found = [];
  for (const locale of LOCALES) {
    const base = locale === 'de' ? dir : new URL(`${locale}/`, dir);
    for (const file of readdirSync(base).filter((f) => f.endsWith('.yaml'))) {
      const count = readFileSync(new URL(file, base), 'utf8').split(DE).length - 1;
      if (count) found.push(...Array(count).fill(locale));
    }
  }
  const safety = JSON.parse(readFileSync(new URL('src/content/safety-concept.json', root), 'utf8'));
  for (const locale of LOCALES) if (safety[locale].download.href === DE) found.push(locale);
  assert.ok(found.length >= 7, found.join());
  for (const locale of new Set(found)) assert.ok(existsSync(new URL(`public${localizedHref(DE, locale)}`, root)), locale);
});
