// Anfrageformular Runde 7 (Marc, 15.12.2026): „Weiter“ erst mit festgelegter Drohnenzahl (aria-disabled, ruhiger Hinweis),
// „Noch nicht festgelegt“ unter dem Drohnenfeld, Fußzeile unter dem Preis, Indoor „ab 15.000 €*“, Frage-Labels in Größe M.
// Regeln: src/scripts/formular-r7.test.mjs. Stepper in Zehnern: tests/formular-runde-6.spec.ts („Stepper“).
import { test, expect, type Page } from '@playwright/test';
import { createTranslator } from '../src/i18n/ui.mjs';
import { INDOOR_FROM } from '../src/content/inquiry.mjs';
import { listPrice, DRONES_MIN, DRONES_START } from '../src/content/price-model.mjs';
import { startingPrice } from '../src/lib/price.mjs';
import { SHOW_STATE_KEY, emptyShowState } from '../src/scripts/show-state.mjs';
import { answerStep1Top } from './helpers/step1';
import { mockTurnstile } from './helpers/turnstile';

const t = createTranslator('de');
test.beforeEach(({ page }) => mockTurnstile(page));
const SHOTS = '/tmp/fs-preis-shots/r7-drohnen';
const form = (page: Page) => page.locator('#inquiry-form');
const next = (page: Page) => form(page).locator('[data-next]');
const hint = (page: Page) => form(page).locator('[data-next-hint]');
const openBox = (page: Page) => form(page).locator('label.check:has([data-drones-open])');

test('Weiter erst mit festgelegter Drohnenzahl: gesperrt, erklärt sich beim Tipp, frei nach Eingabe', async ({ page }) => {
  await page.goto('/kontakt/');
  await expect(next(page)).toBeVisible(); // contact.ts geladen
  await expect(next(page)).toHaveAttribute('aria-disabled', 'true');
  await expect(next(page)).toHaveAttribute('aria-describedby', 'next-hint');
  await expect(hint(page)).toBeHidden();
  // leeres Formular: erst die sichtbaren Angaben (wie bisher), kein Drohnen-Hinweis über einem verborgenen Feld
  await next(page).click({ force: true });
  await expect(form(page).locator('[data-err-for="anlass"]')).not.toBeEmpty();
  await expect(hint(page)).toBeHidden();
  await answerStep1Top(page, { date: 'open' });
  // nur der Platzhalter: Tipp auf Weiter bleibt in Schritt 1 und erklärt ruhig (Hinweis, kein Fehler)
  await next(page).click({ force: true });
  await expect(hint(page)).toBeVisible();
  await expect(hint(page)).toHaveText(t('contactform.nextNeedsDrones'));
  await expect(form(page).locator('#f-name')).toBeHidden();
  await expect(form(page).locator('[data-err-for="drohnen"]')).toBeEmpty();
  const color = await hint(page).evaluate((el) => getComputedStyle(el).color);
  const bad = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--bad').trim());
  expect(color).not.toBe(bad);
  await form(page).screenshot({ path: `${SHOTS}/spec-weiter-gesperrt-${test.info().project.name}.png` });
  // Zahl getippt: frei, Hinweis weg, Weiter geht in Schritt 2
  await form(page).locator('#f-drohnen').fill('250');
  await expect(next(page)).not.toHaveAttribute('aria-disabled', /.*/);
  await expect(next(page)).not.toHaveAttribute('aria-describedby', /.*/);
  await expect(hint(page)).toBeHidden();
  // Design-Mitsprache und Extras klappen auf und schieben Weiter nach unten; erst danach tippen (sonst trifft der Klick in
  // WebKit die alte Stelle)
  await expect(form(page).locator('[data-step1-rest]')).toHaveClass(/is-settled/);
  await next(page).click();
  await expect(form(page).locator('#f-name')).toBeVisible();
});

test('Enter in Schritt 1 geht ohne Drohnenzahl nicht weiter', async ({ page }) => {
  await page.goto('/kontakt/');
  await expect(next(page)).toBeVisible();
  await answerStep1Top(page, { date: 'open' });
  await form(page).locator('#f-ort').press('Enter');
  await expect(hint(page)).toBeVisible();
  await expect(form(page).locator('#f-name')).toBeHidden();
});

