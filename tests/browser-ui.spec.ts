import { expect, test, type Page } from '@playwright/test';
import { createTranslator } from '../src/i18n/ui.mjs';
import { fromPrice } from '../src/content/price-model.mjs';
import { startingPrice } from '../src/lib/price.mjs';

const consent = (page: Page) => page.locator('.cm');
const article = '/blog/2025-01-14-wie-funktioniert-drohnenshow-drohne/';

for (const locale of ['de', 'en'] as const) {
  test(`${locale}: Browser-Übersetzungen für Shows, Consent, Artikel, Kontakt und 404`, async ({ page }) => {
    test.setTimeout(90_000);
    const t = createTranslator(locale);
    const prefix = locale === 'de' ? '' : '/en';
    const problems: string[] = [];
    page.on('pageerror', error => problems.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error' || /Missing .* UI message|UI-Wörterbuch/.test(message.text())) problems.push(message.text());
    });
    // Entfernte Medien sind für die Prüfung der Browser-Texte nicht erforderlich.
    await page.route('**/*', route => {
      if (new URL(route.request().url()).hostname === '127.0.0.1') return route.continue();
      return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' });
    });

    await page.goto(`${prefix}/`);
    const config = page.locator('#consent-config');
    if (process.env.CONSENT_TEST_ENABLED === '1') await expect(config).toHaveCount(1);
    if (await config.count()) {
      await expect(consent(page)).toBeVisible();
      await consent(page).getByRole('button', { name: t('consent.reject'), exact: true }).click();
      await expect(consent(page)).toBeHidden();
    }
    const teaser = page.locator('[data-cft-root]').first();
    await teaser.scrollIntoViewIfNeeded();
    await expect(teaser.locator('canvas')).toHaveAttribute('data-points', /[1-9]\d*/);
    await page.locator('#warum-drohnen').scrollIntoViewIfNeeded();
    await expect(page.locator('canvas.hm-folge')).toHaveAttribute('data-points', /[1-9]\d*/);

    await page.goto(`${prefix}/drohnenshow-preise/#konfigurator`);
    await expect(page.locator('#cfg-field')).toHaveAttribute('data-points', /[1-9]\d*/);
    await page.locator('#cfg-occasion label[data-occasion="hochzeit"]').click();
    await expect(page.locator('#cfg-occasion input:checked')).toHaveValue('hochzeit');
    // Preismodell 2027: keine Show-Art mehr; der Regler sagt Drohnenzahl und Ab-Preis in der Sprache der Seite an
    await page.locator('#cfg-drones').focus();
    await page.keyboard.press('End');
    await expect(page.locator('#cfg-drones')).toHaveAttribute('aria-valuetext', t('showConfigurator.valueDronesValue', { v0: (1000).toLocaleString(locale === 'en' ? 'en-GB' : 'de-DE'), v1: startingPrice(fromPrice(1000), locale) }));
    await expect(page.locator('#cfg-meta')).toHaveText(t('showconfigurator.priceNote'));
    await page.locator('#cfg-text').fill('Anna & Ben');
    await page.locator('#cfg-text').press('Enter');
    await expect(page.locator('#cfg-text-budget')).toHaveText(/^[89] (?:von|of) /);
    await page.locator('#cfg-occasion label[data-occasion="logo"]').click();
    // 08.12.2026: Logo-Schaufenster statt Konverter, in der Sprache der Seite
    await expect(page.locator('#cfg-showcase')).toBeVisible();
    await expect(page.locator('#cfg-sc-cta')).toHaveText(t('logoShowcase.cta'));
    await expect(page.locator('#cfg-sc-filters label').nth(2)).toHaveText(t('logoShowcase.filter.city'));
    await expect(page.locator('#cfg')).toHaveAttribute('data-showcase', 'flyingstars', { timeout: 15_000 });
    await expect(page.locator('#cfg-sc-badge')).toHaveText(t('logoShowcase.badge.real'));

    await page.goto(`${prefix}/drohnenshow-hochzeit/`);
    await expect(page.locator('[data-lh-show] canvas')).toHaveAttribute('role', 'img', { timeout: 15_000 });
    await expect(page.locator('[data-lh-art]')).toHaveText(/2D|3D/);

    await page.goto(prefix + article);
    const contents = page.locator('.post-toc');
    await contents.locator('summary').click();
    await expect(contents.getByRole('link').first()).toBeVisible();

    await page.goto(`${prefix}/kontakt/#anfrage`);
    const next = page.locator('#inquiry-form [data-next]');
    // Runde 7: vor der Drohnenzahl ist „Weiter“ aria-disabled (für Playwright nicht „enabled“), ein Tipp prüft trotzdem die
    // sichtbaren Angaben zuerst
    await expect(next).toHaveAttribute('aria-disabled', 'true');
    await next.click({ force: true });
    await expect(page.locator('[data-err-for="anlass"]')).toHaveText(t('contact.pleaseChooseAnOccasion'));

    await page.goto(locale === 'de' ? '/404.html' : '/en/404/');
    await expect(page.locator('[data-chopper] h1')).toContainText(t('404.headline'));
    expect(problems).toEqual([]);
  });
}
