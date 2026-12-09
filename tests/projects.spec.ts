import { test, expect } from '@playwright/test';
import { redirects } from './routes';
import { LOCALES, localizedHref } from '../src/i18n/routing.mjs';

const cases = [
  { route: '/referenzen/musikalischer-teaser-bokkenrijders/', name: 'Bokkenrijders' },
  { route: '/referenzen/nfl-berlin-game/', name: 'NFL Berlin Game' },
  { route: '/referenzen/exploring-reinvented-der-neue-ford-explorer/', name: 'Ford Explorer', droneCount: 369, pictures: 6, next: '/referenzen/puma-bundesliga/' },
  { route: '/referenzen/puma-bundesliga/', name: 'PUMA', droneCount: 78, pictures: 4, next: '/referenzen/musikalischer-teaser-bokkenrijders/' },
];

// Bokkenrijders und NFL zeigen seit Dezember 2026 die Showfolge statt Galerie und Formation (case-fallstudien.spec.ts).
type Case = (typeof cases)[number];
type FormationCase = Case & { droneCount: number; pictures: number; next: string };
const hasFormation = (c: Case): c is FormationCase => 'droneCount' in c && typeof c.droneCount === 'number';
for (const project of cases.filter(hasFormation)) {
  test(`${project.name}: Geschichte, echte Formation und nächstes Projekt`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(project.route);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(project.name);
    await expect(page.locator('.c-step')).toHaveCount(4);
    await expect(page.locator('.c-track figure')).toHaveCount(project.pictures);
    // Kopf wie auf der Startseite: stummes Showvideo ohne Abspielknopf (Marc, 01.11.2026)
    await expect(page.locator('.c-hero video[data-reel]')).toHaveJSProperty('muted', true);
    await expect(page.locator('.c-hero video[data-reel]')).not.toHaveAttribute('controls');
    await expect(page.getByRole('button', { name: /Showvideo abspielen/ })).toHaveCount(0);
    const formation = page.locator('.c-play');
    await formation.scrollIntoViewIfNeeded();
    await expect(page.locator('[data-tally]')).toContainText(`${project.droneCount} Drohnen`);
    await expect(page.locator('[data-replay]')).toBeEnabled();
    await page.getByRole('button', { name: 'Animation pausieren', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Animation fortsetzen', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Noch mal starten', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Animation pausieren', exact: true })).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.c-next')).toHaveAttribute('href', project.next);
    expect(errors).toEqual([]);
  });
}

test('Referenzen verlinken alle vier Fälle und blenden redaktionelle Entwürfe aus', async ({ page }) => {
  await page.goto('/referenzen/');
  await expect(page.locator('header.nav nav a[href="/referenzen/"]')).toHaveAttribute('aria-current', 'page');
  for (const project of cases) await expect(page.locator(`a.proj[href="${project.route}"]`).first()).toBeVisible();
  await expect(page.getByText('Beispielprojekt', { exact: true })).toHaveCount(0);
  await page.locator(`a.proj[href="${cases[0].route}"]`).first().click();
  await expect(page).toHaveURL(new RegExp(cases[0].route));
});

// „Projekte“ heißt seit dem 30.10.2026 „Referenzen“. Alte Adressen leiten auf die neuen /referenzen/-URLs weiter.
const moved: Record<string, string> = {
  '/projekte/': '/referenzen/',
  '/leistungen/': '/drohnenshow-preise/',
  '/warum-wir/': '/ueber-uns/',
  // Konfigurator steht seit der sechzehnten Fassung (31.10.2026) direkt auf der Preisseite
  '/show-konfigurator/': '/drohnenshow-preise/#konfigurator',
};
const consolidatedPosts: Record<string, string> = {
  '/en/blog/2025-08-05-netherlands-fireworks-ban-impact-on-new-years-celebrations-2026-new/': '/en/blog/2025-07-14-niederlande-feuerwerk-verbot/',
  '/en/netherlands-fireworks-ban-impact-on-new-years-celebrations-2026-new/': '/en/blog/2025-07-14-niederlande-feuerwerk-verbot/',
};

test('Alte Adressen leiten auf die neue Seite weiter', async ({ page }) => {
  const localizedMoves = {
    ...Object.fromEntries(LOCALES.flatMap(locale => Object.entries(moved).map(([from, to]) => [localizedHref(from, locale), localizedHref(to, locale)]))),
    ...consolidatedPosts,
  };
  expect(redirects).toEqual(Object.keys(localizedMoves).sort());
  for (const [from, to] of Object.entries(localizedMoves)) {
    await page.goto(from);
    await expect(page).toHaveURL(new RegExp(`${to.replaceAll('/', '\\/')}$`));
    // canonical ohne Sprungmarke
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', new RegExp(`${to.split('#')[0]}$`));
  }
});

test('Referenzen zeigen die Zahl der Shows pro Jahr', async ({ page }) => {
  await page.goto('/referenzen/');
  const years = page.locator('#pro-jahr .cell');
  await expect(years).toHaveCount(6);
  await expect(years.last()).toContainText('178');
});

// Real source material without a downloadable hero loop or formation file.
const addedCases = [
  { route: 'hochzeit-recklinghausen', name: 'Hochzeit', video: 'WRoA4dbs88w', gallery: 0 },
  { route: 'heiratsantrag-hugenpoet', name: 'Hugenpoet', video: 'JhOLT_DfA8M', gallery: 0 },
  { route: 'loreal-prada-rheinturm', name: 'Prada Paradoxe', video: 'm2K9VoelZYY', gallery: 3 },
];
for (const project of addedCases) {
  test(`${project.name}: belegte Geschichte ohne erfundene Medien`, async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`/referenzen/${project.route}/`);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(project.name);
    await expect(page.locator('.c-step')).toHaveCount(3);
    await expect(page.locator('.c-hero video, .c-play')).toHaveCount(0);
    await expect(page.locator('.c-track figure')).toHaveCount(project.gallery);
    await expect(page.getByRole('link', { name: /Originalfilm/ })).toHaveAttribute('href', `https://www.youtube.com/watch?v=${project.video}`);
    await expect(page.locator('.c-next')).toHaveAttribute('href', /\/$/);
    expect(errors).toEqual([]);
  });
}

test('Alle Hochzeits- und Werbekarten verlinken sprachgleiche Fallstudien', async ({ page }) => {
  for (const locale of LOCALES) {
    for (const slug of ['drohnenshow-hochzeit', 'drohnenshow-werbung']) {
      await page.goto(localizedHref(`/${slug}/`, locale));
      const cards = page.locator('#referenzen .proj');
      // Werbung nach Moritz' Webtext: sechs Referenzen (drohnenshow-werbung.yaml, projects), Hochzeit zwei
      await expect(cards).toHaveCount(slug.endsWith('hochzeit') ? 2 : 6);
      const linked = page.locator('#referenzen a.proj[href]');
      for (const card of await linked.all()) {
        const href = await card.getAttribute('href');
        expect(href).toMatch(locale === 'de' ? /^\/referenzen\// : new RegExp(`^/${locale}/referenzen/`));
      }
    }
  }
});
