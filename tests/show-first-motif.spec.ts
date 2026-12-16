import { test, expect, type Page } from '@playwright/test';

// Runde 7 (Marc, 13.12.2026): „Frischer Browser ohne Cache: Winter & Silvester ist voreingestellt, startet aber nicht beim
// ersten Motiv (Schneeflocke 2D, 3D, dann Lichterbaum), sondern beim fünften o. ä. (Stern formt sich aus dem Christbaum).
// Soll beim Anfang beginnen.“ Ursache: Die erste Ansicht des Konfigurators steht schon geformt (instant), und show-field.js
// stellte sie dabei ans Ende des ersten Motivs (motifEnd), bei einer Geschichte also an deren letztes Bild.
// Wächter: In einem frischen Browser (jeder Test hat seinen eigenen Kontext ohne sessionStorage/localStorage) steht der
// Ablauf beim ersten Bild, das die Bühne zeigt, und beim ersten Sichtbarwerden der Bühne auf Bild 0 (erstes Bild des
// ersten Motivs): im Konfigurator der Preisseite für jeden Anlass, in den Teasern auf Startseite und Landingpages.
const CFG = process.env.CFG_PATH ?? '/drohnenshow-preise/';

/** Merkt sich je Bühne (Canvas) das erste gezeigte Bild und das Bild beim ersten Sichtbarwerden. */
async function watchFirstBeat(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __first: Record<string, { first?: string; visible?: string }> };
    w.__first = {};
    // Speicher vor allen Seitenskripten (ein frischer Browser bringt nichts mit)
    try { (window as unknown as { __storageAtStart: number }).__storageAtStart = sessionStorage.length + localStorage.length; } catch { /* privat */ }
    const key = (c: Element) => c.closest('[data-cft-root]')?.getAttribute('data-reel') ?? (c.id || 'canvas');
    const seen = new WeakSet<Element>();
    new MutationObserver((list) => {
      for (const m of list) {
        const c = m.target as HTMLCanvasElement;
        if (c.tagName !== 'CANVAS' || !c.dataset.beat) continue;
        const k = key(c), rec = (w.__first[k] ??= {});
        rec.first ??= c.dataset.beat;
        if (seen.has(c)) continue;
        seen.add(c);
        new IntersectionObserver((entries, io) => {
          if (!entries.some((e) => e.isIntersecting)) return;
          io.disconnect();
          rec.visible ??= c.dataset.beat;
        }).observe(c);
      }
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-beat'] });
  });
}
const firstBeats = (page: Page, k: string) => page.evaluate((k) => (window as unknown as { __first: Record<string, { first?: string; visible?: string }> }).__first[k], k);

test('Frischer Browser: der voreingestellte Anlass beginnt beim ersten Motiv', async ({ page, context }) => {
  await watchFirstBeat(page);
  await page.goto(CFG);
  expect(await page.evaluate(() => (window as unknown as { __storageAtStart: number }).__storageAtStart)).toBe(0);
  expect(await context.cookies()).toEqual([]);
  const field = page.locator('#cfg-field');
  await field.scrollIntoViewIfNeeded();
  await expect.poll(() => firstBeats(page, 'cfg-field').then((r) => r?.visible), { timeout: 30_000 }).toBeDefined();
  expect(await firstBeats(page, 'cfg-field')).toEqual({ first: '0', visible: '0' });
});

test('Konfigurator: jeder Anlass beginnt beim ersten Bild seines ersten Motivs', async ({ page }) => {
  test.setTimeout(120_000);
  const ids = await (async () => { await page.goto(CFG); return page.locator('#cfg-occasion input[name=occasion]:not([value=logo])').evaluateAll((l) => l.map((i) => (i as HTMLInputElement).value)); })();
  expect(ids.length).toBeGreaterThan(3);
  await watchFirstBeat(page);
  for (const id of ids) {
    await page.goto(`${CFG}?anlass=${id}`);
    await page.locator('#cfg-field').scrollIntoViewIfNeeded();
    await expect.poll(() => firstBeats(page, 'cfg-field').then((r) => r?.visible), { timeout: 30_000, message: id }).toBeDefined();
    expect(await firstBeats(page, 'cfg-field'), id).toEqual({ first: '0', visible: '0' });
  }
});

test('Teaser: Startseite und Landingpages beginnen beim ersten Motiv', async ({ page }) => {
  test.setTimeout(120_000);
  await watchFirstBeat(page);
  for (const [path, reel] of [['/', 'start'], ['/drohnenshow/werbung-marketing/', 'marke'], ['/drohnenshow/hochzeit/', 'hochzeit']] as const) {
    await page.goto(path);
    const root = page.locator(`[data-cft-root][data-reel=${reel}]`).first();
    await root.scrollIntoViewIfNeeded();
    await expect(root).toHaveAttribute('data-cft-loaded', 'true', { timeout: 30_000 });
    await expect.poll(() => firstBeats(page, reel).then((r) => r?.visible), { timeout: 30_000, message: reel }).toBeDefined();
    expect(await firstBeats(page, reel), reel).toEqual({ first: '0', visible: '0' });
  }
});
