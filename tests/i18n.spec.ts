import { localizedHref } from '../src/i18n/routing.mjs';
import {contact as CONTACT} from '../src/content/contact.mjs';
import { test, expect } from '@playwright/test';
import { mockTurnstile } from './helpers/turnstile';
import { createTranslator } from '../src/i18n/ui.mjs';

test.beforeEach(async ({ page }) => {
  if (process.env.CONSENT_TEST_ENABLED !== '1') return;
  await page.goto('/');
  await page.locator('.cm').getByRole('button', { name: 'Ablehnen', exact: true }).click();
  await expect(page.locator('.cm')).toBeHidden();
});

const aboutHeadings = {
  en: {
    values: 'What we stand for These values always fly with us',
    team: 'Our team Everything from a single source',
    location: 'Location At home in NRW',
    places: ['Office', 'Head office'],
  },
  nl: {
    values: 'Waar we voor staan Deze waarden vliegen altijd mee',
    team: 'Ons team Alles uit één hand',
    location: 'Locatie Thuis in NRW',
    places: ['Kantoor', 'Hoofdkantoor'],
  },
};

for (const locale of ['en', 'nl'] as const) {
  const t = createTranslator(locale);
  test(`${locale}: language metadata, localized mobile pricing and about content`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(localizedHref('/drohnenshow-preise/', locale));
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    for (const language of ['de', 'en', 'nl', 'x-default']) {
      await expect(page.locator(`head link[rel=alternate][hreflang="${language}"]`)).toHaveCount(1);
    }
    await expect(page.locator('#cfg-upload')).toHaveCount(0);
    await expect(page.locator('#cfg-drones')).toBeVisible();
    await expect(page.locator('#cfg-text')).toBeVisible();
    await page.setViewportSize({ width: 390, height: 900 });

    const pricing = page.locator('[data-price-tiers]');
    const tabs = pricing.locator('.mtabs label');
    await expect(tabs).toHaveCount(3);
    for (const [i,id] of ['freie-hand','gemeinsam','detail'].entries()) {
      await tabs.nth(i).click();
      await expect(tabs.nth(i).locator('input')).toBeChecked();
      await expect(pricing.locator('#pakete-'+id)).toBeVisible();
      await expect(pricing.locator('.tier-actions a:visible')).toHaveAttribute('href',new RegExp('stufe='+id));
    }

    const included = page.locator('#inklusive');
    const services = included.locator('.ig .ic:not(.inc-note)');
    await expect(services).toHaveCount(7);
    await expect(services.getByRole('heading')).toHaveText([
      ...['design', 'tech', 'permit', 'safety', 'insurance', 'crew'].map(key => t(`preise.inc.${key}`)),
      t('preise.incItem.flightTitle'),
    ]);
    const note = included.locator('.ig .inc-note');
    await expect(note).toHaveCount(1);
    await expect(note.getByRole('heading', { name: t('preise.incNoteTitle'), exact: true })).toBeVisible();
    await expect(note.locator('p')).toHaveText(t('preise.incNote'));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

    await page.goto(localizedHref('/ueber-uns/', locale));
    const about = aboutHeadings[locale];
    await expect(page.locator('#haltung').getByRole('heading', { name: about.values, exact: true })).toBeVisible();
    await expect(page.locator('#team').getByRole('heading', { name: about.team, exact: true })).toBeVisible();
    const location = page.locator('#standort');
    await expect(location.getByRole('heading', { name: about.location, exact: true })).toBeVisible();
    await expect(location.locator('.loc-map .loc-pin')).toHaveCount(2);
    await expect(location.locator('.loc-places .loc-label')).toHaveText(about.places);

    // Die Standortkarte auf „Über uns“ zeigt die Adressen. Das Sicherheitsdiagramm steht auf der Startseite.
    await page.goto(`/${locale}/`);
    const site = page.locator('#sicherheit.ls-site');
    await expect(site.locator('.st-tips > li')).toHaveCount(5);
    await expect(site.locator('.st-who')).toHaveCount(0);
    await expect(site.locator('svg[role="img"]')).toHaveAccessibleName(t('landingsite.outdoorTitle'));
    for (const route of ['drohnenshow-hochzeit', 'drohnenshow-indoor']) {
      await page.goto(localizedHref(`/${route}/`, locale));
      const map = page.locator('.ls-site').first();
      await expect(map.locator('.st-tips > li')).toHaveCount(5);
      await expect(map.locator('svg[role="img"]')).toHaveAccessibleName(t(route === 'drohnenshow-indoor' ? 'landingsite.indoorTitle' : 'landingsite.outdoorTitle'));
      // Die Nummern erscheinen erst nach der Eintrittsanimation der Karte.
      await map.locator('[data-st-map]').scrollIntoViewIfNeeded();
      const hotspot = map.locator('[data-hot]').first();
      await expect(hotspot).toBeVisible();
      await hotspot.click();
      await expect(hotspot).toHaveAttribute('aria-expanded', 'true');
      await expect(map.locator('.st-tips > li.on')).toBeVisible();
      await hotspot.press('Escape');
      await expect(hotspot).toHaveAttribute('aria-expanded', 'false');
      await expect(map.locator('.st-tips > li.on')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    }
    expect(errors).toEqual([]);
  });

  test(`${locale}: enquiry keeps drohnen, extras, original values and truthful delivery notice`, async ({ page }) => {
    await mockTurnstile(page);
    let submitted = '';
    await page.route('**/api/contact', async route => {
      submitted = route.request().postData() || '';
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, state: 'not-configured' }) });
    });
    await page.goto(localizedHref('/kontakt/?drohnen=250&extras=express&text=Hello&show=Custom#anfrage', locale));
    await expect(page.locator('#f-drohnen')).toHaveValue('250');
    await expect(page.locator('input[name=art]')).toHaveCount(0);
    await expect(page).not.toHaveURL(/[?&](text|show)=/);
    await page.locator('label').filter({ has: page.locator('input[name=anlass][value=unternehmen]') }).click();
    await page.locator('#f-ort').fill('Osnabrück');
    await page.locator('[data-date-open]').check();
    await page.locator('[data-next]').click();
    await expect(page.locator('#inquiry-form .privacy-line')).toHaveText(t('contactform.privacyConsent').replace(/[[\]]/g, ''));
    await expect(page.locator(`#inquiry-form a[href$="${localizedHref('/datenschutz/', locale)}"]`)).toHaveAttribute('href', localizedHref('/datenschutz/', locale));
    await page.locator('#f-name').fill('Integration Test');
    await page.locator('#f-mail').fill('test@example.test');
    await page.locator('button[type=submit]').click();
    await expect(page.locator('[data-form-status]')).toHaveText(t('contact.formDeliveryHasNotBeenSetUpYetNothingWas',{email:CONTACT.email}));
    for (const value of [locale, '250', 'express']) expect(submitted).toContain(value);
    // Runde 4: ?show=/?text= füllen die Nachricht nicht mehr
    for (const value of ['Custom', 'Hello']) expect(submitted).not.toContain(value);
    await expect(page.locator('#f-name')).toHaveValue('Integration Test');
  });
}

