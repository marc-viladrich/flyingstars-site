import { fileURLToPath } from 'node:url';
// PHP-Endpoint des Kontaktformulars (Hetzner, public/api/contact.php) gegen die Pages Function (functions/api/contact.ts):
// dieselben Anfragen an beide, Antworten und Mails müssen übereinstimmen (Status, Kopfzeilen, JSON/HTML, Betreff, Text,
// HTML der Mails, Bilder, Anhänge, Signatur der Ergänzungsmail). Dazu MIME-Aufbau und die erzeugten Daten.
// Braucht PHP ≥ 8.4 (PHP_BIN, sonst `php`); ohne PHP wird der Test übersprungen.
import { money as jsMoney } from '../src/lib/price-core.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import tls from 'node:tls';
import { createHash } from 'node:crypto';
import { contactPost, onRequestGet } from '../functions/api/contact.ts';
import { SmtpRejection } from '../src/server/smtp.mjs';
import { buildMime } from '../src/server/mime.mjs';
import { fromPrice, showQuote, PACKAGE_DRONES, DRONES_START, TIER_IDS, INDOOR_FROM } from '../src/content/price-model.mjs';
import { contactData, serialize, OUTPUT } from './contact-php-data.mjs';
import { isLargeLead } from '../src/server/contact-mails.mjs';
import { LARGE_LEAD_DRONES } from '../src/content/inquiry.mjs';

