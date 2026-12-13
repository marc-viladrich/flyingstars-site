import { test, expect, type Page } from '@playwright/test';
import { fromPrice } from '../src/content/price-model.mjs';
import { EURO_LEVELS, euroLevel } from '../src/scripts/teaser-euros.mjs';

// Teaser des Show-Konfigurators (ConfiguratorTeaser.astro, src/scripts/show-teaser.js), Runde 9: ein Showreel, das sich
// selbst abspielt, in drei Abläufen (start, marke, hochzeit). Daneben seit 11.12.2026 nur die große Drohnenzahl, die
// weich zählt (count-to.js), darunter die Preis-Range als acht Euro-Zeichen (Runde 7, 13.12.2026: kein echter Ab-Preis
// mehr; die Stufe kommt aus dem Preismodell 2027, teaser-euros.mjs); kein Regler, keine Paket- oder Artwahl (Flo: der Regler täuschte
// Bedienbarkeit vor). Das Logo bzw. die Initialen stehen am Anfang und werden mit mehr Drohnen schärfer; die Bühne ist
// ein Link ohne eigenen Tab-Stopp, der Knopf bleibt der Weg per Tastatur. Keine Formularelemente. Lädt erst in der Nähe
// des Viewports, zeichnet außerhalb nicht, steht bei reduzierter Bewegung.
// TEASER_PATH stellt die Seite ein (Standard: Startseite). Die Prüfseite /poc/konfigurator-teaser/ ist seit Runde 20
// gelöscht (Marc, 04.11.2026); die Abläufe „marke“ und „hochzeit“ stehen auf ihren Landingpages.
const PAGE = process.env.TEASER_PATH ?? '/';
const root = (page: Page, sel = '[data-cft-root]') => page.locator(sel).first();
const field = (page: Page, sel?: string) => root(page, sel).locator('[data-cft=field]');
const reach = async (page: Page, sel?: string) => { await root(page, sel).scrollIntoViewIfNeeded(); await expect(root(page, sel)).toHaveAttribute('data-cft-loaded', 'true', { timeout: 20_000 }); };
test('Der Teaser lädt erst in der Nähe des Viewports', async ({ page }) => {
  await page.goto(PAGE);
  const far = await root(page).evaluate((el) => el.getBoundingClientRect().top - innerHeight);
  test.skip(far < 400, 'Der Teaser steht auf dieser Seite schon im ersten Blick.');
  await page.waitForTimeout(800);
  await expect(root(page)).not.toHaveAttribute('data-cft-ready', 'true');
  await reach(page);
});

// 11.12.2026: rechts nur Anzeige (Zahl, Euro-Zeichen), nichts Bedienbares außer dem Knopf
test('Nur Drohnenzahl und Preis, nichts Bedienbares außer genau einem Link zu Show planen', async ({ page }) => {
  await page.goto(PAGE);
  const r = root(page);
  await expect(r.locator('button, select, textarea, input')).toHaveCount(0);
  await expect(r.locator('[data-cft=pkg], [data-cft=thumb], [data-cft=art], .cft-slider')).toHaveCount(0);
  await expect(r.locator('[data-cft=count]')).toBeVisible();
  await expect(r.locator('.cft-count')).toContainText('Drohnen');
  // Runde 7 (Marc): kein echter Preis, sondern die Preis-Range: acht Euro-Zeichen, ohne JavaScript schon mit der Stufe der
  // ersten Zahl (100 Drohnen = ein €), keine Ziffern
  await expect(r.locator('.cft-price [data-cft=euro]').filter({ visible: true })).toHaveCount(EURO_LEVELS);
  await expect(r.locator('.cft-price [data-cft=euro].is-on')).toHaveCount(euroLevel(100));
  await expect(r.locator('.cft-price')).toHaveText('€'.repeat(EURO_LEVELS));
  await expect(r.locator('.cft-price')).not.toHaveText(/\d/);
  await expect(r.locator('a:not([tabindex="-1"])')).toHaveCount(1);
  await expect(r.locator('a.cft-cta')).toHaveText('Show planen');
  await expect(r.locator('a.cft-cta')).toHaveAttribute('href', '/drohnenshow-preise/#konfigurator');
  await expect(r.locator('a.cft-hit')).toHaveAttribute('href', '/drohnenshow-preise/#konfigurator');
  await expect(r.locator('a.cft-hit')).toHaveAttribute('aria-hidden', 'true');
  await expect(r.locator('.cft-mock')).toHaveAttribute('aria-hidden', 'true');
  await expect(r.locator('[role=img]')).toHaveAttribute('aria-label', /Drohnenshow/);
});

