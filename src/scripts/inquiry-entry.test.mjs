import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { occasionForPath, occasionHref, menuOccasions } from '../content/occasions.mjs';
import { localizedHref, LOCALES } from '../i18n/routing.mjs';
import { parseInquiry } from '../content/inquiry.mjs';
import { contactPost } from '../../functions/api/contact.ts';

test('Geteilte Anlass-Seiten behalten den Einstieg ohne Sprung zum Formular', () => {
  for (const locale of LOCALES) for (const { id, href } of menuOccasions(locale)) {
    const target = new URL(localizedHref(occasionHref(id, { prefill: true }), locale), 'https://site.example');
    assert.equal(target.pathname, localizedHref(href, locale));
    assert.equal(target.hash, '');
    const fallback = occasionForPath(target.pathname, locale);
    assert.equal(parseInquiry(target.searchParams).anlass ?? fallback, id);
    if (fallback === id) assert.equal(target.search, '');
  }
});

const php = process.env.PHP_BIN || 'php';
const skip = spawnSync(php, ['-r', 'exit(PHP_VERSION_ID >= 80400 ? 0 : 1);']).status !== 0;
function run(name, job) {
  const path = fileURLToPath(new URL('../../scripts/' + name + '/harness.php', import.meta.url));
  const result = spawnSync(php, [path], { input: JSON.stringify(job), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

test('Nur der Vergleich markiert die Team-Mail. Freitext bleibt leer, Dokument ist optional.', async () => {
  const env = { SMTP_HOST: 'smtp.example.test', SMTP_PORT: '465', SMTP_USER: 'u', SMTP_PASS: 'p', CONTACT_FROM: 'form@example.test', CONTACT_TO: 'team@example.test' };
  const url = 'https://site.example.test/api/contact';
  for (const anliegen of ['', 'vergleich', 'unbekannt']) {
    const body = new URLSearchParams({ name: 'Test', email: 'test@example.test', anlass: 'agenturen', anliegen, ort: 'Köln', 'datum-offen': 'ja' });
    const check = (mails) => {
      assert.equal(mails.length, 2);
      assert.equal(mails[0].text.includes('Anliegen: Angebotsvergleich'), anliegen === 'vergleich');
      assert.doesNotMatch(mails[1].text, /Angebotsvergleich/);
    };
    const mails = [];
    const request = new Request(url, { method: 'POST', body, headers: { accept: 'application/json' } });
    const headers = Object.fromEntries(request.headers);
    await contactPost(async (_config, _site, mail) => { mails.push(mail); })({ request, env });
    check(mails);
    if (!skip) {
      const result = run('contact-php', { op: 'handle', now: Date.now(), config: env, request: {
        method: 'POST', url, headers, body: Buffer.from(body.toString()).toString('base64'),
      } });
      check(result.mails.map(({ mail }) => mail));
    }
  }
});

test('Bericht zeigt beide Klickwege und erklärt die Grenzen der Zuordnung', { skip }, () => {
  const fathom = JSON.parse(readFileSync(new URL('../../scripts/monthly-report/fixtures/fathom-2027-02.json', import.meta.url), 'utf8'));
  const { mail } = run('monthly-report', { op: 'report', month: '2027-02', now: '2027-03-01T06:00:00Z', fathom, leadsDir: 'off' });
  assert.match(mail.text, /Klicks im Konfigurator: 9\nKlicks in der festen Leiste: 4/);
  for (const part of [mail.html, mail.text]) {
    assert.match(part, /Bestätigungsmails/);
    assert.match(part, /Direkte E-Mails und Anrufe fehlen/);
    assert.match(part, /Eine Person kann mehrfach zählen/);
  }
});
