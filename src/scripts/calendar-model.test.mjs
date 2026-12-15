// Runde 5 Kalender (Marc, 15.12.2026): Zeilenzahl je Monat, Platz des Saison-Aufpreises, Legende je Monat und Drohnenzahl,
// Zeile unter dem Datumsfeld. Reine Logik ohne DOM; die Darstellung prüft tests/formular-runde-6.spec.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthGrid, monthLegend, dateHintKind, calendarFoot, stageMark } from './calendar-model.ts';
import { dateHint, earlyFee, earlyLegend, seasonFee, stageLabel } from './discount-label.ts';
import { PRICE_MODEL, dateTerms, earlyBasis, showQuote } from '../content/price-model.mjs';
import { createTranslator } from '../i18n/ui.mjs';

const today = new Date(2027, 0, 11); // Montag, 11.01.2027 → Frühbucher ab 11.07.2027
const { minDrones, percent } = PRICE_MODEL.discounts.early;

test('Zeilen je Monat: Februar 2027 hat vier, Mai 2027 sechs, Oktober 2027 fünf volle', () => {
  assert.deepEqual(monthGrid(2027, 1), { offset: 0, days: 28, rows: 4, trailing: 0 });
  assert.equal(monthGrid(2027, 4).rows, 6); // 1. Mai 2027 ist ein Samstag
  assert.deepEqual(monthGrid(2027, 9), { offset: 4, days: 31, rows: 5, trailing: 0 });
  assert.equal(monthGrid(2027, 5).trailing, 4); // Juni 2027 endet an einem Mittwoch
});

test('Legende: Nebensaison-Monat nur „Nebensaison“, Hochsaison beide Stufen, Dezember Nebensaison und Silvester', () => {
  assert.deepEqual(monthLegend(2027, 1, today, 200), { stages: ['off'], early: null });
  assert.deepEqual(monthLegend(2027, 5, today, 200), { stages: ['weekday', 'peak'], early: null }); // Juni: noch keine Frühbucher-Tage
  assert.deepEqual(monthLegend(2027, 6, today, 200), { stages: ['weekday', 'peak'], early: 'applies' }); // ab 11.07.
  assert.deepEqual(monthLegend(2027, 11, today, 200), { stages: ['off', 'nye'], early: 'applies' });
  // unter minDrones: dieselben Frühbucher-Tage, die Legende nennt die Grenze
  assert.deepEqual(monthLegend(2027, 6, today, minDrones - 10), { stages: ['weekday', 'peak'], early: 'fromMin' });
  assert.equal(monthLegend(2027, 6, today, minDrones).early, 'applies');
  // laufender Monat: vergangene Tage zählen nicht
  assert.deepEqual(monthLegend(2027, 0, today, 200), { stages: ['off'], early: null });
});

