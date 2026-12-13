// Runde 6 (Marc, 13.12.2026): (1) der eigene Kalender färbt Tage mit Rabatt leise ein (Frühbucher, Winter, Mo–Do, höchstens
// 15 %), mit Legende; (2) Drohnenzahl, Design-Mitsprache und Extras gleiten erst auf, wenn Anlass, Ort und Datum stehen.
import { test, expect, type Page } from '@playwright/test';
import { createTranslator } from '../src/i18n/ui.mjs';
import { discountsFor, DRONES_START, PRICE_MODEL } from '../src/content/price-model.mjs';
import { SHOW_STATE_KEY, emptyShowState } from '../src/scripts/show-state.mjs';
import { answerStep1Top, plainDate } from './helpers/step1';
import { mockTurnstile } from './helpers/turnstile';

const t = createTranslator('de');
test.beforeEach(({ page }) => mockTurnstile(page));

const more = (page: Page) => page.locator('#inquiry-form [data-step1-more]');
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test.describe('Kalender: Rabatt je Tag', () => {
  test('Stufen 5/10/15 nach discountsFor, Silvester ohne Winter, Legende, kein seitliches Scrollen', async ({ page, isMobile }) => {
    test.skip(isMobile, 'Touch-Geräte behalten den nativen Picker');
    // fester „heute“: Montag, 11.01.2027 → Frühbucher ab Sonntag, 11.07.2027
    const now = new Date('2027-01-11T10:00:00');
    await page.clock.setFixedTime(now);
    await page.goto('/kontakt/');
    await page.getByLabel(t('contactform.whenShouldItFly')).click();
    const dialog = page.getByRole('dialog', { name: t('contactform.chooseDate') });
    await expect(dialog).toBeVisible();
    const next = dialog.getByRole('button', { name: t('contactform.nextMonth') });
    const day = (iso: string) => dialog.locator(`td[data-iso="${iso}"]`);
    // vergangene Tage tragen keinen Rabatt
    await expect(day('2027-01-05')).toHaveAttribute('aria-disabled', 'true');
    await expect(day('2027-01-05')).not.toHaveAttribute('data-discount', /./);
    // Januar: Winter (10 %) an jedem Tag ab heute
    await expect(day('2027-01-12')).toHaveAttribute('data-discount', '10');
    await expect(day('2027-01-12')).toHaveAttribute('data-winter', 'true');
    for (let i = 0; i < 4; i++) await next.click(); // Mai 2027
    await expect(day('2027-05-04')).toHaveAttribute('data-discount', '5'); // Dienstag
    await expect(day('2027-05-04')).toHaveAttribute('data-weekday', 'true');
    await expect(day('2027-05-08')).not.toHaveAttribute('data-discount', /./); // Samstag
    for (let i = 0; i < 2; i++) await next.click(); // Juli 2027: Frühbucher-Schwelle
    await expect(dialog.locator('.cal-title')).toHaveText(/Juli 2027/);
    const expectations: Record<string, string | null> = { '2027-07-08': '5', '2027-07-09': null, '2027-07-10': null, '2027-07-11': '10', '2027-07-13': '15', '2027-07-17': '10', '2027-07-22': '15' };
    for (const [iso, tier] of Object.entries(expectations)) {
      expect(String(discountsFor(iso, now).total || '') || null, iso).toBe(tier);
      if (tier) await expect(day(iso), iso).toHaveAttribute('data-discount', tier);
      else await expect(day(iso), iso).not.toHaveAttribute('data-discount', /./);
    }
    await expect(day('2027-07-13')).toHaveAttribute('data-early', 'true');
    // Hinweis am Tag (title) und für Bildschirmleser (aria-label)
    const note = t('contactform.calDiscount', { percent: '15 %', list: `${t('contactform.discountEarly')}, ${t('contactform.discountWeekday')}` });
    await expect(day('2027-07-13')).toHaveAttribute('title', note);
    await expect(day('2027-07-13')).toHaveAttribute('aria-label', new RegExp(`2027 · ${note.replace(/[()]/g, '\\$&')}$`));
    // Legende: eine Zeile, drei Stufen, innerhalb des Kalenders
    const legend = dialog.locator('.cal-legend');
    await expect(legend).toBeVisible();
    await expect(legend.locator('.cal-key')).toHaveCount(3);
    await expect(legend).toContainText(t('contactform.calLegend'));
    const [box, lb] = [await dialog.boundingBox(), await legend.boundingBox()];
    expect(lb!.x).toBeGreaterThanOrEqual(box!.x);
    expect(lb!.x + lb!.width).toBeLessThanOrEqual(box!.x + box!.width + 0.5);
    expect(lb!.height).toBeLessThan(32); // eine Zeile
    // gewählte und heutige Tage bleiben lesbar: die gewählte Fläche überdeckt die Tönung
    const tint = await day('2027-07-13').locator('.cal-day').evaluate((el) => getComputedStyle(el).backgroundColor);
    const plain = await day('2027-07-09').locator('.cal-day').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(tint).not.toBe(plain);
    expect(await noSideScroll(page)).toBe(true);
    await page.screenshot({ path: '/tmp/round6-ui-shots/calendar-july-2027-desktop.png', clip: { x: Math.max(0, box!.x - 24), y: Math.max(0, box!.y - 120), width: box!.width + 48, height: box!.height + 144 } }).catch(() => undefined);
    for (let i = 0; i < 5; i++) await next.click(); // Dezember 2027
    await expect(day('2027-12-30')).toHaveAttribute('data-discount', '15'); // Frühbucher + Winter, gedeckelt
    await expect(day('2027-12-30')).toHaveAttribute('data-winter', 'true');
    await expect(day('2027-12-31')).toHaveAttribute('data-discount', '10'); // nur Frühbucher: Silvester ist kein Winterrabatt
    await expect(day('2027-12-31')).not.toHaveAttribute('data-winter', /./);
    // gewählt: volle helle Fläche statt Tönung
    await day('2027-12-30').click();
    await page.getByLabel(t('contactform.whenShouldItFly')).click();
    await expect(day('2027-12-30')).toHaveAttribute('aria-selected', 'true');
    const selected = await day('2027-12-30').locator('.cal-day').evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(selected).not.toBe(tint);
    expect(selected).not.toMatch(/rgba/); // deckend, nicht getönt
  });
});

