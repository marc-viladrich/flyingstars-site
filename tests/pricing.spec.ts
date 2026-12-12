import { test, expect } from '@playwright/test';
import { PRICE_MODEL, fromPrice, type TierId } from '../src/content/price-model.mjs';
import { money } from '../src/lib/price-core.mjs';
import { startingPrice } from '../src/lib/price.mjs';
import { createTranslator } from '../src/i18n/ui.mjs';
const t = createTranslator('de');
// Preismodell 2027 (12.12.2026): statt drei Festpaketen erklärt die Seite den Preis (Formel), zeigt drei Design-Stufen als
// Karten (Anker #pakete bleibt) und Beispielpreise mit Stufen-Schalter. Zahlen aus src/content/price-model.json.
const TIERS = PRICE_MODEL.tiers.map((x) => ({ ...x, name: t(`preise.tier.${x.id}.name`) }));

const pricing = '/drohnenshow-preise/';
test.use({reducedMotion:'reduce'});

test('Preisseite erklärt den Preis: Formel, drei Design-Stufen mit Anfrage-Link, Beispielpreise mit Stufen-Schalter', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(pricing);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Erstellt das Paket, das eure Geschichte erzählt/);
  await expect(page.locator('#konfigurator #cfg-field')).toBeVisible();
  const formula = page.locator('#preis');
  await expect(formula).toContainText(money(PRICE_MODEL.base.price, 'de'));
  await expect(formula).toContainText(money(PRICE_MODEL.perDrone, 'de'));
  for (const [index, tier] of TIERS.entries()) {
    const card = page.locator(`#pakete article[data-mtab="${index}"]`);
    await expect(card.getByRole('heading', { name: tier.name, includeHidden: true })).toHaveCount(1);
    await expect(card.locator('.p b')).toHaveText(tier.surcharge ? `+${money(tier.surcharge, 'de')}` : money(0, 'de'));
    const href = new URL((await card.getByRole('link').first().getAttribute('href'))!, page.url());
    expect(href.pathname).toBe(pricing);
    expect(href.hash).toBe('#anfrage');
    expect(href.searchParams.get('show')).toBe(t('preise.tier.summary', { name: tier.name }));
    expect(href.searchParams.has('paket')).toBe(false);
  }
  await expect(page.locator('#pakete .is-rec')).toHaveCount(1);
  await expect(page.locator('#pakete .is-rec')).toContainText(t('preise.tier.gemeinsam.name'));
  // Beispielpreise: eine Zeile je Beispiel, Link in den Konfigurator, Ab-Preis der gewählten Stufe (Start: Gemeinsam)
  const rows = page.locator('#beispielpreise tbody tr');
  await expect(rows).toHaveCount(PRICE_MODEL.examples.length);
  const check = async (tier: TierId) => {
    for (const [i, n] of PRICE_MODEL.examples.entries()) {
      await expect(rows.nth(i).locator('a[data-cfg-drones]')).toHaveAttribute('href', `${pricing}?drohnen=${n}#konfigurator`);
      await expect(rows.nth(i).locator('.px-from')).toHaveText(startingPrice(fromPrice(n, tier), 'de'));
    }
  };
  await check('gemeinsam');
  await page.locator('#beispielpreise .px-tiers label').filter({ hasText: t('preise.tier.freie-hand.name') }).click();
  await check('freie-hand');
  await page.locator('#beispielpreise .px-tiers label').filter({ hasText: t('preise.tier.detail.name') }).click();
  await check('detail');
  expect(errors).toEqual([]);
});

test('Fragen zum Preis nennen die Anzahlung laut Fragebogen (40 %)', async ({ page }) => {
  await page.goto(pricing);
  const faq = page.locator('#preisfragen');
  const payment = faq.locator('details').filter({hasText: 'Wie funktioniert die Bezahlung?'});
  await payment.locator('summary').press('Enter');
  await expect(payment).toHaveAttribute('open', '');
  await expect(payment.getByText(/40 %/)).toBeVisible();
  await expect(page.locator('body')).not.toContainText('30 %');
});

