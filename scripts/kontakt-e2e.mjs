import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, expect } from '@playwright/test';
import { localizedHref } from '../src/i18n/routing.mjs';

const [url, mode] = process.argv.slice(2);
if (!url || (mode && !['--with-logo', '--without-logo'].includes(mode))) {
  console.error('Usage: node scripts/kontakt-e2e.mjs <url> [--with-logo|--without-logo]');
  process.exit(1);
}
const origin = new URL(url).origin;
const logo = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M10 10H90V90H10Z" fill="none" stroke="#ff0000" stroke-width="5"/></svg>';
// Lesbare Kennung des Laufs (Marc: kein ISO-Zeitstempel als Name in der Mail)
const tag = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Europe/Berlin' }).format(new Date()).replace(' um ', ', ');
const replyTo = process.env.CONTACT_E2E_REPLY_TO ?? 'formular-test@example.test';
// Sprache der Testanfrage (de, en, nl): prüft die Eingangsbestätigung in dieser Sprache
const locale = process.env.CONTACT_E2E_LOCALE ?? 'de';
const at = (path) => origin + localizedHref(path, locale);
const browser = await chromium.launch();

async function submit(page, form, label) {
  const [response] = await Promise.all([
    page.waitForResponse((response) =>
      response.url() === origin + '/api/contact' && response.request().method() === 'POST'),
    form.locator('button[type=submit]').click(),
  ]);
  const result = await response.json();
  assert.equal(result.state, 'sent', `${label}: HTTP ${response.status()} ${result.detail ?? result.state}`);
  return result;
}

try {
  for (const withLogo of mode === '--with-logo' ? [true] : mode === '--without-logo' ? [false] : [false, true]) {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    if (withLogo) {
      await page.goto(at('/drohnenshow-preise/?drohnen=200#konfigurator'));
      await expect(page.locator('#cfg-field')).toHaveAttribute('data-points', /[0-9]+/);
      await page.locator('#cfg-file').setInputFiles({
        name: 'test-logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(logo),
      });
      await expect(page.locator('#cfg-logo-n')).toHaveText(/[1-9][0-9]+/, { timeout: 90_000 });
      await page.locator('#cfg-use-logo').click();
      await page.locator('#cfg-cta').click();
      await expect(page.locator('[data-logo-item=original]')).toContainText('test-logo.svg');
      await expect(page.locator('[data-logo-item=preview] img')).toBeVisible();
    } else {
      await page.goto(at('/kontakt/'));
    }
    const form = page.locator('#inquiry-form');
    await form.locator('label:has([name=anlass][value=unternehmen])').click();
    await form.locator('[name=ort]').fill('Osnabrück');
    await form.locator('[data-date-open]').check();
    await form.locator('[data-next]').click();
    await form.locator('[name=name]').fill(`Testperson ${withLogo ? 'mit Logo' : 'ohne Logo'}`);
    await form.locator('[name=email]').fill(replyTo);
    const messageToggle = form.locator('[data-opt-add=msg]');
    if (await messageToggle.getAttribute('aria-expanded') === 'false') await messageToggle.click();
    await form.locator('[name=message]').fill(
      `Hallo FlyingStars, mit dieser Testanfrage (${tag}) prüfen wir die Zustellung des Kontaktformulars. ` +
      'Die Angaben zur Veranstaltung sind Beispieldaten. Ihr müsst auf diese Nachricht nicht antworten.',
    );
    // Respect the application's two-second honeypot timing check.
    await delay(2100);
    const inquiry = await submit(page, form, 'Anfrage');
    assert.match(inquiry.requestId, /^[0-9a-f-]{36}$/);
    await page.waitForURL(/\/danke\/$/);
    const source = page.locator('[data-source-form]');
    await source.locator('label:has([name=quelle][value=andere])').click();
    await source.locator('[name=quelle-text]').fill(`Für den Formular-Test ${tag} haben wir die Website direkt geöffnet.`);
    const ref = await source.locator('[name=ref]').inputValue();
    assert.match(ref, /^[0-9a-f]{12}$/);
    await submit(page, source, 'Herkunftsantwort');
    await expect(source.locator('.thanks-done')).toBeVisible();
    console.log(JSON.stringify({ tag, withLogo, ref, accepted: 2 }));
    await page.close();
  }
} finally {
  await browser.close();
}
