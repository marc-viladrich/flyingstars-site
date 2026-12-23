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
import { applyShowPatch, normalizeShowState, patchFromParams, emptyShowState } from './show-state.mjs';
import { confirmationMail } from '../server/contact-mails.mjs';
import { PRICE_MODEL } from '../content/price-model.mjs';
import { teamMail, isLargeLead } from '../server/contact-mails.mjs';
import { DRONES_MIN, DRONES_MAX, DRONES_START, fromPrice, listPrice, showQuote, tierSurcharge } from '../content/price-model.mjs';
import { startingPrice } from '../lib/price.mjs';
import { contactPost } from '../../functions/api/contact.ts';

const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

// Marc, 12.12.2026: Anlass, Ort, Datum, dann die Drohnenzahl als letztes Feld der Show, direkt darunter die Extras. Kein
// Budgetfeld (die Drohnenzahl sagt es schon), keine Obergrenze.
test('Formular: Anlass, Ort/Datum, Drohnenzahl, Extras, Logo; Ab-Preis neben der Zahl, kein Budget, keine Art der Show', () => {
  const astro = source('../components/sections/ContactForm.astro');
  const step1 = astro.slice(astro.indexOf('<fieldset class="step" data-step>'), astro.indexOf('</fieldset>'));
  const order = ['name="anlass"', 'name="ort"', 'name="datum"', 'name="drohnen"', 'data-show-extras', 'data-next'].map((m) => step1.indexOf(m));
  assert.ok(order.every((i) => i >= 0), JSON.stringify(order));
  assert.deepEqual(order, [...order].sort((a, b) => a - b), 'Reihenfolge im ersten Schritt');
  // Marc, 15.12.2026: das Logo kommt im zweiten Schritt mit, als letzte optionale Angabe nach dem Freitext
  assert.equal(step1.indexOf('data-logo-inquiry'), -1, 'kein Logo im ersten Schritt');
  const step2 = astro.slice(astro.indexOf('</fieldset>'));
  const order2 = ['name="message"', 'data-opt="logo"', 'id="f-logo"', 'data-logo-inquiry', 'type="submit"'].map((m) => step2.indexOf(m));
  assert.ok(order2.every((i) => i >= 0), JSON.stringify(order2));
  assert.deepEqual(order2, [...order2].sort((a, b) => a - b), 'Logo nach dem Freitext im zweiten Schritt');
  assert.match(step2, /accept="image\/svg\+xml,image\/png,image\/jpeg,image\/webp"/);
  assert.equal((astro.match(/data-logo-inquiry/g) ?? []).length, 1, 'ein Ort für den Anhang');
  assert.doesNotMatch(astro, /name="budget"|f-budget/, 'kein Budgetfeld');
  const drones = step1.slice(step1.indexOf('<input id="f-drohnen"'), step1.indexOf('/>', step1.indexOf('<input id="f-drohnen"')));
  assert.match(drones, /min=\{DRONES_MIN\}/);
  assert.doesNotMatch(drones, /\bmax=/, 'keine Obergrenze am Feld');
  assert.match(step1, /placeholder=\{String\(DRONES_START\)\}/);
  assert.match(step1, /data-drones-price>\{startingPrice\(fromPrice\(DRONES_START\), locale\)\}/, 'Ab-Preis ohne JavaScript für den Platzhalter');
  assert.doesNotMatch(astro, /name="art"|show-art|art-points|show-more/);
  assert.equal(DRONES_START, 200);
  assert.equal(startingPrice(fromPrice(DRONES_START), 'de'), 'ab 15.800 €');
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
  assert.equal(fromPrice(2500), PRICE_MODEL.base.price + (2500 - PRICE_MODEL.base.drones) * PRICE_MODEL.perDrone);
});

