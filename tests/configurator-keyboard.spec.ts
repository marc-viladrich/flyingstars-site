import { test, expect, type Page } from '@playwright/test';

// Konfigurator + Bildschirmtastatur (Runde 4b, Marc 14.12.2026, iPhone): Ein Tipp in „Euer Text“ quetschte die Bühne zu einer
// schmalen Spalte rechts zusammen. Ursache: Die Tastatur macht das Hochformat niedriger als breit, das Querformat-Layout
// (max-height + orientation: landscape) griff. Jetzt bleibt das Layout gestapelt (--phone-wide), und die Bühne weicht nach
// oben aus, solange das Textfeld mit offener Tastatur fokussiert ist (configurator-keyboard.mjs). Die Tastatur wird
// simuliert, indem das Fenster nach dem Fokus auf 400 px Höhe schrumpft (Playwright verkleinert dabei auch visualViewport).
test.skip(({ isMobile }) => !isMobile, 'Handy-Layout: Projekte mobile und mobile-webkit');
test.use({ reducedMotion: 'reduce' });

const stageBox = (page: Page) => page.locator('.cfg-stage').evaluate((el) => {
  const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
  return { width: Math.round(r.width), bottom: Math.round(r.bottom), top: Math.round(r.top), visible: cs.visibility === 'visible', vw: innerWidth };
});
const panelWidth = (page: Page) => page.locator('.cfg-panel').evaluate((el) => Math.round(el.getBoundingClientRect().width));

test('Tastatur offen: Bühne weicht nach oben aus statt zu schrumpfen, nach Blur ist sie wieder da', async ({ page }) => {
  await page.goto('/drohnenshow-preise/#konfigurator');
  await expect(page.locator('.cfg.is-live')).toHaveCount(1, { timeout: 15_000 });
  const size = page.viewportSize()!;
  const before = await stageBox(page), panelBefore = await panelWidth(page);
  expect(before.width).toBe(before.vw);

  const text = page.locator('#cfg-text');
  await text.scrollIntoViewIfNeeded();
  await text.tap();
  await page.setViewportSize({ width: size.width, height: 400 });
  await expect(page.locator('.cfg')).toHaveClass(/\bstage-away\b/);
  await expect.poll(async () => (await stageBox(page)).bottom).toBeLessThanOrEqual(0);
  const away = await stageBox(page);
  expect(away.width, 'Bühne nicht schmaler als vorher (kein Querformat-Layout)').toBe(before.width);
  expect(away.visible).toBe(false);
  expect(await panelWidth(page), 'Bedienung bleibt volle Breite').toBe(panelBefore);
  await text.pressSequentially('Anna');
  const field = await text.evaluate((el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, h: innerHeight }; });
  expect(field.top).toBeGreaterThanOrEqual(0);
  expect(field.bottom).toBeLessThanOrEqual(field.h);

  await text.blur();
  await expect(page.locator('.cfg')).not.toHaveClass(/\bstage-away\b/);
  await expect.poll(async () => (await stageBox(page)).bottom, { message: 'Bühne wieder im Bild' }).toBeGreaterThan(0);
  const back = await stageBox(page);
  expect(back.visible).toBe(true);
  expect(back.width).toBe(before.width);
});

test('Tastatur schließt ohne Blur: Bühne kommt zurück', async ({ page }) => {
  await page.goto('/drohnenshow-preise/#konfigurator');
  await expect(page.locator('.cfg.is-live')).toHaveCount(1, { timeout: 15_000 });
  const size = page.viewportSize()!;
  const text = page.locator('#cfg-text');
  await text.scrollIntoViewIfNeeded();
  await text.tap();
  await page.setViewportSize({ width: size.width, height: 400 });
  await expect(page.locator('.cfg')).toHaveClass(/\bstage-away\b/);
  // erst warten, bis die Seite die offene Tastatur gesehen hat (WebKit meldet resize erst mit dem nächsten Bild; zwei schnelle
  // Größenwechsel kämen sonst als einer an)
  await expect(page.locator('.cfg[data-keyboard]')).toHaveCount(1);
  await page.setViewportSize(size);
  await expect(page.locator('.cfg')).not.toHaveClass(/\bstage-away\b/);
  await expect(text).toBeFocused();
});

test('Regler und Anlass-Pills lassen die Bühne stehen', async ({ page }) => {
  await page.goto('/drohnenshow-preise/#konfigurator');
  await expect(page.locator('.cfg.is-live')).toHaveCount(1, { timeout: 15_000 });
  await page.locator('#cfg-occasion input').nth(1).focus();
  await page.keyboard.press('Space');
  await page.locator('#cfg-drones').focus();
  await expect(page.locator('.cfg')).not.toHaveClass(/\bstage-away\b/);
});
