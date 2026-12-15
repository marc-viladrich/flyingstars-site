// Anfrageformular Runde 7 (Marc, 15.12.2026): „Weiter“ erst mit festgelegter Drohnenzahl, „Noch nicht festgelegt“ unter dem
// Drohnenfeld, Fußzeile unter dem Preis, Frage-Labels in Größe M, Pfeiltasten und Pfeilknöpfe in Zehnerschritten, Indoor im
// Formular schlicht „ab 15.000 €*“ (individuell kalkuliert). Reine Regeln und Markup; die Darstellung prüft
// tests/formular-r7-drohnen.spec.ts. Beträge und Grenzen nur aus den Daten.
// node --test --test-concurrency=1 src/scripts/formular-r7.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import SHOW_EXTRAS from '../content/show-extras.json' with { type: 'json' };
import * as PRICE from '../content/price-model.mjs';
import { INDOOR_DRONES, INDOOR_FROM as FROM_INQUIRY, inquiryEstimate, fitDrones } from '../content/inquiry.mjs';
import { dronesChosen } from './step1-gate.ts';
import { spinStep } from './drones-step.mjs';
import { createTranslator } from '../i18n/ui.mjs';

const { PRICE_MODEL, TIER_IDS, DRONES_MIN, DRONES_START, DRONES_STEP, INDOOR_FROM, listPrice, tierSurcharge } = PRICE;
const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const today = new Date(2027, 0, 11);
const EARLY_PEAK = '2027-08-07'; // Samstag in der Hochsaison, mehr als sechs Monate nach dem 11.01.2027
const LATE_PEAK = '2027-05-08'; // Samstag in der Hochsaison, weniger als sechs Monate
const early = PRICE_MODEL.discounts.early;

test('Weiter erst mit festgelegter Drohnenzahl: getippt, gewählter Startwert oder „Noch nicht festgelegt“, nie der Platzhalter', () => {
  // value, marked (Startwert aus dem gemeinsamen Zustand), open → frei
  const cases = [
    ['', false, false, false],
    ['  ', false, false, false],
    ['', true, false, true],
    ['150', false, false, true],
    ['', false, true, true],
    ['  ', false, true, true],
  ];
  for (const [value, marked, open, ready] of cases) assert.equal(dronesChosen(value, marked, open), ready, JSON.stringify({ value, marked, open }));
  // ohne dritten Wert wie in Runde 6
  assert.equal(dronesChosen('', false), false);
});

test('Pfeiltasten und Pfeilknöpfe zählen einheitlich in Zehnerschritten, vom Platzhalter aus (200 → 210/190, Indoor 20 → 30)', () => {
  assert.equal(DRONES_STEP, 10);
  assert.equal(spinStep('', DRONES_START, 1, DRONES_STEP), DRONES_START + DRONES_STEP);
  assert.equal(spinStep('', DRONES_START, -1, DRONES_STEP), DRONES_START - DRONES_STEP);
  assert.equal(spinStep('205', DRONES_START, 1, DRONES_STEP), 210);
  assert.equal(spinStep('205', DRONES_START, -1, DRONES_STEP), 200);
  assert.equal(spinStep('300', DRONES_START, 1, DRONES_STEP), 310);
  // Indoor: Platzhalter 20 → 30, Grenze 50 hält fitDrones
  assert.equal(fitDrones(spinStep('', INDOOR_DRONES.min, 1, DRONES_STEP), ['indoor']).drones, INDOOR_DRONES.min + DRONES_STEP);
  assert.equal(fitDrones(spinStep(String(INDOOR_DRONES.max), INDOOR_DRONES.min, 1, DRONES_STEP), ['indoor']).drones, INDOOR_DRONES.max);
  // outdoor unter 100 wird angehoben
  assert.equal(fitDrones(spinStep(String(DRONES_MIN), DRONES_START, -1, DRONES_STEP), []).drones, DRONES_MIN);
  // Feld und Stepper im Code: kein Einerschritt mehr am Spinbutton, step="1" bleibt (getippte Zahlen gültig, ohne JS absendbar)
  const astro = source('../components/sections/ContactForm.astro');
  assert.match(astro, /name="drohnen" type="number"[^>]*step="1"/);
  const ts = source('./contact.ts');
  assert.match(ts, /spinStep\(spin\.before, startDrones\(\), spin\.dir, DRONES_STEP\)/);
  assert.doesNotMatch(ts, /stepDrones\('', startDrones\(\), from\.dir\)/, 'der alte Einerschritt ist weg');
});

test('Indoor im Formular: „ab 15.000 €“ unabhängig von Drohnenzahl, Paket, Saison und Extras, individuell, nie genau', () => {
  assert.equal(INDOOR_FROM, SHOW_EXTRAS.indoor.price.amount);
  assert.equal(FROM_INQUIRY, INDOOR_FROM, 'eine Konstante, kein zweiter Wert in inquiry.mjs');
  assert.equal('INDOOR_BASE' in PRICE, false, 'die Formel aus Runde 6 ist entfernt');
  for (const tier of TIER_IDS) for (const n of [INDOOR_DRONES.min, 30, INDOOR_DRONES.max]) for (const date of [null, LATE_PEAK, EARLY_PEAK]) {
    const est = inquiryEstimate(n, ['indoor', 'film', 'express'], { tier, date, today, feedbackCount: 2 });
    const label = `${tier} ${n} ${date}`;
    assert.equal(est.amount, INDOOR_FROM, label);
    assert.equal(est.list, INDOOR_FROM, label);
    assert.equal(est.individual, true, label);
    assert.equal(est.exact, false, label);
    assert.equal(est.surcharge, 0, label);
    assert.deepEqual(est.variable, ['express'], 'Extras nach Aufwand bleiben erkennbar (Fußzeile fasst sie zusammen)');
  }
  // Frühbucher-Abzeichen darf erscheinen (indoorAlways), der Betrag bleibt der Einstieg
  assert.equal(inquiryEstimate(INDOOR_DRONES.min, ['indoor'], { date: EARLY_PEAK, today }).discount, early.percent);
  assert.equal(inquiryEstimate(INDOOR_DRONES.min, ['indoor'], { date: LATE_PEAK, today }).discount, 0);
  // outdoor unverändert, mit Termin genau
  const outdoor = inquiryEstimate(200, [], { date: LATE_PEAK, today });
  assert.equal(outdoor.individual, false);
  assert.equal(outdoor.exact, true);
  assert.equal(outdoor.amount, listPrice(200) + PRICE_MODEL.dates.peak);
});

