import { test, expect, type Page } from '@playwright/test';
import { PRICE_MODEL, listPrice, fromPrice, discountedPrice, type TierId } from '../src/content/price-model.mjs';
import { money } from '../src/lib/price-core.mjs';
import { startingPrice } from '../src/lib/price.mjs';
import { createTranslator } from '../src/i18n/ui.mjs';
const t = createTranslator('de');
// Preismodell 2027, Marcs Rückmeldung vom 12.12.2026: unter Konfigurator und Preisversprechen EINE Section „Was kostet eure
// Show?“ (#preis) mit Formel, Design-Mitsprache, Preistabelle und „Wann soll die Show sein?“ zum Anklicken. Die Karten der
// Design-Stufen und die Feedbackschleifen-Tabelle sind entfallen; #pakete und #beispielpreise landen in derselben Section.
// Zahlen aus src/content/price-model.json.
const TIERS = PRICE_MODEL.tiers.map((x) => ({ ...x, name: t(`preise.tier.${x.id}.name`) }));
const { weekday, winter, early, max } = PRICE_MODEL.discounts;
const pct = (n: number) => `${n}\u00a0%`;

const pricing = '/drohnenshow-preise/';
test.use({reducedMotion:'reduce'});

const section = (page: Page) => page.locator('#preis');
const rows = (page: Page) => page.locator('#beispielpreise tbody tr');
/** Erwartete Tabelle: Zahl je Zeile (Auswahl ersetzt die nächste Beispielzahl), großer Preis, kleine Zeile. */
async function expectTable(page: Page, tier: TierId, discount: number, active?: number) {
  const near = active === undefined ? undefined : PRICE_MODEL.examples.reduce((b, x) => Math.abs(x - active) < Math.abs(b - active) ? x : b, PRICE_MODEL.examples[0]);
  for (const [i, base] of PRICE_MODEL.examples.entries()) {
    const row = rows(page).nth(i), n = base === near ? active! : base;
    await expect(row.locator('.px-count')).toHaveText(n.toLocaleString('de-DE'));
    await expect(row.locator('.px-price')).toHaveText(money(discountedPrice(n, tier, discount), 'de'));
    await expect(row.locator('.px-sub')).toHaveText(discount ? t('preise.examples.listValue', { price: money(listPrice(n, tier), 'de') }) : startingPrice(fromPrice(n, tier), 'de'));
  }
}
const option = (page: Page, label: string) => page.locator('#beispielpreise .px-opt').filter({ hasText: label });

test('Preisseite: eine Section „Was kostet eure Show?“ mit Formel, Design-Mitsprache und Preistabelle', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(pricing);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Erstellt das Paket, das eure Geschichte erzählt/);
  await expect(page.locator('#konfigurator #cfg-field')).toBeVisible();
  // die Karten der Design-Stufen und die Feedbackschleifen sind weg
  await expect(page.getByText(t('preise.tiersHeadline').replace(/\*/g, ''))).toHaveCount(0);
  await expect(page.getByText(t('preise.loopsHeadline'))).toHaveCount(0);
  await expect(page.locator('section#pakete, section#beispielpreise')).toHaveCount(0);
  // Kopf und Formel
  await expect(section(page).getByRole('heading', { level: 2 })).toContainText('Was kostet eure Show?');
  await expect(section(page).getByRole('heading', { level: 2 })).toContainText(t('preise.formulaKicker'));
  const formula = section(page).locator('[data-price-formula]');
  await expect(formula).toContainText(money(PRICE_MODEL.base.price, 'de'));
  await expect(formula).toContainText(`+${money(PRICE_MODEL.perDrone, 'de')}`);
  await expect(formula).toContainText(money(TIERS.at(-1)!.surcharge, 'de'));
  await expect(formula).toContainText(`−${pct(max)}`);
  // alte Anker landen in der neuen Section
  for (const anchor of ['#pakete', '#beispielpreise']) await expect(section(page).locator(anchor)).toHaveCount(1);
  // Tabelle: alle Beispielzeilen, Start „Freie Hand“ ohne Rabatt = Listenpreise wie im Konfigurator, Zeile 200 ist die Auswahl
  await expect(rows(page)).toHaveCount(PRICE_MODEL.examples.length);
  await expect(section(page).getByRole('radio', { name: new RegExp(TIERS[0].name) })).toBeChecked();
  await expectTable(page, 'freie-hand', 0, 200);
  await expect(rows(page).filter({ has: page.locator('.px-count', { hasText: /^200$/ }) })).toHaveClass(/is-active/);
  for (const [i, n] of PRICE_MODEL.examples.entries()) await expect(rows(page).nth(i).locator('a[data-cfg-drones]')).toHaveAttribute('href', `${pricing}?drohnen=${n}#konfigurator`);
  // Design-Mitsprache umschalten: Preise und Kurzbeschreibung folgen
  for (const tier of TIERS) {
    await section(page).locator('.px-tiers label').filter({ hasText: tier.name }).click();
    await expectTable(page, tier.id, 0, 200);
    await expect(section(page).locator('.px-tier-desc span:visible')).toHaveText(t(`preise.tier.${tier.id}.tag`));
  }
  expect(errors).toEqual([]);
});

