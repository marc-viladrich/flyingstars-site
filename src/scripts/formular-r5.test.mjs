// Anfrageformular Runde 5 (Marc, 15.12.2026): Indoor begrenzt die Drohnenzahl, im Paket enthaltene Extras sind angehakt und
// gesperrt (Paketfarbe statt „… inklusive“). Reine Regeln aus src/content/inquiry.mjs; alle Grenzen, Pakete und Extras kommen
// aus den Daten (show-extras.json, price-model.json), keine Handliste.
// node --test --test-concurrency=1 src/scripts/formular-r5.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import SHOW_EXTRAS from '../content/show-extras.json' with { type: 'json' };
import { PRICE_MODEL, TIER_IDS, fromPrice } from '../content/price-model.mjs';
import { createTranslator } from '../i18n/ui.mjs';
import { EXTRA_IDS, EXTRA_AMOUNTS, INDOOR_DRONES, INDOOR_FROM, INQUIRY_LIMITS, dronesRange, dronesValid, extraState, fitDrones, includedExtra, indoorSwitch, inquiryEstimate, suggestedDrones, tierIncludes } from '../content/inquiry.mjs';

const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Indoor: Spanne aus show-extras.json, Serverprüfung, Richtwert', () => {
  assert.deepEqual(INDOOR_DRONES, SHOW_EXTRAS.indoor.drones);
  const { min, max } = INDOOR_DRONES;
  assert.deepEqual(dronesRange(['film', 'indoor']), { min, max, indoor: true });
  assert.deepEqual(dronesRange(['film']), { min: INQUIRY_LIMITS.dronesMin, max: INQUIRY_LIMITS.dronesMax, indoor: false });
  for (const [value, extras, ok] of [
    [String(min), ['indoor'], true], [String(max), ['indoor'], true], [String(min - 1), ['indoor'], false], [String(max + 1), ['indoor'], false],
    ['200', ['indoor'], false], ['', ['indoor'], true], ['30.5', ['indoor'], false],
    [String(min), [], false], [String(INQUIRY_LIMITS.dronesMin), [], true], ['2500', [], true], [String(INQUIRY_LIMITS.dronesMax + 1), [], false],
  ]) assert.equal(dronesValid(value, extras), ok, `${value} ${extras}`);
  assert.equal(suggestedDrones(['indoor'], 300), min);
  assert.equal(suggestedDrones([], 300), 300);
  assert.equal(suggestedDrones([], undefined), PRICE_MODEL.drones.start);
});

test('Indoor: Eingabe in die Spanne holen, ohne Indoor nur nach unten (Großanfragen bleiben)', () => {
  const { min, max } = INDOOR_DRONES;
  assert.deepEqual(fitDrones(200, ['indoor']), { drones: max, note: 'indoor' });
  assert.deepEqual(fitDrones(5, ['indoor']), { drones: min, note: 'indoor' });
  assert.deepEqual(fitDrones(30, ['indoor']), { drones: 30, note: null });
  assert.deepEqual(fitDrones(30, []), { drones: INQUIRY_LIMITS.dronesMin, note: 'min' });
  assert.deepEqual(fitDrones(2500, []), { drones: 2500, note: null });
});

test('Indoor an und ab: Startwert = Minimum, Rückweg stellt den vorigen Wert wieder her', () => {
  const { min } = INDOOR_DRONES;
  // an: kleinste Indoor-Zahl, die bisherige Eingabe wird gemerkt (auch ein leeres Feld)
  assert.deepEqual(indoorSwitch(true, '300', undefined), { value: String(min), saved: '300' });
  assert.deepEqual(indoorSwitch(true, '', undefined), { value: String(min), saved: '' });
  // ab: gemerkter Wert zurück, auch wenn zwischendurch eine Indoor-Zahl getippt wurde
  assert.deepEqual(indoorSwitch(false, '40', '300'), { value: '300', saved: undefined });
  assert.deepEqual(indoorSwitch(false, '40', ''), { value: '', saved: undefined });
  // ab ohne gemerkten Wert (Indoor kam vorbelegt): Zahl aus dem gemeinsamen Zustand, sonst Platzhalter
  assert.deepEqual(indoorSwitch(false, '20', undefined, '450'), { value: '450', saved: undefined });
  assert.deepEqual(indoorSwitch(false, '20', undefined, ''), { value: '', saved: undefined });
  assert.deepEqual(indoorSwitch(false, '20', undefined, '40'), { value: '', saved: undefined });
  // Hin und zurück ergibt den Ausgangswert
  const on = indoorSwitch(true, '650', undefined);
  assert.equal(indoorSwitch(false, '50', on.saved).value, '650');
});

// Runde 6 (Marc, 15.12.2026): die Indoor-Basis gilt für die kleinste Indoor-Zahl, jede weitere Drohne kostet perDrone wie
// outdoor (vorher stand die Schätzung für 20–50 Drohnen auf dem Einstieg). Paket × Drohnen × Frühbucher: formular-r6-preis.test.mjs
test('Indoor-Preis: Einstieg für die kleinste Indoor-Zahl, jede weitere Drohne wie outdoor (perDrone aus dem Preismodell)', () => {
  assert.equal(SHOW_EXTRAS.indoor.price.qualifier, 'from');
  assert.equal(Object.keys(SHOW_EXTRAS.indoor).some((k) => /perDrone|step|add/.test(k)), false, 'Indoor nutzt perDrone des Preismodells, keine eigene Staffel');
  for (let n = INDOOR_DRONES.min; n <= INDOOR_DRONES.max; n += 10) assert.equal(inquiryEstimate(n, ['indoor']).amount, INDOOR_FROM + (n - INDOOR_DRONES.min) * PRICE_MODEL.perDrone, `${n}`);
});

