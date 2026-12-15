// Anfrageformular Runde 6, Preislogik (Marc, 15.12.2026): Anlass „Indoor“ wählt das Extra Indoor (nur in diese Richtung,
// Rückweg nur für das vom Anlass gesetzte), Indoor-Preis und Frühbucher bei Indoor, Rabatt-Abzeichen auf dem Handy, keine
// Verschiebung der Seite. Regeln: src/content/inquiry.mjs (occasionExtras), price-model.mjs; Unit: formular-r6-preis.test.mjs.
import { test, expect, type Page } from '@playwright/test';
import { createTranslator } from '../src/i18n/ui.mjs';
import { inquiryEstimate, INDOOR_DRONES, INDOOR_FROM } from '../src/content/inquiry.mjs';
import { startingPrice } from '../src/lib/price.mjs';
import { answerStep1Top } from './helpers/step1';
import { mockTurnstile } from './helpers/turnstile';

const t = createTranslator('de');
test.beforeEach(({ page }) => mockTurnstile(page));

const NOW = new Date('2027-01-11T10:00:00');
const EARLY_DAY = '2027-11-10'; // Nebensaison, mehr als sechs Monate voraus: Frühbucher
const form = (page: Page) => page.locator('#inquiry-form');
const occasion = (page: Page, id: string) => form(page).locator(`label:has(input[name=anlass][value="${id}"])`);
const extra = (page: Page, id: string) => form(page).locator(`input[name=extras][value="${id}"]`);
const price = (page: Page) => form(page).locator('[data-drones-price]');
const openExtras = async (page: Page) => {
  const add = form(page).locator('[data-extras-add]');
  if (!(await form(page).locator('details[data-show-extras]').evaluate((d) => (d as HTMLDetailsElement).open))) await add.click();
  await expect(form(page).locator('[data-extras-field]')).toBeVisible();
};

test('Anlass Indoor wählt das Extra Indoor (gesperrt, 20 Drohnen, Indoor-Preis), ein anderer Anlass löst nur das automatische', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await page.goto('/kontakt/');
  await occasion(page, 'indoor').click();
  await answerStep1Top(page, { date: EARLY_DAY });
  await openExtras(page);
  const indoor = extra(page, 'indoor');
  await expect(indoor).toBeChecked();
  await expect(indoor).toHaveAttribute('aria-disabled', 'true');
  await expect(indoor.locator('xpath=..')).toContainText(t('contactform.lockedByOccasion', { occasion: 'Indoor' }));
  await expect(form(page).locator('[name=drohnen]')).toHaveValue(String(INDOOR_DRONES.min));
  // Runde 7: „ab 15.000 €*“ (individuell kalkuliert), Frühbucher-Abzeichen auch unter 150 Drohnen
  const q = inquiryEstimate(INDOOR_DRONES.min, ['indoor'], { date: EARLY_DAY, today: NOW });
  expect(q.discount).toBeGreaterThan(0);
  await expect(price(page)).toHaveText(startingPrice(INDOOR_FROM, 'de'));
  await expect(form(page).locator('.drones-price')).toHaveClass(/has-variable/);
  await expect(form(page).locator('[data-price-note]')).toContainText(t('contactform.priceNoteIndividual'));
  await expect(form(page).locator('[data-drones-badge]')).toBeVisible();
  // gesperrt: Klick schaltet nichts um, zeigt aber, warum (aria-disabled: Playwright klickt nur mit force)
  // force wartet nicht auf Stillstand: vorher ohne weiches Scrollen (global.css scroll-behavior) in die Mitte holen
  // und erst klicken, wenn nichts mehr gleitet (Aufdecken von Design-Mitsprache/Extras, Runde 6): force klickt sonst auf die
  // alte Lage und trifft den Abschnitt daneben
  await expect.poll(() => form(page).evaluate((f) => f.getAnimations({ subtree: true }).length)).toBe(0);
  await indoor.locator('xpath=..').evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await indoor.locator('xpath=..').click({ force: true });
  await expect(indoor).toBeChecked();
  await expect(form(page).locator('[data-extra-tip]')).toContainText(/Gehört zum Anlass Indoor/);
  // anderer Anlass: das vom Anlass gesetzte Extra geht, die Drohnenzahl kommt zurück (leer = Richtwert)
  await occasion(page, 'unternehmen').click();
  await expect(indoor).not.toBeChecked();
  await expect(indoor).not.toHaveAttribute('aria-disabled');
  await expect(form(page).locator('[name=drohnen]')).toHaveValue('');
  // umgekehrt nicht: selbst gewähltes Indoor lässt den Anlass stehen und bleibt beim Anlasswechsel
  await indoor.locator('xpath=..').click();
  await expect(indoor).toBeChecked();
  await expect(form(page).locator('input[name=anlass][value=unternehmen]')).toBeChecked();
  await occasion(page, 'indoor').click();
  await expect(indoor).toHaveAttribute('aria-disabled', 'true');
  await occasion(page, 'privat').click();
  await expect(indoor).toBeChecked();
  await expect(indoor).not.toHaveAttribute('aria-disabled');
});

test('Indoor-Seite: Anlass vorgewählt setzt das Extra; nach Neuladen weiß das Formular, dass es vom Anlass kam', async ({ page }) => {
  await page.goto('/drohnenshow-indoor/#anfrage');
  await expect(form(page).locator('input[name=anlass][value=indoor]')).toBeChecked();
  await expect(extra(page, 'indoor')).toBeChecked();
  await page.reload();
  await expect(extra(page, 'indoor')).toBeChecked();
  await occasion(page, 'gemeinden').click();
  await expect(extra(page, 'indoor')).not.toBeChecked();
});

test('Anlass Indoor verschiebt die Seite nicht (Handy)', async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile, 'Fingertipp auf dem Handy');
  await page.goto('/drohnenshow-preise/?drohnen=200#anfrage');
  if (browserName === 'chromium') await page.addStyleTag({ content: '* { overflow-anchor: none !important; }' });
  await form(page).locator('[name=ort]').fill('Köln');
  await form(page).locator('label:has([data-date-open])').tap();
  await openExtras(page);
  for (const id of ['indoor', 'unternehmen', 'indoor', 'privat']) {
    const target = occasion(page, id);
    await target.scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    const before = (await target.boundingBox())!.y;
    await target.tap();
    await page.waitForTimeout(700);
    expect(Math.abs((await target.boundingBox())!.y - before), id).toBeLessThanOrEqual(1);
  }
});

test('Rabatt-Abzeichen „−10 % Frühbucher-Rabatt“ bleibt bei 390 px einzeilig und in der Box', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.clock.setFixedTime(NOW);
  await page.goto('/kontakt/?drohnen=1200');
  await answerStep1Top(page, { date: EARLY_DAY });
  const badge = form(page).locator('[data-drones-badge]');
  await expect(badge).toHaveText(/Frühbucher-Rabatt/);
  const box = await badge.evaluate((el) => {
    const r = el.getBoundingClientRect(), f = el.closest('form')!.getBoundingClientRect(), lh = parseFloat(getComputedStyle(el).lineHeight) || 16;
    return { h: el.getBoundingClientRect().height, lh, right: r.right, formRight: f.right, wide: document.documentElement.scrollWidth <= innerWidth };
  });
  expect(box.h).toBeLessThan(box.lh * 2 + 12); // eine Zeile samt Innenabstand
  expect(box.right).toBeLessThanOrEqual(box.formRight + 0.5);
  expect(box.wide).toBe(true);
  await form(page).locator('.show-size').screenshot({ path: `/tmp/fs-preis-shots/r6-preis/badge-390-${test.info().project.name}.png` });
});
