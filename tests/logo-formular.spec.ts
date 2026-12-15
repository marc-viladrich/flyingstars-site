import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test, expect, type Page } from '@playwright/test';
import { mockTurnstile } from './helpers/turnstile';

// Marc, 15.12.2026: das eigene Logo kommt im zweiten Schritt der Anfrage mit („+ Logo“ nach dem Freitext), nicht mehr über
// den Konfigurator. Gespeichert und gesendet wird es wie bisher (logo-inquiry.mjs, Feld logo-original).
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M10 10H90V90H10Z" fill="none" stroke="#ff0000" stroke-width="5"/></svg>';
test.use({ reducedMotion: 'reduce' });

async function withServer(run: (endpoint: string, posts: Buffer[]) => Promise<void>) {
  const posts: Buffer[] = [];
  // ein echter lokaler Empfänger: WebKits Routing liefert Dateiteile nicht in postDataBuffer() (tests/logo-attachment.spec.ts)
  const server = createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const chunks: Buffer[] = []; for await (const chunk of req) chunks.push(Buffer.from(chunk));
    posts.push(Buffer.concat(chunks));
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ ok: true, state: 'sent', requestId: 'test-id' }));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try { await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}/api/contact`, posts); }
  finally { server.closeAllConnections(); await new Promise<void>((resolve) => server.close(() => resolve())); }
}

async function toStep2(page: Page, endpoint: string) {
  await mockTurnstile(page);
  await page.goto('/kontakt/#anfrage');
  const form = page.locator('#inquiry-form');
  await form.locator('[name=ort]').click(); // lädt das Formularmodul (contact.ts setzt has-opt)
  await expect(form).toHaveClass(/has-opt/);
  await form.locator('label:has([name=anlass][value=unternehmen])').click();
  await form.locator('[name=ort]').fill('Osnabrück');
  await form.locator('[data-date-open]').check();
  await form.locator('#f-drohnen').fill('200');
  await form.locator('#f-drohnen').press('Enter'); // Drohnenzahl bestätigt (Runde 7: „Weiter“ erst danach)
  await form.evaluate((el, url) => { (el as HTMLFormElement).action = url; }, endpoint);
  await expect(async () => {
    await form.locator('[data-next]').click();
    await expect(form.locator('[name=name]')).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
  await form.locator('[name=name]').fill('Logo Test');
  await form.locator('[name=email]').fill('test@example.test');
  return form;
}

test('Anfrage ohne Logo: kein Logo im ersten Schritt, Versand ohne Dateiteil', async ({ page }) => {
  await withServer(async (endpoint, posts) => {
    const form = await toStep2(page, endpoint);
    await expect(form.locator('[data-step]').first().locator('[data-logo-inquiry], #f-logo')).toHaveCount(0);
    await expect(form.locator('#opt-logo')).toBeHidden();
    await form.locator('button[type=submit]').click();
    await expect.poll(() => posts.length).toBe(1);
    expect(posts[0].toString()).not.toContain('name="logo-original"');
  });
});

test('Anfrage mit Logo aus Schritt 2: wählen, ungültige Datei ablehnen, entfernen, erneut wählen und senden', async ({ page }) => {
  await withServer(async (endpoint, posts) => {
    const form = await toStep2(page, endpoint);
    await form.locator('[data-opt-add=logo]').click();
    const input = form.locator('#f-logo');
    await expect(input).toBeFocused();
    await expect(input).toHaveAccessibleName(/Logo/);
    await expect(form.locator('[data-logo-drop]')).toBeVisible();
    // ungültige Datei: Hinweis, nichts angehängt
    await input.setInputFiles({ name: 'kaputt.png', mimeType: 'image/png', buffer: Buffer.from('fake') });
    await expect(form.locator('#f-logo-err')).not.toBeEmpty();
    await expect(form.locator('[data-logo-inquiry]')).toBeHidden();
    await input.setInputFiles({ name: 'our-logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });
    await expect(form.locator('[data-logo-item=original]')).toContainText('our-logo.svg');
    await expect(form.locator('[data-logo-pick]')).toBeHidden();
    await expect(form.locator('#f-logo-err')).toBeEmpty();
    await expect(form.locator('button[type=submit]')).toHaveText('Anfrage mit Logo senden');
    // × entfernt, der Fokus geht zurück an die Dateiauswahl
    await form.locator('.logo-att-x').click();
    await expect(form.locator('[data-logo-inquiry]')).toBeHidden();
    await expect(input).toBeFocused();
    await input.setInputFiles({ name: 'our-logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });
    await expect(form.locator('[data-logo-item=original]')).toContainText('our-logo.svg');
    await form.locator('button[type=submit]').click();
    await expect.poll(() => posts.length).toBe(1);
    const body = posts[0].toString();
    expect(body).toContain('name="logo-original"; filename="our-logo.svg"');
    expect(body).toContain(svg);
    expect(body).not.toContain('name="logo-preview"');
    await expect(form.locator('[data-logo-inquiry]')).toBeHidden();
    expect(await page.evaluate(() => sessionStorage.getItem('flyingstars:logo-inquiry'))).toBeNull();
  });
});
