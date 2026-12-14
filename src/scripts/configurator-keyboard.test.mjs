import test from 'node:test';
import assert from 'node:assert/strict';
import { stageStep, keyboardOpen, KEYBOARD_MIN } from './configurator-keyboard.mjs';

const idle = { away: false, keyboardSeen: false, revealed: false };
const ev = (type, extra = {}) => ({ type, stacked: true, coarse: true, text: true, open: false, ...extra });

test('Tastatur gilt erst ab deutlichem Höhenverlust als offen', () => {
  assert.equal(keyboardOpen(844, 844), false);
  assert.equal(keyboardOpen(844 - KEYBOARD_MIN + 1, 844), false);
  assert.equal(keyboardOpen(400, 844), true);
});

test('Touch: Fokus im Textfeld schiebt die Bühne sofort weg, Blur holt sie zurück', () => {
  const s = stageStep(idle, ev('focus'));
  assert.equal(s.away, true);
  assert.equal(stageStep(stageStep(s, ev('resize', { open: true })), ev('blur', { text: false })).away, false);
});

test('Maus/Desktop: erst die schrumpfende Sichthöhe schiebt die Bühne weg', () => {
  const s = stageStep(idle, ev('focus', { coarse: false }));
  assert.equal(s.away, false);
  assert.equal(stageStep(s, ev('resize', { coarse: false, open: true })).away, true);
});

test('Tastatur schließt ohne Blur: Bühne kommt zurück', () => {
  let s = stageStep(idle, ev('focus'));
  s = stageStep(s, ev('resize', { open: true }));
  s = stageStep(s, ev('resize', { open: false }));
  assert.equal(s.away, false);
});

test('Hochwischen holt die Bühne zurück, weitere Tastatur-Resizes schieben sie nicht wieder weg', () => {
  let s = stageStep(idle, ev('focus'));
  s = stageStep(s, ev('resize', { open: true }));
  s = stageStep(s, ev('scroll-up'));
  assert.equal(s.away, false);
  s = stageStep(s, ev('resize', { open: true }));
  assert.equal(s.away, false);
  // neuer Fokus beginnt von vorn
  assert.equal(stageStep(s, ev('focus')).away, true);
});

test('Querformat/Desktop (Bühne nicht gestapelt): nie wegschieben', () => {
  assert.equal(stageStep(idle, ev('focus', { stacked: false })).away, false);
  assert.equal(stageStep({ ...idle, away: true }, ev('resize', { stacked: false, open: true })).away, false);
});

test('Regler, Pills und andere Felder ohne Tastatur lassen die Bühne stehen', () => {
  assert.equal(stageStep(idle, ev('focus', { text: false })).away, false);
});