test.describe('Schritt 1: die letzten drei Angaben gleiten auf', () => {
  test('erst Anlass, Ort und Datum; zwei von drei reichen nicht; einmal offen bleibt offen; nichts abgeschnitten', async ({ page }) => {
    await page.goto('/kontakt/');
    const form = page.locator('#inquiry-form');
    await expect(form).toHaveClass(/has-step1-gate/);
    await expect(more(page)).not.toHaveClass(/is-open/);
    await expect(more(page)).toHaveAttribute('inert', '');
    await expect(form.locator('#f-drohnen')).toBeHidden();
    await expect(form.locator('.tier-chips')).toBeHidden();
    // die ersten drei stehen da
    await expect(form.locator('#occasion-label')).toBeVisible();
    await expect(form.locator('#f-ort')).toBeVisible();
    await expect(form.locator('#f-datum')).toBeVisible();
    await page.screenshot({ path: `/tmp/round6-ui-shots/step1-before-${test.info().project.name}.png`, fullPage: false }).catch(() => undefined);
    await form.locator('#f-ort').scrollIntoViewIfNeeded();
    await form.screenshot({ path: `/tmp/round6-ui-shots/step1-before-form-${test.info().project.name}.png` });
    // Anlass + Ort: noch zu
    await form.locator('label:has(input[name=anlass])').first().click();
    await form.locator('#f-ort').fill('Köln');
    await form.locator('#f-ort').blur();
    await page.waitForTimeout(700);
    await expect(more(page)).not.toHaveClass(/is-open/);
    // Weiter mit leerem Datum: die Prüfung meldet das Datum, nicht ein verstecktes Feld
    await form.locator('[data-next]').click();
    await expect(form.locator('[data-err-for="datum"]')).not.toBeEmpty();
    await expect(form.locator('#f-datum')).toBeFocused();
    // Datum → öffnet
    await form.locator('#f-datum').fill(plainDate());
    await expect(more(page)).toHaveClass(/is-open/);
    await expect(more(page)).not.toHaveAttribute('inert', /.*/);
    await expect(more(page)).toHaveClass(/is-settled/);
    expect(await more(page).locator('.step1-more-inner').evaluate((el) => getComputedStyle(el).overflow)).toBe('visible');
    await expect(form.locator('#f-drohnen')).toBeVisible();
    await expect(form.locator('#f-drohnen')).toHaveAttribute('placeholder', String(DRONES_START));
    await expect(form.locator('.tier-chips')).toBeVisible();
    await expect(form.locator('[data-extras-add]')).toBeVisible();
    // Ort leeren, um eine andere Stadt zu tippen: bleibt offen
    await form.locator('#f-ort').fill('');
    await page.waitForTimeout(600);
    await expect(more(page)).toHaveClass(/is-open/);
    await form.locator('#f-ort').fill('Düsseldorf');
    // Hinweis über einem Extra nach Aufwand ragt über den Bereich hinaus und bleibt ganz sichtbar
    await form.locator('[data-extras-add]').click();
    await form.locator('label:has([name=extras][value=express])').click();
    const tip = form.locator('[data-extra-tip]');
    await expect(tip).toHaveClass(/is-on/);
    const [tb, fb] = [await tip.boundingBox(), await form.locator('[data-extras-field]').boundingBox()];
    expect(tb!.y).toBeLessThan(fb!.y + fb!.height);
    // kein Vorfahr schneidet ihn ab (der Hinweis selbst nimmt keine Klicks an, elementFromPoint sieht ihn nicht)
    const clipped = await tip.evaluate((el) => {
      const r = el.getBoundingClientRect();
      for (let a = el.parentElement; a && a.id !== 'inquiry-form'; a = a.parentElement) {
        const s = getComputedStyle(a), b = a.getBoundingClientRect();
        if (s.overflow !== 'visible' && (r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5 || r.left < b.left - 0.5 || r.right > b.right + 0.5)) return a.className;
      }
      return '';
    });
    expect(clipped).toBe('');
    expect(await noSideScroll(page)).toBe(true);
    await form.screenshot({ path: `/tmp/round6-ui-shots/step1-after-form-${test.info().project.name}.png` });
  });

  test('Auswahl aus Preistabelle/Konfigurator wartet zu und gleitet vorbelegt auf', async ({ page }) => {
    await page.addInitScript(([key, state]) => { if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, JSON.stringify(state)); }, [SHOW_STATE_KEY, { ...emptyShowState(), drones: 500, tier: 'gemeinsam' }] as const);
    await page.goto('/kontakt/');
    const form = page.locator('#inquiry-form');
    await expect(more(page)).not.toHaveClass(/is-open/);
    await answerStep1Top(page, { date: 'open' });
    await expect(form.locator('#f-drohnen')).toHaveValue('500');
    await expect(form.locator('[name=stufe][value=gemeinsam]')).toBeChecked();
  });

  test('ein Datum aus der Preistabelle („über 6 Monate Vorlauf“) zählt wie ein eingetragenes', async ({ page }) => {
    await page.goto('/drohnenshow-preise/');
    const form = page.locator('#inquiry-form');
    await form.scrollIntoViewIfNeeded();
    await page.locator('#inquiry-form.has-extras-toggle').waitFor({ state: 'attached' });
    await form.locator('label:has(input[name=anlass])').first().click();
    await form.locator('#f-ort').fill('Essen');
    await form.locator('#f-ort').blur();
    await page.waitForTimeout(600);
    await expect(more(page)).not.toHaveClass(/is-open/);
    const early = t('preise.discount.toggle.early', { months: PRICE_MODEL.discounts.early.months }).replace(/\*/g, '');
    await page.locator('#beispielpreise .px-opt').filter({ hasText: early }).click();
    await expect(form.locator('#f-datum')).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
    await expect(more(page)).toHaveClass(/is-settled/);
    await expect(form.locator('[data-drones-badge]')).toBeVisible();
  });

  for (const query of ['?drohnen=300', '?stufe=detail', '?extras=film', '?paket=HORIZON']) {
    test(`Knopf mit Auswahl (${query}) öffnet sofort`, async ({ page }) => {
      await page.goto(`/drohnenshow-preise/${query}#anfrage`);
      await expect(more(page)).toHaveClass(/is-open/);
      await expect(more(page)).toHaveClass(/is-settled/);
      await expect(more(page)).not.toHaveAttribute('inert', /.*/);
      await expect(page.locator('#f-drohnen')).toBeVisible();
    });
  }

  test.describe('ohne JavaScript', () => {
    test.use({ javaScriptEnabled: false });
    test('alle Felder sichtbar', async ({ page }) => {
      await page.goto('/kontakt/');
      await expect(page.locator('#inquiry-form')).not.toHaveClass(/has-step1-gate/);
      await expect(page.locator('#f-drohnen')).toBeVisible();
      await expect(page.locator('#inquiry-form .tier-chips')).toBeVisible();
      await expect(page.locator('#inquiry-form [data-extras-field]')).toBeVisible();
    });
  });
});
