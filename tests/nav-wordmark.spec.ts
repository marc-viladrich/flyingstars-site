import { test, expect } from '@playwright/test';

// Runde 8 (Marc, 14.12.2026: „Schriftzug FlyingStars zumindest im Footer beim Logo, idealerweise auch in der Header-Navi,
// falls es da nicht zu eng wird“). Footer: immer. Kopfzeile und Menü-Kopf auf dem Handy: ab 390 px, einzeilig, ohne dass er
// die Sprachwahl berührt oder die Zeile überläuft, in allen Sprachen (NL/EN haben andere Sprachkürzel und Menütexte).
test.use({ reducedMotion: 'reduce' });
const gap = (a: DOMRect, b: DOMRect) => b.left - a.right;

for (const path of ['/', '/en/', '/nl/']) {
  for (const width of [390, 393, 402, 430]) {
    test(`Schriftzug in Kopfzeile ${path} @${width}`, async ({ page, isMobile }) => {
      test.skip(!isMobile, 'Handybreiten');
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      const word = page.locator('header.nav .logo span');
      await expect(word).toBeVisible();
      const m = await page.evaluate(() => {
        const nav = document.querySelector('header.nav')!, logo = nav.querySelector('.logo span')!;
        const next = [...nav.children].filter((e) => e !== nav.querySelector('.logo') && getComputedStyle(e).display !== 'none')[0]!;
        const lh = parseFloat(getComputedStyle(logo).fontSize) * 1.6;
        return { lines: logo.getBoundingClientRect().height > lh ? 2 : 1, word: logo.getBoundingClientRect().toJSON(), next: next.getBoundingClientRect().toJSON(), overflow: nav.scrollWidth - nav.clientWidth, doc: document.documentElement.scrollWidth - innerWidth };
      });
      expect(gap(m.word as DOMRect, m.next as DOMRect), 'Abstand Schriftzug → nächstes Element').toBeGreaterThanOrEqual(8);
      expect(m.lines, 'Schriftzug einzeilig').toBe(1);
      expect(m.overflow).toBeLessThanOrEqual(0);
      expect(m.doc).toBeLessThanOrEqual(0);
      // Menü-Kopf liegt deckungsgleich auf der Kopfzeile
      await page.locator('[data-menu-open]').tap();
      await expect(page.locator('#mobile-menu .logo span')).toBeVisible();
    });
  }
  test(`Schriftzug im Footer ${path}`, async ({ page }) => {
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await expect(page.locator('footer .footer-brand .logo span')).toBeVisible();
    }
  });
}

test('unter 390 px fällt der Schriftzug in der Kopfzeile weg, im Footer bleibt er einzeilig', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Handybreiten');
  for (const width of [320, 360, 375]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto('/');
    await expect(page.locator('header.nav .logo span')).toBeHidden();
    const foot = page.locator('footer .footer-brand .logo span');
    await expect(foot).toBeVisible();
    expect(await foot.evaluate((e) => e.getBoundingClientRect().height < parseFloat(getComputedStyle(e).fontSize) * 1.6)).toBe(true);
  }
});
