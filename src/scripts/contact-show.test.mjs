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
import { EXTRA_IDS, EXTRA_AMOUNTS, FEEDBACK_MAX, INDOOR_FROM, INQUIRY_LIMITS, LARGE_LEAD_DRONES, VARIABLE_EXTRAS, inquiryEstimate, inquiryHref, parseInquiry } from '../content/inquiry.mjs';
import { computeDateDiscounts, discountPercent, normalizeShowState, patchFromParams, suggestedEarlyDate, emptyShowState } from './show-state.mjs';
import { confirmationMail } from '../server/contact-mails.mjs';
import { PRICE_MODEL } from '../content/price-model.mjs';
import { teamMail, isLargeLead } from '../server/contact-mails.mjs';
import { DRONES_MIN, DRONES_MAX, DRONES_START, MAX_DISCOUNT, fromPrice, listPrice, discountedPrice, discountsFor, tierSurcharge } from '../content/price-model.mjs';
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
  assert.match(script, /flyingstars:state-change/, 'Preistabelle und Konfigurator auf derselben Seite synchronisieren über den gemeinsamen Zustand');
  assert.match(script, /from '\.\/show-state\.mjs'/);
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
  const plain = { discount: 0, tier: 'freie-hand', feedback: 0 };
  assert.deepEqual(inquiryEstimate(200), { ...plain, amount: fromPrice(200), list: listPrice(200), priced: [], variable: [] });
  assert.deepEqual(inquiryEstimate(200, ['film', 'express', 'international']), { ...plain, amount: fromPrice(200) + SHOW_EXTRAS.film.price.amount, list: listPrice(200) + SHOW_EXTRAS.film.price.amount, priced: ['film'], variable: ['express', 'international'] });
  assert.equal(inquiryEstimate(300, ['schweiz', 'feedback', 'behoerden', 'kontrollzone']).amount, fromPrice(300) + 1900 + PRICE_MODEL.extras.feedback + PRICE_MODEL.extras.grundstueck.price + PRICE_MODEL.extras.luftfahrt.price);
  assert.deepEqual(inquiryEstimate(100, ['indoor']), { ...plain, amount: INDOOR_FROM, list: INDOOR_FROM, priced: ['indoor'], variable: [] });
  assert.equal(inquiryEstimate(2500, ['indoor']).amount, fromPrice(2500));
});