const PHP = process.env.PHP_BIN || 'php';
const php = spawnSync(PHP, ['-r', 'echo PHP_VERSION;'], { encoding: 'utf8' });
const skip = php.status !== 0 || !/^8\.(?:[4-9]|\d\d)/.test(php.stdout) ? `PHP ≥ 8.4 fehlt (${PHP})` : false;
const harness = fileURLToPath(new URL('./contact-php/harness.php', import.meta.url));
const run = (job) => {
  const result = spawnSync(PHP, ['-d', 'display_errors=stderr', harness], { input: JSON.stringify(job), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (result.status !== 0) throw Error(`PHP: ${result.stderr}${result.stdout.slice(0, 2000)}`);
  return result.stdout;
};

/** Wie run, aber ohne den Event-Loop zu blockieren (für Testserver im selben Prozess). */
const runAsync = (job) => new Promise((resolve, reject) => {
  const child = spawn(PHP, ['-d', 'display_errors=stderr', harness]);
  let out = '', err = '';
  child.stdout.on('data', (d) => { out += d; });
  child.stderr.on('data', (d) => { err += d; });
  child.on('close', (code) => (code === 0 ? resolve(out) : reject(Error(`PHP: ${err}${out}`))));
  child.stdin.end(JSON.stringify(job));
});

const NOW = Date.UTC(2026, 11, 8, 13, 32, 7, 123); // Dienstag, 8. Dezember 2026, 14:32 in Berlin
const ORIGIN = 'https://flyingstars.example';
const KEY = 'test-signing-key-0123456789';
const BASE = { SMTP_HOST: 'smtp.example.test', SMTP_PORT: '587', SMTP_USER: 'team@flyingstars.example', SMTP_PASS: 'geheim', CONTACT_FROM: 'team@flyingstars.example', CONTACT_TO: 'anfragen@flyingstars.example', SITE_NAME: 'FlyingStars' };
const FULL = { ...BASE, CONTACT_BCC: 'kopie@example.test, zweite-kopie@example.test', TURNSTILE_SECRET: 'turnstile-secret', CONTACT_SIGNING_KEY: KEY };
const PASS = { success: true, hostname: 'flyingstars.example' };
const publicFile = (path) => readFileSync(new URL(`../public${path}`, import.meta.url));
const ASSETS = { fetch: async (request) => { try { return new Response(publicFile(new URL(request.url ?? request).pathname)); } catch { return new Response(null, { status: 404 }); } } };

// Echte kleine Bilddateien für die Logo-Anhänge
const PNG = publicFile('/media/mail/logo.png');
const SVG = '<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><!-- Logo --><g><path d="M0 0h10v10z" fill="#f5a73c"/></g></svg>';

const sha = (bytes) => ({ length: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
function normalizeMail({ config, site, mail }) {
  const parts = (list) => list?.map(({ bytes, ...rest }) => ({ ...rest, bytes: bytes?.sha256 ? bytes : sha(Buffer.from(bytes)) }));
  const out = { ...mail, ...(mail.inline ? { inline: parts(mail.inline) } : {}), ...(mail.attachments ? { attachments: parts(mail.attachments) } : {}) };
  for (const key of Object.keys(out)) if (out[key] === undefined) delete out[key];
  return { config: { ...config }, site, mail: out };
}
const HEADERS = ['content-type', 'cache-control', 'location', 'allow', 'content-security-policy', 'x-content-type-options', 'referrer-policy'];
function normalizeResponse(status, headers, body) {
  const head = Object.fromEntries(HEADERS.filter((h) => headers[h] !== undefined && headers[h] !== null).map((h) => [h, headers[h]]));
  let parsed = body;
  if (/json/.test(head['content-type'] ?? '')) {
    parsed = JSON.parse(body);
    if ('requestId' in parsed) { assert.match(parsed.requestId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/); parsed.requestId = '<uuid>'; }
  }
  return { status, headers: head, body: parsed };
}

/** Anfrage als Web-Request (für TS) und als serialisierter Auftrag (für PHP). */
async function both(t, { fields = {}, files = [], multipart = files.length > 0, headers = {}, config = BASE, turnstile = PASS, sendFail = [], method = 'POST', mode = 'raw', rawBody, contentType }) {
  let body;
  if (rawBody !== undefined) body = rawBody;
  else if (method === 'POST') {
    if (multipart) {
      body = new FormData();
      for (const [k, v] of Object.entries(fields)) for (const item of [v].flat()) body.append(k, item);
      for (const [k, name, type, bytes] of files) body.append(k, new File([bytes], name, { type }));
    } else {
      body = new URLSearchParams();
      for (const [k, v] of Object.entries(fields)) for (const item of [v].flat()) body.append(k, item);
    }
  }
  const make = () => new Request(`${ORIGIN}/api/contact`, { method, body, headers: { ...(contentType ? { 'content-type': contentType } : {}), ...headers } });
  const probe = make();
  const raw = method === 'POST' ? Buffer.from(await probe.arrayBuffer()) : Buffer.alloc(0);
  const requestHeaders = Object.fromEntries(probe.headers);
  if (method === 'POST' && !('content-length' in requestHeaders) && headers['content-length'] === undefined) requestHeaders['content-length'] = String(raw.length);

  // TypeScript (Pages Function)
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const original = globalThis.fetch;
  globalThis.fetch = async () => { if (turnstile === 'error') throw Error('Netz'); return Response.json(turnstile); };
  const tsMails = [];
  let tsResponse;
  try {
    tsResponse = method !== 'POST' ? await onRequestGet() : await contactPost(async (smtp, site, mail) => {
      const index = tsMails.push(normalizeMail({ config: smtp, site, mail })) - 1;
      if (sendFail[index] === 'reject') throw new SmtpRejection(550);
      if (sendFail[index] === 'error') throw Error('SMTP timed out');
    })({ request: new Request(`${ORIGIN}/api/contact`, { method, body: method === 'POST' ? raw : undefined, headers: requestHeaders }), env: { ...config, ASSETS } });
  } finally { globalThis.fetch = original; t.mock.timers.reset(); }
  const ts = { ...normalizeResponse(tsResponse.status, Object.fromEntries(tsResponse.headers), await tsResponse.text()), mails: tsMails };

  // PHP
  const out = JSON.parse(run({ op: 'handle', now: NOW, config, turnstile, sendFail, mode, request: { method, url: `${ORIGIN}/api/contact`, headers: requestHeaders, body: raw.toString('base64') } }));
  const phpResult = { ...normalizeResponse(out.status, out.headers, out.body), mails: out.mails.map(normalizeMail) };
  return { ts, php: phpResult };
}

async function same(t, scenario) {
  const { ts, php: p } = await both(t, scenario);
  assert.equal(p.status, ts.status, `Status ${JSON.stringify(p.body).slice(0, 300)}`);
  assert.deepEqual(p.mails.map((m) => m.mail.subject), ts.mails.map((m) => m.mail.subject), 'Betreffzeilen');
  for (const [i, mail] of ts.mails.entries()) {
    for (const key of ['text', 'html']) assert.equal(p.mails[i].mail[key], mail.mail[key], `Mail ${i + 1}: ${key}`);
    assert.deepEqual(p.mails[i], mail, `Mail ${i + 1}`);
  }
  assert.deepEqual(p, ts);
  return ts;
}

const inquiry = {
  name: 'Zoë Müller-Lüdenscheidt', email: 'zoe@example.test', telefon: '+49 (0)209 883 065', firma: 'Stadtwerke Bochum', anlass: 'unternehmen', datum: '2027-06-19', ort: 'Bochum',
  drohnen: '', budget: '', extras: ['film', 'schweiz'], ref: '0123456789ab', locale: 'de', 'form-duration': '4200', website: '',
  message: 'Hallo zusammen,\r\nwir planen ein Sommerfest mit „Lichtshow“ – 3 000 Gäste.\r\n.\r\nViele Grüße 🚀',
};
const DE_FORM = { referer: `${ORIGIN}/kontakt/`, accept: 'application/json' };

test('erzeugte PHP-Daten passen zum Quellstand (node scripts/contact-php-data.mjs)', () => {
  assert.equal(readFileSync(OUTPUT, 'utf8'), serialize(contactData()));
});

test('Anfrage DE mit allen Feldern, Richtwerten, Turnstile, Signatur und Blindkopie: gleiche Antwort und Mails', { skip }, async (t) => {
  const ts = await same(t, { fields: { ...inquiry, 'cf-turnstile-response': 'token' }, headers: { ...DE_FORM, origin: ORIGIN }, config: FULL });
  assert.equal(ts.status, 200);
  assert.equal(ts.mails.length, 2);
  assert.ok(ts.body.followUp?.sig, 'signierte Ergänzungsdaten');
  assert.ok(ts.mails[0].mail.inline?.length === 2 && ts.mails[1].mail.inline?.length === 3, 'Bilder aus dem Release');
});

test('Anfrage EN multipart mit Logo (SVG als ZIP, PNG-Vorschau) und kommagetrennten Extras', { skip }, async (t) => {
  const fields = { ...inquiry, locale: 'en', extras: 'film,indoor,behoerden', drohnen: '45', budget: 'ca. 25.000 €', ref: 'ab0123456789', 'cf-turnstile-response': 'token' };
  const files = [['logo-original', 'Unser Logo.svg', 'image/svg+xml', SVG], ['logo-preview', 'preview.png', 'image/png', PNG]];
  const ts = await same(t, { fields, files, headers: { referer: `${ORIGIN}/en/kontakt/`, accept: 'application/json' }, config: FULL });
  assert.deepEqual(ts.mails[0].mail.attachments.map((a) => a.name), ['logo-original.svg.zip', 'logo-preview.png']);
  // Wie auf Hetzner: PHP hat multipart selbst ausgewertet ($_POST/$_FILES)
  const fallback = await both(t, { fields, files, headers: { referer: `${ORIGIN}/en/kontakt/`, accept: 'application/json' }, config: FULL, mode: 'fallback' });
  assert.deepEqual(fallback.php, fallback.ts);
});

test('NL ohne JavaScript, offenes Datum, Paket aus alten Links, keine Extras: 303 auf die Danke-Seite', { skip }, async (t) => {
  const ts = await same(t, { fields: { name: 'Jan de Vries', email: 'jan@example.test', anlass: 'gemeinden', 'datum-offen': 'ja', paket: 'HORIZON', message: '', locale: 'nl' }, headers: { referer: `${ORIGIN}/nl/kontakt/?text=privat`, accept: 'text/html' } });
  assert.equal(ts.status, 303);
  assert.equal(ts.headers.location, `${ORIGIN}/nl/bedankt/`);
});

// Preismodell 2027 (12.12.2026): Drohnenzahl (leer = Richtwert 200) und Ab-Preis statt Art der Show; alte Formulare schicken
// art oder paket, die zählen als Drohnenzahl des früheren Pakets
test('Drohnenzahl und Ab-Preis: Richtwert, krumme Zahl, Grenzen, Großanfrage, alte Formulare mit Art oder Paket', { skip }, async (t) => {
  for (const change of [{ drohnen: '' }, { drohnen: '455', extras: ['schweiz', 'film'] }, { drohnen: '40', extras: ['schweiz', 'film', 'indoor'] }, { drohnen: '', extras: ['indoor'] }, { drohnen: '50', extras: ['indoor'], stufe: 'detail' }, { drohnen: '100' }, { drohnen: '690' }, { drohnen: '699' }, { drohnen: '700' }, { drohnen: '1000' }, { drohnen: '1500' }, { drohnen: '1501' }, { drohnen: '2500', budget: 'ca. 200.000 €' }, { art: 'story', drohnen: '' }, { art: 'offen', drohnen: '' }, { paket: 'SPARK', drohnen: '' }, { paket: 'ODYSSEY', drohnen: '150' }]) {
    await same(t, { fields: { ...inquiry, ...change, locale: 'nl', ref: '' }, headers: { referer: `${ORIGIN}/nl/kontakt/`, accept: 'application/json' } });
  }
});

// Runde 3 (13.12.2026): Design-Mitsprache (stufe) mit Aufpreis im Ab-Preis, Feedbackschleifen als Anzahl
test('Design-Mitsprache und Feedbackschleifen: gleiche Mails, Ab-Preis mit Aufpreis, gleiche Prüfungen', { skip }, async (t) => {
  for (const change of [
    { stufe: 'gemeinsam', feedbackschleifen: '3', extras: ['feedback', 'film'], drohnen: '300' },
    { stufe: 'detail', drohnen: '' }, { stufe: 'freie-hand', drohnen: '455' }, { extras: ['feedback'] }, { feedbackschleifen: '4', extras: ['feedback'], locale: 'en' },
    // Saisonaufpreis und Frühbucher als eigene Mailzeilen: unter und an der 150er-Grenze, Nebensaison, Hauptsaison unter der Woche
    { drohnen: '140' }, { drohnen: '150', datum: '2027-01-12' }, { drohnen: '150', datum: '2027-07-06', locale: 'en' }, { drohnen: '149', datum: '2027-12-31', locale: 'nl' },
  ]) {
    await same(t, { fields: { ...inquiry, ...change, ref: '' }, headers: { referer: `${ORIGIN}/kontakt/`, accept: 'application/json' } });
  }
  for (const change of [{ stufe: 'gold' }, { feedbackschleifen: '5' }, { feedbackschleifen: 'x' }, { feedbackschleifen: '-1' }]) {
    for (const accept of ['application/json', 'text/html']) await same(t, { fields: { ...inquiry, ...change, ref: '' }, headers: { referer: `${ORIGIN}/kontakt/`, accept } });
  }
  const ns = [100, 200, 455, 1500, 2500];
  for (const tier of TIER_IDS) assert.deepEqual(JSON.parse(run({ op: 'map', fn: 'from_price', args: ns.map((n) => [n, tier]) })), ns.map((n) => fromPrice(n, tier)), tier);
});

test('Großanfrage ab 700 Drohnen (Marc, 12.12.2026): PHP is_large_lead entscheidet wie isLargeLead', { skip }, () => {
  const values = ['690', '699', '700', '701', '1500', '2500', '0700', '', '700.0', '7e2', 'abc'];
  assert.deepEqual(JSON.parse(run({ op: 'map', fn: 'is_large_lead', args: values.map((v) => [v]) })), values.map((v) => isLargeLead(v)));
  assert.deepEqual(values.map((v) => isLargeLead(v)), [false, false, true, true, true, true, true, false, false, false, false]);
  assert.equal(JSON.parse(run({ op: 'map', fn: 'large_lead_drones', args: [[]] }))[0], LARGE_LEAD_DRONES);
});

test('Ab-Preis: PHP from_price rechnet für jede Drohnenzahl ab 100 (ohne Obergrenze) wie fromPrice', { skip }, () => {
  const ns = Array.from({ length: 2901 }, (_, i) => 100 + i);
  assert.deepEqual(JSON.parse(run({ op: 'map', fn: 'from_price', args: ns.map((n) => [n]) })), ns.map((n) => fromPrice(n)));
  assert.deepEqual(JSON.parse(run({ op: 'map', fn: 'from_price', args: [[50], [1200], [2500], [99999]] })), [fromPrice(100), fromPrice(1200), fromPrice(2500), fromPrice(99999)]);
  assert.deepEqual(JSON.parse(run({ op: 'map', fn: 'package_drones', args: [['SPARK'], ['HORIZON'], ['ODYSSEY'], ['offen'], ['']] })), [PACKAGE_DRONES.SPARK, PACKAGE_DRONES.HORIZON, PACKAGE_DRONES.ODYSSEY, DRONES_START, DRONES_START]);
  assert.equal(fromPrice(200), 15800);
  // Saisongrenzen (31.03./01.04., 31.10./01.11., Silvester), Frühbucherfrist (12./13.06.2027) und die Grenze von 150 Drohnen
  const days = ['2026-12-31','2027-01-02','2027-03-31','2027-04-01','2027-06-12','2027-06-13','2027-06-14','2027-10-25','2027-10-31','2027-11-01','2027-12-30','2027-12-31','2027-02-29'];
  for (const tier of TIER_IDS) for (const drones of [101, 140, 149, 150, 200]) {
    const php = JSON.parse(run({op:'map',fn:'show_quote',args:days.map(day=>[drones,tier,day,'2026-12-13'])}));
    const js = days.map(day=>showQuote(drones,tier,day,new Date(2026,11,13)));
    assert.deepEqual(php,js.map(({surcharge,discount,amount,individual})=>({surcharge,discount,amount,individual})),`${tier} ${drones}`);
    assert.deepEqual(JSON.parse(run({op:'map',fn:'from_price',args:days.map(day=>[drones,tier,day,'2026-12-13'])})),js.map(q=>q.amount));
  }
});

test('Prüfungen: gleiche Statuscodes und Meldungen in JSON und als Seite', { skip }, async (t) => {
  const cases = [
    { name: 'x', email: 'ungültig' }, { extras: 'film,Film' }, { anlass: 'unbekannt' }, { datum: '2027-02-30' }, { datum: '2027-2-3' },
    { drohnen: '99' }, { drohnen: '100001' }, { drohnen: '19', extras: 'indoor' }, { drohnen: '60', extras: 'film,indoor' }, { drohnen: '455', extras: ['indoor'] }, { drohnen: '2.5' }, { art: 'story', drohnen: '250' }, { art: '4d' }, { name: 'Bad\u0007Name' }, { message: 'x'.repeat(5001) }, { 'form-duration': '1500' },
    { telefon: '123\r\nBcc: x@example.test' }, { 'datum-offen': 'vielleicht' }, { ref: 'XYZ' }, { paket: 'MEGA' }, { name: '', email: '' }, { website: 'bot' },
  ];
  for (const change of cases) for (const accept of ['application/json', 'text/html']) {
    await same(t, { fields: { ...inquiry, locale: 'nl', ...change }, headers: { referer: `${ORIGIN}/nl/kontakt/`, accept } });
  }
});

// Runde 5 (Marc, 15.12.2026): Indoor fliegt mit 20–50 Drohnen (show-extras.json indoor.drones); beide Endpoints prüfen das,
// leer gilt die kleinste Indoor-Zahl als Richtwert, und der Ab-Preis der Mails beginnt beim Indoor-Einstieg
test('Indoor: Drohnenspanne, Richtwert und Ab-Preis in Pages Function und PHP gleich', { skip }, async (t) => {
  for (const [drohnen, status] of [['20', 200], ['50', 200], ['19', 400], ['51', 400], ['200', 400]]) {
    const ts = await same(t, { fields: { ...inquiry, drohnen, extras: ['indoor'], ref: '' }, headers: DE_FORM });
    assert.equal(ts.status, status, drohnen);
  }
  assert.equal((await same(t, { fields: { ...inquiry, drohnen: '200', extras: ['film'], ref: '' }, headers: DE_FORM })).status, 200, 'ohne Indoor gilt die normale Spanne');
  const ts = await same(t, { fields: { ...inquiry, drohnen: '', extras: ['indoor'], ref: '' }, headers: DE_FORM });
  assert.match(ts.mails[0].mail.text, /20 Drohnen \(Richtwert\)/);
  // Runde 6: Indoor-Basis mit Saison und Frühbucher des Anfragetermins (wie das Formular)
  const quote = showQuote(20, 'freie-hand', inquiry.datum, new Date(2026, 11, 8), { indoor: true });
  assert.ok(quote.discount, 'Frühbucher auch unter 150 Drohnen');
  assert.ok(ts.mails[0].mail.text.includes(`ab ${jsMoney(quote.amount, 'de')}`), jsMoney(quote.amount, 'de'));
});

// Runde 7 (Marc, 15.12.2026): Indoor ist der Einstieg „ab 15.000 € (individuelle Kalkulation)“, unabhängig von Drohnenzahl,
// Paket und Saison; der Frühbucher gilt bei Indoor unabhängig von der Drohnenzahl (discounts.early.indoorAlways)
test('Indoor-Preis und Frühbucher: PHP show_quote rechnet wie showQuote mit {indoor}, Mails nennen „ab 15.000 € (individuelle Kalkulation)“', { skip }, async (t) => {
  const days = ['', '2027-01-12', '2027-05-08', '2027-06-13', '2027-07-03', '2027-12-31'];
  for (const tier of TIER_IDS) for (const drones of [20, 30, 49, 50]) {
    const php = JSON.parse(run({ op: 'map', fn: 'show_quote', args: days.map((day) => [drones, tier, day, '2026-12-13', true]) }));
    const js = days.map((day) => showQuote(drones, tier, day || null, new Date(2026, 11, 13), { indoor: true }));
    assert.deepEqual(php, js.map(({ surcharge, discount, amount, individual }) => ({ surcharge, discount, amount, individual })), `${tier} ${drones}`);
    assert.ok(js.some((q) => q.discount), 'Frühbucher-Termin dabei');
  }
  for (const change of [{ drohnen: '30', stufe: 'gemeinsam' }, { drohnen: '20', datum: '2027-07-03' }, { drohnen: '45', datum: '2027-05-08', stufe: 'detail', locale: 'en' }]) {
    const ts = await same(t, { fields: { ...inquiry, ...change, extras: ['indoor'], ref: '' }, headers: DE_FORM });
    assert.equal(ts.status, 200);
  }
  const ts = await same(t, { fields: { ...inquiry, drohnen: '30', stufe: 'gemeinsam', extras: ['indoor'], ref: '' }, headers: DE_FORM });
  assert.ok(ts.mails[0].mail.text.includes(`ab ${jsMoney(INDOOR_FROM, 'de')} (individuelle Kalkulation)`), ts.mails[0].mail.text.slice(0, 400));
  assert.ok(ts.mails[1].mail.text.includes('(individuelle Kalkulation)'), 'Bestätigung');
  assert.ok(!/Hochsaison/.test(ts.mails[0].mail.text.split('Frühbucher')[0].split('Show')[1] ?? ''), 'kein Saison-Aufpreis bei Indoor');
});

// Runde 7 (Marc, 15.12.2026): „Noch nicht festgelegt“ unter dem Drohnenfeld; die Anfrage meldet „Drohnenzahl offen“, auch wenn
// ohne JavaScript noch eine Zahl im Feld steht, der Ab-Preis gilt für die kleinste Zahl der Auswahl
test('Drohnenzahl offen: Pages Function und PHP gleich, Mails „Drohnenzahl offen“, ungültiger Wert abgelehnt', { skip }, async (t) => {
  for (const fields of [{ drohnen: '', 'drohnen-offen': 'ja' }, { drohnen: '300', 'drohnen-offen': 'ja' }, { drohnen: '', 'drohnen-offen': 'ja', extras: ['indoor'] }, { drohnen: '', 'drohnen-offen': 'ja', locale: 'en' }]) {
    const ts = await same(t, { fields: { ...inquiry, ref: '', ...fields }, headers: DE_FORM });
    assert.equal(ts.status, 200, JSON.stringify(fields));
    assert.match(ts.mails[0].mail.text, /Drohnenzahl offen/);
    assert.doesNotMatch(ts.mails[0].mail.text, /\d+ Drohnen/);
  }
  const ts = await same(t, { fields: { ...inquiry, ref: '', drohnen: '', 'drohnen-offen': 'ja' }, headers: DE_FORM });
  assert.ok(ts.mails[0].mail.text.includes(`ab ${jsMoney(showQuote(100, 'freie-hand', inquiry.datum, new Date(2026, 11, 8)).amount, 'de')}`));
  assert.match(ts.mails[1].mail.text, /Drohnenzahl offen/);
  assert.equal((await same(t, { fields: { ...inquiry, ref: '', 'drohnen-offen': 'vielleicht' }, headers: DE_FORM })).status, 400);
});

test('Anfragerahmen: Herkunft, Inhaltstyp, Größe, doppelte Felder, fremde Dateien, GET', { skip }, async (t) => {
  await same(t, { fields: inquiry, headers: { ...DE_FORM, origin: 'https://evil.example' } });
  await same(t, { rawBody: '{"name":"x"}', contentType: 'application/json', headers: DE_FORM });
  await same(t, { fields: inquiry, headers: { ...DE_FORM, 'content-length': '70000' } });
  await same(t, { fields: { ...inquiry, message: 'x'.repeat(70_000) }, headers: DE_FORM });
  await same(t, { fields: { ...inquiry, name: ['A', 'B'] }, headers: DE_FORM });
  await same(t, { fields: inquiry, files: [['anhang', 'x.png', 'image/png', PNG]], headers: DE_FORM });
  await same(t, { fields: inquiry, files: [['logo-original', 'x.png', 'image/png', 'kein png']], headers: { ...DE_FORM, accept: 'text/html' } });
  await same(t, { method: 'GET', headers: DE_FORM });
});

test('Versand: nicht eingerichtet, abgelehnt, unbestätigt, Bestätigung gescheitert', { skip }, async (t) => {
  await same(t, { fields: inquiry, headers: DE_FORM, config: {} });
  await same(t, { fields: inquiry, headers: { ...DE_FORM, accept: 'text/html' }, config: {} });
  await same(t, { fields: inquiry, headers: DE_FORM, sendFail: ['reject'] });
  await same(t, { fields: inquiry, headers: { ...DE_FORM, accept: 'text/html' }, sendFail: ['error'] });
  await same(t, { fields: inquiry, headers: DE_FORM, sendFail: [null, 'reject'] });
  await same(t, { fields: inquiry, headers: DE_FORM, config: { ...BASE, SMTP_PORT: '25' } });
});

test('Turnstile: Token fehlt, falscher Hostname, Dienst nicht erreichbar', { skip }, async (t) => {
  await same(t, { fields: inquiry, headers: DE_FORM, config: FULL });
  await same(t, { fields: { ...inquiry, 'cf-turnstile-response': 'token' }, headers: DE_FORM, config: FULL, turnstile: { success: true, hostname: 'evil.example' } });
  await same(t, { fields: { ...inquiry, 'cf-turnstile-response': 'token' }, headers: DE_FORM, config: FULL, turnstile: { success: false } });
  await same(t, { fields: { ...inquiry, 'cf-turnstile-response': 'token' }, headers: DE_FORM, config: FULL, turnstile: 'error' });
});

test('Herkunftsantwort: ohne Bezug, im Verlauf, mit signierten Daten aus beiden Endpoints, verändert, ohne Auswahl', { skip }, async (t) => {
  const thanks = { referer: `${ORIGIN}/danke/`, accept: 'application/json' };
  await same(t, { fields: { kind: 'quelle', quelle: 'linkedin', locale: 'de' }, headers: thanks });
  await same(t, { fields: { kind: 'quelle', quelle: 'andere', 'quelle-text': 'Messe in Essen', ref: '0123456789ab', anlass: 'unternehmen', datum: '2027-06-19', locale: 'en' }, headers: { ...thanks, accept: 'text/html' } });
  await same(t, { fields: { kind: 'quelle', quelle: 'ki', 'quelle-text': 'Rest', ref: '0123456789ab', anlass: 'unbekannt' }, headers: thanks });
  await same(t, { fields: { kind: 'quelle', locale: 'nl' }, headers: thanks });
  await same(t, { fields: { kind: 'quelle', quelle: 'ki', name: 'x' }, headers: thanks });
  // Signierte Anfragedaten aus der ersten Antwort (gleiche Uhr): beide Endpoints signieren gleich und prüfen gleich
  const first = await both(t, { fields: { ...inquiry, 'cf-turnstile-response': 'token' }, headers: DE_FORM, config: FULL });
  assert.deepEqual(first.php.body.followUp, first.ts.body.followUp, 'gleiche Signatur');
  const { data, at, sig } = first.ts.body.followUp;
  const source = { kind: 'quelle', quelle: 'empfehlung', ref: inquiry.ref, anlass: inquiry.anlass, datum: inquiry.datum, anfrage: data, 'anfrage-zeit': at, 'anfrage-sig': sig };
  const full = await same(t, { fields: source, headers: thanks, config: FULL });
  assert.match(full.mails[0].mail.subject, /^Re: Neue Anfrage · /);
  assert.match(full.mails[0].mail.text, /Ergänzt · Wo habt ihr von uns gehört\? Persönliche Empfehlung/);
  await same(t, { fields: { ...source, 'anfrage-sig': sig.replace(/^./, (c) => (c === 'A' ? 'B' : 'A')) }, headers: thanks, config: FULL });
});

test('MIME-Aufbau: Kopfzeilen, Q-Kodierung, quoted-printable, Bilder, Anhänge, Verlauf', { skip }, async (t) => {
  const mail = {
    from: { email: 'team@flyingstars.example', name: 'FlyingStars – Formular' }, to: 'zoe@example.test', replyTo: { email: 'zoe@example.test', name: 'Zoë "Z" Müller' },
    subject: 'Re: Neue Anfrage · Unternehmen · 19. Juni 2027 · sehr langer Betreff mit Ümläuten, damit er umbrechen muss',
    text: 'Zeile 1\n.Punkt\n' + 'ä'.repeat(60) + ' \nEnde', html: '<p>Hallo =?</p>\r\n<p>' + 'x'.repeat(200) + '</p>',
    inline: [{ cid: 'logo', name: 'logo.png', type: 'image/png', bytes: new Uint8Array(PNG) }],
    attachments: [{ name: 'logo-original.svg.zip', type: 'application/zip', bytes: new Uint8Array(Buffer.from(SVG)) }],
    headers: ['Auto-Submitted: auto-replied', 'X-Bad: ü'], thread: { id: '0123456789ab', reply: true },
  };
  let n = 0;
  t.mock.method(crypto, 'randomUUID', () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`);
  t.mock.timers.enable({ apis: ['Date'], now: NOW });
  const expected = buildMime(mail);
  t.mock.timers.reset();
  const b64 = (list) => list.map((p) => ({ ...p, bytes: Buffer.from(p.bytes).toString('base64') }));
  assert.equal(run({ op: 'mime', now: NOW, mail: { ...mail, inline: b64(mail.inline), attachments: b64(mail.attachments) } }), expected);
});

test('Formate ohne intl: Datum, Eingang, Geld', { skip }, () => {
  const call = (fn, ...args) => JSON.parse(run({ op: 'eval', fn, args }));
  assert.equal(call('format_date', '2027-06-19', 'en'), new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date('2027-06-19T00:00:00Z')));
  assert.equal(call('format_date', '2028-02-29', 'nl'), 'dinsdag 29 februari 2028');
  assert.equal(call('money', 1015900, 'en'), '€1,015,900');
  assert.equal(call('money', 15900, 'nl'), '€ 15.900');
  // Feedback-Dokument K21 (12.12.2026): Deutsch mit Punkt auch vierstellig; PHP-Mail und Seite (price-core money) schreiben gleich.
  assert.equal(call('money', 7900, 'de'), '7.900 €');
  assert.equal(call('money', 15900, 'de'), '15.900 €');
  for (const locale of ['de', 'en', 'nl']) for (const amount of [900, 6102.15, 6461.1, 1900, 7900, 9999, 10000, 18700, 1015900]) assert.equal(call('money', amount, locale), jsMoney(amount, locale), `${locale} ${amount}`);
  assert.equal(call('team_subject', 'Hochzeit', '2027-01-05'), 'Neue Anfrage · Hochzeit · 5. Januar 2027');
});

test('SMTP über PHP-Streams: implizites TLS, AUTH LOGIN, mehrzeilige Antworten, Punkt-Stuffing, Ablehnung', { skip }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'fs-smtp-'));
  const cert = spawnSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost', '-keyout', join(dir, 'key.pem'), '-out', join(dir, 'cert.pem')], { encoding: 'utf8' });
  if (cert.status !== 0) return; // ohne openssl kein Testzertifikat
  const received = [];
  const server = tls.createServer({ key: readFileSync(join(dir, 'key.pem')), cert: readFileSync(join(dir, 'cert.pem')) }, (socket) => {
    let buffer = '', data = false;
    socket.write('220 test ESMTP\r\n');
    socket.on('data', (chunk) => {
      buffer += chunk;
      let end;
      while ((end = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, end); buffer = buffer.slice(end + 2);
        if (data) { if (line === '.') { data = false; socket.write('250 queued\r\n'); } else received.push(line); continue; }
        received.push(line);
        if (/^EHLO/.test(line)) socket.write('250-test\r\n250-SIZE 1000\r\n250 AUTH LOGIN\r\n');
        else if (line === 'AUTH LOGIN') socket.write('334 VXNlcm5hbWU6\r\n');
        else if (line === Buffer.from('user@example.test').toString('base64')) socket.write('334 UGFzc3dvcmQ6\r\n');
        else if (line === Buffer.from('pass').toString('base64')) socket.write('235 ok\r\n');
        else if (/^MAIL FROM/.test(line)) socket.write('250 ok\r\n');
        else if (line === 'RCPT TO:<blocked@example.test>') socket.write('550 no\r\n');
        else if (/^RCPT TO/.test(line)) socket.write('250 ok\r\n');
        else if (line === 'DATA') { data = true; socket.write('354 go\r\n'); }
        else if (line === 'QUIT') { socket.end('221 bye\r\n'); }
      }
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const config = { host: 'localhost', port: server.address().port, user: 'user@example.test', pass: 'pass', from: 'team@example.test', recipients: ['a@example.test', 'b@example.test'], cafile: join(dir, 'cert.pem') };
  try {
    const sent = JSON.parse(await runAsync({ op: 'smtp', config, message: 'Subject: x\n\n.Punkt\nEnde' }));
    assert.equal(sent.ok, true, JSON.stringify(sent));
    assert.deepEqual(received.filter((l) => /^(RCPT|MAIL|DATA|\.)/.test(l)), ['MAIL FROM:<team@example.test>', 'RCPT TO:<a@example.test>', 'RCPT TO:<b@example.test>', 'DATA', '..Punkt']);
    assert.ok(!sent.log.join('\n').includes(Buffer.from('pass').toString('base64')), 'Mitschrift ohne Passwort');
    const rejected = JSON.parse(await runAsync({ op: 'smtp', config: { ...config, recipients: ['blocked@example.test'] }, message: 'x' }));
    assert.deepEqual([rejected.ok, rejected.error, rejected.code], [false, 'FlyingStars\\Contact\\SmtpRejection', 550]);
  } finally { server.close(); }
});