// Marc, 12.12.2026: „Ich will einfach nur was anklicken, was ich ohne weiteres Nachdenken beantworten kann“: drei
// unabhängige Schalter, alle aus. Winter und Mo–Do schließen sich aus, Frühbucher kommt dazu, höchstens 15 %.
const earlyLabel = t('preise.discount.toggle.early', { months: early.months });
const winterLabel = t('preise.discount.toggle.winter'), weekdayLabel = t('preise.discount.toggle.weekday');
test('„Wann soll die Show sein?“: drei Schalter ohne Pflichtwahl, Winter und Mo–Do schließen sich aus, höchstens 15 %', async ({ page }) => {
  await page.goto(pricing);
  const total = section(page).locator('.px-total');
  const checkbox = (label: string) => option(page, label).locator('input[type=checkbox]');
  // nichts vorausgewählt: kein „Standard“, Listenpreise
  await expect(section(page).locator('.px-opts input[type=radio]')).toHaveCount(0);
  await expect(section(page).locator('.px-opt')).toHaveCount(3);
  for (const label of [earlyLabel, winterLabel, weekdayLabel]) await expect(checkbox(label)).not.toBeChecked();
  await expect(option(page, winterLabel)).toContainText(t('preise.discount.toggle.winterHint'));
  await expect(option(page, weekdayLabel)).toContainText(t('preise.discount.toggle.weekdayHint'));
  await expect(option(page, earlyLabel)).toContainText(`−${pct(early.percent)}`);
  await expect(total.locator('.px-total-v')).toHaveText(pct(0));
  await expect(total).toContainText(t('preise.examples.discountNone'));
  await expectTable(page, 'freie-hand', 0, 200);
  // Mo–Do: −5 %
  await option(page, weekdayLabel).click();
  await expect(total.locator('.px-total-v')).toHaveText(`−${pct(weekday.percent)}`);
  await expect(total).toContainText(t('preise.examples.discountActive', { percent: pct(weekday.percent) }));
  await expectTable(page, 'freie-hand', weekday.percent, 200);
  // Frühbucher dazu: 5 + 10 = 15, „Maximalrabatt“
  await option(page, earlyLabel).click();
  await expect(total.locator('.px-total-v')).toHaveText(`−${pct(max)}`);
  await expect(total.locator('.px-total-l')).toHaveText(t('preise.examples.discountCapped', { percent: pct(max) }));
  await expect(section(page).locator('.px')).toHaveClass(/is-capped/);
  await expectTable(page, 'freie-hand', max, 200);
  // Winter antippen: Mo–Do geht von selbst aus, weiter 15 %
  await option(page, winterLabel).click();
  await expect(checkbox(winterLabel)).toBeChecked();
  await expect(checkbox(weekdayLabel)).not.toBeChecked();
  await expect(total.locator('.px-total-v')).toHaveText(`−${pct(max)}`);
  await section(page).locator('.px-tiers label').filter({ hasText: t('preise.tier.detail.name') }).click();
  await expectTable(page, 'detail', max, 200);
  await expect(rows(page).first().locator('.px-price')).toHaveText(money(fromPrice(100, 'detail'), 'de'));
  // Frühbucher wieder aus: nur Winter
  await option(page, earlyLabel).click();
  await expect(total.locator('.px-total-v')).toHaveText(`−${pct(winter.percent)}`);
  await expect(section(page).locator('.px')).not.toHaveClass(/is-capped/);
  await expectTable(page, 'detail', winter.percent, 200);
  // Mo–Do antippen: Winter geht aus
  await option(page, weekdayLabel).click();
  await expect(checkbox(winterLabel)).not.toBeChecked();
  await expect(total.locator('.px-total-v')).toHaveText(`−${pct(weekday.percent)}`);
  // alles aus: wieder Listenpreise
  await option(page, weekdayLabel).click();
  await expect(total.locator('.px-total-v')).toHaveText(pct(0));
  await expectTable(page, 'detail', 0, 200);
});

