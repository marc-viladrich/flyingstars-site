// Anfrageformular nach dem Preismodell 2027 (12.12.2026): nur noch die Drohnenzahl (letztes Feld der Show, Platzhalter 200) mit dem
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
import { EXTRA_IDS, EXTRA_AMOUNTS, INDOOR_FROM, INQUIRY_LIMITS, LARGE_LEAD_DRONES, VARIABLE_EXTRAS, inquiryEstimate, parseInquiry } from '../content/inquiry.mjs';
import { PRICE_MODEL } from '../content/price-model.mjs';
import { teamMail, isLargeLead } from '../server/contact-mails.mjs';
import { DRONES_MIN, DRONES_MAX, DRONES_START, fromPrice, discountsFor } from '../content/price-model.mjs';
import { startingPrice } from '../lib/price.mjs';
import { contactPost } from '../../functions/api/contact.ts';

const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

// Marc, 12.12.2026: Anlass, Ort, Datum, dann die Drohnenzahl als letztes Feld der Show, direkt darunter die Extras. Kein
// Budgetfeld (die Drohnenzahl sagt es schon), keine Obergrenze.
test('Formular: Anlass, Ort/Datum, Drohnenzahl, Extras, Logo; Ab-Preis neben der Zahl, kein Budget, keine Art der Show', () => {
  const astro = source('../components/sections/ContactForm.astro');
  const step1 = astro.slice(astro.indexOf('<fieldset class="step" data-step>'), astro.indexOf('</fieldset>'));
  const order = ['name="anlass"', 'name="ort"', 'name="datum"', 'name="drohnen"', 'data-show-extras', 'data-logo-inquiry', 'data-next'].map((m) => step1.indexOf(m));
  assert.ok(order.every((i) => i >= 0), JSON.stringify(order));
  assert.deepEqual(order, [...order].sort((a, b) => a - b), 'Reihenfolge im ersten Schritt');
  assert.doesNotMatch(astro, /name="budget"|f-budget/, 'kein Budgetfeld');
  const drones = step1.slice(step1.indexOf('<input id="f-drohnen"'), step1.indexOf('/>', step1.indexOf('<input id="f-drohnen"')));
  assert.match(drones, /min=\{DRONES_MIN\}/);
  assert.doesNotMatch(drones, /\bmax=/, 'keine Obergrenze am Feld');
  assert.match(step1, /placeholder=\{String\(DRONES_START\)\}/);
  assert.match(step1, /data-drones-price>\{startingPrice\(fromPrice\(DRONES_START\), locale\)\}/, 'Ab-Preis ohne JavaScript für den Platzhalter');
  assert.doesNotMatch(astro, /name="art"|show-art|art-points|show-more/);
  assert.equal(DRONES_START, 200);
  assert.equal(startingPrice(fromPrice(DRONES_START), 'de'), 'ab 13.400 €');
  // dieselbe Funktion wie Konfigurator und Teaser: keine eigene Preisrechnung im Formular
  const script = source('./contact.ts');
  assert.match(script, /inquiryEstimate\(/);
  assert.doesNotMatch(script, /showBudget|artMin|commitDrones|\[name=art\]|\[name=budget\]|budgetInput/);
  // Zahl tippen, Pfeiltasten und Konfigurator: nie auf DRONES_MAX kappen
  assert.doesNotMatch(script, /Math\.min\(DRONES_MAX/);
  assert.match(script, /counter\(priceEl/, 'Ab-Preis zählt wie im Logo-Konfigurator');
  assert.match(script, /flyingstars:drones-change/, 'Konfigurator auf derselben Seite synchronisiert die Zahl');
  assert.match(script, /contactform\.dronesLargeShow/);
});

test('Ab-Preis wächst mit der Drohnenzahl, ab 100, ohne Obergrenze (Großanfragen rechnen linear weiter)', () => {
  for (let n = DRONES_MIN; n < 3000; n += 10) assert.ok(fromPrice(n + 10) > fromPrice(n), `${n}`);
  assert.equal(fromPrice(50), fromPrice(DRONES_MIN));
  assert.equal(DRONES_MAX, 1500);
  assert.ok(fromPrice(2500) > fromPrice(DRONES_MAX));
  assert.equal(fromPrice(2500), Math.floor((PRICE_MODEL.base.price + (2500 - PRICE_MODEL.base.drones) * PRICE_MODEL.perDrone) * 0.85 / 50) * 50);
});

test('Ab-Preis im Formular: Extras mit festem Betrag zählen dazu (Beträge nur aus show-extras.json/price-model.json), Indoor als Untergrenze', () => {
  assert.deepEqual(EXTRA_AMOUNTS, { film: SHOW_EXTRAS.film.price.amount, schweiz: SHOW_EXTRAS.schweiz.price.amount, feedback: PRICE_MODEL.extras.feedback, behoerden: PRICE_MODEL.extras.grundstueck.price, kontrollzone: PRICE_MODEL.extras.luftfahrt.price });
  assert.deepEqual(inquiryEstimate(200), { amount: fromPrice(200), priced: [], variable: [] });
  assert.deepEqual(inquiryEstimate(200, ['film', 'express', 'international']), { amount: fromPrice(200) + SHOW_EXTRAS.film.price.amount, priced: ['film'], variable: ['express', 'international'] });
  assert.equal(inquiryEstimate(300, ['schweiz', 'feedback', 'behoerden', 'kontrollzone']).amount, fromPrice(300) + 1900 + PRICE_MODEL.extras.feedback + PRICE_MODEL.extras.grundstueck.price + PRICE_MODEL.extras.luftfahrt.price);
  assert.deepEqual(inquiryEstimate(100, ['indoor']), { amount: INDOOR_FROM, priced: ['indoor'], variable: [] });
  assert.equal(inquiryEstimate(2500, ['indoor']).amount, fromPrice(2500));
});

test('Extras nach Aufwand (Marc, 12.12.2026): kein „inkl. …“, sondern „*“ am Preis, Fußnote und Hinweis über dem Chip', () => {
  // Express und Außerhalb Europas haben keinen festen Betrag; alle anderen gehen in den Ab-Preis ein
  assert.deepEqual(VARIABLE_EXTRAS, ['express', 'international']);
  for (const id of EXTRA_IDS) assert.equal(VARIABLE_EXTRAS.includes(id), !Object.hasOwn(EXTRA_AMOUNTS, id) && id !== 'indoor', id);
  const astro = source('../components/sections/ContactForm.astro'), script = source('./contact.ts');
  assert.doesNotMatch(astro + script, /extrasNote|data-drones-extras/, 'keine Liste der Extras mit festem Betrag unter dem Preis');
  assert.match(astro, /data-drones-star aria-hidden="true">\*</);
  assert.match(astro, /data-drones-foot hidden/);
  assert.match(astro, /data-extra-tip role="tooltip" hidden/);
  assert.match(script, /contactform\.variableExtras/);
  for (const locale of ['de', 'en', 'nl']) {
    const t = createTranslator(locale);
    assert.match(t('contactform.variableExtras', { extras: 'Express & X' }), /^\* .*Express & X/, locale);
    for (const id of VARIABLE_EXTRAS) assert.ok(t(`contactform.extraTip.${id}`).length > 10, `${locale} ${id}`);
  }
  assert.equal(createTranslator('de')('contactform.variableExtras', { extras: 'Express' }), '* zzgl. Express (nach Aufwand)');
});

test('Großanfrage ab 700 Drohnen: die Zahl bleibt, die Team-Mail kennzeichnet sie in Betreff, Kopf und Kasten', () => {
  assert.ok(INQUIRY_LIMITS.dronesMax >= 99999, 'nur Schutz gegen Unsinn, keine fachliche Grenze');
  // Marc, 12.12.2026: „lass mal ab 700 Drohnen machen. FlyingStars hatte noch nie ne Show größer als 700“
  assert.equal(LARGE_LEAD_DRONES, 700);
  assert.deepEqual([690, 699, 700, '700', 1500, 1501, 2500, '2500', '', undefined].map(isLargeLead), [false, false, true, true, true, true, true, true, false, false]);
  assert.equal(parseInquiry('drohnen=2500').drohnen, 2500);
  const base = { name: 'Anna', email: 'a@example.test', occasion: 'Unternehmen', drones: '2500', from: '167.850 €', locale: 'de', receivedAt: new Date('2026-12-12T10:00:00Z') };
  const large = teamMail(base);
  assert.match(large.subject, /^\[Großanfrage\] Neue Anfrage/);
  assert.match(large.text, /^\[Großanfrage\] /);
  assert.match(large.text, /Show: 2500 Drohnen · ab 167\.850 €/, 'Zahl sauber im Feld');
  assert.match(large.html, /Großanfrage/);
  assert.match(teamMail({ ...base, source: { answer: 'LinkedIn' } }).subject, /^Re: \[Großanfrage\] Neue Anfrage/);
  const normal = teamMail({ ...base, drones: '690' });
  assert.doesNotMatch(normal.subject + normal.text + normal.html, /Großanfrage/);
  const seven = teamMail({ ...base, drones: '700', from: '42.000 €' });
  assert.match(seven.subject, /^\[Großanfrage\] /);
  assert.match(seven.html, /700 Drohnen<\/span><\/td><\/tr><\/table>/, 'Kasten mit der Zahl');
  // ein Richtwert (leeres Feld) ist nie eine Großanfrage
  assert.doesNotMatch(teamMail({ ...base, drones: '700', dronesSuggested: true }).subject, /Großanfrage/);
  for (const locale of ['de', 'en', 'nl']) {
    const t = createTranslator(locale);
    assert.match(t('contactform.dronesLargeShow', { n: '2.500' }), /2\.500/, locale);
    assert.match(t('contactform.dronesRange', { min: '100' }), /100/, locale);
    assert.ok(t('contactMail.largeLeadBadge'), locale);
  }
});

const env = { SMTP_HOST: 'smtp.example.test', SMTP_PORT: '465', SMTP_USER: 'u', SMTP_PASS: 'p', CONTACT_FROM: 'form@example.test', CONTACT_TO: 'inbox@example.test', SITE_NAME: 'FlyingStars' };
const fields = { name: 'Testperson', email: 'test@example.test', anlass: 'unternehmen', ort: 'Essen', 'datum-offen': 'ja' };
const post = async (values) => {
  const mails = [];
  const response = await contactPost(async (_config, _site, mail) => { mails.push(mail); })({ request: new Request('https://site.example.test/api/contact', { method: 'POST', body: new URLSearchParams({ ...fields, ...values }), headers: { accept: 'application/json' } }), env });
  return { response, mails };
};

test('Endpoint: jede Drohnenzahl ab 100 ohne Obergrenze und ohne Mindestzahl je Art; Teammail nennt Drohnenzahl und Ab-Preis', async () => {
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
  // Großanfrage: angenommen, Ab-Preis linear, Team-Mail gekennzeichnet, Bestätigung ohne Kennzeichen
  const big = await post({ drohnen: '2500' });
  assert.equal(big.response.status, 200);
  assert.match(big.mails[0].subject, /^\[Großanfrage\] /);
  assert.ok(big.mails[0].text.includes(`2500 Drohnen · ab ${startingPrice(fromPrice(2500), 'de').slice(3)}`));
  assert.doesNotMatch(big.mails[1].subject + big.mails[1].text + big.mails[1].html, /Großanfrage/);
  const seven = await post({ drohnen: '700' }), below = await post({ drohnen: '690' });
  assert.match(seven.mails[0].subject, /^\[Großanfrage\] /);
  assert.doesNotMatch(seven.mails[1].subject + seven.mails[1].text + seven.mails[1].html, /Großanfrage/, 'Bestätigung ohne internes Kennzeichen');
  assert.doesNotMatch(below.mails[0].subject + below.mails[0].text, /Großanfrage/);
  assert.equal((await post({ drohnen: String(INQUIRY_LIMITS.dronesMax + 1) })).response.status, 400);
  // ein altes Formular aus dem Cache schickt noch ein Budget: kein 400
  assert.equal((await post({ drohnen: '300', budget: 'ca. 25.000 €' })).response.status, 200);
});

test('Hinweise am Feld: unter 100 angehoben, kurz und in allen Sprachen', () => {
  for (const locale of ['de', 'en', 'nl']) {
    const t = createTranslator(locale);
    assert.match(t('contactform.dronesMin', { n: 100 }), /100/, locale);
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
