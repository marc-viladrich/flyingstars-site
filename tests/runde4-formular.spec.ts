// Runde 4 (Marc, 13.12.2026): Fokus im Formular auf dem iPhone, Hinweise in einer Zeile, „Kassen-Moment“ an den Chips,
// leere Nachricht, Datenschutz in einem Satz, Handy-Feinschliff an Garantie-Kasten, Preisleiste und „Immer dabei“.
import { test, expect, type Page } from '@playwright/test';
import { createTranslator } from '../src/i18n/ui.mjs';
import { mockTurnstile } from './helpers/turnstile';
import { EXTRA_AMOUNTS } from '../src/content/inquiry.mjs';
import { PRICE_MODEL } from '../src/content/price-model.mjs';
import { money } from '../src/lib/price.mjs';

const t = createTranslator('de');
const form = '#inquiry-form';
const surcharge = (id: string) => PRICE_MODEL.tiers.find((x) => x.id === id)!.surcharge;
const noOverflow = async (page: Page, label: string) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), label).toBeLessThanOrEqual(0);

test.beforeEach(({ page }) => mockTurnstile(page));

/** Sichtbarer Streifen: unter der Kopfzeile (falls sichtbar), über dem unteren Rand des sichtbaren Bereichs */
const band = (page: Page, selector: string) => page.evaluate((sel) => {
  const el = document.querySelector<HTMLElement>(sel)!, r = el.getBoundingClientRect();
  const nav = document.querySelector('header.nav')?.getBoundingClientRect();
  const top = Math.max(0, nav && nav.bottom > 0 ? nav.bottom : 0), bottom = window.visualViewport?.height ?? innerHeight;
  return { top: r.top, bottom: r.bottom, min: top, max: bottom };
}, selector);

test('Fokus: jedes Feld der Anfrage steht nach dem Antippen sofort sichtbar zwischen Kopfzeile und unterem Rand', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/kontakt/#anfrage');
  const f = page.locator(form);
  const check = async (selector: string) => {
    const field = page.locator(selector);
    await field.scrollIntoViewIfNeeded();
    await field.click();
    await expect(field).toBeFocused();
    await page.waitForTimeout(450); // nach dem eigenen Fokus-Scrollen des Browsers und der Nachkorrektur (160 ms)
    const b = await band(page, selector);
    expect(b.top, `${selector} oben sichtbar`).toBeGreaterThanOrEqual(b.min - 0.5);
    expect(b.bottom, `${selector} unten sichtbar`).toBeLessThanOrEqual(b.max + 1.5); // Playwright scrollt beim Klick bis an die Kante (Teilpixel)
    await page.keyboard.press('Escape'); // eigener Kalender am Datum
  };
  for (const sel of ['#f-ort', '#f-drohnen']) await check(sel);
  await f.locator('label').filter({ has: page.locator('input[name=anlass][value=unternehmen]') }).click();
  await f.locator('#f-ort').fill('Essen');
  await f.locator('[data-date-open]').check();
  await f.locator('[data-next]').click();
  for (const key of ['tel', 'firma', 'msg']) await f.locator(`[data-opt-add=${key}]`).click();
  for (const sel of ['#f-name', '#f-mail', '#f-tel', '#f-firma', '#f-msg']) await check(sel);
});

test('Fokus auf dem Handy: ein Feld unter der Kopfzeile oder über dem Rand holt die Nachkorrektur ins Bild', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Nachkorrektur nur mit Touch (pointer: coarse)');
  await page.goto('/kontakt/#anfrage');
  const drones = page.locator('#f-drohnen');
  await drones.scrollIntoViewIfNeeded();
  await drones.click(); // lädt das Formularmodul
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  // Fall aus der Aufnahme: das Feld liegt über dem oberen Rand (unter der Kopfzeile), dann kommt der Fokus ohne Browser-Scroll
  for (const where of ['unter der Kopfzeile', 'unter dem Rand']) {
    await page.evaluate((w) => { const r = document.querySelector('#f-drohnen')!.getBoundingClientRect(); window.scrollBy({ top: r.top - (w === 'unter dem Rand' ? innerHeight + 40 : 8), behavior: 'instant' }); }, where);
    await drones.evaluate((el: HTMLElement) => el.focus({ preventScroll: true }));
    await expect.poll(async () => { const b = await band(page, '#f-drohnen'); return b.top >= b.min - 0.5 && b.bottom <= b.max + 0.5; }, { timeout: 2_000, message: where }).toBe(true);
    await drones.evaluate((el: HTMLElement) => el.blur());
  }
});