test('Language switch keeps page, query and hash and is keyboard accessible', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/en/contact/?paket=offen#anfrage');
  // Sprachwahl öffnet per Fokus wie „Anlässe“ (Runde 20c): Knopf fokussieren, dann den Link wählen
  const button = page.locator('.nav .lang-btn');
  const link = page.locator('.nav .language-switch a[hreflang=nl]');
  await expect(link).toHaveAttribute('href', /\/nl\/contact\/\?paket=offen#anfrage$/);
  await expect(link).toBeHidden();
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(link).toBeVisible();
  await link.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/nl\/contact\/\?paket=offen#anfrage$/);
  await expect(page.locator('input[name=locale]')).toHaveValue('nl');
});

for (const locale of ['en-GB', 'nl-BE']) {
  test.describe(`Homepage URLs with ${locale} browser preferences`, () => {
    test.use({ locale });
    test('The requested homepage keeps its language, query and fragment', async ({ page }) => {
      await page.goto('/');
      await expect(page).toHaveURL('/');
      await expect(page.locator('html')).toHaveAttribute('lang', 'de');
      // An existing tab may still contain the language stored by an older release.
      await page.addInitScript(() => sessionStorage.setItem('flyingstars:language', navigator.language.slice(0, 2)));
      for (const [path, lang] of [['/', 'de'], ['/en/', 'en'], ['/nl/', 'nl']]) {
        const url = path + '?utm_source=test#faq';
        const response = await page.goto(url);
        expect(response?.status()).toBe(200);
        expect(response?.request().redirectedFrom()).toBeNull();
        await expect(page).toHaveURL(url);
        await expect(page.locator('html')).toHaveAttribute('lang', lang);
      }
    });
  });
}
