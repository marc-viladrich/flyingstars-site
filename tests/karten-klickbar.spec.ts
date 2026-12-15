import { test, expect, type Page } from '@playwright/test';

// Runde 7 (Marc, 15.12.2026): „Jede Karte mit genau einem Hauptziel soll komplett klickbar sein, nicht nur der Button.“
// Muster .clickable-parent / .focus-parent / .card-main (global.css → „Ganze Karte klickbar“). Je Seite eine Karte:
// Klick auf die Kartenfläche (nicht den Link) führt zum Hauptziel; Tastaturfokus auf dem Hauptziel zeigt den Rahmen an der Karte.
const cases = [
  { name: 'Anlasskarte (Startseite)', route: '/', card: '.occ.clickable-parent', area: '.card-title' },
  { name: 'Paketstufe (Preisseite)', route: '/drohnenshow-preise/', card: '.tier-design.clickable-parent', area: '.tag' },
  { name: 'Abschluss-Kasten (Hochzeit)', route: '/drohnenshow-hochzeit/', card: '.promise.clickable-parent', area: ':is(h2, h3)' },
];

const target = async (page: Page, card: string) => {
  const el = page.locator(card).first();
  await el.scrollIntoViewIfNeeded();
  const href = await el.locator('.card-main').getAttribute('href');
  expect(href, 'Hauptziel mit href').toBeTruthy();
  return { el, url: new URL(href!, page.url()).href };
};

for (const c of cases) {
  test(`${c.name}: Klick auf die Karte führt zum Hauptziel`, async ({ page }) => {
    await page.goto(c.route);
    const { el, url } = await target(page, c.card);
    // Mausklick an die Stelle des Titels/Textes: dort liegt das Overlay bzw. die Hover-Zone des Hauptlinks (Playwrights
    // locator.click() würde das als „verdeckt“ ablehnen, genau das ist hier aber gewollt)
    const box = (await el.locator(c.area).first().boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    // Pfad und Anker zählen; Anfrage-Links auf derselben Seite übernehmen ihre Parameter ins Formular und tilgen sie aus der URL
    const want = new URL(url);
    await expect.poll(() => { const u = new URL(page.url()); return u.pathname + u.hash; }).toBe(want.pathname + want.hash);
  });

  test(`${c.name}: Fokus auf dem Hauptziel zeigt den Rahmen an der Karte`, async ({ page }) => {
    await page.goto(c.route);
    const { el } = await target(page, c.card);
    await page.keyboard.press('Tab'); // Tastatur-Modalität (focus-modality.ts), sonst blendet global.css Fokusrahmen aus
    await el.locator('.card-main').focus();
    const ring = await el.evaluate((card) => {
      const main = card.querySelector('.card-main')!;
      const cs = getComputedStyle(card), ms = getComputedStyle(main);
      return { card: cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2, link: ms.outlineStyle !== 'none' && parseFloat(ms.outlineWidth) > 0 };
    });
    expect(ring).toEqual({ card: true, link: false });
  });
}