for (const width of [320, 390]) for (const prefix of ['', '/en', '/nl']) test(`Hinweis über Express und Außerhalb Europas: genau eine Zeile bei ${width} px${prefix}`, async ({ page }) => {
  const tr = createTranslator(prefix ? prefix.slice(1) as 'en' | 'nl' : 'de');
  await page.setViewportSize({ width, height: 860 });
  await page.goto(`${prefix}/kontakt/?drohnen=300#anfrage`);
  const f = page.locator(form), tip = f.locator('[data-extra-tip]');
  await f.locator('[data-extras-add]').click();
  for (const id of ['express', 'international']) {
    await f.locator(`label:has([name=extras][value=${id}])`).click();
    await expect(tip).toHaveClass(/is-on/);
    await expect(tip).toHaveText(tr(`contactform.extraTip.${id}`));
    const m = await tip.evaluate((el) => { const s = getComputedStyle(el), r = el.getBoundingClientRect(); return { h: r.height - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom) - parseFloat(s.borderTopWidth) - parseFloat(s.borderBottomWidth), line: parseFloat(s.lineHeight), w: r.width, left: r.left, right: r.right }; });
    expect(m.h, `${id}: eine Zeile`).toBeLessThanOrEqual(m.line * 1.6);
    const box = (await f.boundingBox())!;
    expect(m.left, `${id}: links in der Box`).toBeGreaterThanOrEqual(box.x - 0.5);
    expect(m.right, `${id}: rechts in der Box`).toBeLessThanOrEqual(box.x + box.width + 0.5);
    await noOverflow(page, `${width}${prefix} ${id}`);
  }
});

test('Kassen-Moment: der Betrag einer Änderung steigt über dem Chip auf und verschwindet wieder', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto('/kontakt/?drohnen=300#anfrage');
  const f = page.locator(form);
  const delta = f.locator('.price-delta');
  const eur = (n: number) => money(n, 'de');
  await f.locator('[data-extras-add]').click();
  const film = f.locator('label:has([name=extras][value=film])');
  await film.click();
  await expect(film.locator('.price-delta.is-up')).toHaveText(`+${eur(EXTRA_AMOUNTS.film)}`);
  await expect(film.locator('.price-delta')).toHaveAttribute('aria-hidden', 'true');
  await noOverflow(page, 'Foto an');
  await expect(delta).toHaveCount(0, { timeout: 2_500 }); // nach der Animation entfernt
  await film.click();
  await expect(film.locator('.price-delta.is-down')).toHaveText(`−${eur(EXTRA_AMOUNTS.film)}`);
  await expect(delta).toHaveCount(0, { timeout: 2_500 });
  // Feedbackschleife: je Klick + eine Schleife, × nimmt alle zurück
  const fb = f.locator('label:has([name=extras][value=feedback])');
  for (let i = 0; i < 3; i++) {
    await fb.click();
    await expect(fb.locator('.price-delta.is-up').last()).toHaveText(`+${eur(EXTRA_AMOUNTS.feedback)}`);
  }
  await f.locator('.fb-x').click();
  await expect(fb.locator('.price-delta.is-down')).toHaveText(`−${eur(3 * EXTRA_AMOUNTS.feedback)}`);
  // Design-Mitsprache: Differenz zur vorigen Stufe
  const tier = (id: string) => f.locator(`label:has([name=stufe][value=${id}])`);
  await tier('gemeinsam').click();
  await expect(tier('gemeinsam').locator('.price-delta.is-up')).toHaveText(`+${eur(surcharge('gemeinsam'))}`);
  await tier('detail').click();
  await expect(tier('detail').locator('.price-delta.is-up')).toHaveText(`+${eur(surcharge('detail') - surcharge('gemeinsam'))}`);
  await tier('freie-hand').click();
  await expect(tier('freie-hand').locator('.price-delta.is-down')).toHaveText(`−${eur(surcharge('detail'))}`);
  await noOverflow(page, 'Stufen');
  await expect(delta).toHaveCount(0, { timeout: 2_500 });
});

