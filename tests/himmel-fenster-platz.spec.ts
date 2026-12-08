// Himmelsfenster über dem Formular (08.12.2026): Das Fenster steht im HTML (ContactForm.astro) und hält seinen Platz ab
// dem ersten Bild (himmel.css); der Schwarm übernimmt die Fläche nach seinem verzögerten Import (schwarm.ts). Vorher fügte
// er das Fenster erst dann ein: Die Felder rutschten um gut 150 px nach unten, und ein Klick auf „Weiter“, in dessen Mitte
// der Import fertig wurde, traf den Feldsatz statt des Knopfs (WebKit 3/3). Quellwächter: scripts/himmel-formular-auftakt.test.mjs
import { test, expect, type Page } from '@playwright/test';

const SCHWARM = /\/_astro\/schwarm\.[^/]+\.js$/;
const form = '#inquiry-form';

/** Hält das Schwarm-Modul zurück, bis release() aufgerufen wird (langsame Verbindung). */
async function holdSwarm(page: Page) {
  let release!: () => void;
  const gate = new Promise<void>((r) => { release = r; });
  await page.route(SCHWARM, async (route) => { await gate; await route.continue(); });
  return release;
}
const top = (page: Page, sel: string) => page.locator(sel).evaluate((el) => el.getBoundingClientRect().top + scrollY);

for (const path of ['/kontakt/', '/en/kontakt/']) {
  test(`${path}: das Fenster hält seinen Platz, der Schwarm verschiebt nichts`, async ({ page }) => {
    const release = await holdSwarm(page);
    await page.goto(path);
    const win = page.locator(`${form} > .hm-own-form`);
    await expect(win).toHaveCount(1);
    await expect(win).toBeVisible();
    await expect(page.locator('[data-next]')).toBeVisible();
    const before = { win: await win.boundingBox(), next: await top(page, '[data-next]'), step: await top(page, `${form} [data-step]:not([hidden])`) };
    expect(before.win!.height).toBeGreaterThan(100);
    release();
    await expect(page.locator('.hm-layer')).toHaveCount(1, { timeout: 15_000 });
    await expect(win).toHaveAttribute('data-himmel', /.+/, { timeout: 15_000 });
    // Der Schwarm hat die Fläche übernommen, kein zweites Fenster
    await expect(page.locator('.hm-own-form')).toHaveCount(1);
    expect(await win.boundingBox()).toEqual(before.win);
    expect(await top(page, '[data-next]')).toBe(before.next);
    expect(await top(page, `${form} [data-step]:not([hidden])`)).toBe(before.step);
  });
}

test('„Weiter“ trifft, auch wenn der Schwarm zwischen pointerdown und pointerup ankommt', async ({ page }) => {
  const release = await holdSwarm(page);
  await page.goto('/kontakt/');
  const f = page.locator(form);
  await f.locator('label:has(input[name=anlass])').first().click();
  await f.locator('#f-ort').fill('Köln');
  await f.locator('label.check:has([data-date-open])').click();
  await f.locator('label:has(input[name=art])').first().click();
  const next = f.locator('[data-next]');
  await next.scrollIntoViewIfNeeded();
  const b = (await next.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  release();
  await expect(page.locator('.hm-layer')).toHaveCount(1, { timeout: 15_000 });
  await expect(f.locator('.hm-own-form')).toHaveAttribute('data-himmel', /.+/, { timeout: 15_000 });
  await page.mouse.up();
  await expect(f.locator('[data-step]').nth(1)).toBeVisible();
  await expect(f.locator('[data-step]').first()).toBeHidden();
});

test('ohne JavaScript kein leeres Fenster', async ({ browser }) => {
  const ctx = await browser.newContext({ javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto('/kontakt/');
  await expect(page.locator(`${form} > .hm-own-form`)).toHaveCount(1);
  await expect(page.locator(`${form} > .hm-own-form`)).toBeHidden();
  await ctx.close();
});

test('reduzierte Bewegung: das Fenster steht ab dem ersten Bild und zeigt das stehende Bild', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const release = await holdSwarm(page);
  await page.goto('/kontakt/');
  const win = page.locator(`${form} > .hm-own-form`);
  await expect(win).toBeVisible();
  const box = await win.boundingBox();
  release();
  await expect(win).toHaveAttribute('data-himmel', /.+/, { timeout: 15_000 });
  expect(await win.boundingBox()).toEqual(box);
  await ctx.close();
});