test('Logo, Jubiläumszahl und Bokkenrijders wechseln die sichtbare Drohnenzahl und Preisindikation', async ({ page }) => {
  test.setTimeout(150_000); // Runde 16: die Folge ist rund doppelt so lang
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(PAGE);
  await reach(page);
  const r = root(page), count = r.locator('[data-cft=count]'), note = r.locator('[data-cft=note]');
  await expect(count).toBeVisible();
  await expect(r.locator('.cft-price')).toBeVisible();
  // Stufen mitschreiben: Drohnenzahl (Zielwert in data-n, der Text zählt erst hin) → helle Euro-Zeichen
  await page.evaluate(() => {
    const el = document.querySelector('[data-cft-root]')!, c = el.querySelector('[data-cft=count]')!, w = window as unknown as { __steps: [string, number][] };
    const take = () => w.__steps.push([c.getAttribute('data-n') ?? '', Array.from(el.querySelectorAll('[data-cft=euro].is-on')).filter((e) => e.getClientRects().length > 0).length]);
    w.__steps = []; take(); new MutationObserver(take).observe(el, { subtree: true, attributes: true, attributeFilter: ['class', 'data-n'] });
  });
  await expect(note).toHaveCSS('opacity', '1');
  await expect(note).toHaveText('Platz für euer Logo');
  await expect(count).toHaveText('200', { timeout: 15_000 });
  await expect(count).toHaveText('300', { timeout: 15_000 });
  await expect(note).toHaveCSS('opacity', '0', { timeout: 15_000 }); // weiter zu echten Kundenlogos & Motiven
  await expect(count).toHaveText('96', { timeout: 15_000 }); // PUMA (echte Show)
  await expect(count).toHaveText('115', { timeout: 15_000 }); // E.ON (echte Show)
  await expect(count).toHaveText('200', { timeout: 20_000 }); // Torte → 50 / Drehzahl → Sportwagen
  await expect(count).toHaveText('150', { timeout: 20_000 }); // BMW (echte Show)
  await expect(count).toHaveText('250', { timeout: 15_000 }); // Elbphilharmonie
  await expect(count).toHaveText('300', { timeout: 15_000 }); // 1. FC Köln (echte Show)
  await expect(count).toHaveText('400', { timeout: 15_000 }); // Roboter → Greifarm
  await expect(count).toHaveText('500', { timeout: 15_000 }); // Deutschland-Silhouette & Flagge
  await expect(count).toHaveText('600', { timeout: 20_000 }); // Bokkenrijders (echte Showclips: Totenkopf → Flammen → Teufel)
  await expect(count).toHaveText('800', { timeout: 25_000 }); // Phönix
  await expect(count).toHaveText('1.000', { timeout: 20_000 }); // Skyline & Brücke
  const steps = await page.evaluate(() => (window as unknown as { __steps: [string, number][] }).__steps);
  // Runde 7: Zu jeder Drohnenzahl leuchten genau so viele Euro-Zeichen, wie das Preismodell für sie ergibt (euroLevel aus
  // dem Ab-Preis, teaser-euros.mjs); mehr Drohnen nie weniger €, und der Ablauf zeigt die Spanne von € bis weit hinauf
  const level = new Map<number, Set<number>>();
  for (const [n, e] of steps) if (+n && e && e === euroLevel(+n)) { if (!level.has(+n)) level.set(+n, new Set()); level.get(+n)!.add(e); }
  const sorted = [...level.keys()].sort((a, b) => a - b);
  expect(sorted).toEqual(expect.arrayContaining([96, 100, 115, 150, 200, 250, 300, 400, 500, 600, 800, 1000]));
  for (let i = 1; i < sorted.length; i++) expect(euroLevel(sorted[i]), `${sorted[i]} Drohnen`).toBeGreaterThanOrEqual(euroLevel(sorted[i - 1]));
  for (const [lo, hi] of [[100, 200], [200, 300], [300, 600], [600, 1000]]) expect(fromPrice(hi) > fromPrice(lo) && euroLevel(hi) > euroLevel(lo), `${hi} mehr € als ${lo}`).toBe(true);
  await expect(r.locator('[data-cft=euro].is-on')).toHaveCount(euroLevel(1000));
  await expect(r.locator('.cft-price')).not.toHaveText(/\d/);
  expect(errors).toEqual([]);
});