test('Enthaltene Extras je Paket × Extra (aus price-model.json), Darstellung und Kosten', () => {
  const rules = { behoerden: PRICE_MODEL.extras.grundstueck, kontrollzone: PRICE_MODEL.extras.luftfahrt };
  for (const tier of TIER_IDS) {
    const at = TIER_IDS.indexOf(tier);
    const expected = EXTRA_IDS.filter((id) => rules[id] && at >= TIER_IDS.indexOf(rules[id].includedFrom));
    const inc = tierIncludes(tier), data = PRICE_MODEL.tiers.find((x) => x.id === tier);
    assert.deepEqual(inc.extras, expected, tier);
    assert.equal(inc.feedbackLoops, data.feedbackLoops, tier);
    assert.deepEqual(inc.color, data.color, tier);
    for (const id of EXTRA_IDS) {
      const included = expected.includes(id);
      assert.equal(includedExtra(id, tier), included, `${tier} ${id}`);
      // enthalten schlägt die eigene Wahl (gesperrt, Paketfarbe); sonst eigene Wahl weiß, sonst aus. Feedback hat einen Zähler.
      assert.equal(extraState(id, tier, new Set([id])), included ? 'included' : 'own', `${tier} ${id} eigen`);
      assert.equal(extraState(id, tier, []), included ? 'included' : 'off', `${tier} ${id} aus`);
      // Kosten: enthalten kostet nichts, sonst der Betrag aus den Daten
      if (Object.hasOwn(EXTRA_AMOUNTS, id) && id !== 'feedback') {
        assert.equal(inquiryEstimate(200, [id], { tier }).amount - inquiryEstimate(200, [], { tier }).amount, included ? 0 : EXTRA_AMOUNTS[id], `${tier} ${id} Kosten`);
      }
    }
  }
  assert.equal(extraState('feedback', 'detail', []), 'off', 'Feedback ist nie gesperrt, Zusatzrunden bleiben wählbar');
  // Paketwechsel: selbst gewählte Genehmigung bleibt beim Rückweg zu Freie Hand gewählt und kostet dort wieder
  const own = new Set(['behoerden']);
  assert.equal(extraState('behoerden', 'gemeinsam', own), 'included');
  assert.equal(extraState('behoerden', 'freie-hand', own), 'own');
  assert.equal(inquiryEstimate(200, [...own], { tier: 'freie-hand' }).amount, fromPrice(200) + EXTRA_AMOUNTS.behoerden);
  assert.equal(inquiryEstimate(200, [...own], { tier: 'gemeinsam' }).amount, fromPrice(200, 'gemeinsam'));
});

test('Texte DE/EN/NL: Indoor-Hinweis mit Höchstzahl, Feedback-Chip, enthalten für Bildschirmleser; kein „inklusive“ mehr', () => {
  for (const locale of ['de', 'en', 'nl']) {
    const t = createTranslator(locale);
    const tip = t('contactform.extraTip.indoor', { amount: 'X', max: INDOOR_DRONES.max });
    assert.match(tip, new RegExp(`X.*${INDOOR_DRONES.max}`), locale);
    assert.match(t('contactform.dronesIndoor', { min: 20, max: 50 }), /20.*50/, locale);
    assert.match(t('contactform.feedbackChip', { n: '3' }), /^3 /, locale);
    assert.match(t('contactform.feedbackAria', { n: '3', tier: 'T', extra: 1 }), /3.*T.*1/, locale);
    assert.match(t('contactform.includedIn', { tier: 'T' }), /T/, locale);
  }
  assert.equal(createTranslator('de')('contactform.extraTip.indoor', { amount: '15.000 €', max: 50 }), 'Ab 15.000 €, maximal 50 Drohnen');
  const astro = source('../components/sections/ContactForm.astro'), script = source('./contact.ts');
  assert.doesNotMatch(astro + script, /data-feedback-included|contactform\.feedbackIncluded|contactform\.includedExtra/);
  assert.match(script, /aria-disabled/);
  assert.match(script, /data\.delete\('extras'\)/, 'gesendet wird die eigene Auswahl, nicht die Paketinhalte');
  assert.match(astro, /max: formatNumber\(INDOOR_DRONES\.max/);
});

test('Enthaltene Extras als eigene Gruppe: Trennzeile aus dem Logo-Schaufenster, nur der Paketwechsel ordnet um', () => {
  for (const locale of ['de', 'en', 'nl']) assert.ok(createTranslator(locale)('contactform.extrasMore').length > 3, locale);
  const script = source('./contact.ts'), global = source('../styles/global.css'), cfg = source('../styles/show-configurator.css');
  // ein Muster, zwei Nutzer: die Linie-Text-Linie-Zeile steht einmal in global.css
  assert.match(global, /:is\(\.cfg-sc-divider, \.chips-divider\)::before/);
  assert.doesNotMatch(cfg, /\.cfg-sc-divider::before/);
  assert.match(script, /className: 'chips-divider'/);
  assert.match(script, /setAttribute\('aria-hidden', 'true'\)/, 'Trennzeilen still: jeder Chip nennt „im Paket … enthalten“ selbst');
  // Freie Hand enthält nur Feedbackschleifen: die Gruppe ist nie leer, eine leere Gruppe wird nie gezeigt
  for (const tier of PRICE_MODEL.tiers) assert.ok(Number.parseInt(tierIncludes(tier.id).feedbackLoops, 10) > 0, tier.id);
  assert.match(script, /inc\.length \? \[headIncluded/);
});
