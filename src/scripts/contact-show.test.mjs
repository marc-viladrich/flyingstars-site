// Anfrageformular Runde 5 (03.12.2026): Art der Show, Drohnenzahl und Richtpreis folgen derselben Logik wie der
// Konfigurator, und der Endpoint prüft die Mindestzahl je Art. node --experimental-strip-types --test src/scripts/contact-show.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHOW_ARTS, SHOW_PACKAGES, ART_TIER, artMin, dronesAfterArtChange, commitDrones, showBudget, showArtPrice, extrasBreakdown, droneStops, stopStep, addOnStep, filmIncluded, DRONES_MAX, TWO_D_LIMIT } from '../content/show-packages.ts';
import { SHOW_EXTRAS } from '../content/show-extras.mjs';
import { ORB_SHAPES, orbView } from './orb-shapes.js';
import { getPackageDetails } from '../content/package-details.ts';
import { createTranslator } from '../i18n/ui.mjs';
import { INQUIRY_ART_MIN, EXTRA_IDS, parseInquiry } from '../content/inquiry.mjs';
import { contactPost } from '../../functions/api/contact.ts';

test('Mindestzahl je Art: Endpoint und Formular nutzen dieselben Werte (2D 100, 3D 200, 3D+ 300)', () => {
  assert.deepEqual(Object.fromEntries(SHOW_ARTS.map((a) => [a, artMin(a)])), { '2d': 100, '3d': 200, story: 300 });
  for (const art of SHOW_ARTS) assert.equal(INQUIRY_ART_MIN[art], artMin(art), art);
});

test('Wechsel der Art wie im Konfigurator: größere Art hebt an, kleinere schlägt ihre Einstiegszahl vor, 2D unter 400', () => {
  assert.deepEqual(dronesAfterArtChange('2d', 'story', 150), { drones: 300, note: 'floor' });
  assert.deepEqual(dronesAfterArtChange('story', '3d', 100), { drones: 200, note: 'floor' });
  assert.deepEqual(dronesAfterArtChange('story', '3d', 500), { drones: 200, note: 'floor' });
  assert.deepEqual(dronesAfterArtChange('3d', 'story', 450), { drones: 500, note: null }); // 3D+ in 100er-Stufen
  assert.deepEqual(dronesAfterArtChange('3d', '2d', 250), { drones: 100, note: 'floor' });
  assert.deepEqual(dronesAfterArtChange('story', '2d', 800, 450), { drones: droneStops('2d').filter((s) => s < TWO_D_LIMIT).at(-1), note: 'twoDMax' });
  assert.deepEqual(dronesAfterArtChange(undefined, '3d', 120), { drones: 200, note: 'floor' });
  for (const from of SHOW_ARTS) for (const to of SHOW_ARTS) for (let n = 100; n <= DRONES_MAX; n += 10) {
    const { drones } = dronesAfterArtChange(from, to, n);
    assert.ok(drones >= artMin(to) && droneStops(to).includes(drones), `${from}→${to} ${n}: ${drones}`);
  }
});

test('Getippte Drohnenzahl: unter der Mindestzahl angehoben, über 1000 gekappt, 2D ab 400 wird 3D, sonst unverändert', () => {
  assert.deepEqual(commitDrones('story', 100), { art: 'story', drones: 300, note: 'floor' });
  assert.deepEqual(commitDrones('3d', 199), { art: '3d', drones: 200, note: 'floor' });
  assert.deepEqual(commitDrones('3d', 230), { art: '3d', drones: 230, note: null });
  assert.deepEqual(commitDrones('2d', 450), { art: '3d', drones: 450, note: 'twoDMax' });
  assert.deepEqual(commitDrones('3d', 1500), { art: '3d', drones: DRONES_MAX, note: 'max' });
});

test('Richtpreis folgt Art und Drohnenzahl (dieselbe Funktion wie die Preisbox des Konfigurators)', () => {
  assert.equal(showBudget('2d', 100), 7900);
  assert.equal(showBudget('3d', 200), 15900);
  assert.equal(showBudget('story', 300), 34900);
  assert.ok(showBudget('story', 400) > showBudget('story', 300));
  assert.ok(showBudget('3d', 300) > showBudget('3d', 200));
  assert.notEqual(showBudget('3d', 300), showBudget('story', 300));
});

