// Anfrageformular Runde 8 (Marc, 03.12.2026): Hinweis auf den Konfigurator für alle, die viel herumprobieren, und das
// LED-Display bei „Weiß ich noch nicht“. Doku: docs/anfrageformular-runde-8.md, docs/himmel.md.
// Preismodell 2027 (12.12.2026): die Art der Show (und damit „Weiß ich noch nicht“) ist aus dem Formular raus. Gezählt werden
// jetzt Klicks auf die Extras (Pills zählen je Klick, unsure-count.mjs); den Himmel steuert die Drohnenzahl.
import { test, expect, type Page } from '@playwright/test';
import { createTranslator } from '../src/i18n/ui.mjs';
import { answerStep1Top, openStep1Rest } from './helpers/step1';
const t = createTranslator('de');
const form = '#inquiry-form';

async function open(page: Page, url = '/kontakt/') {
  await page.goto(url);
  await page.locator(form).scrollIntoViewIfNeeded();
  await page.locator(`${form}.has-extras-toggle`).waitFor({ state: 'attached' }); // Formular-Skript geladen
  // Runde 6: Drohnenzahl und Extras öffnen sich erst nach Anlass, Ort und Datum (ohne vorbelegende Adresse)
  if (!(await page.locator(`${form} [data-step1-more].is-open`).count())) await answerStep1Top(page, { date: 'open' });
  await openStep1Rest(page); // Runde 6b: Extras erst mit festgelegter Drohnenzahl (Enter zählt nicht als Änderung)
}
/** Der Himmel hört erst nach seinem Start auf das Formular (erstes Bild im Fenster). */
const skyReady = (page: Page) => page.locator('.hm-own-form[data-himmel]').waitFor({ state: 'attached', timeout: 15_000 });
/** Eine Änderung: ein Extra an- oder abwählen (die Extras öffnen sich beim ersten Mal über den kleinen Knopf). */
const pickExtra = async (page: Page, k: number) => {
  const add = page.locator(`${form} [data-extras-add]`);
  // seit Runde 3 klappt der Knopf auch wieder zu: nur öffnen, solange das Feld zu ist
  if (await add.getAttribute('aria-expanded') !== 'true') await add.click();
  await page.locator(`${form} [data-extras-field] label`).nth(k % 2).click();
};

test('Hinweis auf den Konfigurator: ab der 12. Änderung, einmal je Sitzung, Fokus bleibt, per Tastatur schließbar', async ({ page }) => {
  await open(page);
  for (let k = 0; k < 11; k++) await pickExtra(page, k);
  await page.locator('.ask-steps').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-unsure]')).toHaveCount(0);
  await pickExtra(page, 11);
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
  for (let k = 0; k < 14; k++) await pickExtra(page, k);
  await page.locator('.ask-steps').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await expect(page.locator('[data-unsure]')).toHaveCount(0);
});

test('Hinweis erscheint nicht, wenn die Anfrage aus dem Konfigurator kommt', async ({ page }) => {
  await open(page, `/drohnenshow-preise/?art=story&drohnen=300&show=${encodeURIComponent('Anlass: Test')}#anfrage`);
  for (let k = 0; k < 16; k++) await pickExtra(page, k);
  await page.locator('.ask-steps').scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await expect(page.locator('[data-unsure]')).toHaveCount(0);
});

test('Die Drohnenzahl formt den Himmel: unter 300 die Figur ihres Bereichs, ab 300 die kleine Show-Folge', async ({ page }) => {
  await open(page); await skyReady(page);
  const win = page.locator('.hm-own-form'), drones = page.locator(`${form} [name=drohnen]`);
  await win.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await drones.fill('150');
  await expect(win).toHaveAttribute('data-himmel', 'o:ring:150', { timeout: 10_000 });
  await drones.fill('250');
  await expect(win).toHaveAttribute('data-himmel', 'o:sphere:250', { timeout: 10_000 });
  // ab 300: der Torus steht als Bild, darüber spielt die Show-Folge des Konfigurators (folge.js)
  await drones.fill('400');
  await expect(win).toHaveAttribute('data-himmel', 'o:torus:300', { timeout: 20_000 });
  await expect(page.locator('canvas.hm-folge-form')).toHaveAttribute('data-points', /[1-9]\d*/, { timeout: 20_000 });
});