test('Design-Stufe direkt anfragen und im Preisformular wiederfinden', async ({ page, isMobile }) => {
  await page.goto(pricing);
  const detail = t('preise.tier.detail.name');
  if (isMobile) await page.locator('#pakete .mtabs').getByText(detail, { exact: true }).click();
  await page.getByRole('link', { name: t('preise.tier.enquire', { name: detail }) }).click();
  await expect(page).toHaveURL(url => url.pathname === pricing && url.hash === '#anfrage');
  // die Stufe steht im Nachrichtenentwurf; Drohnenzahl (Platzhalter 200) und Budget bleiben offen
  const form = page.locator('#inquiry-form');
  await expect(form.locator('[name=drohnen]')).toHaveValue('');
  await expect(form.locator('[name=drohnen]')).toHaveAttribute('placeholder', '200');
  await expect(form.locator('[data-drones-price]')).toHaveText(startingPrice(fromPrice(200), 'de'));
  await expect(form.locator('[name=budget]')).toHaveValue('');
  expect(await form.locator('[name=message]').inputValue()).toContain(t('preise.tier.summary', { name: detail }));
});

test('Gewählte Extras landen vorbelegt im Preisformular', async ({ page }) => {
  await page.goto(pricing);
  const bar = page.locator('[data-extras-bar]');
  await expect(bar).toBeHidden();
  const toggle = (id: string) => page.locator('.xc', { has: page.locator(`#x-${id}`) }).click();
  await toggle('express');
  await toggle('schweiz');
  await expect(page.locator('[data-extras]').getByRole('checkbox', { name: 'Express', exact: true })).toBeChecked();
  await expect(bar).toBeVisible();
  // die Leiste nennt die Extras in der Reihenfolge der Seite (Preismodell 2027: Schweiz vor Express)
  await expect(bar).toContainText('2 Extras in eurer Anfrage: Schweiz, Express');
  await toggle('schweiz');
  await expect(bar).toContainText('1 Extra in eurer Anfrage: Express');
  await bar.getByRole('link', { name: 'Show mit diesen Extras anfragen' }).click();
  await expect(page).toHaveURL(url => url.pathname === pricing && url.searchParams.get('extras') === 'express' && url.hash === '#anfrage');
  const form = page.locator('#inquiry-form');
  await expect(form.getByRole('checkbox', { name: 'Express', exact: true })).toBeChecked();
  await expect(form.getByRole('checkbox', { name: 'Schweiz', exact: true })).not.toBeChecked();
});

test.describe('ohne JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('Alle Design-Stufen und Beispielpreise bleiben lesbar, die Anfrage-Links erreichbar', async ({ page, isMobile }) => {
    await page.goto(pricing);
    const cards = page.locator('#pakete article');
    for (const [index, tier] of TIERS.entries()) {
      if (isMobile) await page.locator('#pakete .mtabs').getByText(tier.name, { exact: true }).click();
      const card = cards.nth(index);
      await expect(card).toBeVisible();
      await expect(card.locator('.p b')).toHaveText(tier.surcharge ? `+${money(tier.surcharge, 'de')}` : money(0, 'de'));
      await expect(card.getByRole('link', { name: t('preise.tier.enquire', { name: tier.name }) })).toBeVisible();
    }
    // ohne Skript zeigt CSS je Zelle nur den Wert der gewählten Stufe (Start: Gemeinsam)
    const first = page.locator('#beispielpreise tbody tr').first();
    await expect(first.locator('.px-v:visible')).toHaveCount(1);
    await expect(first.locator('.px-v:visible .px-from')).toHaveText(startingPrice(fromPrice(PRICE_MODEL.examples[0], 'gemeinsam'), 'de'));
  });
});
