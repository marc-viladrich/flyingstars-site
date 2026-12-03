// node --test src/scripts/unsure-count.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unsureCounter, UNSURE_AFTER } from './unsure-count.mjs';
import { createTranslator } from '../i18n/ui.mjs';

const clock = () => { let t = 0; const now = () => t; now.add = (ms) => { t += ms; }; return now; };

test('Schwelle im vorgegebenen Rahmen (10–15 echte Änderungen)', () => {
  assert.ok(UNSURE_AFTER >= 10 && UNSURE_AFTER <= 15);
});

test('Nur echte Änderungen zählen: gleicher Wert nicht, Vorbelegung nicht', () => {
  const now = clock(), c = unsureCounter({ after: 3, now });
  c.seed('art', 'story'); c.seed('drohnen', '300');
  assert.equal(c.note('art', 'story'), false); // Vorbelegung bestätigt, keine Änderung
  assert.equal(c.count, 0);
  now.add(5000); c.note('art', '3d');
  now.add(5000); c.note('art', '3d'); // change nach input: derselbe Wert
  assert.equal(c.count, 1);
  now.add(5000); c.note('drohnen', '250');
  now.add(5000); assert.equal(c.note('extras', 'film'), true);
  assert.equal(c.count, 3);
});

test('Gehaltene Pfeiltaste und Tippen zählen als eine Änderung, getrennte Versuche einzeln', () => {
  const now = clock(), c = unsureCounter({ now });
  for (const n of [250, 300, 350, 400, 450]) { now.add(80); c.note('drohnen', String(n)); }
  assert.equal(c.count, 1);
  now.add(3000); c.note('drohnen', '400');
  assert.equal(c.count, 2);
  // Wechsel des Felds zählt sofort
  now.add(100); c.note('budget', '40000');
  assert.equal(c.count, 3);
});

test('Schnelles Durchklicken der Art-Pills und Extras zählt je Klick', () => {
  const now = clock(), c = unsureCounter({ now });
  for (const art of ['2d', '3d', 'story', '2d', '3d']) { now.add(150); c.note('art', art); }
  for (const x of ['film', 'film,schweiz', 'schweiz']) { now.add(150); c.note('extras', x); }
  assert.equal(c.count, 8);
});

test('Hinweis: kurz, Ihr-Form, in allen Sprachen', () => {
  const de = createTranslator('de');
  assert.equal(de('contactform.unsureTitle'), 'Noch unsicher?');
  assert.match(de('contactform.unsureText'), /Konfigurator.*eure Show.*Himmel/);
  assert.doesNotMatch(de('contactform.unsureText'), /\b(du|dein|Sie|Ihre)\b/);
  for (const locale of ['de', 'en', 'nl']) {
    const t = createTranslator(locale);
    for (const key of ['unsureTitle', 'unsureText', 'unsureLink', 'unsureClose']) assert.ok(t(`contactform.${key}`) && !t(`contactform.${key}`).startsWith('contactform.'), `${locale} ${key}`);
  }
});
