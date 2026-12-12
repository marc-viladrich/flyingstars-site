import { test, expect, devices, type Locator, type Page } from '@playwright/test';

// Handy quer (Audit 3, V13/V14, 19.11.2026): bei 844 × 390 lagen klebende Bühne, Abspielleiste und feste Preisleiste über
// der Bedienung, 3D+ ließ sich nicht antippen, und die Erklärungen der Sicherheitszeichnung liefen unter den Bildschirmrand.
// Seitdem stehen Bedienung und Bühne quer nebeneinander (show-configurator.css), und die Erklärung wählt die Seite, auf der
// sie ganz zu sehen ist (LandingSite.astro). Geprüft wird mit echtem Tap im iPhone-Profil von WebKit.
const { defaultBrowserType: _, ...phone } = devices['iPhone 13 landscape'];
test.use({ ...phone, reducedMotion: 'reduce' });
test.skip(({ browserName }) => browserName !== 'webkit', 'iPhone-Querformat: WebKit');

const CFG = '/drohnenshow-preise/';
const SIZES = [[844, 390], [740, 360], [932, 430]] as const;

/** Nach scrollIntoView trifft die Mitte des Elements das Element selbst, nicht Bühne, Spieler oder Preisleiste. */
const hitsItself = (loc: Locator) => loc.evaluate((el) => {
  el.scrollIntoView({ block: 'center', behavior: 'instant' });
  const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { ok: !!hit && (hit === el || el.contains(hit)), hit: hit ? `${hit.tagName}#${hit.id}.${hit.getAttribute('class') ?? ''}` : 'nichts' };
});
/** Sichtbarer Bereich zwischen Kopfzeile und Preisleiste */
const band = (page: Page) => page.evaluate(() => {
  const bar = document.querySelector('.cfg-bar')!.getBoundingClientRect(), nav = document.querySelector('.nav')!.getBoundingClientRect();
  return { top: Math.max(0, nav.bottom), bottom: getComputedStyle(document.querySelector('.cfg-bar')!).visibility === 'visible' ? bar.top : innerHeight };
});