const env = { SMTP_HOST: 'smtp.example.test', SMTP_PORT: '465', SMTP_USER: 'u', SMTP_PASS: 'p', CONTACT_FROM: 'form@example.test', CONTACT_TO: 'inbox@example.test', SITE_NAME: 'FlyingStars' };
const fields = { name: 'Testperson', email: 'test@example.test', anlass: 'unternehmen', ort: 'Essen', 'datum-offen': 'ja' };
const post = (values) => contactPost(async () => {})({ request: new Request('https://site.example.test/api/contact', { method: 'POST', body: new URLSearchParams({ ...fields, ...values }), headers: { accept: 'application/json' } }), env });

test('Endpoint prüft die Mindestzahl je Art auch ohne JavaScript', async () => {
  const low = await post({ art: 'story', drohnen: '100' });
  assert.equal(low.status, 400);
  assert.match((await low.json()).detail, /3D\+ Show braucht mindestens 300 Drohnen/);
  for (const [art, drohnen] of [['3d', '200'], ['story', '300'], ['2d', '100'], ['offen', '100']]) assert.equal((await post({ art, drohnen })).status, 200, `${art} ${drohnen}`);
});

// Runde 6 (Marc, 03.12.2026)
test('Zeilen unter dem Richtpreis: dieselben Beträge wie showBudget, übrige Extras nach Aufwand in Auswahlreihenfolge', () => {
  const picks = ['express', 'film', 'behoerden', 'kontrollzone'];
  const { fixed, floor, effort } = extrasBreakdown(picks);
  assert.deepEqual(fixed, [{ id: 'film', amount: 900 }]);
  assert.equal(floor, null);
  assert.deepEqual(effort, ['express', 'behoerden', 'kontrollzone']);
  // der „inklusive“-Betrag ist genau das, was showBudget dazurechnet
  assert.equal(showBudget('3d', 200, picks) - showArtPrice('3d', 200), fixed[0].amount);
  assert.equal(extrasBreakdown(['indoor']).floor?.amount, showBudget('2d', 100, ['indoor']));
  assert.deepEqual(extrasBreakdown([]), { fixed: [], included: [], floor: null, effort: [] });
});

// Runde 7 (Marc, 03.12.2026)
test('Foto & Video ist bei 3D+ inklusive: kein Aufpreis im Richtpreis, eine Zeile „inklusive“ statt „+900 €“', () => {
  assert.deepEqual(SHOW_ARTS.map(filmIncluded), [false, false, true]);
  assert.equal(SHOW_EXTRAS.film.includedIn.includes(ART_TIER.story), true);
  assert.equal(showBudget('story', 300, ['film']), showArtPrice('story', 300));
  assert.equal(showBudget('story', 300, ['film']), SHOW_PACKAGES.ODYSSEY.price); // derselbe Preis wie das Paket ODYSSEY
  assert.equal(showBudget('3d', 200, ['film']), showArtPrice('3d', 200) + SHOW_EXTRAS.film.price.amount);
  assert.deepEqual(extrasBreakdown(['film'], 'story'), { fixed: [], included: ['film'], floor: null, effort: [] });
  assert.deepEqual(extrasBreakdown(['film'], '2d').fixed, [{ id: 'film', amount: SHOW_EXTRAS.film.price.amount }]);
});

test('Schweiz: Aufpreis aus den Paketdetails statt „nach Anfrage“, im Richtpreis mitgerechnet', () => {
  assert.equal(SHOW_EXTRAS.schweiz.price.qualifier, 'surcharge');
  for (const art of SHOW_ARTS) {
    assert.equal(showBudget(art, artMin(art), ['schweiz']) - showArtPrice(art, artMin(art)), SHOW_EXTRAS.schweiz.price.amount, art);
    const { fixed, effort } = extrasBreakdown(['express', 'schweiz', 'film'], art);
    assert.ok(!effort.includes('schweiz'), art);
    // Satz und Betrag laufen nie auseinander: die festen Zeilen ergeben genau den Aufschlag von showBudget
    assert.equal(fixed.reduce((sum, x) => sum + x.amount, 0), showBudget(art, artMin(art), ['express', 'schweiz', 'film']) - showArtPrice(art, artMin(art)), art);
  }
  assert.match(getPackageDetails('de').EXTRAS.find((x) => x.id === 'schweiz').price, /1\.900/);
});