test('Rabatt-Schalter passen auf schmale Handys (320 und 390 px), nichts scrollt seitlich', async ({ page }) => {
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(pricing);
    await option(page, earlyLabel).click();
    await option(page, winterLabel).click();
    await expect(section(page).locator('.px-total-v')).toHaveText(`−${pct(max)}`);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), `${width}`).toBeLessThanOrEqual(0);
    const box = await section(page).locator('.px-disc').boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    for (const opt of await section(page).locator('.px-opt').all()) {
      const b = (await opt.boundingBox())!;
      expect(b.x + b.width, `${width}: Schalter in der Box`).toBeLessThanOrEqual(box!.x + box!.width + 0.5);
    }
  }
});

test('Drohnenzahl seitenweit: Konfigurator ↔ Preistabelle, eigene Zahl ersetzt die nächste Zeile', async ({ page }) => {
  await page.goto(`${pricing}?drohnen=490`);
  await expect(page.locator('#cfg-dronecount')).toHaveAttribute('data-n', '490');
  // 490 ist keine Beispielzeile: die 500er-Zeile wird „Eure Auswahl“, zeigt 490 und den Preis für 490
  const active = rows(page).filter({ has: page.locator('.px-badge:visible') });
  await expect(active).toHaveCount(1);
  await expect(active).toHaveAttribute('data-base-drones', '500');
  await expect(active.locator('.px-badge')).toHaveText(t('preise.examples.activeSelection'));
  await expectTable(page, 'freie-hand', 0, 490);
  await expect(active.locator('a[data-cfg-drones]')).toHaveAttribute('data-cfg-drones', '490');
  // Anfrage mit genau dieser Auswahl
  const enquire = section(page).getByRole('link', { name: t('preise.examples.enquireSelection') });
  let href = new URL((await enquire.getAttribute('href'))!, page.url());
  expect([href.pathname, href.hash, href.searchParams.get('drohnen'), href.searchParams.get('show')]).toEqual([pricing, '#anfrage', '490', t('preise.tier.summary', { name: TIERS[0].name })]);
  // Regler im Konfigurator → Tabelle folgt: 500 ist eine Beispielzeile, 480 ersetzt wieder die 500
  await page.locator('#cfg-drones').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#cfg-dronecount')).toHaveAttribute('data-n', '500');
  await expectTable(page, 'freie-hand', 0, 500);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#cfg-dronecount')).toHaveAttribute('data-n', '480');
  await expect(page.locator('#beispielpreise tr.is-active')).toHaveAttribute('data-base-drones', '500');
  await expectTable(page, 'freie-hand', 0, 480);
  // Ereignis flyingstars:drones-change (z. B. aus dem Konfigurator): 310 → die 300er-Zeile, die 500er zeigt wieder 500
  await page.evaluate(() => window.dispatchEvent(new CustomEvent('flyingstars:drones-change', { detail: { drones: 310, source: 'configurator' } })));
  await expect(page.locator('#beispielpreise tr.is-active')).toHaveAttribute('data-base-drones', '300');
  await expectTable(page, 'freie-hand', 0, 310);
  // Klick auf eine Zeile (nicht auf die Zahl): Zeile wird Auswahl, der Konfigurator folgt ohne Sprung
  await section(page).locator('.px-tiers label').filter({ hasText: t('preise.tier.gemeinsam.name') }).click();
  const row1000 = page.locator('#beispielpreise tr[data-base-drones="1000"]');
  await row1000.locator('td').click();
  await expect(row1000).toHaveClass(/is-active/);
  await expect(page.locator('#cfg-dronecount')).toHaveAttribute('data-n', '1000');
  await expect(page.locator('#beispielpreise tr[data-base-drones="300"] .px-count')).toHaveText('300');
  href = new URL((await enquire.getAttribute('href'))!, page.url());
  expect([href.searchParams.get('drohnen'), href.searchParams.get('show')]).toEqual(['1000', t('preise.tier.summary', { name: t('preise.tier.gemeinsam.name') })]);
  // Klick auf die Zahl: springt in den Konfigurator (wie bisher)
  await rows(page).first().locator('a[data-cfg-drones]').click();
  await expect(page).toHaveURL(url => url.searchParams.get('drohnen') === '100' && url.hash === '#konfigurator');
  await expect(page.locator('#cfg-dronecount')).toHaveAttribute('data-n', '100');
  await expect(rows(page).first()).toHaveClass(/is-active/);
});

