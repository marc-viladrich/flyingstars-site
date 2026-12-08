import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, expect } from '@playwright/test';
import { localizedHref } from '../src/i18n/routing.mjs';

const [url, mode] = process.argv.slice(2);
// --full: eine Anfrage mit Logo, in der alles ausgefüllt ist (Datum, Show-Art, Drohnen, Budget, alle Extras, Telefon,
// Firma, Nachricht) – zeigt beide Mails vollständig.
if (!url || (mode && !['--with-logo', '--without-logo', '--full'].includes(mode))) {
  console.error('Usage: node scripts/kontakt-e2e.mjs <url> [--with-logo|--without-logo|--full]');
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
  const full = mode === '--full';
  for (const withLogo of mode === '--with-logo' || full ? [true] : mode === '--without-logo' ? [false] : [false, true]) {
    const page = await browser.newPage({ reducedMotion: 'reduce' });
    if (withLogo) {
      await page.goto(at('/drohnenshow-preise/?drohnen=200#konfigurator'));
      await expect(page.locator('#cfg-field')).toHaveAttribute('data-points', /[0-9]+/);
      await page.locator('#cfg-file').setInputFiles({
        name: 'test-logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(logo),
      });
      // 08.12.2026: das Logo wird nicht mehr umgerechnet, es hängt nur noch als Datei an der Anfrage
      await expect(page.locator('#cfg-upload')).toHaveClass(/has-logo/);
      if (full) {
        // Extras wählt man im Konfigurator; die Anfrage übernimmt sie
        const toggle = page.locator('#cfg-up-toggle');
        if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        for (const box of await page.locator('[name=upgrade]').all()) {
          const value = await box.getAttribute('value');
          const label = page.locator(`label:has([name=upgrade][value=${value}])`).first();
          if (await label.isVisible()) { await label.click(); await expect(box).toBeChecked(); }
        }
      }
      await page.locator('#cfg-cta').click();
      await expect(page.locator('[data-logo-item=original]')).toContainText('test-logo.svg');
      await expect(page.locator('[data-logo-item=preview]')).toHaveCount(0);
    } else {
      await page.goto(at('/kontakt/'));
    }
    const form = page.locator('#inquiry-form');
    await form.locator('label:has([name=anlass][value=unternehmen])').click();
    await form.locator('[name=ort]').fill(full ? 'Schloss Paffendorf, Bergheim' : 'Osnabrück');
    if (full) {
      const reveal = (locator) => locator.evaluate((el) => el.closest('details')?.setAttribute('open', ''));
      const next = new Date(Date.now() + 200 * 864e5).toISOString().slice(0, 10);
      await form.locator('[name=datum]').fill(next);
      await reveal(form.locator('[name=art][value=story]'));
      await form.locator('label:has([name=art][value=story])').click();
      await form.locator('[name=drohnen]').fill('400');
      await form.locator('[name=budget]').fill('ca. 45.000 €');
      await expect(form.locator('[name=extras]:checked')).not.toHaveCount(0);
    } else {
      await form.locator('[data-date-open]').check();
    }
    await form.locator('[data-next]').click();
    await form.locator('[name=name]').fill(full ? 'Anna Beispiel' : `Testperson ${withLogo ? 'mit Logo' : 'ohne Logo'}`);
    await form.locator('[name=email]').fill(replyTo);
    if (full) {
      for (const [toggle, field, value] of [['tel', 'telefon', '0171 2345678'], ['firma', 'firma', 'Beispiel Events GmbH']]) {
        const add = form.locator(`[data-opt-add=${toggle}]`);
        if (await add.getAttribute('aria-expanded') === 'false') await add.click();
        await form.locator(`[name=${field}]`).fill(value);
      }
    }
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
