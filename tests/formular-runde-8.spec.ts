// Anfrageformular Runde 8 (Marc, 03.12.2026): Hinweis auf den Konfigurator für alle, die viel herumprobieren, und das
// LED-Display bei „Weiß ich noch nicht“. Doku: docs/anfrageformular-runde-8.md, docs/himmel.md.
import { test, expect, type Page } from '@playwright/test';
import { createTranslator } from '../src/i18n/ui.mjs';
const t = createTranslator('de');
const form = '#inquiry-form';
const ARTS = ['2D', '3D', '3D+'];

async function open(page: Page, url = '/kontakt/') {
  await page.goto(url);
  await page.locator(form).scrollIntoViewIfNeeded();
  await page.locator(`${form}.has-extras-toggle`).waitFor({ state: 'attached' }); // Formular-Skript geladen
}
/** Der Himmel hört erst nach seinem Start auf das Formular (erstes Bild im Fenster). */
const skyReady = (page: Page) => page.locator('.hm-own-form[data-himmel]').waitFor({ state: 'attached', timeout: 15_000 });
const pickArt = (page: Page, k: number) => page.locator(form).getByText(ARTS[k % 3], { exact: true }).click();

test('Hinweis auf den Konfigurator: ab der 12. Änderung, einmal je Sitzung, Fokus bleibt, per Tastatur schließbar', async ({ page }) => {
  await open(page);
  for (let k = 0; k < 11; k++) await pickArt(page, k);
  await page.locator('.ask-steps').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-unsure]')).toHaveCount(0);
  await pickArt(page, 11);
  await page.locator('.ask-steps').scrollIntoViewIfNeeded();
  const hint = page.locator('[data-unsure]');
  await expect(hint).toContainText(t('contactform.unsureText'));
  await expect(hint.getByRole('link', { name: t('contactform.unsureLink') })).toHaveAttribute('href', '/drohnenshow-preise/#konfigurator');
  await expect(page.locator(`${form} p[aria-live]`).last()).toContainText(t('contactform.unsureTitle'));
  expect(await page.evaluate(() => !!document.activeElement?.closest('[data-unsure]'))).toBe(false);
  await hint.getByRole('button', { name: t('contactform.unsureClose') }).focus();
  await page.keyboard.press('Escape');
  await expect(hint).toHaveCount(0);
  await page.reload();
  await open(page);
  for (let k = 0; k < 14; k++) await pickArt(page, k);
  await page.locator('.ask-steps').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await expect(page.locator('[data-unsure]')).toHaveCount(0);
});

test('Hinweis erscheint nicht, wenn die Anfrage aus dem Konfigurator kommt', async ({ page }) => {
  await open(page, `/drohnenshow-preise/?art=story&drohnen=300&show=${encodeURIComponent('Anlass: Test')}#anfrage`);
  for (let k = 0; k < 16; k++) await pickArt(page, k);
  await page.locator('.ask-steps').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await expect(page.locator('[data-unsure]')).toHaveCount(0);
});

test('„Weiß ich noch nicht“ zeigt das LED-Display (Gesicht, Schriftzug), bei reduzierter Bewegung das Gesicht', async ({ page, browser }) => {
  await open(page); await skyReady(page);
  await page.locator(form).getByText(t('contactform.notSureYet'), { exact: true }).click();
  const win = page.locator('.hm-own-form');
  await win.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await expect(win).toHaveAttribute('data-himmel', 'led');
  // Die Folge des Konfigurators übernimmt und spielt den frontalen Ausschnitt fs-led-display
  await expect(page.locator('canvas.hm-folge-led')).toHaveAttribute('data-piece', 'display', { timeout: 20_000 });
  await expect(page.locator('canvas.hm-folge-led')).toHaveCSS('visibility', 'visible', { timeout: 10_000 });
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const still = await ctx.newPage();
  await open(still); await skyReady(still);
  await still.locator(form).getByText(t('contactform.notSureYet'), { exact: true }).click();
  await expect(still.locator('.hm-own-form')).toHaveAttribute('data-himmel', 'led');
  await expect(still.locator('canvas.hm-folge-led')).toHaveCount(0);
  await ctx.close();
});
