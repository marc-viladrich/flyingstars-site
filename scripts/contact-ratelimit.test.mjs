import { fileURLToPath } from 'node:url';
// Rate-Limit des PHP-Kontaktformulars (public/api/_lib/ratelimit.php): Fenster 5/10 min und 20/Tag, Besucher-IP nur
// über vertrauenswürdige Proxys, IPv6 je /64, Ablage ohne Klartext-IP, und die 429-Antwort im bestehenden
// Fehlerformat (JSON und HTML) für Anfragen und Herkunftsantworten. Braucht PHP ≥ 8.4 (PHP_BIN), sonst übersprungen.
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

test('Fenster: 5 in 10 Minuten, 20 am Tag; abgelehnte Versuche zählen nicht', { skip }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'fs-rate-'));
  try {
    const t0 = 1_800_000_000;
    const admit = (ip, now) => call('rate_admit', dir, ip, now);
    for (let i = 0; i < 5; i++) assert.equal(admit('203.0.113.7', t0 + i), true, `Versand ${i + 1}`);
    assert.equal(admit('203.0.113.7', t0 + 10), false, '6. in 10 Minuten');
    assert.equal(admit('203.0.113.8', t0 + 10), true, 'andere IP unabhängig');
    // Nach 10 Minuten wieder frei, bis 20 am Tag erreicht sind (abgelehnte Versuche oben zählen nicht mit).
    let now = t0 + 601, sent = 5;
    while (sent < 20) { for (let i = 0; i < 5 && sent < 20; i++, sent++) assert.equal(admit('203.0.113.7', now + i), true, `Versand ${sent + 1}`); now += 601; }
    assert.equal(admit('203.0.113.7', now), false, '21. am selben Tag');
    assert.equal(admit('203.0.113.7', t0 + 86_400 + 700), true, 'nach 24 Stunden wieder frei');
    // Ablage: keine IP im Klartext, Schlüssel nur für den Besitzer.
    const files = readdirSync(dir);
    for (const f of files) assert.doesNotMatch(f + readFileSync(join(dir, f), 'utf8'), /203\.0\.113/);
    assert.equal(statSync(join(dir, '.key')).mode & 0o777, 0o600);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('IPv6 zählt je /64; nicht beschreibbare Ablage lässt das Formular offen', { skip }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'fs-rate-'));
  try {
    for (let i = 1; i <= 5; i++) assert.equal(call('rate_admit', dir, `2a02:8109:880:c100::${i}`, 1_800_000_000 + i), true);
    assert.equal(call('rate_admit', dir, '2a02:8109:880:c100:ffff::1', 1_800_000_010), false, 'gleiches /64');
    assert.equal(call('rate_admit', dir, '2a02:8109:880:c101::1', 1_800_000_010), true, 'anderes /64');
    assert.equal(call('rate_admit', '/dev/null/fs-rate', '203.0.113.7', 1_800_000_000), true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Besucher-IP: REMOTE_ADDR, weitergeleitete Kopfzeilen nur von vertrauenswürdigen Proxys', { skip }, () => {
  const server = { REMOTE_ADDR: '198.51.100.1', HTTP_X_FORWARDED_FOR: '1.2.3.4, 203.0.113.9', HTTP_X_REAL_IP: '5.6.7.8' };
  assert.equal(call('client_ip', server, []), '198.51.100.1', 'X-Real-IP/X-Forwarded-For vom Browser zählen nicht');
  assert.equal(call('client_ip', server, ['198.51.100.1']), '203.0.113.9', 'letzter Eintrag vom vertrauenswürdigen Proxy');
  assert.equal(call('client_ip', { ...server, HTTP_X_FORWARDED_FOR: 'kaputt' }, ['198.51.100.1']), '198.51.100.1');
});

const ORIGIN = 'https://flyingstars.example';
const CONFIG = { SMTP_HOST: 'smtp.example.test', SMTP_PORT: '587', SMTP_USER: 'team@flyingstars.example', SMTP_PASS: 'geheim', CONTACT_FROM: 'team@flyingstars.example', CONTACT_TO: 'anfragen@flyingstars.example', SITE_NAME: 'FlyingStars' };
const post = (fields, headers, admit) => {
  const body = new URLSearchParams(fields).toString();
  return run({ op: 'handle', now: Date.UTC(2026, 11, 8, 12), config: CONFIG, admit, request: { method: 'POST', url: `${ORIGIN}/api/contact`, headers: { 'content-type': 'application/x-www-form-urlencoded', 'content-length': String(body.length), ...headers }, body: Buffer.from(body).toString('base64') } });
};
const INQUIRY = { name: 'Jan', email: 'jan@example.test', message: 'Hallo', locale: 'de', 'form-duration': '4200', website: '' };

test('429 im bestehenden Fehlerformat, ohne Versand, auch für die Herkunftsantwort', { skip }, () => {
  const json = post(INQUIRY, { referer: `${ORIGIN}/kontakt/`, accept: 'application/json' }, [false]);
  assert.equal(json.status, 429);
  assert.equal(json.mails.length, 0);
  assert.equal(json.headers['content-type'], 'application/json; charset=utf-8');
  assert.equal(json.headers['cache-control'], 'no-store');
  assert.deepEqual(JSON.parse(json.body), { ok: false, detail: 'Von eurem Anschluss kamen gerade zu viele Anfragen. Bitte versucht es später erneut oder schreibt direkt per E-Mail.' });

  const html = post({ ...INQUIRY, locale: 'en' }, { referer: `${ORIGIN}/en/kontakt/`, accept: 'text/html' }, [false]);
  assert.equal(html.status, 429);
  assert.match(html.headers['content-type'], /^text\/html/);
  assert.match(html.body, /data-status="429">Too many enquiries/);

  const source = post({ kind: 'quelle', locale: 'de', quelle: 'suchmaschine', ref: '' }, { referer: `${ORIGIN}/danke/`, accept: 'application/json' }, [false]);
  assert.equal(source.status, 429, 'Herkunftsantwort ohne Turnstile ist ebenfalls begrenzt');
  assert.equal(source.mails.length, 0);

  const allowed = post(INQUIRY, { referer: `${ORIGIN}/kontakt/`, accept: 'application/json' }, [true]);
  assert.equal(allowed.status, 200);
  assert.equal(allowed.mails.length, 2, 'Teammail und Bestätigung zählen als ein Versand');
});