test('Drohnenzahl offen: Einstieg für die kleinste Zahl der Auswahl, immer „ab …“, Paket und Extras zählen weiter', () => {
  for (const tier of TIER_IDS) {
    const est = inquiryEstimate(500, ['film'], { tier, today, open: true });
    assert.equal(est.amount, listPrice(DRONES_MIN) + tierSurcharge(tier) + SHOW_EXTRAS.film.price.amount, tier);
    assert.equal(est.open, true);
    assert.equal(est.exact, false);
    // mit Termin: Saison zählt, trotzdem „ab“ (die Zahl fehlt)
    const dated = inquiryEstimate(500, [], { tier, today, open: true, date: LATE_PEAK });
    assert.equal(dated.amount, listPrice(DRONES_MIN) + tierSurcharge(tier) + PRICE_MODEL.dates.peak);
    assert.equal(dated.exact, false);
  }
  // offene Zahl unter der Frühbucher-Grenze: kein Rabatt, die Zeile unter dem Datum nennt die Grenze
  assert.equal(inquiryEstimate(500, [], { today, open: true, date: EARLY_PEAK }).discount, DRONES_MIN >= early.minDrones ? early.percent : 0);
  // Indoor und offen: der Indoor-Einstieg
  assert.equal(inquiryEstimate(500, ['indoor'], { today, open: true }).amount, INDOOR_FROM);
});

test('Server und Mails: drohnen-offen und Indoor-Einstieg in Pages Function, PHP und beiden Mailvorlagen', () => {
  const fn = source('../../functions/api/contact.ts');
  assert.match(fn, /'drohnen-offen'/);
  assert.match(fn, /dronesOpen/);
  assert.match(fn, /individual/);
  const php = source('../../public/api/_lib/endpoint.php');
  assert.match(php, /'drohnen-offen'/);
  assert.match(php, /'dronesOpen' => \$dronesOpen/);
  const data = JSON.parse(source('../../public/api/_lib/contact-data.json'));
  assert.deepEqual(data.price.indoor, { min: INDOOR_DRONES.min, max: INDOOR_DRONES.max, price: INDOOR_FROM });
});

test('Texte DE/EN/NL: Hinweis am Weiter-Knopf, Fußzeile Indoor, Mails „Drohnenzahl offen“ und „individuelle Kalkulation“', () => {
  const expected = {
    de: ['Bitte zuerst die Drohnenzahl festlegen', 'Wir kalkulieren jedes Paket individuell', 'Drohnenzahl offen', 'individuelle Kalkulation'],
  };
  for (const locale of ['de', 'en', 'nl']) {
    const t = createTranslator(locale);
    const texts = ['contactform.nextNeedsDrones', 'contactform.priceNoteIndividual', 'mail.confirm.dronesOpen', 'mail.confirm.individual'].map((key) => t(key));
    for (const text of texts) assert.ok(text && !text.includes('.'), `${locale}: ${text}`);
    if (expected[locale]) assert.deepEqual(texts, expected[locale]);
  }
});

test('Markup: „Noch nicht festgelegt“ unter dem Feld (Komponente wie beim Datum), Fußzeile nach dem Preis, Hinweis nach Weiter', () => {
  const astro = source('../components/sections/ContactForm.astro');
  const at = (marker) => { const i = astro.indexOf(marker); assert.ok(i >= 0, marker); return i; };
  // dieselbe Komponente wie beim Datum: label.hint.check mit Kästchen und demselben Text
  assert.match(astro, /<label class="hint check"><input type="checkbox" name="datum-offen"[^>]*\/> \{t\('contactform\.notDecidedYet'\)\}<\/label>/);
  assert.match(astro, /<label class="hint check drones-open"><input type="checkbox" name="drohnen-offen" value="ja" data-drones-open \/> \{t\('contactform\.notDecidedYet'\)\}<\/label>/);
  assert.ok(at('name="drohnen"') < at('name="drohnen-offen"'));
  assert.ok(at('name="drohnen-offen"') < at('data-drones-price') && at('data-drones-price') < at('data-price-note'));
  assert.ok(at('data-price-note') < at('id="f-drohnen-note"'), 'Fußzeile in der Zeile des Preises, vor dem Hinweis am Feld');
  assert.ok(at('data-next ') < at('data-next-hint'));
  // Labels in Größe M, eine Regel
  const css = source('../components/InquiryFormStyles.astro');
  assert.match(css, /\.ask \.lbl\) \{ font-size: var\(--text-md\);/);
  assert.equal((css.match(/\.ask \.lbl\) \{/g) ?? []).length, 1);
});