test('Tastatur: Fokus auf dem gesperrten Weiter zeigt den Hinweis', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Tab-Fokus mit Tastatur');
  await page.goto('/kontakt/');
  await expect(next(page)).toBeVisible();
  await answerStep1Top(page, { date: 'open' });
  await page.keyboard.press('Tab'); // Tastatur-Modus (focus-modality.ts)
  await next(page).focus();
  await expect(hint(page)).toBeVisible();
});

test('Gespeicherter Zustand mit Drohnenzahl: Weiter sofort frei', async ({ page }) => {
  await page.addInitScript(([key, state]) => { if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, JSON.stringify(state)); }, [SHOW_STATE_KEY, { ...emptyShowState(), drones: DRONES_START }] as const);
  await page.goto('/kontakt/');
  await expect(next(page)).toBeVisible();
  await expect(next(page)).not.toHaveAttribute('aria-disabled', /.*/);
  await page.goto('/kontakt/?drohnen=300');
  await expect(next(page)).not.toHaveAttribute('aria-disabled', /.*/);
});

test('„Noch nicht festgelegt“: Feld ruhig, Einstiegspreis, Rest auf, Weiter frei, Anfrage meldet drohnen-offen; Rückweg gibt die Zahl zurück', async ({ page }) => {
  let submitted = '';
  await page.route('**/api/contact', async (route) => {
    submitted = route.request().postData() || '';
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, state: 'not-configured' }) });
  });
  await page.goto('/kontakt/');
  await expect(next(page)).toBeVisible();
  await answerStep1Top(page, { date: 'open' });
  const drones = form(page).locator('#f-drohnen');
  await drones.fill('400');
  await expect(form(page).locator('[data-step1-rest]')).toHaveClass(/is-settled/);
  await openBox(page).click();
  await expect(drones).toBeDisabled();
  await expect(drones).toHaveValue('');
  await expect(drones).toHaveAttribute('placeholder', '');
  await expect(form(page).locator('[data-drones-price]')).toHaveText(startingPrice(listPrice(DRONES_MIN), 'de'));
  await expect(next(page)).not.toHaveAttribute('aria-disabled', /.*/);
  await form(page).screenshot({ path: `${SHOTS}/spec-offen-${test.info().project.name}.png` });
  // Rückweg: die Zahl von vorher
  await openBox(page).click();
  await expect(drones).toBeEnabled();
  await expect(drones).toHaveValue('400');
  await expect(drones).toHaveAttribute('placeholder', String(DRONES_START));
  // offen absenden
  await openBox(page).click();
  await next(page).click();
  await form(page).locator('#f-name').fill('Offen Test');
  await form(page).locator('#f-mail').fill('offen@example.test');
  await form(page).locator('button[type=submit]').click();
  await expect.poll(() => submitted).toContain('name="drohnen-offen"\r\n\r\nja');
  expect(submitted).not.toContain('name="drohnen"\r\n');
});

test('Ohne Drohnenzahl aus Schritt 1 heraus öffnet „Noch nicht festgelegt“ Design-Mitsprache und Extras', async ({ page }) => {
  await page.goto('/kontakt/');
  await expect(next(page)).toBeVisible();
  await answerStep1Top(page, { date: 'open' });
  await expect(form(page).locator('[data-step1-rest]')).not.toHaveClass(/is-open/);
  await openBox(page).click();
  await expect(form(page).locator('[data-step1-rest]')).toHaveClass(/is-settled/);
  await expect(form(page).locator('.tier-chips')).toBeVisible();
});