test('Ab-Preis im Formular: Extras mit festem Betrag zählen dazu (Beträge nur aus show-extras.json/price-model.json), Indoor als Einstieg', () => {
  assert.deepEqual(EXTRA_AMOUNTS, { film: SHOW_EXTRAS.film.price.amount, schweiz: SHOW_EXTRAS.schweiz.price.amount, feedback: PRICE_MODEL.extras.feedback, behoerden: PRICE_MODEL.extras.grundstueck.price, kontrollzone: PRICE_MODEL.extras.luftfahrt.price });
  const plain = { dated: false, season: null, surcharge: 0, early: false, discount: 0, tier: 'freie-hand', extraTotal: 0, feedback: 0, individual: false, open: false, exact: false };
  assert.deepEqual(inquiryEstimate(200), { ...plain, amount: fromPrice(200), list: listPrice(200), priced: [], variable: [] });
  assert.deepEqual(inquiryEstimate(200, ['film', 'express', 'international']), { ...plain, extraTotal: SHOW_EXTRAS.film.price.amount, amount: fromPrice(200) + SHOW_EXTRAS.film.price.amount, list: listPrice(200) + SHOW_EXTRAS.film.price.amount, priced: ['film'], variable: ['express', 'international'] });
  assert.equal(inquiryEstimate(300, ['schweiz', 'feedback', 'behoerden', 'kontrollzone']).amount, fromPrice(300) + 1900 + PRICE_MODEL.extras.feedback + PRICE_MODEL.extras.grundstueck.price + PRICE_MODEL.extras.luftfahrt.price);
  // Runde 7 (Marc, 15.12.2026): Indoor ist keine Zusatzposition und keine Formel, sondern „ab 15.000 €“ für jede Indoor-Zahl,
  // individuell kalkuliert
  assert.deepEqual(inquiryEstimate(SHOW_EXTRAS.indoor.drones.min, ['indoor']), { ...plain, amount: INDOOR_FROM, list: INDOOR_FROM, priced: [], variable: [], individual: true });
  assert.equal(inquiryEstimate(SHOW_EXTRAS.indoor.drones.max, ['indoor', 'film']).amount, INDOOR_FROM);
});

