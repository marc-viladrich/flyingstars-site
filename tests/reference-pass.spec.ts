import { test, expect, type Page } from '@playwright/test';

// Findings from the second comparison pass against the shared Vercel reference.
// Base.astro has rendered social previews as JPEG since ead2146, at the configured build origin.
// Read that origin from the canonical URL so preview/CI builds exercise the same contract.
const expectSocialImage = async (page: Page) => {
  const canonical = new URL((await page.locator('link[rel="canonical"]').getAttribute('href'))!);
  const image = new URL((await page.locator('meta[property="og:image"]').getAttribute('content'))!);
  expect(image.origin).toBe(canonical.origin);
  expect(image.pathname).toMatch(/^\/_astro\/[^/?#]+\.jpg$/);
  const response = await page.request.get(`${image.pathname}${image.search}`);
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toMatch(/^image\/jpeg/);
};

const cases = [
  { route: '/referenzen/musikalischer-teaser-bokkenrijders/', nextChars: 6, title: 'Bokkenrijders: 600 Drohnen im Musical in Maastricht | FlyingStars' },
  { route: '/referenzen/nfl-berlin-game/', nextChars: 8, title: 'NFL Berlin Game: 300 Drohnen für die Indianapolis Colts | FlyingStars' },
  { route: '/referenzen/exploring-reinvented-der-neue-ford-explorer/', nextChars: 4, title: 'Exploring Reinvented: 350 Drohnen für den neuen Ford Explorer | FlyingStars' },
  { route: '/referenzen/puma-bundesliga/', nextChars: 13, title: 'PUMA: 100 Drohnen zum Anstoß eines Bundesliga-Derbys | FlyingStars' },
];

/** Puts the element at the bottom edge of the viewport and reports what the visitor would hit at its corners. */
const hitAtBottom = (page: Page, selector: string) => page.locator(selector).evaluate((element) => {
  element.scrollIntoView({ block: 'end', behavior: 'instant' });
  const r = element.getBoundingClientRect();
  return [[r.left + 4, r.bottom - 4], [r.right - 4, r.bottom - 4], [r.left + 4, r.top + 4]].every(([x, y]) => {
    const hit = document.elementFromPoint(x, y);
    return hit === element || element.contains(hit);
  });
});

test('Globaler Pausenschalter sitzt im Header und verdeckt keine Bedienelemente', async ({ page }) => {
  await page.goto('/drohnenshow-preise/');
  await expect(page.locator('header.nav').getByRole('button', { name: 'Bewegung pausieren', exact: true })).toBeVisible();
  for (const selector of ['#pakete .is-rec .btn.primary', '#pakete .is-rec .tier-actions .link']) expect(await hitAtBottom(page, selector), selector).toBe(true);
  await page.goto('/referenzen/nfl-berlin-game/');
  expect(await hitAtBottom(page, '.c-credits div:first-child dd')).toBe(true);
});

test('Pausierte Bewegung bleibt beim Seitenwechsel pausiert', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Bewegung pausieren', exact: true }).click();
  await page.goto('/referenzen/musikalischer-teaser-bokkenrijders/');
  await expect(page.getByRole('button', { name: 'Bewegung fortsetzen', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveClass(/motion-paused/);
  await page.getByRole('button', { name: 'Bewegung fortsetzen', exact: true }).click();
  await page.goto('/drohnenshow-preise/');
  await expect(page.getByRole('button', { name: 'Bewegung pausieren', exact: true })).toHaveAttribute('aria-pressed', 'false');
});

for (const project of cases) {
  test(`Case übernimmt Metadaten, Navigation und Titelgröße der Referenz: ${project.route}`, async ({ page }) => {
    await page.goto(project.route);
    await expect(page).toHaveTitle(project.title);
    await expectSocialImage(page);
    if (await page.getByRole('navigation', { name: 'Hauptnavigation', exact: true }).isVisible()) {
      await expect(page.locator('header.nav nav a[href="/referenzen/"]')).toHaveAttribute('aria-current', 'true');
    }
    // The reference scales the next-case title by its longest word (values taken from its markup).
    await expect(page.locator('.c-next b')).toHaveAttribute('style', `--chars:${project.nextChars}`);
  });
}

test('Startseite trägt Titel, Beschreibung und Vorschaubild der Referenz', async ({ page }) => {
  await page.goto('/');
  // Titel und Beschreibung nach Moritz' Webtext Startseite (15.11.2026), siehe src/content/pages/index.yaml
  await expect(page).toHaveTitle(/^Drohnenshow buchen vom Anbieter mit 150\+ Shows/);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /u\.a\. VW, NFL & Umwelthilfe/);
  await expectSocialImage(page);
});

// Der alte Preisrechner ist seit dem 30.10.2026 nicht mehr auf der Preisseite; das Formular übernimmt den Text weiterhin aus der Adresse.
test('Text am Himmel wandert mit der Anfrage ins Formular', async ({ page }) => {
  await page.goto('/?paket=HORIZON&drohnen=200&text=ANNA+%26+TOM#anfrage');
  await expect(page.locator('#inquiry-form [name=paket]:checked')).toHaveValue('HORIZON');
  await expect(page.locator('#inquiry-form [name=message]')).toHaveValue('Text am Himmel: ANNA & TOM');
});

test('Scrollstory hebt auf breiten Bildschirmen nur den aktiven Abschnitt hervor', async ({ page }, info) => {
  test.skip(!['desktop', 'webkit'].includes(info.project.name), 'Mobil stehen alle Abschnitte untereinander mit eigenem Bild.');
  await page.goto('/referenzen/musikalischer-teaser-bokkenrijders/');
  const steps = page.locator('.c-step');
  await steps.nth(1).scrollIntoViewIfNeeded();
  await expect(steps.nth(1)).toHaveClass(/\bon\b/);
  // gedimmt wird die Schlagzeile in der h2 (global.css, nur zweispaltig), nicht die h2 selbst
  const opacity = (index: number) => steps.nth(index).locator('h2 .head-line').evaluate((node) => Number(getComputedStyle(node).opacity));
  await expect.poll(() => opacity(1)).toBe(1);
  await expect.poll(() => opacity(0)).toBeLessThan(1);
});

/** Counts coloured formation pixels; the grey dimension lines do not count. */
const colouredPixels = (page: Page, selector: string) => page.locator(selector).evaluate((node) => {
  const canvas = node as HTMLCanvasElement;
  const d = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 40 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 60) n++;
  return n;
});

test('Formationen erscheinen fertig, wenn die Bewegung schon pausiert ist', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('flyingstars:motion', 'paused'));
  await page.goto('/referenzen/nfl-berlin-game/');
  await page.locator('.c-play').scrollIntoViewIfNeeded();
  await expect(page.locator('[data-tally]')).toContainText('289 Drohnen');
  await expect.poll(() => colouredPixels(page, 'canvas[data-formation]')).toBeGreaterThan(500);
});