for (const [width, height] of SIZES) {
  test.describe(`Handy quer ${width} × ${height}`, () => {
    test.use({ viewport: { width, height } });

    test('jedes Bedienelement des Konfigurators ist per Tap erreichbar', async ({ page }) => {
      await page.goto(`${CFG}#konfigurator`);
      await expect(page.locator('#cfg-field')).toBeVisible();
      const controls: [string, Locator][] = [
        ['Anlass', page.locator('#cfg-occasion label[data-occasion]').first()],
        ['Drohnen', page.locator('#cfg-drones')],
        ['Text', page.locator('#cfg-text')],
        ['Logo', page.locator('#cfg-upload')],
        ['Anfragen', page.locator('#cfg-cta')],
      ];
      for (const [name, loc] of controls) expect(await hitsItself(loc), name).toMatchObject({ ok: true });
      // Preismodell 2027: Show-Art und Upgrades sind raus; die Drohnenzahl mit Ab-Preis steht über dem Regler
      for (const gone of ['#cfg-arts', '#cfg-up-toggle', '#cfg-upgrades']) await expect(page.locator(gone)).toHaveCount(0);
      expect(await hitsItself(page.locator('#cfg-price')), 'Ab-Preis').toMatchObject({ ok: true });

      // echte Taps: ein anderer Anlass wird gewählt; Regler, Logo und Anfrage: Trefferprüfung des Taps
      const wedding = page.locator('#cfg-occasion label[data-occasion="hochzeit"]');
      expect(await hitsItself(wedding), 'Hochzeit').toMatchObject({ ok: true });
      await wedding.tap();
      await expect(page.locator('#cfg-occasion input[value="hochzeit"]')).toBeChecked();
      await page.locator('#cfg-drones').tap({ trial: true });
      await page.locator('#cfg-text').tap();
      await expect(page.locator('#cfg-text')).toBeFocused();
      // Logo-Auswahl und Anfrage öffnen Dateidialog bzw. führen weiter: nur die Trefferprüfung des Taps
      await page.locator('#cfg-upload').tap({ trial: true });
      await page.locator('#cfg-cta').tap({ trial: true });
    });

    test('das fokussierte Textfeld steht ganz zwischen Kopfzeile und Preisleiste', async ({ page }) => {
      await page.goto(`${CFG}#konfigurator`);
      await expect(page.locator('#cfg-field')).toBeVisible();
      const text = page.locator('#cfg-text');
      await text.focus();
      // show-configurator.js rückt das Feld nach dem eigenen Fokus-Scroll des Browsers nach (120 ms)
      await expect.poll(async () => {
        const [r, b] = [await text.boundingBox(), await band(page)];
        return !!r && r.y >= b.top && r.y + r.height <= b.bottom;
      }).toBe(true);
      expect(await text.evaluate((el) => { const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return hit === el; })).toBe(true);
    });

    // Audit 4 (V14-Rest): die Lage muss in jeder erreichbaren Scrollposition gelten. Jede Nummer wird oben (unter der
    // Kopfzeile), mittig und unten im Bild angetippt; danach scrollt die Seite noch ein Stück weiter (wie beim Tippen im
    // Schwungscrollen), und die Erklärung muss nach dem Stillstand wieder ganz zu sehen sein
    test('die Erklärungen der Sicherheitszeichnung stehen in jeder Scrollposition ganz im Bild', async ({ page }) => {
      await page.goto('/');
      const map = page.locator('[data-st-map]').first();
      await map.scrollIntoViewIfNeeded();
      await expect(map.locator('.st-hot').first()).toBeVisible();
      const zones = await map.locator('.st-hot[data-hot]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.hot!));
      expect(zones.length).toBeGreaterThanOrEqual(5);
      const inView = async (zone: string, where: string) => {
        const tip = map.locator(`.st-tips li[data-tip="${zone}"]`);
        await expect(tip, where).toBeVisible();
        const box = await tip.evaluate((el) => {
          const t = el.getBoundingClientRect(), nav = document.querySelector('.nav')!.getBoundingClientRect();
          const h = document.querySelector(`[data-hot="${(el as HTMLElement).dataset.tip}"]`)!.getBoundingClientRect();
          return { top: t.top, bottom: t.bottom, left: t.left, right: t.right, nav: Math.max(0, nav.bottom), vh: innerHeight, vw: innerWidth,
            coversNumber: t.left < h.right && t.right > h.left && t.top < h.bottom && t.bottom > h.top };
        });
        expect(box.top, where).toBeGreaterThanOrEqual(box.nav - 1);
        expect(box.bottom, where).toBeLessThanOrEqual(box.vh + 1);
        expect(box.left, where).toBeGreaterThanOrEqual(0);
        expect(box.right, where).toBeLessThanOrEqual(box.vw);
        expect(box.coversNumber, where).toBe(false);
      };
      for (const zone of zones) for (const block of ['start', 'center', 'end'] as const) {
        const hot = map.locator(`.st-hot[data-hot="${zone}"]`);
        await hot.evaluate((el, block) => el.scrollIntoView({ block, behavior: 'instant' }), block);
        await hot.tap();
        await inView(zone, `${zone} ${block}`);
        // weiterscrollen, solange die Nummer im Bild bleibt; die Erklärung bleibt offen (der nach dem Tap stehende
        // Mauszeiger öffnet oder schließt nichts) und sucht nach dem Stillstand ihren Platz neu
        const shift = { start: -120, center: 100, end: 120 }[block];
        await page.evaluate((y) => scrollBy({ top: y, behavior: 'instant' }), shift);
        await expect.poll(() => hot.evaluate((el) => { const r = el.getBoundingClientRect(), nav = Math.max(0, document.querySelector('.nav')!.getBoundingClientRect().bottom); return r.top >= nav && r.bottom <= innerHeight; })).toBe(true);
        await page.waitForTimeout(300);
        await expect(map.locator('.st-tips li.on')).toHaveAttribute('data-tip', zone);
        await inView(zone, `${zone} ${block}, ${shift} px weiter`);
      }
    });
  });
}