test('Preisversprechen: drei Zusagen symmetrisch unter der Überschrift', async ({ page, isMobile }) => {
  await page.goto(pricing);
  const box = page.locator('.promise-sec .promise');
  const items = box.locator('.promise-list li');
  await expect(items).toHaveCount(3);
  const boxRect = (await box.boundingBox())!, listRect = (await box.locator('.promise-list').boundingBox())!;
  // die Liste sitzt mittig im Kasten (wie Gesichter, Überschrift und Knopf)
  expect(Math.abs((listRect.x + listRect.width / 2) - (boxRect.x + boxRect.width / 2))).toBeLessThan(2);
  const rects = await items.evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width }; }));
  if (isMobile) for (const r of rects) expect(Math.abs((r.x + r.w / 2) - (listRect.x + listRect.width / 2))).toBeLessThan(2);
  else {
    // drei gleich breite Spalten nebeneinander
    expect(new Set(rects.map((r) => Math.round(r.y))).size).toBe(1);
    expect(Math.max(...rects.map((r) => r.w)) - Math.min(...rects.map((r) => r.w))).toBeLessThan(1);
  }
  for (const align of await items.evaluateAll((els) => els.map((el) => getComputedStyle(el).textAlign))) expect(align).toBe('center');
});

test('Fragen zum Preis nennen die Anzahlung laut Fragebogen (40 %)', async ({ page }) => {
  await page.goto(pricing);
  const faq = page.locator('#preisfragen');
  const payment = faq.locator('details').filter({hasText: 'Wie funktioniert die Bezahlung?'});
  await payment.locator('summary').press('Enter');
  await expect(payment).toHaveAttribute('open', '');
  await expect(payment.getByText(/40 %/)).toBeVisible();
  await expect(page.locator('body')).not.toContainText('30 %');
});

test('Auswahl direkt anfragen und im Preisformular wiederfinden', async ({ page }) => {
  await page.goto(pricing);
  const detail = t('preise.tier.detail.name');
  await section(page).locator('.px-tiers label').filter({ hasText: detail }).click();
  await section(page).getByRole('link', { name: t('preise.examples.enquireSelection') }).click();
  await expect(page).toHaveURL(url => url.pathname === pricing && url.hash === '#anfrage' && url.searchParams.get('drohnen') === '200');
  // Design-Mitsprache im Nachrichtenentwurf, Drohnenzahl vorbelegt
  const form = page.locator('#inquiry-form');
  await expect(form.locator('[name=drohnen]')).toHaveValue('200');
  await expect(form.locator('[data-drones-price]')).toHaveText(startingPrice(fromPrice(200), 'de'));
  expect(await form.locator('[name=message]').inputValue()).toContain(t('preise.tier.summary', { name: detail }));
});

