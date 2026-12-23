// Anfrageformular Runde 6, Preislogik (Marc, 15.12.2026): Indoor-Preis (seit Runde 7 der Einstieg „ab 15.000 €“); Frühbucher gilt bei Indoor unabhängig von der Drohnenzahl; der Anlass
// „Indoor“ wählt das Extra Indoor (nur in diese Richtung). Alle Beträge und Grenzen aus den Daten (price-model.json,
// show-extras.json), keine Zahlen im Test außer Kalendertagen.
// node --test --test-concurrency=1 src/scripts/formular-r6-preis.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import SHOW_EXTRAS from '../content/show-extras.json' with { type: 'json' };
import { PRICE_MODEL, TIER_IDS, INDOOR_FROM, listPrice, showQuote, earlyEligible, earlyBasis } from '../content/price-model.mjs';
import { EXTRA_IDS, INDOOR_DRONES, OCCASION_EXTRAS, inquiryEstimate, occasionExtras } from '../content/inquiry.mjs';
import { FORM_OCCASION_IDS } from '../content/occasions.mjs';
import { monthLegend, dateHintKind } from './calendar-model.ts';
import { normalizeShowState, applyShowPatch } from './show-state.mjs';
import { createTranslator } from '../i18n/ui.mjs';

const early = PRICE_MODEL.discounts.early;
const today = new Date(2027, 0, 11);
const EARLY_DAY = '2027-11-10'; // Nebensaison, mehr als sechs Monate nach dem 11.01.2027
const LATE_PEAK = '2027-05-08'; // Samstag in der Hochsaison, weniger als sechs Monate
const EARLY_PEAK = '2027-08-07'; // Samstag in der Hochsaison, mehr als sechs Monate

// Runde 7 (Marc, 15.12.2026) hat die Indoor-Formel aus Runde 6 (Basis + 79 € je weitere Drohne + Paket-Aufpreis) ersetzt:
// im Formular schlicht „ab 15.000 €*“, individuell kalkuliert. Die beiden Tests prüfen die neue Regel an denselben Fällen
// (20/30/50 × alle Pakete × Termine), Einzelheiten in formular-r7.test.mjs.
test('Indoor-Einstieg: Betrag aus show-extras.json, keine zweite Kopie im Preismodell, keine Indoor-Formel mehr', () => {
  assert.equal(INDOOR_FROM, SHOW_EXTRAS.indoor.price.amount);
  assert.equal(Object.hasOwn(PRICE_MODEL, 'indoor'), false, 'Indoor-Betrag nur an einer Stelle (show-extras.json)');
  assert.equal(SHOW_EXTRAS.indoor.price.qualifier, 'from');
  assert.equal(listPrice.length, 1, 'listPrice kennt kein {indoor} mehr');
});

test('Indoor-Preis: „ab 15.000 €“ für 20/30/50 Drohnen × alle Pakete, Extras ändern ihn nicht', () => {
  for (const tier of TIER_IDS) for (const n of [INDOOR_DRONES.min, 30, INDOOR_DRONES.max]) {
    assert.equal(showQuote(n, tier, null, today, { indoor: true }).amount, INDOOR_FROM, `${tier} ${n} ohne Termin`);
    const est = inquiryEstimate(n, ['indoor', 'film'], { tier, today, feedbackCount: 2 });
    assert.equal(est.amount, INDOOR_FROM, `${tier} ${n} Formular`);
    assert.equal(est.individual, true);
    assert.deepEqual(est.priced, []);
  }
  // ohne Indoor unverändert die Outdoor-Basis
  assert.equal(inquiryEstimate(200, [], { today }).amount, listPrice(200));
});

test('Indoor: kein Saison-Aufpreis, Frühbucher gilt für den Termin unabhängig von der Drohnenzahl (indoorAlways)', () => {
  assert.equal(early.indoorAlways, true);
  for (const tier of TIER_IDS) for (const n of [INDOOR_DRONES.min, 30, INDOOR_DRONES.max]) {
    const late = inquiryEstimate(n, ['indoor'], { tier, date: LATE_PEAK, today });
    assert.equal(late.surcharge, 0);
    assert.equal(late.discount, 0);
    assert.equal(late.amount, INDOOR_FROM);
    const soon = inquiryEstimate(n, ['indoor'], { tier, date: EARLY_PEAK, today });
    assert.equal(soon.discount, early.percent, `${tier} ${n}: Indoor unter ${early.minDrones} Drohnen bekommt Frühbucher`);
    assert.equal(soon.amount, INDOOR_FROM, 'der Betrag bleibt der Einstieg, abgezogen wird in der Kalkulation');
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
  // Ausnahme preise.factDiscount: kurze Kopfzeile ohne Indoor-Zusatz (Marc, 23.12.2026)
  for (const key of ['preise.formula.discount.text', 'preise.promise3', 'contactform.earlyHint', 'preise.metaDescription']) {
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
