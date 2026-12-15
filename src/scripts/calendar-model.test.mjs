// Runde 5 Kalender (Marc, 15.12.2026): Zeilenzahl je Monat, Platz des Saison-Aufpreises, Legende je Monat und Drohnenzahl,
// Zeile unter dem Datumsfeld. Reine Logik ohne DOM; die Darstellung prüft tests/formular-runde-6.spec.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { monthGrid, feeSlot, monthLegend, dateHintKind, FEE_CELLS } from './calendar-model.ts';
import { dateHint, earlyLegend, seasonFee, stageLabel } from './discount-label.ts';
import { PRICE_MODEL, dateTerms, showQuote } from '../content/price-model.mjs';
import { createTranslator } from '../i18n/ui.mjs';

const today = new Date(2027, 0, 11); // Montag, 11.01.2027 → Frühbucher ab 11.07.2027
const { minDrones, percent } = PRICE_MODEL.discounts.early;

test('Zeilen je Monat: Februar 2027 hat vier, Mai 2027 sechs, Oktober 2027 fünf volle', () => {
  assert.deepEqual(monthGrid(2027, 1), { offset: 0, days: 28, rows: 4, trailing: 0 });
  assert.equal(monthGrid(2027, 4).rows, 6); // 1. Mai 2027 ist ein Samstag
  assert.deepEqual(monthGrid(2027, 9), { offset: 4, days: 31, rows: 5, trailing: 0 });
  assert.equal(monthGrid(2027, 5).trailing, 4); // Juni 2027 endet an einem Mittwoch
});

test('Saison-Aufpreis: in freien Zellen der letzten Zeile, sonst eine eigene Zeile darunter', () => {
  assert.equal(FEE_CELLS, 4);
  assert.equal(feeSlot(2027, 8), 'below'); // September 2027: nur drei freie Zellen
  assert.equal(feeSlot(2027, 5), 'row'); // Juni: vier freie Zellen
  assert.equal(feeSlot(2027, 1), 'below'); // Februar: letzte Zeile voll
  assert.equal(feeSlot(2027, 9), 'below'); // Oktober: letzte Zeile voll
  // jede Monatslänge und jeder Wochentag des Ersten: genau eine der beiden Lagen, nie zu wenig Platz in der Zeile
  for (let year = 2026; year < 2034; year++) for (let month = 0; month < 12; month++) {
    const { trailing } = monthGrid(year, month);
    assert.equal(feeSlot(year, month), trailing >= FEE_CELLS ? 'row' : 'below');
  }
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
  assert.deepEqual(seasonFee(PRICE_MODEL.dates.weekday, 'de'), { label: 'Saison-Aufpreis', pill: `+${PRICE_MODEL.dates.weekday}\u00a0€`, quiet: false });
  assert.deepEqual(seasonFee(0, 'de'), { label: '', pill: 'Kein Saison-Aufpreis', quiet: true });
  for (const tr of [en, nl]) assert.doesNotMatch(tr('contactform.seasonFeeLabel') + tr('contactform.noSeasonFee') + tr('contactform.dateDiscount', { percent: '10%' }) + tr('contactform.earlyMin', { percent: '10%', drones: '150' }), /\{|contactform/);
});

test('Zeile unter dem Datum: nur angewandt oder Upsell, sonst nichts', () => {
  const at = (iso, drones) => showQuote(drones, 'freie-hand', iso, today);
  assert.equal(dateHintKind(dateTerms(null, today)), null); // ohne Termin kein Dauersatz mehr
  assert.equal(dateHintKind(at('2027-03-10', 200)), null); // Frist nicht erfüllt
  assert.equal(dateHintKind(at('2027-07-12', 200)), 'applied');
  assert.equal(dateHintKind(at('2027-07-12', minDrones - 10)), 'upsell');
  assert.deepEqual(dateHint(at('2027-03-10', 200), 'de'), []);
  assert.deepEqual(dateHint(dateTerms(null, today), 'de'), []);
  const [applied] = dateHint(at('2027-07-12', 200), 'de');
  assert.equal(applied.accent, true);
  assert.equal(applied.text, `−${percent} % Frühbucher-Rabatt für diesen Termin`);
  const [upsell] = dateHint(at('2027-07-12', 140), 'de');
  assert.equal(upsell.accent, undefined);
  assert.equal(upsell.text, `Ab ${minDrones} Drohnen gilt für diesen Termin ${percent} % Frühbucher-Rabatt.`);
  // kein Saisonaufpreis mehr in der Zeile (steht im Kalender), nie ein Dauersatz
  assert.doesNotMatch(dateHint(at('2027-07-10', 200), 'de').map((part) => part.text).join(' '), /€|Hochsaison/);
});