test('Gewählte Extras landen vorbelegt im Preisformular', async ({ page }) => {
  await page.goto(pricing);
  const bar = page.locator('[data-extras-bar]');
  await expect(bar).toBeHidden();
  const toggle = (id: string) => page.locator('.xc', { has: page.locator(`#x-${id}`) }).click();
  await toggle('express');
  await toggle('schweiz');
  await expect(page.locator('[data-extras]').getByRole('checkbox', { name: 'Express', exact: true })).toBeChecked();
  await expect(bar).toBeVisible();
  // die Leiste nennt die Extras in der Reihenfolge der Seite (Preismodell 2027: Schweiz vor Express)
  await expect(bar).toContainText('2 Extras in eurer Anfrage: Schweiz, Express');
  await toggle('schweiz');
  await expect(bar).toContainText('1 Extra in eurer Anfrage: Express');
  await bar.getByRole('link', { name: 'Show mit diesen Extras anfragen' }).click();
  await expect(page).toHaveURL(url => url.pathname === pricing && url.searchParams.get('extras') === 'express' && url.hash === '#anfrage');
  const form = page.locator('#inquiry-form');
  await expect(form.getByRole('checkbox', { name: 'Express', exact: true })).toBeChecked();
  await expect(form.getByRole('checkbox', { name: 'Schweiz', exact: true })).not.toBeChecked();
});

test.describe('ohne JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('Preistabelle, Design-Mitsprache und Rabatte bleiben bedienbar, keine leeren Zellen', async ({ page }) => {
    await page.goto(pricing);
    const first = rows(page).first(), n = PRICE_MODEL.examples[0];
    const visible = async (tier: TierId, discount: number) => {
      await expect(first.locator('.px-v:visible')).toHaveCount(1);
      await expect(first.locator('.px-v:visible .px-price')).toHaveText(money(discountedPrice(n, tier, discount), 'de'));
      for (const [i] of PRICE_MODEL.examples.entries()) await expect(rows(page).nth(i).locator('.px-v:visible')).toHaveCount(1);
      await expect(section(page).locator('.px-total-v span:visible')).toHaveText(discount ? `−${pct(discount)}` : pct(0));
    };
    await visible('freie-hand', 0);
    await expect(section(page).locator('.px-tier-desc span:visible')).toHaveText(t('preise.tier.freie-hand.tag'));
    await section(page).locator('.px-tiers label').filter({ hasText: t('preise.tier.gemeinsam.name') }).click();
    await visible('gemeinsam', 0);
    await expect(section(page).locator('.px-tier-desc span:visible')).toHaveText(t('preise.tier.gemeinsam.tag'));
    await option(page, weekdayLabel).click();
    await visible('gemeinsam', weekday.percent);
    await option(page, earlyLabel).click();
    await visible('gemeinsam', max);
    await option(page, weekdayLabel).click();
    await visible('gemeinsam', early.percent);
    await option(page, winterLabel).click();
    await visible('gemeinsam', max);
    await option(page, earlyLabel).click();
    await visible('gemeinsam', winter.percent);
    // ohne JavaScript können Winter und Mo–Do zugleich angekreuzt sein: es zählt der größere (Winter)
    await option(page, weekdayLabel).click();
    await visible('gemeinsam', winter.percent);
    await option(page, winterLabel).click();
    await option(page, weekdayLabel).click();
    await visible('gemeinsam', 0);
    // die Anfrage bleibt erreichbar
    await expect(section(page).getByRole('link', { name: t('preise.examples.enquireSelection') })).toBeVisible();
  });
});