test('Indoor: „ab 15.000 €*“ für jede Zahl und jedes Paket, Fußzeile „* Wir kalkulieren jedes Paket individuell“', async ({ page }) => {
  await page.goto('/kontakt/?drohnen=300');
  await answerStep1Top(page, { date: 'open' });
  await form(page).locator('label:has(input[name=anlass][value=indoor])').click();
  const price = form(page).locator('[data-drones-price]'), note = form(page).locator('[data-price-note]');
  await expect(price).toHaveText(startingPrice(INDOOR_FROM, 'de'));
  await expect(form(page).locator('.drones-price')).toHaveClass(/has-variable/);
  await expect(note).toHaveText(`${t('showconfigurator.priceNote')}. * ${t('contactform.priceNoteIndividual')}`);
  await form(page).locator('#f-drohnen').fill('50');
  await form(page).locator('#f-drohnen').blur();
  await form(page).locator('label:has(input[name=stufe][value=detail])').click();
  await expect(price).toHaveText(startingPrice(INDOOR_FROM, 'de'));
  // Express dazu: weiter nur der eine Satz (die individuelle Kalkulation schließt Express ein)
  await form(page).locator('[data-extras-add]').click();
  await form(page).locator('label:has(input[name=extras][value=express])').click();
  await expect(note).toHaveText(`${t('showconfigurator.priceNote')}. * ${t('contactform.priceNoteIndividual')}`);
  await expect(price).toHaveText(startingPrice(INDOOR_FROM, 'de'));
  await form(page).locator('.show-size').screenshot({ path: `${SHOTS}/spec-indoor-${test.info().project.name}.png` });
});

test('Fußzeile steht unter dem Preis, „Noch nicht festgelegt“ unter dem Feld; nichts ragt aus der Box', async ({ page }) => {
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/kontakt/?drohnen=300');
    await answerStep1Top(page, { date: 'open' });
    const box = async (sel: string) => (await form(page).locator(sel).boundingBox())!;
    const input = await box('#f-drohnen'), open = await box('.drones-open'), price = await box('.drones-price'), note = await box('[data-price-note]');
    const f = await box('.show-size');
    expect(open.y, `${width}: Kästchen unter dem Feld`).toBeGreaterThanOrEqual(input.y + input.height - 0.5);
    expect(Math.abs(open.x - input.x), `${width}: Kästchen links am Feld`).toBeLessThanOrEqual(1);
    expect(note.y, `${width}: Fußzeile unter dem Preis`).toBeGreaterThanOrEqual(price.y + price.height - 0.5);
    expect(Math.abs(note.x - price.x), `${width}: Fußzeile bündig mit dem Preis`).toBeLessThanOrEqual(1);
    for (const r of [input, open, price, note]) expect(r.x + r.width, `${width}`).toBeLessThanOrEqual(f.x + f.width + 0.5);
  }
});

test('Frage-Labels in Größe M (--text-md), einheitlich in beiden Schritten', async ({ page }) => {
  await page.goto('/kontakt/?drohnen=300');
  await expect(next(page)).toBeVisible();
  const md = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--text-md')) * parseFloat(getComputedStyle(document.documentElement).fontSize));
  const sizes = await form(page).locator('.lbl').evaluateAll((els) => els.map((el) => parseFloat(getComputedStyle(el).fontSize)));
  expect(sizes.length).toBeGreaterThan(6);
  for (const size of sizes) expect(size).toBeCloseTo(md, 1);
});

test('„Noch nicht festgelegt“ und Indoor verschieben die Seite nicht (Handy)', async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile, 'Fingertipp auf dem Handy');
  await page.goto('/drohnenshow-preise/?drohnen=200#anfrage');
  if (browserName === 'chromium') await page.addStyleTag({ content: '* { overflow-anchor: none !important; }' });
  await form(page).locator('[name=ort]').fill('Köln');
  await form(page).locator('label:has([data-date-open])').tap();
  await form(page).locator('[data-extras-add]').tap();
  const targets = [openBox(page), openBox(page), form(page).locator('label:has(input[name=extras][value=indoor])'), form(page).locator('label:has(input[name=extras][value=express])'), form(page).locator('label:has(input[name=extras][value=indoor])'), form(page).locator('label:has(input[name=extras][value=express])')];
  for (const target of targets) {
    await target.scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    const before = (await target.boundingBox())!.y;
    await target.tap();
    await page.waitForTimeout(700);
    expect(Math.abs((await target.boundingBox())!.y - before), `${await target.textContent()}`).toBeLessThanOrEqual(1);
  }
});
