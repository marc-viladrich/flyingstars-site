// Anfrageformular nach dem Preismodell 2027 (12.12.2026): nur noch die Drohnenzahl (erstes Feld, Platzhalter 200) mit dem
// Ab-Preis daneben, dieselbe Rechnung wie Konfigurator und Preisseite. Art der Show gibt es nicht mehr; alte Formulare und
// Links mit art/paket kommen weiter an. node --experimental-strip-types --test src/scripts/contact-show.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHOW_PACKAGES, packageForDrones } from '../content/show-packages.ts';
import { SHOW_EXTRAS } from '../content/show-extras.mjs';
import { ORB_SHAPES, orbView } from './orb-shapes.js';
import { getPackageDetails } from '../content/package-details.ts';
import { createTranslator } from '../i18n/ui.mjs';
import { EXTRA_IDS, parseInquiry } from '../content/inquiry.mjs';
import { DRONES_MIN, DRONES_MAX, DRONES_START, fromPrice, discountsFor } from '../content/price-model.mjs';
import { startingPrice } from '../lib/price.mjs';
import { contactPost } from '../../functions/api/contact.ts';

const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Formular: Drohnenzahl als erstes Feld mit Platzhalter 200 und Ab-Preis daneben, keine Art der Show mehr', () => {
  const astro = source('../components/sections/ContactForm.astro');
  const step1 = astro.slice(astro.indexOf('<fieldset class="step" data-step>'), astro.indexOf('</fieldset>'));
  assert.ok(step1.indexOf('name="drohnen"') < step1.indexOf('name="anlass"'), 'Drohnenzahl vor dem Anlass');
  assert.match(step1, /placeholder=\{String\(DRONES_START\)\}/);
  assert.match(step1, /data-drones-price>\{startingPrice\(fromPrice\(DRONES_START\), locale\)\}/, 'Ab-Preis ohne JavaScript für den Platzhalter');
  assert.doesNotMatch(astro, /name="art"|show-art|art-points|show-more/);
  assert.equal(DRONES_START, 200);
  assert.equal(startingPrice(fromPrice(DRONES_START), 'de'), 'ab 13.400 €');
  // dieselbe Funktion wie Konfigurator und Teaser: keine eigene Preisrechnung im Formular
  const script = source('./contact.ts');
  assert.match(script, /fromPrice\(/);
  assert.doesNotMatch(script, /showBudget|artMin|commitDrones|\[name=art\]/);
});

test('Ab-Preis wächst mit der Drohnenzahl und bleibt in 100–1.000', () => {
  for (let n = DRONES_MIN; n < DRONES_MAX; n += 10) assert.ok(fromPrice(n + 10) > fromPrice(n), `${n}`);
  assert.equal(fromPrice(50), fromPrice(DRONES_MIN));
  assert.equal(fromPrice(5000), fromPrice(DRONES_MAX));
});

const env = { SMTP_HOST: 'smtp.example.test', SMTP_PORT: '465', SMTP_USER: 'u', SMTP_PASS: 'p', CONTACT_FROM: 'form@example.test', CONTACT_TO: 'inbox@example.test', SITE_NAME: 'FlyingStars' };
const fields = { name: 'Testperson', email: 'test@example.test', anlass: 'unternehmen', ort: 'Essen', 'datum-offen': 'ja' };
const post = async (values) => {
  const mails = [];
  const response = await contactPost(async (_config, _site, mail) => { mails.push(mail); })({ request: new Request('https://site.example.test/api/contact', { method: 'POST', body: new URLSearchParams({ ...fields, ...values }), headers: { accept: 'application/json' } }), env });
  return { response, mails };
};

test('Endpoint: jede Drohnenzahl 100–1.000 ohne Mindestzahl je Art; Teammail nennt Drohnenzahl und Ab-Preis', async () => {
  for (const [values, show] of [
    [{ drohnen: '100' }, '100 Drohnen · ab 6.700 €'],
    [{ drohnen: '' }, '200 Drohnen (Richtwert) · ab 13.400 €'],
    // alte Formulare (Seiten aus dem Cache): art und paket zählen nur ohne Drohnenzahl
    [{ art: 'story', drohnen: '100' }, '100 Drohnen · ab 6.700 €'],
    [{ art: 'story', drohnen: '' }, `300 Drohnen (Richtwert) · ab ${startingPrice(fromPrice(300), 'de').slice(3)}`],
    [{ paket: 'SPARK' }, '100 Drohnen (Richtwert) · ab 6.700 €'],
  ]) {
    const { response, mails } = await post(values);
    assert.equal(response.status, 200, JSON.stringify(values));
    assert.ok(mails[0].text.includes(show) || mails[0].html.includes(show), `${JSON.stringify(values)}: ${show}`);
  }
  assert.equal((await post({ drohnen: '99' })).response.status, 400);
  assert.equal((await post({ drohnen: '1001' })).response.status, 400);
});

test('Hinweise am Feld: unter 100 angehoben, über 1.000 gekappt, kurz und in allen Sprachen', () => {
  for (const locale of ['de', 'en', 'nl']) {
    const t = createTranslator(locale);
    assert.match(t('contactform.dronesMin', { n: 100 }), /100/, locale);
    assert.match(t('contactform.dronesMax', { n: 1000 }), /1000/, locale);
    assert.ok(t('contactform.dronesQuestion').endsWith('?'), locale);
  }
  assert.equal(createTranslator('de')('contactform.dronesQuestion'), 'Wie viele Drohnen möchtet ihr?');
});