test('Pfeiltasten im Formular springen Preisstufen: jeder Schritt ändert den Preis, auch von einer getippten Zahl aus', () => {
  for (const art of SHOW_ARTS) {
    for (let n = artMin(art); n < DRONES_MAX;) {
      const next = stopStep(art, n, 1);
      assert.ok(next > n && showArtPrice(art, next) > showArtPrice(art, n), `${art} ${n} → ${next}`);
      assert.equal(stopStep(art, next, -1), droneStops(art).filter((s) => s < next).at(-1), `${art} ${next} zurück`);
      n = next;
    }
  }
  assert.equal(stopStep('3d', 220, 1), 250);
  assert.equal(stopStep('3d', 220, -1), 200);
  assert.equal(stopStep('story', 300, 1), 400);
});

test('Paketkarten: Aufpreis je Stufe aus der Preislogik in der Formulierung der früheren Karten', () => {
  assert.deepEqual(addOnStep('2d'), { add: 900, step: 10, upTo: 150 });
  assert.deepEqual(addOnStep('3d'), { add: 4900, step: 50, upTo: null });
  assert.deepEqual(addOnStep('story'), { add: 9900, step: 100, upTo: null });
  for (const art of SHOW_ARTS) { const { add, step } = addOnStep(art); assert.equal(showArtPrice(art, artMin(art) + step) - showArtPrice(art, artMin(art)), add, art); }
  const de = getPackageDetails('de');
  assert.equal(de.addOnLine('SPARK'), '+900 € je 10 Drohnen, bis 150 Drohnen');
  assert.equal(de.addOnLine('HORIZON'), '+4.900 € je 50 Drohnen');
  assert.equal(de.addOnLine('ODYSSEY'), '+9.900 € je 100 Drohnen');
  assert.equal(getPackageDetails('en').addOnLine('ODYSSEY'), '+€9,900 per 100 drones');
});

// Runde 8 (Marc, 03.12.2026): im Formular wieder „Rohaufnahmen“ (wie die Mails), der Konfigurator-Chip bleibt „Foto & Video“
test('Extra film heißt im Formular „Rohaufnahmen“ (wie in den Mails), der Konfigurator-Chip bleibt „Foto & Video“', () => {
  const want = { de: 'Rohaufnahmen', en: 'Raw footage', nl: 'Ruwe beelden' };
  for (const locale of ['de', 'en', 'nl']) {
    const t = createTranslator(locale), film = getPackageDetails(locale).EXTRAS.find((x) => x.id === 'film');
    assert.equal(film.short, want[locale], locale);
    assert.equal(film.short, t('packageDetails.rawFootage'), locale); // dieselbe Bezeichnung wie die Mails (EXTRA_LABEL)
    assert.match(t('contactform.guidePriceFilmIncluded'), new RegExp(want[locale], 'i'), locale);
    assert.doesNotMatch(t('contactform.guidePriceFilmIncluded'), /Foto|Photo/i, locale);
  }
  assert.equal(createTranslator('de')('preise.up.film'), 'Foto & Video'); // bewusst abweichend, siehe Bericht Runde 8
  assert.equal(createTranslator('de')('contactform.addExtras'), 'Extras wie Express oder Indoor-Show');
  for (const locale of ['en', 'nl']) assert.match(createTranslator(locale)('contactform.addExtras'), /express.*indoor/i, locale);
});

test('Himmel über dem Formular: jede Art hat die Figur ihres Pakets mit seiner Drohnenzahl (Ring, Kugel, Torus)', () => {
  assert.deepEqual(SHOW_ARTS.map((a) => SHOW_PACKAGES[ART_TIER[a]].orb), ['ring', 'sphere', 'torus']);
  for (const art of SHOW_ARTS) {
    const { orb, base } = SHOW_PACKAGES[ART_TIER[art]];
    const pts = ORB_SHAPES[orb](base);
    assert.equal(pts.length, base, `${art}: ${orb}`);
    assert.ok(pts.every((p) => p.length === 3 && p.every(Number.isFinite) && Math.hypot(...p) <= 1), `${art}: Punkte im Einheitsraum`);
  }
  // Ring schwenkt, Kugel und Torus drehen sich stetig
  assert.notEqual(orbView('torus', 1).yaw, orbView('torus', 2).yaw);
  assert.ok(Math.abs(orbView('ring', 100).yaw) <= 0.7);
});

