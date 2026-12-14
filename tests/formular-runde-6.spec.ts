import { money } from '../src/lib/price-core.mjs';
import { percent } from '../src/content/offer-core.mjs';
import { test, expect, type Page } from '@playwright/test';
import { createTranslator } from '../src/i18n/ui.mjs';
import { showQuote, DRONES_START } from '../src/content/price-model.mjs';
import { SHOW_STATE_KEY, emptyShowState } from '../src/scripts/show-state.mjs';
import { answerStep1Top, plainDate } from './helpers/step1';
import { mockTurnstile } from './helpers/turnstile';

const t = createTranslator('de');
test.beforeEach(({ page }) => mockTurnstile(page));

const more = (page: Page) => page.locator('#inquiry-form [data-step1-more]');
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test.describe('Kalender: Rabattstufen', () => {
  test('Tönung je Rabatt, Legende, genaue Preise im Namen, kein Silvester-Sonderfall', async ({ page }) => {
    // fester „heute“: Montag, 11.01.2027 → Frühbucher ab Sonntag, 11.07.2027; Mo–Do −5 %, zusammen −15 %
    const now = new Date('2027-01-11T10:00:00');
    await page.clock.setFixedTime(now);
    await page.goto('/kontakt/');
    await page.getByLabel(t('contactform.whenShouldItFly')).click();
    const dialog = page.getByRole('dialog', { name: t('contactform.chooseDate') });
    await expect(dialog).toBeVisible();
    const next = dialog.getByRole('button', { name: t('contactform.nextMonth') });
    const day = (iso: string) => dialog.locator(`td[data-iso="${iso}"]`);
    const badge = (discount: number) => t(discount === 10 ? 'contactform.priceBadge' : discount === 5 ? 'contactform.priceBadgeWeekday' : 'contactform.priceBadgeBoth', { percent: percent(discount, 'de').replace(' ', '\u00a0') });
    await expect(day('2027-01-05')).toHaveAttribute('aria-disabled','true');
    await expect(day('2027-01-05')).not.toHaveAttribute('data-discount',/./);
    // erwartete Stufen: Di/Do 5, Sa 0, Fr vor der Grenze 0, So ab Grenze 10, Mo ab Grenze 15, Silvester (Fr) 10 wie jeder Freitag
    const expected: Record<string, number> = { '2027-01-12': 5, '2027-01-14': 5, '2027-01-16': 0, '2027-07-09': 0, '2027-07-11': 10, '2027-07-12': 15, '2027-12-30': 15, '2027-12-31': 10 };
    for (const month of [1,7,12]) {
      const current = Number((await dialog.locator('[data-iso]').first().getAttribute('data-iso'))!.slice(5,7));
      for(let m=current;m<month;m++) await next.click();
      await expect(dialog.locator('sup')).toHaveCount(0); // keine A/B-Marken mehr
      await expect(dialog.locator('[data-rate]')).toHaveCount(0);
      for (const [iso, discount] of Object.entries(expected).filter(([iso]) => Number(iso.slice(5,7)) === month)) {
        const q = showQuote(DRONES_START,'freie-hand',iso,now);
        expect(q.discount).toBe(discount);
        await expect(day(iso)).toHaveAccessibleName(new RegExp(money(q.amount,'de')));
        await expect(day(iso)).toHaveAttribute('title', new RegExp(money(q.amount,'de')));
        if (discount) {
          await expect(day(iso)).toHaveAttribute('data-discount', String(discount));
          expect(await day(iso).getAttribute('title')).toContain(badge(discount));
          await expect(dialog.locator(`.cal-key[data-discount="${discount}"]`)).toHaveText(badge(discount));
        } else await expect(day(iso)).not.toHaveAttribute('data-discount',/./);
      }
      expect(await noSideScroll(page)).toBe(true);
    }
    // stärkere Rabatte, kräftigere Tönung
    const bg = (iso: string) => day(iso).locator('.cal-day').evaluate(el=>getComputedStyle(el).backgroundColor);
    const alpha = (c: string) => Number(c.match(/[\d.]+(?=\))/)?.[0] ?? 0);
    const [t10, t15] = [alpha(await bg('2027-12-31')), alpha(await bg('2027-12-30'))];
    expect(t15).toBeGreaterThan(t10);
    const tint = await bg('2027-12-30');
    await day('2027-12-30').click();
    await page.getByLabel(t('contactform.whenShouldItFly')).click();
    await expect(day('2027-12-30')).toHaveAttribute('aria-selected', 'true');
    const selected = await bg('2027-12-30');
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

  test('Auswahl aus Designpaketen und Konfigurator wartet zu und gleitet vorbelegt auf', async ({ page }) => {
    await page.addInitScript(([key, state]) => { if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, JSON.stringify(state)); }, [SHOW_STATE_KEY, { ...emptyShowState(), drones: 500, tier: 'gemeinsam' }] as const);
    await page.goto('/kontakt/');
    const form = page.locator('#inquiry-form');
    await expect(more(page)).not.toHaveClass(/is-open/);
    await answerStep1Top(page, { date: 'open' });
    await expect(form.locator('#f-drohnen')).toHaveValue('500');
    await expect(form.locator('[name=stufe][value=gemeinsam]')).toBeChecked();
  });

  test('Ein selbst gewähltes Frühbucherdatum öffnet den Rest und aktiviert das Abzeichen', async ({page}) => {
    await page.clock.setFixedTime(new Date('2027-01-11T12:00:00'));
    await page.goto('/drohnenshow-preise/');
    await expect(page.locator('#f-datum')).toHaveValue('');
    await answerStep1Top(page,{date:'2027-07-11'});
    await expect(page.locator('#inquiry-form [data-drones-badge]')).toBeVisible();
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
