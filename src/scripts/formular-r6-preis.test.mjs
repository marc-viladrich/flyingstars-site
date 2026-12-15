// Anfrageformular Runde 6, Preislogik (Marc, 15.12.2026): Indoor ersetzt die Outdoor-Basis durch die Indoor-Basis, jede
// weitere Drohne und die Paket-Aufpreise wie outdoor; Frühbucher gilt bei Indoor unabhängig von der Drohnenzahl; der Anlass
// „Indoor“ wählt das Extra Indoor (nur in diese Richtung). Alle Beträge und Grenzen aus den Daten (price-model.json,
// show-extras.json), keine Zahlen im Test außer Kalendertagen.
// node --test --test-concurrency=1 src/scripts/formular-r6-preis.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import SHOW_EXTRAS from '../content/show-extras.json' with { type: 'json' };
import { PRICE_MODEL, TIER_IDS, INDOOR_BASE, listPrice, showQuote, earlyEligible, earlyBasis, tierSurcharge } from '../content/price-model.mjs';
import { EXTRA_IDS, INDOOR_DRONES, OCCASION_EXTRAS, inquiryEstimate, occasionExtras } from '../content/inquiry.mjs';
import { FORM_OCCASION_IDS } from '../content/occasions.mjs';
import { monthLegend, dateHintKind } from './calendar-model.ts';
import { normalizeShowState, applyShowPatch } from './show-state.mjs';
import { createTranslator } from '../i18n/ui.mjs';

const { perDrone } = PRICE_MODEL;
const early = PRICE_MODEL.discounts.early;
const today = new Date(2027, 0, 11);
const EARLY_DAY = '2027-11-10'; // Nebensaison, mehr als sechs Monate nach dem 11.01.2027
const LATE_PEAK = '2027-05-08'; // Samstag in der Hochsaison, weniger als sechs Monate
const EARLY_PEAK = '2027-08-07'; // Samstag in der Hochsaison, mehr als sechs Monate

test('Indoor-Basis: Betrag und Bezugsgröße aus show-extras.json, keine zweite Kopie im Preismodell', () => {
  assert.deepEqual(INDOOR_BASE, { price: SHOW_EXTRAS.indoor.price.amount, drones: SHOW_EXTRAS.indoor.drones.min });
  assert.equal(INDOOR_BASE.drones, INDOOR_DRONES.min);
  assert.equal(Object.hasOwn(PRICE_MODEL, 'indoor'), false, 'Indoor-Betrag nur an einer Stelle (show-extras.json)');
  // ab statt „ab ca.“: die Basis ist ein fester Betrag für 20 Drohnen wie 7.900 € für 100
  assert.equal(SHOW_EXTRAS.indoor.price.qualifier, 'from');
});

test('Indoor-Preis: Basis für 20 Drohnen, jede weitere wie outdoor, Paket-Aufpreis obendrauf (20/30/50 × alle Pakete)', () => {
  for (const tier of TIER_IDS) for (const n of [INDOOR_DRONES.min, 30, INDOOR_DRONES.max]) {
    const expected = INDOOR_BASE.price + (n - INDOOR_BASE.drones) * perDrone + tierSurcharge(tier);
    assert.equal(listPrice(n, tier, { indoor: true }), expected, `${tier} ${n}`);
    assert.equal(showQuote(n, tier, null, today, { indoor: true }).amount, expected, `${tier} ${n} ohne Termin`);
    const est = inquiryEstimate(n, ['indoor'], { tier, today });
    assert.equal(est.amount, expected, `${tier} ${n} Formular`);
    assert.equal(est.list, expected);
    assert.deepEqual(est.priced, [], 'Indoor ist keine Zusatzposition mehr, sondern die Basis');
  }
  // Marcs Beispiel: 30 Drohnen Gemeinsam = Basis + 10 × je Drohne + Gemeinsam-Aufpreis
  assert.equal(inquiryEstimate(30, ['indoor'], { tier: 'gemeinsam', today }).amount, INDOOR_BASE.price + 10 * perDrone + tierSurcharge('gemeinsam'));
  // Indoor + Gemeinsam mindestens Basis + Aufpreis
  assert.equal(inquiryEstimate(INDOOR_DRONES.min, ['indoor'], { tier: 'gemeinsam', today }).amount, INDOOR_BASE.price + tierSurcharge('gemeinsam'));
  // feste Extras kommen dazu, der Preis steigt mit jeder Drohne (vorher stand er bei 20–50 auf dem Einstieg)
  assert.equal(inquiryEstimate(30, ['indoor', 'film'], { today }).amount, INDOOR_BASE.price + 10 * perDrone + SHOW_EXTRAS.film.price.amount);
  assert.ok(inquiryEstimate(21, ['indoor'], { today }).amount > inquiryEstimate(20, ['indoor'], { today }).amount);
  // ohne Indoor unverändert die Outdoor-Basis
  assert.equal(inquiryEstimate(200, [], { today }).amount, listPrice(200));
});