test('Extras nach Aufwand (Marc, 12.12.2026 / Runde 3, Runde 7): „*“ am Preis, in der Fußzeile unter dem Preis genannt, Hinweis über dem Chip', () => {
  // Express und Außerhalb Europas haben keinen festen Betrag; alle anderen gehen in den Ab-Preis ein
  assert.deepEqual(VARIABLE_EXTRAS, ['express', 'international']);
  for (const id of EXTRA_IDS) assert.equal(VARIABLE_EXTRAS.includes(id), !Object.hasOwn(EXTRA_AMOUNTS, id) && id !== 'indoor', id);
  const astro = source('../components/sections/ContactForm.astro'), script = source('./contact.ts');
  assert.doesNotMatch(astro + script, /extrasNote|data-drones-extras/, 'keine Liste der Extras mit festem Betrag unter dem Preis');
  assert.match(astro, /data-drones-star aria-hidden="true">\*</);
  // Runde 3 (Marc, 13.12.2026) stand die Erklärung in der Hinweiszeile unter dem Feld; Runde 7 (Marc, 15.12.2026): als
  // Fußzeile unter dem Preis, in der rechten Spalte neben dem Feld (der Preis bleibt mittig zum Feld)
  assert.doesNotMatch(astro + script, /data-drones-foot|drones-foot|contactform\.variableExtras/);
  assert.match(astro, /class="hint drones-price-note" id="f-drohnen-hint" data-price-note>\{t\('showconfigurator\.priceNote'\)\}/);
  assert.match(astro, /data-extra-tip role="tooltip" hidden/);
  assert.match(script, /contactform\.priceNoteOne/);
  assert.match(script, /contactform\.priceNoteTwo/);
  const de = createTranslator('de'), note = de('showconfigurator.priceNote');
  assert.equal(note, 'netto zzgl. Anfahrt');
  assert.equal(de('contactform.priceNoteOne', { a: 'Express' }), 'Express nach Aufwand');
  assert.equal(de('contactform.priceNoteTwo', { a: 'Express', b: 'Ausland' }), 'Express & Ausland nach Aufwand');
  assert.match(script, /more\.append\(star, .*text\)/);
  assert.match(script, /contactform\.priceNoteIndividual/);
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
    [{ drohnen: '100' }, '100 Drohnen · ab 7.900 €'],
    [{ drohnen: '' }, '200 Drohnen (Richtwert) · ab 15.800 €'],
    // alte Formulare (Seiten aus dem Cache): art und paket zählen nur ohne Drohnenzahl
    [{ art: 'story', drohnen: '100' }, '100 Drohnen · ab 7.900 €'],
    [{ art: 'story', drohnen: '' }, `300 Drohnen (Richtwert) · ab ${startingPrice(fromPrice(300), 'de').slice(3)}`],
    [{ paket: 'SPARK' }, '100 Drohnen (Richtwert) · ab 7.900 €'],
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

test('Kalender zeigt Hochsaison-Stufen ohne Tagespreis, Frühbucher als eigenes Zeichen, bleibt nach der Wahl offen', () => {
  const calendar = source('./date-calendar.ts');
  assert.match(calendar, /dateTerms\(cell.dataset.iso, today\)/);
  assert.doesNotMatch(calendar, /money\(|\.title\s*=|setAttribute\(['"]title|quote\(|dataset.rate|dataset.discount|fromCharCode/);
  // Marc, 14.12.2026: schließt nur bei Klick außerhalb (kein pointerdown am Dokument: das feuert beim Scrollen), nicht nach
  // der Wahl. pointerdown gibt es nur am Raster fürs Wischen (Runde 5).
  assert.doesNotMatch(calendar, /document\.addEventListener\('pointerdown'/);
  assert.match(calendar, /grid\.addEventListener\('pointerdown'/);
  assert.match(calendar, /document.addEventListener\('click', outside, true\)/);
  assert.doesNotMatch(calendar.split('const choose')[1].split('};')[0], /close\(/);
  const css = source('../components/InquiryFormStyles.astro');
  // Nebensaison ohne Markierung, Hochsaison Mo–Do nur Kontur, Hochsaison Fr–So/Silvester mittleres Orange (14.12.2026, Marc: monochrom)
  const levels = [...css.matchAll(/data-season="(\w+)"\]\) \{ --tint: ([.\d]+); --ring: ([.\d]+)/g)];
  assert.deepEqual(levels.map(m => m.slice(1).join(' ')), ['off 0 0', 'weekday 0 .5', 'peak .2 .5']);
  const lum = (c) => { const [r, g, b] = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (x, y) => { const [a, b] = [lum(x), lum(y)].sort((p, q) => q - p); return (a + 0.05) / (b + 0.05); };
  const [amber, ground, text] = [[245, 167, 60], [15, 13, 12], [246, 241, 232]];
  const mix = (a) => amber.map((v, i) => Math.round(v * a + ground[i] * (1 - a)));
  // Kontur sichtbar anders als „keine Markierung“ (≥ 3:1 gegen den Grund), Tageszahl auf jeder Stufe, auch mit Hover, ≥ 4,5:1
  assert.ok(ratio(mix(Number(levels[1][3])), ground) >= 3, 'Kontur der Hochsaison');
  for (const a of levels.map(m => Number(m[2])).flatMap(a => [a, a + 0.05])) assert.ok(ratio(text, mix(a)) >= 4.5, `Kontrast bei Füllung ${a}`);
  assert.match(css, /td\[aria-disabled="true"\] \.cal-day\) \{ background: none; box-shadow: none; \}/, 'nicht wählbare Tage ohne Kreis');
  // Kontur bedeutet nur Hochsaison: heute ohne Ring, Fokus als heller Ring mit Abstand (nicht amber), gewählt ohne Kontur
  assert.doesNotMatch(css.split('td.is-today .cal-day) {')[1].split('}')[0], /box-shadow|outline/);
  assert.match(css, /\.cal td:focus-visible \.cal-day\) \{ outline: 2px solid var\(--text\); outline-offset: 2px; \}/);
  assert.match(css, /\.cal\.is-pointer td:focus-visible \.cal-day\) \{ outline: none; \}/);
  assert.match(css, /td\[aria-selected="true"\] \.cal-day\) \{ box-shadow: none; \}/);
  assert.ok(ratio(text, ground) >= 3, 'Fokusring');
  // Frühbucher-Punkt in unserem Orange, sichtbar auf Grund/Kontur-Tagen und auf der mittleren Füllung; auf der hellen Auswahl dunkel
  assert.match(css, /td\[data-early\] \.cal-day::after\) \{[^}]*background: var\(--accent\);/);
  assert.match(css, /td\[aria-selected="true"\]\[data-early\] \.cal-day::after\) \{ background: var\(--ground\); \}/);
  assert.doesNotMatch(css.split('.ask .cal)')[1].split('.cal td:focus-visible)')[0], /var\(--cyan\)\s*;\s*\}/, 'kein blauer Punkt mehr');
  for (const a of [0, Number(levels[2][2])]) assert.ok(ratio(amber, mix(a)) >= 3, `Punkt auf Füllung ${a}`);
  assert.ok(ratio(ground, text) >= 3, 'Punkt auf der Auswahl');
  for (const item of ['.cal-key i', 'td[data-season] .cal-day']) {
    const rule = css.split(item + ') {')[1].split('}')[0];
    assert.ok(rule.includes('var(--tint)') && rule.includes('var(--ring)'));
  }
  assert.doesNotMatch(css, /data-discount=/, 'keine Rabatt-Tönung mehr');
  // Runde 7 (Marc, 15.12.2026): Nebensaison als gestrichelter Kreis in Tag und Legende, einfarbig (Textfarbe, kein Orange),
  // Striche wie die Hochsaison-Kontur ≥ 3:1 gegen den Grund; gewählte Tage ohne Kranz, nicht wählbare haben kein data-season
  const dash = Number(css.match(/data-season="off"\]\) \{ --tint: 0; --ring: 0; --dash: ([.\d]+); \}/)[1]);
  const textMix = (a) => text.map((v, i) => Math.round(v * a + ground[i] * (1 - a)));
  // 15.12.2026 (Marc: Nebensaison-Striche „weniger Dichte, weniger Helligkeit, das haut zu doll rein“) und 16.12.2026 („kann
  // nochmal weniger sein“): bewusst dezent, die Legende benennt die Saison zusätzlich. Untergrenze: sichtbar, nicht verschwunden.
  assert.ok(ratio(textMix(dash), ground) >= 1.4, 'Nebensaison-Kranz');
  assert.ok(dash <= 0.2, 'Nebensaison-Kranz bleibt leise');
  for (const item of ['td[data-season="off"] .cal-day::before', '.cal-key[data-season="off"] i']) {
    const rule = css.split(item + ') {')[1].split('}')[0];
    assert.match(rule, /repeating-conic-gradient\(rgb\(var\(--rgb-text\) \/ var\(--dash\)\)/, item);
    assert.match(rule, /mask: radial-gradient\(farthest-side, transparent calc\(100% - 1px\), #000 calc\(100% - 1px\)\)/, item);
    assert.doesNotMatch(rule, /amber|accent/, item);
  }
  assert.match(css, /td\[aria-selected="true"\] \.cal-day::before\) \{ content: none; \}/);
  assert.match(calendar, /stageMark\(stage\)/, 'jede Legendenstufe mit Zeichen');
  assert.match(css, /td\[data-early\] \.cal-day::after/, 'Frühbucher als eigener Punkt');
  assert.match(calendar, /cell.dataset.season/);
  // Runde 5: Frühbucher-Punkte auch unter der Drohnen-Grenze, die Legende nennt die Grenze (earlyLegend mit eligible)
  assert.match(calendar, /if \(early\) \{ cell\.dataset\.early = ''; label \+= ' · ' \+ earlyLegend\(locale, eligible\); \}/);
  for (const locale of ['de','en','nl']) {
    const t = createTranslator(locale);
    for (const key of ['priceBadge']) { // dateDiscount ist seit Runde 7 weg (doppelt zum Chip am Preis)
      const value = t('contactform.'+key,{percent:'10 %'});
      assert.match(value, /10 %/); assert.doesNotMatch(value, /15 %|\{/);
    }
    for (const key of ['earlyHint','earlyMin']) {
      const value = t('contactform.'+key,{percent:'10 %',drones:'150'});
      assert.match(value, /150/); assert.doesNotMatch(value, /\{/);
    }
    // Stufen-Namen ohne Rabatt-Sprache und ohne Preis; die Nachfrage-Wörter sind weg
    for (const key of ['high','highWeekend','nye']) assert.doesNotMatch(t('contactform.season.'+key), /%|€|\d|rabatt|discount|korting|\{|contactform/i);
    // Runde 5: der Saison-Aufpreis steht im Kalender beim gewählten Termin, nicht mehr in der Zeile unter dem Feld
    assert.match(t('contactform.seasonFeeLabel'), locale === 'de' ? /^Saison-Aufpreis$/ : /^(Seasonal surcharge|Seizoenstoeslag)$/);
  }
  assert.doesNotMatch(source('../i18n/ui.json'), /contactform\.seasonHint|priceBadgeWeekday|priceBadgeBoth|dateDiscountWeekday|dateDiscountBoth|contactform\.demand\.|Ruhige Zeit|Sehr gefragt/, 'kein Mo–Do-Rabatt, keine Nachfrage-Wörter mehr');
});

test('Extra film heißt überall „Foto- & Videomaterial“', () => {
  const want = { de: 'Foto- & Videomaterial', en: 'Photo & video footage', nl: 'Foto- en videomateriaal' };
  for (const [locale, label] of Object.entries(want)) {
    const t = createTranslator(locale);
    for (const key of ['packageDetails.rawFootage', 'preise.up.film', 'preise.x.film.title']) assert.equal(t(key).replaceAll('\u00ad', ''), label, `${locale} ${key}`);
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
test('Formularpreis berücksichtigt Termin und Stufe. Feste Extras kommen danach hinzu.', () => {
  const today = new Date(2026,11,13);
  for (const tier of ['freie-hand','gemeinsam','detail']) for (const n of [100,200,455,1000,2500]) {
    for (const date of [null,'2027-04-01','2027-06-13','2027-11-01']) {
      const expected = showQuote(n,tier,date,today);
      const est = inquiryEstimate(n,['film'],{tier,date,today});
      assert.equal(est.amount,expected.amount+SHOW_EXTRAS.film.price.amount);
      assert.equal(est.list,expected.list+SHOW_EXTRAS.film.price.amount);
      assert.equal(est.discount,expected.discount);
    }
  }
  assert.equal(tierSurcharge('gemeinsam'), 2900);
  assert.equal(tierSurcharge('detail'), 9900);
  assert.equal(inquiryEstimate(200, [], { discount: 40 }).discount, 0);
  assert.equal(inquiryEstimate(200, [], { tier: 'unbekannt' }).tier, 'freie-hand');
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

test('Bereits enthaltene Genehmigungen bleiben kostenfrei, die zusätzlich gewählte Runde bleibt separat', () => {
  for (const tier of ['gemeinsam','detail']) {
    const estimate = inquiryEstimate(100,['behoerden','kontrollzone'],{tier,feedbackCount:1});
    assert.deepEqual(estimate.priced,['feedback']);
    assert.equal(estimate.amount,fromPrice(100,tier)+450);
  }
});

test('Paketwechsel verrechnet nur neu enthaltene Runden und bestellt nie ungefragt weitere', () => {
  for (const [tier, included] of [['freie-hand',2],['gemeinsam',3],['detail',4]]) {
    for (const n of [0,1,2,3,4]) {
      const initial = { ...emptyShowState(), feedbackCount:n };
      const next = applyShowPatch(initial,{tier});
      const billed = Math.max(0, n + 2 - included);
      assert.equal(next.feedbackCount,billed);
      assert.equal(inquiryEstimate(100,[],next).amount,fromPrice(100,tier)+450*billed);
      const back = applyShowPatch(next,{tier:'freie-hand'});
      assert.equal(back.feedbackCount,billed);
      assert.equal(applyShowPatch(normalizeShowState(back),{tier}).feedbackCount,billed);
      assert.equal(applyShowPatch(next,{feedbackCount:1}).feedbackCount,1);
    }
  }
  const picked = {...emptyShowState(),feedbackCount:2};
  const upgraded = applyShowPatch(picked,patchFromParams('stufe=gemeinsam',picked));
  assert.equal(upgraded.feedbackCount,1);
  assert.equal(applyShowPatch(upgraded,{tier:'detail'}).feedbackCount,0);
  assert.equal(applyShowPatch(picked,patchFromParams('stufe=detail&extras=feedback',picked)).feedbackCount,1);
});

test('show-state: Nur gewählte Termine erhalten, alte Schalter und automatische Termine verwerfen', () => {
  assert.equal(normalizeShowState({date:'2027-05-01',dateAuto:true}).date,null);
  assert.equal(normalizeShowState({date:'2027-05-01'}).date,'2027-05-01');
  assert.deepEqual(normalizeShowState({ drones: '2500.4', tier: 'detail', early: true, winter: true, weekday: true, date: '2027-02-30', dateAuto: true, extras: ['film', 'feedback', 'x', 'film'], feedbackCount: 9 }),
    { ...emptyShowState(), drones: 2500, tier: 'detail', date: null, extras: ['film'], feedbackCount: 4 });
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

test('Mails: Rabatt nur auf die Show, feste Extras je einmal, Inklusivleistungen und variable Extras ohne Aufpreis', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 23, 11) });
  const date = { 'datum-offen': '', datum: '2027-08-14', drohnen: '200' };
  const { mails } = await post({ ...date, stufe: 'freie-hand', extras: 'film,kontrollzone,film' });
  assert.equal(mails.length, 2);
  for (const mail of mails) {
    assert.ok(mail.text.includes('ab 17.330 € (Show ab 14.940 € + 2.390 € für Extras)'), mail.text);
  }
  for (const stufe of ['gemeinsam', 'detail']) {
    const result = await post({ ...date, stufe, extras: 'behoerden,kontrollzone,express' });
    assert.equal(result.mails.length, 2);
    for (const mail of result.mails) {
      assert.ok(mail.text.includes(startingPrice(inquiryEstimate(200, [], { tier: stufe, date: date.datum }).amount, 'de')));
      assert.doesNotMatch(mail.text, /für Extras/);
    }
  }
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
  const expected = inquiryEstimate(300, ['film', 'feedback'], { tier: 'gemeinsam', feedbackCount: 3 });
  for (const mail of [team, confirm]) {
    assert.ok(mail.text.includes(`Show: 300 Drohnen · ${startingPrice(expected.amount, 'de')}`), mail.text);
  }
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
  assert.doesNotMatch(astro + script, /data-drones-(list|was)|contactform\.priceWas|drones-list/);
  assert.match(script, /inquiryEstimate\(.*\{ tier: selectedTier\(\), date: day, feedbackCount, open: openOn\(\) \}\)/);
  assert.match(script, /dateTerms\(date.value\)/);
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
    assert.match(t('contactform.priceBadge', { percent: '10 %' }), /^−10 % \S/);
    assert.ok(t('contactform.feedbackReset'));
  }
  assert.equal(createTranslator('de')('contactform.showExtras', { n: 2 }), 'Extras anzeigen (2)');
  assert.equal(createTranslator('de')('contactform.hideExtras'), 'Extras ausblenden');
});

test('Drei Designkarten ersetzen die Beispieltabelle, einziger Rabatt am Formularpreis', () => {
  const card = source('../components/pricing/PriceExamples.astro'), astro = source('../components/sections/ContactForm.astro');
  const styles = source('../components/InquiryFormStyles.astro');
  assert.match(card,/data-price-tiers/);
  assert.match(card,/variant="tier"/);
  assert.doesNotMatch(card,/data-px-|discountCapped/);
  for (const locale of ['de','en','nl']) assert.doesNotMatch(createTranslator(locale)('contactform.priceBadge',{percent:'10 %'}), /·/);
  // Reihenfolge in der Preiszeile: rabattierter Preis, Abzeichen
  const line = astro.slice(astro.indexOf('<p class="drones-price"'), astro.indexOf('</p>', astro.indexOf('<p class="drones-price"')));
  const order = ['data-drones-price', 'data-drones-star', 'data-drones-badge'].map((m) => line.indexOf(m));
  assert.ok(order.every((i) => i >= 0), JSON.stringify(order));
  assert.deepEqual(order, [...order].sort((a, b) => a - b), 'Preis, *, Abzeichen');
  // eine Zeile: Preis und Rabatt nebeneinander, kein eigener Absatz über dem Preis
  // Container ist das Fieldset, nicht die Zeile: Chromium ließ einen Container im zugeklappten Schritt-1-Bereich bei Höhe 0 (14.12.2026)
  assert.match(styles, /\.step:has\(\.drones-row\)\) \{ container: price-row \/ inline-size; \}/);
  assert.doesNotMatch(styles, /\.drones-row\) \{[^}]*container:/);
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
