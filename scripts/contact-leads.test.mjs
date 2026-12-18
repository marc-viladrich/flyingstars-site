import { fileURLToPath } from 'node:url';
// Anfragen-Zähler des PHP-Kontaktformulars (public/api/_lib/leads.php): eine CSV-Zeile je versendeter Anfrage, ohne
// personenbezogene Daten, Monatsdatei nach Europe/Berlin, Ordner 700/Dateien 600, nie bei Herkunftsantworten, im
// Testmodus oder nach gescheitertem Versand, und ein Schreibfehler stört den Versand nicht.
// Braucht PHP ≥ 8.4 (PHP_BIN), sonst übersprungen. docs/monatsbericht.md
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PHP = process.env.PHP_BIN || 'php';
const php = spawnSync(PHP, ['-r', 'echo PHP_VERSION;'], { encoding: 'utf8' });
const skip = php.status !== 0 || !/^8\.(?:[4-9]|\d\d)/.test(php.stdout) ? `PHP ≥ 8.4 fehlt (${PHP})` : false;
const harness = fileURLToPath(new URL('./contact-php/harness.php', import.meta.url));
const run = (job) => {
  const result = spawnSync(PHP, ['-d', 'display_errors=stderr', harness], { input: JSON.stringify(job), encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (result.status !== 0) throw Error(`PHP: ${result.stderr}${result.stdout.slice(0, 2000)}`);
  return JSON.parse(result.stdout);
};
const call = (fn, ...args) => run({ op: 'eval', fn, args });

test('Zeile je Anfrage: Monatsdatei nach Berliner Zeit, Kopfzeile einmal, Rechte 700/600, nur feste IDs', { skip }, () => {
  const root = mkdtempSync(join(tmpdir(), 'fs-leads-'));
  const dir = join(root, 'leads');
  try {
    // 31.12.2026 23:30 UTC ist in Berlin schon der 1. Januar
    assert.equal(call('lead_record', dir, { at: Date.UTC(2026, 11, 31, 23, 30), occasion: 'privat', locale: 'de', bucket: '200-399', suggested: true }), true);
    assert.equal(call('lead_record', dir, { at: Date.UTC(2026, 11, 31, 22, 59), occasion: 'konzerte-festivals', locale: 'nl', bucket: '700+', suggested: false }), true);
    assert.equal(call('lead_record', dir, { at: Date.UTC(2026, 11, 31, 22, 0), occasion: 'Max Mustermann, max@example.test', locale: 'de', bucket: 'offen' }), true);
    assert.deepEqual(readdirSync(dir).sort(), ['.since', '2026-12.csv', '2027-01.csv']);
    assert.equal(readFileSync(join(dir, '2027-01.csv'), 'utf8'), 'zeit,anlass,sprache,drohnen,richtwert\n2027-01-01T00:30:00+01:00,privat,de,200-399,1\n');
    assert.equal(readFileSync(join(dir, '2026-12.csv'), 'utf8'), 'zeit,anlass,sprache,drohnen,richtwert\n2026-12-31T23:59:00+01:00,konzerte-festivals,nl,700+,0\n2026-12-31T23:00:00+01:00,,de,offen,0\n', 'freier Text landet nie in der Datei');
    assert.equal(readFileSync(join(dir, '.since'), 'utf8'), '2027-01-01\n', 'erster Zähltag');
    assert.equal(statSync(dir).mode & 0o777, 0o700);
    for (const f of readdirSync(dir)) assert.equal(statSync(join(dir, f)).mode & 0o777, 0o600, f);
    assert.deepEqual(call('leads_read', dir, '2026-12', ''), [['2026-12-31T23:59:00+01:00', 'konzerte-festivals', 'nl', '700+', '0'], ['2026-12-31T23:00:00+01:00', '', 'de', 'offen', '0']]);
    assert.deepEqual(call('leads_read', dir, '2026-12', '2027-01-01'), []);
    assert.deepEqual(call('leads_read', dir, '2026-11', ''), [], 'fehlende Datei');
    assert.equal(call('leads_since', dir), '2027-01-01');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('nicht beschreibbare Ablage: false, keine Ausnahme; Größenklassen', { skip }, () => {
  assert.equal(call('lead_record', '/dev/null/fs-leads', { at: Date.UTC(2026, 11, 18), occasion: 'privat', locale: 'de', bucket: '<200' }), false);
  assert.deepEqual(run({ op: 'map', fn: 'drone_bucket', args: [['80'], ['199'], ['200'], ['399'], ['400'], ['699'], ['700'], ['1500'], [''], ['300', true]] }),
    ['<200', '<200', '200-399', '200-399', '400-699', '400-699', '700+', '700+', 'offen', 'offen']);
});

const ORIGIN = 'https://flyingstars.example';
const CONFIG = { SMTP_HOST: 'smtp.example.test', SMTP_PORT: '587', SMTP_USER: 'team@flyingstars.example', SMTP_PASS: 'geheim', CONTACT_FROM: 'team@flyingstars.example', CONTACT_TO: 'anfragen@flyingstars.example', SITE_NAME: 'FlyingStars' };
const post = (fields, { config = CONFIG, record = 'capture', sendFail, referer = `${ORIGIN}/kontakt/` } = {}) => {
  const body = new URLSearchParams(fields).toString();
  return run({ op: 'handle', now: Date.UTC(2026, 11, 18, 12), config, record, sendFail, request: { method: 'POST', url: `${ORIGIN}/api/contact`, headers: { 'content-type': 'application/x-www-form-urlencoded', 'content-length': String(body.length), referer, accept: 'application/json' }, body: Buffer.from(body).toString('base64') } });
};
const INQUIRY = { name: 'Jan', email: 'jan@example.test', message: 'Hallo', locale: 'de', 'form-duration': '4200', website: '', anlass: 'privat', drohnen: '450' };

test('Endpoint zählt versendete Anfragen, nicht Herkunftsantworten, Testmodus oder gescheiterten Versand', { skip }, () => {
  const sent = post(INQUIRY);
  assert.equal(sent.status, 200);
  assert.deepEqual(sent.leads, [{ at: Date.UTC(2026, 11, 18, 12), occasion: 'privat', locale: 'de', bucket: '400-699', suggested: false }]);
  assert.doesNotMatch(JSON.stringify(sent.leads), /Jan|example\.test|Hallo/);

  const suggested = post({ ...INQUIRY, drohnen: '', anlass: '', locale: 'en' }, { referer: `${ORIGIN}/en/kontakt/` });
  assert.equal(suggested.status, 200);
  assert.deepEqual(suggested.leads.map((l) => [l.occasion, l.locale, l.bucket, l.suggested]), [['', 'en', '200-399', true]], 'Richtwert 200 bei leerem Feld');

  const open = post({ ...INQUIRY, drohnen: '', 'drohnen-offen': 'ja' });
  assert.equal(open.status, 200, open.body);
  assert.equal(open.leads[0].bucket, 'offen');

  const source = post({ kind: 'quelle', locale: 'de', quelle: 'suchmaschine', ref: '' }, { referer: `${ORIGIN}/danke/` });
  assert.equal(source.status, 200);
  assert.equal(source.mails.length, 1);
  assert.deepEqual(source.leads, [], 'Herkunftsantwort zählt nicht');

  const testMode = post(INQUIRY, { config: { ...CONFIG, CONTACT_TEST_MODE: 'true' } });
  assert.equal(testMode.status, 200);
  assert.deepEqual(testMode.leads, [], 'Testmodus (und damit jede Preview) zählt nicht');

  const failed = post(INQUIRY, { sendFail: ['reject'] });
  assert.equal(failed.status, 502);
  assert.deepEqual(failed.leads, [], 'nicht angenommene Anfrage zählt nicht');

  const broken = post(INQUIRY, { record: 'throw' });
  assert.equal(broken.status, 200, 'Zählfehler stört den Versand nicht');
  assert.equal(broken.mails.length, 2);
});

test('Ablage: Standard neben der Konfiguration, CONTACT_LEADS_DIR, off, nie auf Previews', { skip }, () => {
  assert.equal(call('leads_dir', {}, '/usr/home/x/flyingstars/config/contact.php'), '/usr/home/x/flyingstars/leads');
  assert.equal(call('leads_dir', { CONTACT_LEADS_DIR: '/srv/leads' }, '/a/b/c.php'), '/srv/leads');
  assert.equal(call('leads_dir', { CONTACT_LEADS_DIR: 'off' }, '/a/b/c.php'), null);
});