test('Indoor: Saison-Aufpreis wie outdoor, Frühbucher unabhängig von der Drohnenzahl (indoorAlways)', () => {
  assert.equal(early.indoorAlways, true);
  for (const tier of TIER_IDS) for (const n of [INDOOR_DRONES.min, 30, INDOOR_DRONES.max]) {
    const list = listPrice(n, tier, { indoor: true });
    const late = inquiryEstimate(n, ['indoor'], { tier, date: LATE_PEAK, today });
    assert.equal(late.surcharge, PRICE_MODEL.dates.peak);
    assert.equal(late.discount, 0);
    assert.equal(late.amount, list + PRICE_MODEL.dates.peak);
    const soon = inquiryEstimate(n, ['indoor'], { tier, date: EARLY_PEAK, today });
    assert.equal(soon.discount, early.percent, `${tier} ${n}: Indoor unter ${early.minDrones} Drohnen bekommt Frühbucher`);
    assert.equal(soon.amount, (list + PRICE_MODEL.dates.peak) * (100 - early.percent) / 100);
    // Extras bleiben außerhalb des Rabatts
    assert.equal(inquiryEstimate(n, ['indoor', 'film'], { tier, date: EARLY_DAY, today }).amount, list * (100 - early.percent) / 100 + SHOW_EXTRAS.film.price.amount);
  }
  // outdoor weiter erst ab minDrones
  assert.equal(inquiryEstimate(early.minDrones - 10, [], { date: EARLY_DAY, today }).discount, 0);
  assert.equal(inquiryEstimate(early.minDrones, [], { date: EARLY_DAY, today }).discount, early.percent);
  assert.equal(earlyEligible(30, { indoor: true }), true);
  assert.equal(earlyEligible(early.minDrones - 1), false);
  assert.equal(earlyEligible(early.minDrones - 1, { indoor: false }), false);
});

test('Indoor im Kalender: Legende ohne „ab 150 Drohnen“, Zeile unter dem Datum nie der Upsell-Satz', () => {
  // date-calendar.ts misst die Grenze an der Zahl, die contact.ts liefert (earlyBasis)
  assert.ok(earlyBasis(20, { indoor: true }) >= early.minDrones);
  assert.equal(earlyBasis(120, { indoor: false }), 120);
  assert.equal(monthLegend(2027, 7, today, earlyBasis(20, { indoor: true })).early, 'applies');
  assert.equal(monthLegend(2027, 7, today, earlyBasis(120, { indoor: false })).early, 'fromMin');
  for (const n of [INDOOR_DRONES.min, INDOOR_DRONES.max]) {
    assert.equal(dateHintKind(inquiryEstimate(n, ['indoor'], { date: EARLY_DAY, today })), 'applied');
    assert.equal(dateHintKind(inquiryEstimate(n, ['indoor'], { date: LATE_PEAK, today })), null);
  }
  assert.equal(dateHintKind(inquiryEstimate(120, [], { date: EARLY_DAY, today })), 'upsell');
});