// Runde 8 (Marc, 03.12.2026), Option B: Schweiz und International sind zwei Extras
test('Schweiz (+1.900 €) und International (Nicht-EU, nach Anfrage) getrennt: Formular, Konfigurator, Paketdetails, Richtpreis', () => {
  assert.ok(EXTRA_IDS.includes('schweiz') && EXTRA_IDS.includes('international'));
  for (const locale of ['de', 'en', 'nl']) {
    const t = createTranslator(locale), x = getPackageDetails(locale).EXTRAS;
    assert.deepEqual(x.map((e) => e.id), EXTRA_IDS, locale); // jedes Extra hat seine Pill im Formular
    assert.equal(x.find((e) => e.id === 'schweiz').short, t('packageDetails.switzerland'), locale);
    assert.equal(t('preise.up.schweiz'), t('packageDetails.switzerland'), locale); // Konfigurator-Chip = Pill im Formular
    assert.equal(t('preise.x.schweiz.title'), t('packageDetails.switzerland'), locale); // Raster der Preisseite
    assert.equal(t('preise.up.international'), t('packageDetails.international'), locale);
    assert.doesNotMatch(t('preise.up.schweiz'), /Internation/i, locale);
    assert.equal(x.find((e) => e.id === 'international').price, t('packageDetails.priceOnRequest'), locale);
  }
  assert.equal(createTranslator('de')('preise.upDesc.international'), 'Flug in Nicht-EU-Ländern');
  for (const art of SHOW_ARTS) {
    // International kostet nichts Festes: Richtpreis unverändert, Zeile „nach Aufwand“; Schweiz kommt fest dazu
    assert.equal(showBudget(art, artMin(art), ['international']), showArtPrice(art, artMin(art)), art);
    assert.equal(showBudget(art, artMin(art), ['schweiz', 'international']), showArtPrice(art, artMin(art)) + 1900, art);
    assert.deepEqual(extrasBreakdown(['international', 'schweiz'], art), { fixed: [{ id: 'schweiz', amount: 1900 }], included: [], floor: null, effort: ['international'] });
  }
  assert.equal(createTranslator('de')('contactform.guidePriceSwiss', { price: '1.900 €' }), 'Inklusive 1.900 € für die Schweiz.');
});

test('Übergabe Konfigurator → Formular: extras=schweiz,international kommt an; alte Links mit schweiz wählen die Schweiz', () => {
  assert.deepEqual(parseInquiry('extras=schweiz,international,quatsch').extras, ['schweiz', 'international']);
  assert.deepEqual(parseInquiry('extras=schweiz').extras, ['schweiz']); // Bedeutung der ID unverändert (Paketdetails, Preis)
  assert.equal(showBudget('3d', 200, parseInquiry('extras=schweiz').extras), showArtPrice('3d', 200) + SHOW_EXTRAS.schweiz.price.amount);
});

test('Korrekturhinweis kurz: „Eine 3D+ Show beginnt bei 300 Drohnen.“ ohne Nachsatz, für jede Art', () => {
  const de = createTranslator('de');
  assert.equal(de('contactform.dronesRaised', { art: de('preise.artName.story'), n: 300 }), 'Eine 3D+ Show beginnt bei 300 Drohnen.');
  for (const locale of ['de', 'en', 'nl']) {
    const t = createTranslator(locale);
    for (const art of SHOW_ARTS) {
      const text = t('contactform.dronesRaised', { art: t(`preise.artName.${art}`), n: artMin(art) });
      assert.match(text, new RegExp(`${artMin(art)} (Drohnen|drones)\\.$`), `${locale} ${art}: ${text}`);
      assert.doesNotMatch(text, /darum|so we|daarom/, `${locale} ${art}`);
    }
  }
});