test('Extras nach Aufwand (Marc, 12.12.2026 / Runde 3): „*“ am Preis, in der Hinweiszeile genannt, keine Fußnote, Hinweis über dem Chip', () => {
  // Express und Außerhalb Europas haben keinen festen Betrag; alle anderen gehen in den Ab-Preis ein
  assert.deepEqual(VARIABLE_EXTRAS, ['express', 'international']);
  for (const id of EXTRA_IDS) assert.equal(VARIABLE_EXTRAS.includes(id), !Object.hasOwn(EXTRA_AMOUNTS, id) && id !== 'indoor', id);
  const astro = source('../components/sections/ContactForm.astro'), script = source('./contact.ts');
  assert.doesNotMatch(astro + script, /extrasNote|data-drones-extras/, 'keine Liste der Extras mit festem Betrag unter dem Preis');
  assert.match(astro, /data-drones-star aria-hidden="true">\*</);
  // Runde 3 (Marc, 13.12.2026): die Fußnote unter dem Preis schob ihn aus der Mitte; die Extras nach Aufwand stehen jetzt
  // in der Hinweiszeile unter dem Feld
  assert.doesNotMatch(astro + script, /data-drones-foot|drones-foot|contactform\.variableExtras/);
  assert.match(astro, /id="f-drohnen-hint" data-price-note>\{t\('showconfigurator\.priceNote'\)\}/);
  assert.match(astro, /data-extra-tip role="tooltip" hidden/);
  assert.match(script, /contactform\.priceNoteOne/);
  assert.match(script, /contactform\.priceNoteTwo/);
  const de = createTranslator('de'), note = de('showconfigurator.priceNote');
  assert.equal(note, 'abhängig von Vorlauf und Datum der Show · netto zzgl. Anfahrt');
  assert.equal(de('contactform.priceNoteOne', { note, a: de('contactform.noteExtra.express') }) + '*', 'abhängig von Vorlauf und Datum der Show · netto zzgl. Anfahrt & Express*');
  assert.equal(de('contactform.priceNoteOne', { note, a: de('contactform.noteExtra.international') }) + '*', 'abhängig von Vorlauf und Datum der Show · netto zzgl. Anfahrt & Ausland*');
  assert.equal(de('contactform.priceNoteTwo', { note, a: de('contactform.noteExtra.express'), b: de('contactform.noteExtra.international') }) + '*', 'abhängig von Vorlauf und Datum der Show · netto zzgl. Anfahrt, Express & Ausland*');
  for (const locale of ['de', 'en', 'nl']) {
    const t = createTranslator(locale);
    for (const id of VARIABLE_EXTRAS) assert.ok(t(`contactform.extraTip.${id}`).length > 10, `${locale} ${id}`);
    for (const id of VARIABLE_EXTRAS) assert.ok(t(`contactform.noteExtra.${id}`), `${locale} ${id}`);
  }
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

// ---------- Runde 3 (13.12.2026): gemeinsamer Zustand, Design-Mitsprache, Rabatte und Feedbackschleifen im Formular ----------
test('Formularpreis = Preistabelle: Stufe mit Aufpreis, Rabatt wie discountedPrice, Listenpreis für den Strich', () => {
  for (const tier of ['freie-hand', 'gemeinsam', 'detail']) {
    for (const n of [100, 200, 455, 1000, 2500]) {
      assert.equal(inquiryEstimate(n, [], { tier }).amount, fromPrice(n, tier), `${tier} ${n} ohne Rabatt = Ab-Preis`);
      for (const pct of [5, 10, 15]) {
        const est = inquiryEstimate(n, [], { tier, discount: pct });
        assert.equal(est.amount, discountedPrice(n, tier, pct), `${tier} ${n} −${pct}`);
        assert.equal(est.list, listPrice(n, tier));
        assert.equal(est.discount, pct);
      }
    }
  }
  assert.equal(tierSurcharge('gemeinsam'), 2900);
  assert.equal(tierSurcharge('detail'), 9900);
  assert.equal(inquiryEstimate(200, [], { discount: 40 }).discount, MAX_DISCOUNT, 'höchstens Maximalrabatt');
  assert.equal(inquiryEstimate(200, [], { tier: 'unbekannt' }).tier, 'freie-hand');
  // Extras mit festem Betrag werden nicht rabattiert, aber im Listenpreis mitgezählt
  const film = SHOW_EXTRAS.film.price.amount;
  assert.equal(inquiryEstimate(300, ['film'], { tier: 'gemeinsam', discount: 10 }).amount, discountedPrice(300, 'gemeinsam', 10) + film);
  assert.equal(inquiryEstimate(300, ['film'], { tier: 'gemeinsam', discount: 10 }).list, listPrice(300, 'gemeinsam') + film);
});

test('Feedbackschleifen 0…4: je PRICE_MODEL.extras.feedback, ohne Anzahl zählt das Extra als eine', () => {
  assert.equal(FEEDBACK_MAX, 4);
  const each = PRICE_MODEL.extras.feedback;
  assert.equal(each, 450);
  for (let n = 0; n <= FEEDBACK_MAX; n++) {
    const est = inquiryEstimate(200, n ? ['feedback'] : [], { feedbackCount: n });
    assert.equal(est.amount, fromPrice(200) + n * each, `${n}×`);
    assert.equal(est.feedback, n);
    assert.equal(est.priced.includes('feedback'), n > 0);
  }
  assert.equal(inquiryEstimate(200, ['feedback']).amount, fromPrice(200) + each, 'alte Links: extras=feedback = eine Schleife');
  assert.equal(inquiryEstimate(200, [], { feedbackCount: 9 }).feedback, 0, 'ungültige Anzahl zählt nicht');
});

test('show-state: Datumsrabatte wie discountsFor, Vorschlag für Frühbucher, Bereinigung und Adresse', () => {
  const now = new Date(2026, 11, 13); // Sonntag, 13.12.2026
  assert.deepEqual(computeDateDiscounts('2027-06-12', now), { early: false, winter: false, weekday: false }, 'Samstag, unter 6 Monaten');
  assert.deepEqual(computeDateDiscounts('2027-06-13', now), { early: true, winter: false, weekday: false }, 'genau 6 Monate (Sonntag)');
  assert.deepEqual(computeDateDiscounts('2027-06-15', now), { early: true, winter: false, weekday: true }, 'Dienstag im Juni');
  assert.deepEqual(computeDateDiscounts('2027-01-20', now), { early: false, winter: true, weekday: false }, 'Mittwoch im Januar = Winter');
  assert.deepEqual(computeDateDiscounts('2027-12-31', now), { early: true, winter: false, weekday: false }, 'Silvester ohne Winter');
  assert.deepEqual(computeDateDiscounts('2027-12-30', now), { early: true, winter: true, weekday: false });
  assert.deepEqual(computeDateDiscounts('', now), { early: false, winter: false, weekday: false });
  assert.deepEqual(computeDateDiscounts('2027-02-30', now), { early: false, winter: false, weekday: false }, 'ungültig');
  for (const iso of ['2027-03-01', '2027-07-08', '2027-11-11']) {
    const { discounts } = discountsFor(iso, now), got = computeDateDiscounts(iso, now);
    for (const id of ['early', 'winter', 'weekday']) assert.equal(got[id], discounts.some((d) => d.id === id), `${iso} ${id}`);
  }
  // Vorschlag: mindestens 6 Monate + 1 Woche, passend zur Jahreszeit, nie Silvester
  for (const day of [new Date(2026, 11, 13), new Date(2027, 4, 2), new Date(2027, 5, 24), new Date(2027, 0, 31)]) {
    for (const season of [{}, { winter: true }, { weekday: true }]) {
      const iso = suggestedEarlyDate(day, season), got = computeDateDiscounts(iso, day);
      assert.ok(got.early, `${iso} ist Frühbucher`);
      assert.notEqual(iso.slice(5), '12-31');
      if (season.winter) assert.ok(got.winter, `${iso} im Winter`);
      if (season.weekday) assert.ok(got.weekday, `${iso} Mo–Do April–Oktober`);
      if (!season.winter && !season.weekday) assert.equal(new Date(`${iso}T12:00:00`).getDay(), 6, `${iso} ist ein Samstag`);
      const min = new Date(day.getFullYear(), day.getMonth() + 6, day.getDate() + 7);
      assert.ok(new Date(`${iso}T12:00:00`) >= min, `${iso} ≥ 6 Monate + 1 Woche`);
    }
  }
  // Rabatt in Prozent wie die Preistabelle: Jahreszeit + Frühbucher, höchstens 15
  assert.equal(discountPercent({ early: false, winter: false, weekday: false }), 0);
  assert.equal(discountPercent({ early: true, winter: false, weekday: false }), 10);
  assert.equal(discountPercent({ early: false, winter: false, weekday: true }), 5);
  assert.equal(discountPercent({ early: true, winter: false, weekday: true }), 15);
  assert.equal(discountPercent({ early: true, winter: true, weekday: false }), 15);
  // Bereinigung: Winter schlägt Mo–Do, Drohnen ohne Obergrenze, unbekannte Werte fallen weg
  assert.deepEqual(normalizeShowState({ drones: '2500.4', tier: 'detail', early: true, winter: true, weekday: true, date: '2027-02-30', dateAuto: true, extras: ['film', 'feedback', 'x', 'film'], feedbackCount: 9 }),
    { ...emptyShowState(), drones: 2500, tier: 'detail', early: true, winter: true, date: null, extras: ['film'], feedbackCount: 4 });
  assert.equal(normalizeShowState({ drones: 20 }).drones, 100);
  assert.equal(normalizeShowState({ drones: null }).drones, null);
  // Adresse: ?drohnen=, ?stufe=, ?extras= (feedback = mindestens eine Schleife)
  assert.deepEqual(patchFromParams('drohnen=450&stufe=gemeinsam&extras=film,feedback,unbekannt'), { drones: 450, tier: 'gemeinsam', extras: ['film'], feedbackCount: 1 });
  assert.deepEqual(patchFromParams('extras=feedback', { ...emptyShowState(), feedbackCount: 3 }), { extras: [], feedbackCount: 3 });
  assert.deepEqual(patchFromParams('drohnen=50&stufe=gold'), {});
  // derselbe Codec trägt die Stufe in Anfrage-Links
  assert.equal(inquiryHref({ stufe: 'detail', drohnen: 300 }, 'de', '/drohnenshow-preise/#anfrage'), '/drohnenshow-preise/?stufe=detail&drohnen=300#anfrage');
  assert.equal(parseInquiry('stufe=gemeinsam').stufe, 'gemeinsam');
  assert.equal('stufe' in parseInquiry('stufe=gold'), false);
});

test('Mails: Design-Mitsprache und „3× Zusätzliche Feedbackschleife“, Ab-Preis mit Aufpreis', async () => {
  const sent = [];
  const post = contactPost(async (_smtp, _site, mail) => { sent.push(mail); });
  const env = { SMTP_HOST: 'smtp.example.test', SMTP_PORT: '465', SMTP_USER: 'u', SMTP_PASS: 'p', CONTACT_TO: 'to@example.test', CONTACT_FROM: 'from@example.test' };
  const body = new URLSearchParams({ name: 'Anna Beispiel', email: 'anna@example.test', anlass: 'unternehmen', ort: 'Köln', drohnen: '300', stufe: 'gemeinsam', feedbackschleifen: '3', extras: 'film,feedback', locale: 'de' });
  const response = await post({ request: new Request('https://example.test/api/contact', { method: 'POST', headers: { accept: 'application/json' }, body }), env });
  assert.equal(response.status, 200);
  const [team, confirm] = sent;
  assert.match(team.text, /Design-Mitsprache: Gemeinsam \(\+2\.900 €\)/);
  assert.match(team.text, /Extras: Foto- & Videomaterial, 3× Zusätzliche Feedbackschleife/);
  assert.match(team.text, new RegExp(`Show: 300 Drohnen · ab ${fromPrice(300, 'gemeinsam').toLocaleString('de-DE')} €`));
  assert.match(confirm.text, /Design-Mitsprache: Gemeinsam \(\+2\.900 €\)/);
  assert.match(confirm.text, /3× Zusätzliche Feedbackschleife/);
  // ungültige Werte: 400
  for (const change of [{ stufe: 'gold' }, { feedbackschleifen: '5' }, { feedbackschleifen: 'x' }]) {
    const bad = new URLSearchParams(body); for (const [k, v] of Object.entries(change)) bad.set(k, v);
    const res = await post({ request: new Request('https://example.test/api/contact', { method: 'POST', headers: { accept: 'application/json' }, body: bad }), env });
    assert.equal(res.status, 400, JSON.stringify(change));
  }
  // ohne Anzahl (Formular ohne JavaScript) eine Schleife; ohne Stufe (alte Formulare) keine Zeile
  sent.length = 0;
  const old = new URLSearchParams({ name: 'Anna', email: 'anna@example.test', anlass: 'unternehmen', extras: 'feedback', locale: 'en' });
  await post({ request: new Request('https://example.test/api/contact', { method: 'POST', headers: { accept: 'application/json' }, body: old }), env });
  assert.match(sent[0].text, /Extras: 1× Zusätzliche Feedbackschleife/);
  assert.doesNotMatch(sent[0].text, /Design-Mitsprache/);
  assert.match(sent[1].text, /1× Additional feedback round/);
  assert.doesNotMatch(confirmationMail({ locale: 'de', name: 'A', email: 'a@example.test', origin: 'https://example.test', contact: { phone: { href: 'tel:1', international: '1' }, post: ['a'], video: { href: 'https://example.test' } } }, createTranslator('de')).text, /Design-Mitsprache/);
});

test('Formular: Design-Mitsprache, Rabatt am Preis, Feedback-Zähler, Extras auf- und zuklappen', () => {
  const astro = source('../components/sections/ContactForm.astro'), script = source('./contact.ts');
  const step1 = astro.slice(astro.indexOf('<fieldset class="step" data-step>'), astro.indexOf('</fieldset>'));
  assert.ok(step1.indexOf('name="drohnen"') < step1.indexOf('name="stufe"') && step1.indexOf('name="stufe"') < step1.indexOf('data-show-extras'), 'Stufe zwischen Drohnenzahl und Extras');
  assert.match(step1, /checked=\{x\.id === 'freie-hand'\}/, 'ohne JavaScript Freie Hand');
  assert.match(astro, /data-drones-deal hidden/);
  assert.match(astro, /data-drones-badge/);
  assert.match(astro, /<s class="drones-list"/);
  // dieselbe Rechnung wie die Preistabelle, Rabatt aus dem gemeinsamen Zustand
  assert.match(script, /inquiryEstimate\(.*\{ tier: selectedTier\(\), discount: discountPercent\(state\), feedbackCount \}\)/);
  assert.match(script, /computeDateDiscounts\(value\)/);
  assert.match(script, /clearShowState\('form'\)/);
  // Feedbackschleife zählt 0 → 1 → … → 4 → 0, × setzt zurück
  assert.match(script, /setFeedback\(\(feedbackCount \+ 1\) % \(FEEDBACK_MAX \+ 1\)\)/);
  assert.match(script, /name = 'feedbackschleifen'/);
  assert.match(script, /contactform\.feedbackReset/);
  // Extras klappen auf und wieder zu (Runde 6: natives details mit der FAQ-Mechanik, eigener Test unten)
  assert.match(script, /extrasDetails\.addEventListener\('toggle'/);
  assert.match(script, /contactform\.hideExtras/);
  assert.match(script, /contactform\.showExtras/);
  assert.doesNotMatch(script, /dronesTyped/, 'keine dauerhafte Sperre nach dem Tippen');
  for (const locale of ['de', 'en', 'nl']) {
    const t = createTranslator(locale);
    assert.match(t('contactform.showExtras', { n: 2 }), /\(2\)$/);
    assert.match(t('contactform.priceBadge.early', { percent: '10 %' }), /^−10 % \S/);
    assert.match(t('preise.examples.discountCapped', { percent: '15 %' }), /^−15 % \S/);
    assert.ok(t('contactform.feedbackReset'));
  }
  assert.equal(createTranslator('de')('contactform.showExtras', { n: 2 }), 'Extras anzeigen (2)');
  assert.equal(createTranslator('de')('contactform.hideExtras'), 'Extras ausblenden');
});

// Runde 6 (Marc, 14.12.2026): Rabattkarte ohne „Zusammen höchstens …“, das Abzeichen unter der großen Zahl sagt nur
// „Maximalrabatt“; im Formular eine Zeile „rabattierter Preis, durchgestrichener Listenpreis, −15 % Maximalrabatt“ ohne
// Mittelpunkt, in allen Sprachen und in allen Abzeichen (Frühbucher, Winter, Unter der Woche, Höchstrabatt).
test('Rabatt: Karte nur „Maximalrabatt“ ohne Höchstsatz-Satz, Formular in einer Zeile ohne Mittelpunkt', () => {
  const card = source('../components/pricing/PriceExamples.astro'), astro = source('../components/sections/ContactForm.astro');
  const styles = source('../components/InquiryFormStyles.astro'), ui = JSON.parse(source('../i18n/ui.json'));
  assert.doesNotMatch(card, /preise\.discount\.max|px-disc-max/, 'kein „Zusammen höchstens …“ unter der Rabattkarte');
  assert.equal(ui['preise.discount.max'], undefined, 'Schlüssel entfernt, nicht nur ausgeblendet');
  assert.doesNotMatch(card, /discountCapped'/, 'die Karte nennt den Prozentsatz nicht ein zweites Mal im Abzeichen');
  assert.equal((card.match(/preise\.examples\.discountCappedLabel/g) ?? []).length, 2, 'ohne und mit JavaScript dasselbe Abzeichen');
  assert.match(card, /class="sr-only">−\{pct\(max\)\} </, 'Bildschirmleser hören den Prozentsatz (die große Zahl ist aria-hidden)');
  for (const locale of ['de', 'en', 'nl']) {
    const t = createTranslator(locale);
    const capped = t('preise.examples.discountCapped', { percent: '15 %' }), label = t('preise.examples.discountCappedLabel');
    assert.equal(capped, `−15 % ${label}`, `${locale}: „−15 % Maximalrabatt“`);
    assert.doesNotMatch(label, /%|·/);
    for (const key of ['early', 'winter', 'weekday']) assert.doesNotMatch(t(`contactform.priceBadge.${key}`, { percent: '10 %' }), /·/, `${locale} ${key}`);
  }
  // Reihenfolge in der Preiszeile: rabattierter Preis, Listenpreis, Abzeichen
  const line = astro.slice(astro.indexOf('<p class="drones-price"'), astro.indexOf('</p>', astro.indexOf('<p class="drones-price"')));
  const order = ['data-drones-price', 'data-drones-star', 'data-drones-list', 'data-drones-badge'].map((m) => line.indexOf(m));
  assert.ok(order.every((i) => i >= 0), JSON.stringify(order));
  assert.deepEqual(order, [...order].sort((a, b) => a - b), 'Preis, *, Listenpreis, Abzeichen');
  // eine Zeile: Preis und Rabatt nebeneinander, kein eigener Absatz über dem Preis
  assert.match(styles, /\.drones-row\) \{ container: price-row \/ inline-size;/);
  assert.match(styles, /@container price-row [^{]+\{[^}]*\.drones-price:has\(\.drones-deal:not\(\[hidden\]\)\)[^{]*\{[^}]*column-gap: var\(--space-1\)/);
  assert.match(styles, /\.ask \.drones-price\) \{[^}]*display: flex;[^}]*flex-wrap: wrap;[^}]*align-items: center;/);
  assert.match(styles, /\.ask \.drones-deal\) \{[^}]*display: inline-flex;/);
  assert.doesNotMatch(styles, /\.ask \.drones-deal\) \{[^}]*margin-bottom/);
});

// Runde 6 (Marc, 14.12.2026): „Extras anzeigen/ausblenden“ gleitet mit derselben Mechanik wie die FAQ auf UND zu
// (details[data-disclosure] + global.css + details-disclosure.ts), keine zweite Animation daneben.
test('Extras: dieselbe Klapp-Mechanik wie die FAQ, in beide Richtungen, reduzierte Bewegung, natives details', () => {
  const astro = source('../components/sections/ContactForm.astro'), script = source('./contact.ts');
  const styles = source('../components/InquiryFormStyles.astro'), faq = source('../components/sections/Faq.astro');
  const engine = source('./details-disclosure.ts'), global = source('../styles/global.css');
  // gleiche Struktur wie die FAQ: details[data-disclosure] > summary + [data-disclosure-panel] > [data-disclosure-content]
  assert.match(faq, /<details data-disclosure/);
  assert.match(astro, /<details class="show-extras" data-show-extras data-disclosure>\s*<summary class="opt-chip" data-extras-add>/);
  assert.match(astro, /<div class="extras-panel" data-disclosure-panel>\s*<div class="extras-content" data-disclosure-content>/);
  // der Hinweis über einem Chip steht außerhalb der Klapp-Fläche (die schneidet beim Gleiten ab)
  const panel = astro.slice(astro.indexOf('<div class="extras-panel"'), astro.indexOf('data-extra-tip'));
  assert.equal((panel.match(/<div/g) ?? []).length, (panel.match(/<\/div>/g) ?? []).length, 'extra-tip nach der geschlossenen Klapp-Fläche');
  // dieselbe Engine geladen, sofort (nicht erst mit contact.ts)
  assert.match(astro, /import '\.\.\/\.\.\/scripts\/details-disclosure';/);
  assert.match(engine, /details\[data-disclosure\]/);
  // Engine deckt beide Richtungen, Richtungswechsel und reduzierte Bewegung ab
  assert.match(global, /details\[data-disclosure\] > \[data-disclosure-panel\] \{\s*interpolate-size: allow-keywords;/);
  assert.match(global, /prefers-reduced-motion: no-preference\) \{\s*html:not\(\.motion-paused\) details\[data-disclosure\]::details-content/);
  assert.match(engine, /prefers-reduced-motion: reduce/);
  assert.match(engine, /previous\?\.cancel\(\)/, 'WebKit: laufendes Gleiten wird umgekehrt, nicht neu gestartet');
  // keine eigene, zweite Klapp-Animation mehr im Formular und kein selbstgebautes aria-expanded
  assert.doesNotMatch(styles, /extras-field\.open|has-extras-toggle|data-extras-add\]\[aria-expanded/);
  assert.doesNotMatch(script, /has-extras-toggle|extrasField|classList\.toggle\('open'/);
  assert.doesNotMatch(script, /extrasAdd\.setAttribute\('aria-expanded'/, 'details meldet den Zustand selbst');
  assert.doesNotMatch(astro, /data-extras-add[^>]*hidden/, 'ohne JavaScript bedienbar');
  // Beschriftung folgt dem Zustand, auch beim WebKit-Zuklappen (data-closing) und beim Zurücksetzen
  assert.match(script, /extrasDetails\.open && !extrasDetails\.hasAttribute\('data-closing'\)/);
  assert.match(script, /setExtrasOpen\(false\)/);
  // ruhend offen nichts abschneiden, beim Gleiten schon
  assert.match(styles, /\.show-extras\.is-settled\[open\] > \.extras-panel\) \{ overflow-y: visible; \}/);
  assert.match(styles, /\.show-extras > summary::-webkit-details-marker\) \{ display: none; \}/);
});