test('Anlass → Extra: Anlass Indoor wählt das Extra Indoor, nur in diese Richtung, Rückweg nur für das vom Anlass gesetzte', () => {
  // Zuordnung aus Daten: Anlass-ID und Extra-ID existieren
  for (const [occasion, extra] of Object.entries(OCCASION_EXTRAS)) {
    assert.ok(FORM_OCCASION_IDS.includes(occasion), occasion);
    assert.ok(EXTRA_IDS.includes(extra), extra);
  }
  assert.deepEqual(OCCASION_EXTRAS, { indoor: 'indoor' });
  // Anlass Indoor: Extra dazu, gesperrt, vom Anlass gesetzt
  assert.deepEqual(occasionExtras('indoor', ['film'], []), { extras: ['film', 'indoor'], auto: ['indoor'], locked: ['indoor'] });
  // schon selbst gewählt: bleibt eigenes Extra (nicht automatisch), aber gesperrt, solange der Anlass Indoor ist
  assert.deepEqual(occasionExtras('indoor', ['indoor'], []), { extras: ['indoor'], auto: [], locked: ['indoor'] });
  // Wechsel weg von Indoor: das vom Anlass gesetzte Extra geht wieder
  assert.deepEqual(occasionExtras('unternehmen', ['film', 'indoor'], ['indoor']), { extras: ['film'], auto: [], locked: [] });
  // Wechsel weg, aber selbst gewählt: bleibt
  assert.deepEqual(occasionExtras('unternehmen', ['indoor'], []), { extras: ['indoor'], auto: [], locked: [] });
  // umgekehrt nicht: Extra Indoor bei Anlass Unternehmen ändert keinen Anlass, nichts automatisch, nichts gesperrt
  assert.deepEqual(occasionExtras('unternehmen', ['indoor'], []), { extras: ['indoor'], auto: [], locked: [] });
  // kein Anlass gewählt (andere Seite, noch nichts angeklickt): nichts ändern, auch nicht das automatische
  assert.deepEqual(occasionExtras(null, ['indoor'], ['indoor']), { extras: ['indoor'], auto: ['indoor'], locked: [] });
  // automatisch gesetzt, dann anderswo abgewählt (Konfigurator): kein Rest
  assert.deepEqual(occasionExtras(null, ['film'], ['indoor']), { extras: ['film'], auto: [], locked: [] });
  // hin und zurück ergibt den Ausgangswert
  const on = occasionExtras('indoor', ['schweiz'], []);
  assert.deepEqual(occasionExtras('privat', on.extras, on.auto).extras, ['schweiz']);
});

test('Gemeinsamer Zustand merkt, welche Extras der Anlass gesetzt hat (Laden, Seitenwechsel)', () => {
  assert.equal('autoExtras' in normalizeShowState({ extras: ['indoor'] }), false, 'ohne automatische Extras kein Feld');
  assert.deepEqual(normalizeShowState({ extras: ['indoor', 'film'], autoExtras: ['indoor'] }).autoExtras, ['indoor']);
  // nur Teilmenge der Extras: abgewählt (Konfigurator) heißt nicht mehr automatisch
  assert.equal('autoExtras' in normalizeShowState({ extras: ['film'], autoExtras: ['indoor'] }), false);
  assert.equal('autoExtras' in normalizeShowState({ extras: ['indoor'], autoExtras: ['unbekannt'] }), false);
  const auto = normalizeShowState({ extras: ['indoor'], autoExtras: ['indoor'] });
  assert.deepEqual(applyShowPatch(auto, { tier: 'gemeinsam' }).autoExtras, ['indoor'], 'andere Änderungen behalten die Markierung');
  assert.equal('autoExtras' in applyShowPatch(auto, { extras: [] }), false);
});

test('Texte: Frühbucher-Abzeichen ausgeschrieben, Indoor-Ausnahme überall, wo die 150er-Grenze steht (DE/EN/NL)', () => {
  const badge = { de: 'Frühbucher-Rabatt', en: 'early booking discount', nl: 'vroegboekkorting' };
  for (const locale of ['de', 'en', 'nl']) {
    const t = createTranslator(locale);
    assert.match(t('contactform.priceBadge', { percent: '10 %' }), new RegExp(badge[locale], 'i'), locale);
    assert.ok(t('contactform.lockedByOccasion', { occasion: 'Indoor' }).includes('Indoor'), locale);
  }
  // Wo die Drohnen-Grenze des Frühbucher-Rabatts als Text steht, steht auch die Indoor-Ausnahme (solange indoorAlways gilt)
  const indoorWord = /indoor|innen/i;
  const ui = JSON.parse(readFileSync(new URL('../i18n/ui.json', import.meta.url), 'utf8'));
  for (const key of ['preise.factDiscount', 'preise.formula.discount.text', 'preise.promise3', 'contactform.earlyHint', 'preise.metaDescription']) {
    for (const locale of ['de', 'en', 'nl']) assert.match(ui[key][locale], indoorWord, `${key} ${locale}`);
  }
  const files = ['faq/fruehbucher.md', 'faq/preise-fruehbucher.md', 'faq/vorlauf.md', 'pages/drohnenshow-hochzeit.yaml'];
  for (const file of files) for (const locale of ['', 'en/', 'nl/']) {
    const [dir, name] = file.split('/');
    const text = readFileSync(new URL(`../content/${dir}/${locale}${name}`, import.meta.url), 'utf8');
    for (const line of text.split('\n').filter((l) => l.includes('earlyMinDrones') && !/^\s*(sourceFingerprint|targetFingerprint|address)/.test(l))) {
      assert.match(line, indoorWord, `${dir}/${locale}${name}: ${line.slice(0, 80)}`);
    }
  }
});