test('Legendentexte aus dem Preismodell, „Frühbucher-Rabatt“ ausgeschrieben', () => {
  const pct = `${percent} %`;
  assert.equal(earlyLegend('de', true), `−${pct} Frühbucher-Rabatt`);
  assert.equal(earlyLegend('de', false), `−${pct} Frühbucher-Rabatt ab ${minDrones} Drohnen`);
  // t() liest die Sprache aus dem Dokument (Node: Deutsch); EN/NL direkt aus dem Wörterbuch
  const en = createTranslator('en'), nl = createTranslator('nl');
  assert.equal(en('contactform.earlyLegendMin', { percent: '10%', drones: '150' }), '−10% early booking discount from 150 drones');
  assert.equal(nl('contactform.earlyLegend', { percent: '10%' }), '−10% vroegboekkorting');
  assert.equal(en('contactform.season.off'), 'Off season');
  assert.equal(stageLabel('off'), 'Nebensaison');
  assert.equal(stageLabel('weekday'), 'Hochsaison');
  assert.equal(stageLabel('peak'), 'Hochsaison & Wochenende');
  assert.equal(stageLabel('nye'), 'Silvester');
  assert.deepEqual(seasonFee(PRICE_MODEL.dates.weekday, 'de'), { label: 'Saison-Aufpreis', pill: `+${PRICE_MODEL.dates.weekday}\u00a0€` });
  assert.deepEqual(seasonFee(0, 'de'), { label: 'Saison-Aufpreis', pill: '+0\u00a0€' }); // Nebensaison: dieselbe Pill
  for (const tr of [en, nl]) assert.doesNotMatch(tr('contactform.seasonFeeLabel') + tr('contactform.earlyFeeLabel') + tr('contactform.earlyMin', { percent: '10%', drones: '150' }), /\{|contactform/);
});

test('Zeile unter dem Datum: nur noch der Upsell-Satz (Runde 7: der angewandte Rabatt steht als Chip am Preis und im Kalender)', () => {
  const at = (iso, drones) => showQuote(drones, 'freie-hand', iso, today);
  assert.equal(dateHintKind(dateTerms(null, today)), null); // ohne Termin kein Dauersatz mehr
  assert.equal(dateHintKind(at('2027-03-10', 200)), null); // Frist nicht erfüllt
  assert.equal(dateHintKind(at('2027-07-12', 200)), 'applied');
  assert.equal(dateHintKind(at('2027-07-12', minDrones - 10)), 'upsell');
  assert.deepEqual(dateHint(at('2027-03-10', 200), 'de'), []);
  assert.deepEqual(dateHint(dateTerms(null, today), 'de'), []);
  // Runde 7 (Marc, 15.12.2026): „−10 % Frühbucher-Rabatt für diesen Termin“ war doppelt zum Chip am Preis → leer
  assert.deepEqual(dateHint(at('2027-07-12', 200), 'de'), []);
  const [upsell, ...rest] = dateHint(at('2027-07-12', 140), 'de');
  assert.equal(rest.length, 0);
  assert.equal(upsell.text, `Ab ${minDrones} Drohnen gilt für diesen Termin ${percent}\u00a0% Frühbucher-Rabatt.`);
  // kein Saisonaufpreis in der Zeile (steht im Kalender), nie ein Dauersatz
  assert.doesNotMatch(dateHint(at('2027-07-10', 140), 'de').map((part) => part.text).join(' '), /€|Hochsaison/);
});

test('Kalender-Fuß (Runde 7): Saison-Aufpreis immer, Frühbucher-Rabatt nur, wenn er für den Termin gilt', () => {
  const foot = (iso, drones, indoor = false) => calendarFoot(dateTerms(iso, today), earlyBasis(drones, { indoor }));
  assert.equal(foot(null, 200), null); // ohne Termin kein Fuß
  assert.equal(calendarFoot(dateTerms('2027-01-05', today), 200), null); // vergangen
  // Februar: Nebensaison, Frist nicht erfüllt → nur „+0 €“
  assert.deepEqual(foot('2027-02-10', 200), { surcharge: 0, discount: 0 });
  // Juni Sa vor der Frist (ab 11.07.): Aufpreis, kein Rabatt
  assert.deepEqual(foot('2027-06-12', 200), { surcharge: PRICE_MODEL.dates.peak, discount: 0 });
  // Juli Sa nach der Frist: beide Zeilen ab minDrones
  assert.deepEqual(foot('2027-07-17', 200), { surcharge: PRICE_MODEL.dates.peak, discount: percent });
  assert.deepEqual(foot('2027-07-17', minDrones), { surcharge: PRICE_MODEL.dates.peak, discount: percent });
  // unter minDrones kein Rabatt im Kalender (der Upsell-Satz steht unter dem Feld)
  assert.deepEqual(foot('2027-07-17', minDrones - 30), { surcharge: PRICE_MODEL.dates.peak, discount: 0 });
  // Indoor: Rabatt unabhängig von der Drohnenzahl (discounts.early.indoorAlways)
  assert.deepEqual(foot('2027-07-15', 30, true), { surcharge: PRICE_MODEL.dates.weekday, discount: percent });
  // Dezember Nebensaison mit Frist: +0 € und Rabatt
  assert.deepEqual(foot('2027-12-30', 200), { surcharge: 0, discount: percent });
  // Kalender-Fuß und Preis sagen dasselbe: der Rabatt im Fuß ist der Rabatt der Schätzung
  for (const [iso, n] of [['2027-07-17', 200], ['2027-07-17', 120], ['2027-06-12', 200], ['2027-12-31', 300]])
    assert.equal(foot(iso, n).discount, showQuote(n, 'freie-hand', iso, today).discount, `${iso} ${n}`);
});

test('Chip des Frühbucher-Rabatts: Label und Betrag aus dem Modell', () => {
  assert.deepEqual(earlyFee(percent, 'de'), { label: 'Frühbucher-Rabatt', pill: `−${percent}\u00a0%` });
  const en = createTranslator('en'), nl = createTranslator('nl');
  assert.equal(en('contactform.earlyFeeLabel'), 'Early booking discount');
  assert.equal(nl('contactform.earlyFeeLabel'), 'Vroegboekkorting');
});

test('Legende (Runde 7): jede Stufe hat ein Zeichen, Nebensaison den gestrichelten Kreis', () => {
  assert.deepEqual(stageMark('off'), { season: 'off', nye: false });
  assert.deepEqual(stageMark('weekday'), { season: 'weekday', nye: false });
  assert.deepEqual(stageMark('peak'), { season: 'peak', nye: false });
  assert.deepEqual(stageMark('nye'), { season: 'peak', nye: true });
  // Dezember: Nebensaison und Silvester, beide mit Zeichen; Februar nur Nebensaison
  assert.deepEqual(monthLegend(2027, 11, today, 200).stages.map(stageMark), [{ season: 'off', nye: false }, { season: 'peak', nye: true }]);
  assert.deepEqual(monthLegend(2027, 1, today, 200).stages.map(stageMark), [{ season: 'off', nye: false }]);
});
