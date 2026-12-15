// Anfrageformular Runde 6 (Marc, 15.12.2026): Stepper bei leerem Drohnenfeld, Formular Schritt für Schritt (Drohnenzahl vor
// Design-Mitsprache und Extras), Erklärung der Design-Stufe aus derselben Quelle wie die Paketkarten. Reine Regeln; die
// Darstellung prüft tests/formular-runde-6.spec.ts.
// node --test --test-concurrency=1 src/scripts/formular-r6.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stepBase, stepDrones, spinDirection } from './drones-step.mjs';
import { step1Stages, dronesChosen } from './step1-gate.ts';
import { PRICE_MODEL } from '../content/price-model.mjs';
import { INDOOR_DRONES, fitDrones } from '../content/inquiry.mjs';
import { createTranslator } from '../i18n/ui.mjs';

const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const { start, step, min } = PRICE_MODEL.drones;

test('Stepper: leeres Feld zählt vom Platzhalter aus, nicht von min', () => {
  assert.equal(stepBase('', start), start);
  assert.equal(stepBase('  ', start), start);
  assert.equal(stepBase('abc', start), start);
  assert.equal(stepBase('300', start), 300);
  // Spinbutton und Mausrad: Schritt 1 (Marc: 200 → 201)
  assert.equal(stepDrones('', start, 1), start + 1);
  assert.equal(stepDrones('', start, -1), start - 1);
  assert.equal(stepDrones('300', start, 1), 301);
  // Pfeil- und Bild-Tasten: wie bisher auf dem Zehnerraster, jetzt ebenfalls vom Platzhalter aus
  assert.equal(stepDrones('', start, step, step), start + step);
  assert.equal(stepDrones('', start, -step, step), start - step);
  assert.equal(stepDrones('205', start, step, step), 210);
  assert.equal(stepDrones('205', start, -step, step), 200);
  assert.equal(stepDrones('', start, 10 * step, step), start + 10 * step);
  // nie mehr der Sprung auf min, den der Browser bei leerem Feld macht
  assert.notEqual(stepDrones('', start, 1), min);
});

test('Stepper mit Indoor: Platzhalter ist die kleinste Indoor-Zahl, Grenzen hält fitDrones', () => {
  const placeholder = INDOOR_DRONES.min;
  assert.equal(fitDrones(stepDrones('', placeholder, 1), ['indoor']).drones, INDOOR_DRONES.min + 1);
  assert.equal(fitDrones(stepDrones('', placeholder, -1), ['indoor']).drones, INDOOR_DRONES.min);
  assert.equal(fitDrones(stepDrones(String(INDOOR_DRONES.max), placeholder, 1), ['indoor']).drones, INDOOR_DRONES.max);
  // ohne Indoor gilt weiter: unter 100 wird angehoben
  assert.equal(fitDrones(stepDrones('', min, -1), []).drones, min);
});

test('Spinbutton: obere Hälfte hoch, untere runter', () => {
  assert.equal(spinDirection(5, 48), 1);
  assert.equal(spinDirection(23.9, 48), 1);
  assert.equal(spinDirection(24, 48), -1);
  assert.equal(spinDirection(40, 48), -1);
});

test('Schritt für Schritt: Drohnenzahl nach Anlass/Ort/Datum, der Rest erst mit festgelegter Zahl', () => {
  const cases = [
    // opening, answered, drones → more, rest
    [false, false, false, false, false],
    [false, false, true, false, false], // Zahl aus dem Zustand, aber die ersten drei fehlen: nichts offen
    [false, true, false, true, false], // nur der Platzhalter: Drohnenzahl offen, Rest zu
    [false, true, true, true, true],
    [true, false, false, true, true], // Auswahl aus der Adresse öffnet beides
    [true, true, true, true, true],
  ];
  for (const [opening, answered, drones, more, rest] of cases) {
    assert.deepEqual(step1Stages({ opening, answered, drones }), { more, rest }, JSON.stringify({ opening, answered, drones }));
  }
});

test('Festgelegt heißt: ein Wert im Feld oder der gewählte Startwert aus dem Zustand, nie der Platzhalter allein', () => {
  assert.equal(dronesChosen('', false), false);
  assert.equal(dronesChosen('  ', false), false);
  assert.equal(dronesChosen('1', false), true);
  assert.equal(dronesChosen('', true), true);
});

test('Markup: Rest-Bereich im Drohnen-Bereich, nach der Drohnenzahl, vor dem Weiter-Knopf; Ansage DE/EN/NL', () => {
  const astro = source('../components/sections/ContactForm.astro');
  const at = (marker) => { const i = astro.indexOf(marker); assert.ok(i >= 0, marker); return i; };
  assert.ok(at('data-step1-more') < at('name="drohnen"'));
  assert.ok(at('name="drohnen"') < at('data-step1-rest'));
  assert.ok(at('data-step1-rest') < at('name="stufe"') && at('name="stufe"') < at('data-show-extras') && at('data-show-extras') < at('data-logo-inquiry'));
  assert.ok(at('data-logo-inquiry') < at('data-next'), 'Weiter steht außerhalb beider Bereiche (immer sichtbar)');
  assert.match(astro, /data-reveal-msg=\{t\('contactform\.restRevealed'\)\}/);
  for (const locale of ['de', 'en', 'nl']) {
    const msg = createTranslator(locale)('contactform.restRevealed');
    assert.ok(msg && msg !== 'contactform.restRevealed', locale);
  }
});

test('Erklärung der Design-Stufe: derselbe Text wie die Paketkarte, keine Kopie, je Stufe eine CSS-Regel', () => {
  const astro = source('../components/sections/ContactForm.astro');
  const card = source('../components/PackageCard.astro');
  assert.match(card, /t\(`preise\.tier\.\$\{tierId\}\.tag`\)/, 'Paketkarte liest preise.tier.<id>.tag');
  assert.match(astro, /tag: t\(`preise\.tier\.\$\{x\.id\}\.tag`\)/, 'Formular liest denselben Schlüssel');
  assert.match(astro, /aria-describedby=\{`tier-tag-\$\{x\.id\}`\}/);
  const ui = JSON.parse(source('../i18n/ui.json'));
  assert.ok(!Object.keys(ui).some((key) => key.startsWith('contactform.') && /tier.*(tag|explain|desc)/i.test(key)), 'keine Kopie im Formular-Wörterbuch');
  for (const locale of ['de', 'en', 'nl']) {
    const tr = createTranslator(locale);
    for (const tier of PRICE_MODEL.tiers) assert.ok(tr(`preise.tier.${tier.id}.tag`).length > 10, `${locale} ${tier.id}`);
  }
  const css = source('../components/InquiryFormStyles.astro');
  for (let i = 1; i <= PRICE_MODEL.tiers.length; i++) {
    assert.ok(css.includes(`label:nth-child(${i}) input:checked) .tier-tag:nth-child(${i})`), `CSS-Regel für Stufe ${i}`);
  }
});