test('Kassen-Moment ohne Bewegung: kein aufsteigender Betrag', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/kontakt/?drohnen=300#anfrage');
  const f = page.locator(form);
  await f.locator('[data-extras-add]').click();
  await f.locator('label:has([name=extras][value=film])').click();
  await expect(f.locator('[name=extras][value=film]')).toBeChecked();
  await expect(f.locator('.price-delta')).toHaveCount(0);
});

test('Nachricht bleibt leer, auch aus dem Konfigurator und nach geänderter Drohnenzahl; Datenschutz in einem Satz', async ({ page }) => {
  await page.goto('/drohnenshow-preise/?anlass=privat&drohnen=310#anfrage');
  const f = page.locator(form);
  await expect(f.locator('[name=drohnen]')).toHaveValue('310');
  await f.locator('[name=drohnen]').fill('420');
  await f.locator('label').filter({ has: page.locator('input[name=anlass][value=privat]') }).click();
  await f.locator('#f-ort').fill('Essen');
  await f.locator('[data-date-open]').check();
  await f.locator('[data-next]').click();
  await f.locator('[data-opt-add=msg]').click();
  await expect(f.locator('[name=message]')).toHaveValue('');
  const line = f.locator('.privacy-line');
  await expect(line).toHaveText(t('contactform.privacyConsent').replace(/[[\]]/g, ''));
  await expect(line.locator('a')).toHaveText('Datenschutzerklärung');
  await expect(line.locator('a')).toHaveAttribute('href', '/datenschutz/');
});

test('Handy: Garantie-Kasten ohne Trennlinie, „z. B.“ bricht nicht um; Tablet und Desktop behalten die Linie', async ({ page }) => {
  for (const [width, line] of [[390, false], [320, false], [820, true], [1440, true]] as const) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/drohnenshow-preise/?w=${width}`);
    const list = page.locator('.promise-sec .promise-list');
    expect(await list.evaluate((el) => getComputedStyle(el).borderTopStyle), `${width}`).toBe(line ? 'solid' : 'none');
    const zb = await list.locator('li').nth(2).locator('span').evaluate((el) => {
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let node = walk.nextNode(); node; node = walk.nextNode()) {
        const i = node.textContent!.indexOf('z.');
        if (i < 0) continue;
        const range = document.createRange(); range.setStart(node, i); range.setEnd(node, i + 5);
        return new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size;
      }
      return -1;
    });
    expect(zb, `${width}: „z. B.“ auf einer Zeile`).toBe(1);
  }
});

test('Handy: Drohnenzahl der Preisleiste in der Akzentfarbe; „Immer dabei“ fließt in Reihen, Desktop bleibt Raster', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/drohnenshow-preise/#konfigurator');
  const pkg = page.locator('#cfg-bar-pkg');
  const accent = await page.evaluate(() => { const d = document.createElement('i'); d.style.color = 'var(--accent)'; document.body.append(d); const c = getComputedStyle(d).color; d.remove(); return c; });
  await expect(pkg).toHaveCSS('color', accent);
  expect(Number(await pkg.evaluate((el) => getComputedStyle(el).fontWeight))).toBeGreaterThanOrEqual(600);
  const list = page.locator('.cfg-always-list');
  await expect(list).toHaveCSS('display', 'flex');
  const rows = await list.locator('li').evaluateAll((els) => new Set(els.map((el) => Math.round(el.getBoundingClientRect().top))).size);
  expect(rows, 'acht Leistungen in weniger als acht Reihen').toBeLessThanOrEqual(5);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 800 });
    const box = (await list.boundingBox())!;
    for (const r of await list.locator('li').evaluateAll((els) => els.map((el) => el.getBoundingClientRect().right))) expect(r).toBeLessThanOrEqual(box.x + box.width + 0.5);
    await noOverflow(page, `Immer dabei ${width}`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(list).toHaveCSS('display', 'grid');
});