test('Rabatt-Hinweis zum Datum: jeder Rabatt hat einen Namen, der Satz nennt die Summe (höchstens 15 %)', () => {
  const today = new Date(2026, 11, 12);
  const keys = { early: 'contactform.discountEarly', winter: 'contactform.discountWinter', weekday: 'contactform.discountWeekday' };
  // Mittwoch, 13. Januar 2027: Winter (10 %); Donnerstag, 16. September 2027: Frühbucher + Mo–Do (15 %)
  assert.deepEqual(discountsFor('2027-01-13', today).discounts.map((d) => d.id), ['winter']);
  const both = discountsFor('2027-09-16', today);
  assert.deepEqual(both.discounts.map((d) => d.id), ['early', 'weekday']);
  assert.equal(both.total, 15);
  for (const locale of ['de', 'en', 'nl']) {
    const t = createTranslator(locale);
    const line = t('contactform.dateDiscount', { percent: '15 %', list: both.discounts.map((d) => t(keys[d.id])).join(', ') });
    assert.match(line, /15 %/, locale);
    for (const key of Object.values(keys)) assert.ok(t(key), `${locale} ${key}`);
  }
});

// Marc, 03.12.2026 abends: eine Bezeichnung überall (Formular, Konfigurator, Preisseite, Mails): „Foto- & Videomaterial“
test('Extra film heißt überall „Foto- & Videomaterial“', () => {
  const want = { de: 'Foto- & Videomaterial', en: 'Photo & video footage', nl: 'Foto- en videomateriaal' };
  for (const [locale, label] of Object.entries(want)) {
    const t = createTranslator(locale);
    for (const key of ['packageDetails.rawFootage', 'preise.up.film', 'preise.x.film.title']) assert.equal(t(key), label, `${locale} ${key}`);
  }
});

test('Himmel über dem Formular: die Drohnenzahl zeigt die Figur ihres Bereichs (Ring, Kugel, ab 300 die Show-Folge)', () => {
  assert.deepEqual([100, 150, 200, 250, 300, 1000].map(packageForDrones), ['SPARK', 'SPARK', 'HORIZON', 'HORIZON', 'ODYSSEY', 'ODYSSEY']);
  for (const name of ['SPARK', 'HORIZON', 'ODYSSEY']) {
    const { orb, base } = SHOW_PACKAGES[name];
    const pts = ORB_SHAPES[orb](base);
    assert.equal(pts.length, base, `${name}: ${orb}`);
    assert.ok(pts.every((p) => p.length === 3 && p.every(Number.isFinite) && Math.hypot(...p) <= 1), `${name}: Punkte im Einheitsraum`);
  }
  const swarm = source('./himmel/schwarm.ts');
  assert.match(swarm, /el\.name === 'drohnen'/);
  assert.doesNotMatch(swarm, /input\[name="art"\]/);
  // Ring schwenkt, Kugel und Torus drehen sich stetig
  assert.notEqual(orbView('torus', 1).yaw, orbView('torus', 2).yaw);
  assert.ok(Math.abs(orbView('ring', 100).yaw) <= 0.7);
});

// Runde 8 (Marc, 03.12.2026), Option B: Schweiz und International sind zwei Extras
test('Schweiz (+1.900 €) und International (außerhalb Europas, nach Anfrage) getrennt: Formular, Konfigurator, Paketdetails', () => {
  assert.ok(EXTRA_IDS.includes('schweiz') && EXTRA_IDS.includes('international'));
  for (const locale of ['de', 'en', 'nl']) {
    const t = createTranslator(locale), x = getPackageDetails(locale).EXTRAS;
    assert.deepEqual(x.map((e) => e.id), EXTRA_IDS, locale); // jedes Extra hat seine Pill im Formular
    assert.equal(x.find((e) => e.id === 'schweiz').short, t('packageDetails.switzerland'), locale);
    assert.equal(t('preise.up.schweiz'), t('packageDetails.switzerland'), locale);
    assert.equal(t('preise.x.schweiz.title'), t('packageDetails.switzerland'), locale); // Raster der Preisseite
    assert.equal(t('preise.up.international'), t('packageDetails.international'), locale);
    assert.doesNotMatch(t('preise.up.schweiz'), /Internation/i, locale);
    assert.equal(x.find((e) => e.id === 'international').price, t('packageDetails.priceOnRequest'), locale);
  }
  assert.equal(createTranslator('de')('preise.up.international'), 'Außerhalb Europas');
  assert.equal(SHOW_EXTRAS.schweiz.price.amount, 1900);
});

test('Übergabe Konfigurator → Formular: Drohnenzahl und Extras kommen an; alte Links mit schweiz wählen die Schweiz', () => {
  assert.deepEqual(parseInquiry('extras=schweiz,international,quatsch').extras, ['schweiz', 'international']);
  assert.deepEqual(parseInquiry('extras=schweiz').extras, ['schweiz']);
  assert.equal(parseInquiry('drohnen=430&anlass=unternehmen').drohnen, 430);
  assert.equal(parseInquiry('paket=HORIZON').drohnen, 200);
});