test('Anlass-Seiten: Klick irgendwo aufs Video hält es an und startet es wieder', async ({ page }) => {
  // Ein winziges Testvideo ersetzt das Original des Seitenkopfs (seit 08.12.2026 lokal unter /media/video/)
  await page.route('**/media/video/*.mp4', (route) => route.fulfill({ path: 'tests/fixtures/tiny.webm', contentType: 'video/webm' }));
  await page.goto('/drohnenshow-werbung/');
  const host = page.locator('[data-lh-reel]');
  const toggle = page.locator('[data-lh-toggle]');
  await expect(host).toHaveClass(/is-on/, { timeout: 15000 });
  const box = (await host.boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.5);
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await page.mouse.click(box.x + box.width * 0.3, box.y + box.height * 0.3);
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
});

// Marc, 21.11.2026: „Bei Marken & Werbung sollte das Video auch wie bei der Startseite oben und autoplay sein. Aber halt
// auch 480p für geringe Datenmengen.“ Gilt für alle Anlass-Seitenköpfe mit Video (Werbung, Indoor, Über uns). Die Hochzeit
// zeigt seit Runde 14 Formationen statt Video (tests/landing-hero-show.spec.ts).
for (const path of ['/drohnenshow-werbung/', '/drohnenshow-indoor/']) {
  test(`Handy: Video im Seitenkopf von ${path} steht über der Überschrift und läuft von selbst in 480p`, async ({ page, isMobile }) => {
    test.skip(!isMobile, 'nur Handy');
    await page.goto(path);
    const host = page.locator('[data-lh-reel]');
    await expect(host).toHaveClass(/is-on/, { timeout: 15000 });
    expect(await page.locator('[data-lh-reel] video').evaluate((v: HTMLVideoElement) => v.currentSrc)).toMatch(/-mobile-480-v\d+\.mp4$/);
    const frame = (await host.boundingBox())!, heading = (await page.locator('#hero-h').boundingBox())!;
    expect(frame.y + frame.height).toBeLessThanOrEqual(heading.y);
  });
}