test('Beim Zeigen auf die Bühne erscheint „Eigene Show zusammenstellen“, ein Klick führt in den Konfigurator; auch der Fokus auf dem Knopf zeigt es', async ({ page }, info) => {
  test.skip(info.project.name.startsWith('mobile'), 'Zeigen gibt es nur mit Maus.');
  await page.goto(PAGE);
  await reach(page);
  const hit = root(page).locator('a.cft-hit');
  await expect(hit).toHaveCSS('opacity', '0');
  await root(page).locator('.cft-stage').hover();
  await expect(hit).toHaveCSS('opacity', '1');
  await expect(hit).toContainText('Eigene Show zusammenstellen');
  await page.mouse.move(0, 0);
  await expect(hit).toHaveCSS('opacity', '0');
  await root(page).locator('a.cft-cta').focus(); // Tastatur: der Knopf ist der Tab-Stopp (WebKit springt per Tab nur mit Einstellung auf Links)
  await expect(hit).toHaveCSS('opacity', '1');
  await root(page).locator('.cft-stage').click();
  await expect(page).toHaveURL(/\/drohnenshow-preise\/#konfigurator$/);
});

test('Abläufe für die Landingpages: „marke“ beginnt mit dem Logo, „hochzeit“ mit Initialen im Herz', async ({ page }) => {
  test.setTimeout(60_000);
  // 12.12.2026: die Initialen steigen nur noch bis 200 Drohnen (Teaser vor allem 100–250), das Logo bis 300
  for (const [path, reel, note, top] of [['/drohnenshow-werbung/', 'marke', 'Platz für euer Logo', '300'], ['/drohnenshow-hochzeit/', 'hochzeit', 'Eure Initialen', '200']] as const) {
    await page.goto(path);
    const sel = `[data-cft-root][data-reel=${reel}]`;
    await reach(page, sel);
    const annotation = root(page, sel).locator('[data-cft=note]');
    await expect(annotation).toHaveCSS('opacity', '1');
    await expect(annotation).toContainText(note);
    await expect(root(page, sel).locator('[data-cft=count]')).toHaveText(top, { timeout: 15_000 });
  }
});

test('Die globale Pause hält die sichtbare Bühne an und lässt sie wieder starten', async ({ page }) => {
  await page.goto(PAGE);
  await reach(page);
  await expect(field(page)).toHaveAttribute('data-running', 'true');
  await page.getByRole('button', {name: 'Bewegung pausieren'}).click();
  await reach(page);
  await expect(field(page)).toBeVisible();
  await expect(field(page)).toHaveAttribute('data-running', 'false');
  await page.getByRole('button', {name: 'Bewegung fortsetzen'}).click();
  await reach(page);
  await expect(field(page)).toHaveAttribute('data-running', 'true');
});

test('Außerhalb des Viewports zeichnet die Engine nicht, bei reduzierter Bewegung steht die Bokkenrijders-Maske in Ruhe', async ({ page }) => {
  await page.goto(PAGE);
  await reach(page);
  await expect(field(page)).toHaveAttribute('data-running', 'true');
  await page.evaluate(() => scrollTo(0, 0));
  await expect(field(page)).toHaveAttribute('data-running', 'false');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await reach(page);
  await expect(field(page)).toHaveAttribute('data-running', 'false');
  expect(Number(await field(page).getAttribute('data-points'))).toBe(600);
});

test('Die große Zahl zählt beim Wechsel durch Zwischenwerte und springt bei reduzierter Bewegung', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto(PAGE);
  await reach(page);
  const count = root(page).locator('[data-cft=count]');
  // alle gezeigten Texte während eines Wechsels mitschreiben
  const shown = await count.evaluate(async (el) => {
    const seen: number[] = [], from = el.getAttribute('data-n');
    const obs = new MutationObserver(() => seen.push(Number(el.textContent)));
    obs.observe(el, { childList: true, characterData: true, subtree: true });
    const deadline = performance.now() + 20_000;
    while (performance.now() < deadline && el.getAttribute('data-n') === from) await new Promise(requestAnimationFrame);
    await new Promise((res) => setTimeout(res, 900));
    obs.disconnect();
    return { from: Number(from), to: Number(el.getAttribute('data-n')), seen };
  });
  expect(shown.to).not.toBe(shown.from);
  expect(shown.seen.at(-1)).toBe(shown.to);
  const [low, high] = [shown.from, shown.to].sort((a, b) => a - b);
  expect(shown.seen.some((n) => n > low && n < high)).toBe(true);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await reach(page);
  await expect(field(page)).toHaveAttribute('data-running', 'false');
  await expect(count).toHaveText(/^\d+$/);
  expect(await count.textContent()).toBe(await count.getAttribute('data-n'));
});
