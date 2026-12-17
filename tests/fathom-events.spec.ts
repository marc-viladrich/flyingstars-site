import { test, expect, type Page } from '@playwright/test';

// Fathom-Events (src/scripts/track.ts) im Build mit Tracking-ID. Das Fathom-Skript wird durch einen Stub ersetzt,
// der die Eventnamen sammelt. Linkklicks werden per preventDefault angehalten, damit die Seite stehen bleibt.
const enabled = process.env.CONSENT_TEST_ENABLED === '1';
const STUB = 'window.fathom={trackEvent:function(n){(window.__fe=window.__fe||[]).push(n)}};';
const events = (page: Page) => page.evaluate(() => (window as any).__fe ?? []);
// Nur Links anhalten: ein preventDefault auf einem Label würde auch das Anwählen des Anlasses verhindern
const hold = (page: Page) => page.evaluate(() => window.addEventListener('click', (e) => { if ((e.target as Element).closest('a')) e.preventDefault(); }, true));
const leave = (page: Page) => page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide')));

test.describe('Fathom-Events', () => {
  test.skip(!enabled, 'Requires an explicitly configured build');
  // Chromium und WebKit (pagehide/visibilitychange verhalten sich verschieden); Mobilprofile prüft der eigene Test unten
  test.skip(({ isMobile }) => isMobile, 'Desktop-Abläufe');

  test.beforeEach(async ({ page }) => {
    await page.context().route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === '127.0.0.1') return route.continue();
      if (url.hostname === 'cdn.usefathom.com') return route.fulfill({ status: 200, contentType: 'application/javascript', body: STUB });
      if (url.hostname === 'www.googletagmanager.com') return route.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.google_tag_manager={};' });
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    });
  });

  test('Klicks, Formularstart, FAQ und Ausstieg auf der Startseite', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await hold(page);
    await page.locator('header.nav [data-track="cta_header"]').click();
    await page.locator('#anfrage a[href^="tel:"], footer a[href^="tel:"]').first().dispatchEvent('click');
    await page.locator('#inquiry-form #f-ort').focus();
    await page.locator('label').filter({ has: page.locator('input[name=anlass][value=unternehmen]') }).click();
    const faq = page.locator('details[data-faq]').nth(1);
    const id = await faq.getAttribute('data-faq');
    await faq.locator('summary').click();
    await leave(page);
    await expect.poll(() => events(page)).toEqual(expect.arrayContaining([
      'cta_header', 'contact_phone', 'form_start', 'form_occasion_corporate', `faq_${id!.replace(/-/g, '_')}`, 'form_abandon_step_1',
    ]));
    const all: string[] = await events(page);
    expect(all.filter((name) => name.startsWith('exit_') || name.startsWith('scroll_'))).toHaveLength(1);
    expect(all.find((name) => name.startsWith('exit_'))).toBeTruthy();
    // Ohne Einwilligung kein dataLayer, also auch kein GA4-Weg
    expect(await page.evaluate(() => (window as any).dataLayer)).toBeUndefined();
  });

  test('bestätigte Anfrage zählt mit Anlass, ohne Abbruch und ohne Eingaben', async ({ page }) => {
    await page.goto('/kontakt/', { waitUntil: 'networkidle' });
    await page.locator('label').filter({ has: page.locator('input[name=anlass][value=privat]') }).click();
    await page.locator('#f-ort').fill('Geheimort 12345');
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('flyingstars:lead-confirmed', { detail: { requestId: '12345678-1234-4123-8123-123456789abc' } })));
    await leave(page);
    const all: string[] = await events(page);
    expect(all).toEqual(expect.arrayContaining(['form_start', 'form_occasion_private', 'lead_sent', 'lead_occasion_private']));
    expect(all.some((name) => name.startsWith('form_abbruch'))).toBe(false);
    expect(all.join(' ')).not.toMatch(/geheim|12345|@/i);
  });

  test('Konfigurator und Scrolltiefe auf der Preisseite', async ({ page }) => {
    await page.goto('/drohnenshow-preise/', { waitUntil: 'networkidle' });
    const other = page.locator('#cfg-occasion label').nth(1);
    const value = await other.locator('input').getAttribute('value');
    await other.click();
    await leave(page);
    const all: string[] = await events(page);
    expect(all).toEqual(expect.arrayContaining(['config_start', `config_occasion_${({ hochzeit: 'wedding', jubilaeum: 'anniversary', silvester: 'new_year', kultur: 'culture' } as Record<string, string>)[value!] ?? value}`]));
    expect(all.filter((name) => name.startsWith('scroll_'))).toHaveLength(1);
  });
  test('nach Statistik-Einwilligung dieselben Namen im dataLayer, Ausstieg und Lead nur in Fathom', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.locator('.cm').getByRole('button', { name: 'Akzeptieren', exact: true }).click();
    await expect.poll(() => page.evaluate(() => !!(window as any).google_tag_manager)).toBe(true);
    await hold(page);
    await page.locator('header.nav [data-track="cta_header"]').click();
    await page.evaluate(() => window.dispatchEvent(new CustomEvent('flyingstars:lead-confirmed', { detail: { requestId: '12345678-1234-4123-8123-123456789abc' } })));
    await leave(page);
    const pushed: string[] = await page.evaluate(() => ((window as any).dataLayer ?? []).filter((v: any) => v?.event === 'fs_interaction').map((v: any) => v.fs_event));
    expect(pushed).toEqual(['cta_header']);
    expect(await events(page)).toEqual(expect.arrayContaining(['cta_header', 'lead_sent']));
  });
  test('Navigation zählt in allen Sprachen unter der deutschen Pfad-ID', async ({ page }) => {
    for (const path of ['/', '/en/']) {
      await page.goto(path, { waitUntil: 'networkidle' });
      await hold(page);
      const link = page.locator('header.nav nav a[data-nav="/drohnenshow-preise/"]').first();
      await link.click();
      expect(await events(page)).toContain('nav_prices');
    }
  });
});

test.describe('Fathom-Events mobil', () => {
  test.skip(!enabled, 'Requires an explicitly configured build');
  test.skip(({ isMobile }) => !isMobile, 'Mobilprofile');

  test('Menü-CTA und ein Ausstieg beim Verbergen der Seite', async ({ page }) => {
    await page.context().route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === '127.0.0.1') return route.continue();
      if (url.hostname === 'cdn.usefathom.com') return route.fulfill({ status: 200, contentType: 'application/javascript', body: STUB });
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: '' });
    });
    await page.goto('/drohnenshow-hochzeit/', { waitUntil: 'networkidle' });
    await hold(page);
    await page.locator('[data-menu-open]').click();
    await page.locator('[data-track="cta_header_mobile"]').click();
    await page.evaluate(() => { window.scrollTo(0, 2500); window.dispatchEvent(new Event('scroll')); });
    await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
    await leave(page);
    const all: string[] = await events(page);
    expect(all).toEqual(expect.arrayContaining(['menu_mobile_open', 'cta_header_mobile']));
    expect(all.filter((name) => name.startsWith('exit_') || name.startsWith('scroll_'))).toHaveLength(1);
  });
});
