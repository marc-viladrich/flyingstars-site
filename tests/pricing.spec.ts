import { test, expect, type Page } from '@playwright/test';
import { PRICE_MODEL, listPrice, fromPrice, discountedPrice, type TierId } from '../src/content/price-model.mjs';
import { money } from '../src/lib/price-core.mjs';
import { startingPrice } from '../src/lib/price.mjs';
import { createTranslator } from '../src/i18n/ui.mjs';
import { answerStep1Top } from './helpers/step1';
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
    // Runde 5: mit Rabatt nur der Listenpreis, durchgestrichen, ohne „Liste“ davor; ohne Rabatt „ab …“
    const sub = row.locator('.px-sub');
    await expect(sub).toHaveText(discount ? money(listPrice(n, tier), 'de') : startingPrice(fromPrice(n, tier), 'de'));
    expect(await sub.evaluate((el) => getComputedStyle(el).textDecorationLine), `Zeile ${n}`).toBe(discount ? 'line-through' : 'none');
    await expect(row.locator('.px-sub-sr')).toHaveCount(1);
    expect(await row.locator('.px-sub-sr').evaluate((el) => getComputedStyle(el).display !== 'none')).toBe(discount > 0);
  }
  // die gewählte Zeile trägt den großen Preis in Orange (--amber), die übrigen bleiben hell
  const amber = await page.evaluate(() => { const probe = document.createElement('i'); probe.style.color = 'var(--amber)'; document.body.append(probe); const c = getComputedStyle(probe).color; probe.remove(); return c; });
  const chosen = page.locator('#beispielpreise tr.is-active .px-price');
  if (await chosen.count()) await expect(chosen).toHaveCSS('color', amber);
  await expect(page.locator('#beispielpreise tr:not(.is-active) .px-price').first()).not.toHaveCSS('color', amber);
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
// Runde 3 (13.12.2026): das Schlagwort je Schalter steht fett (*…* in ui.json), der Rest in ruhigem Grau
const plain = (s: string) => s.replace(/\*/g, '');
const bold = (s: string) => /\*([^*]+)\*/.exec(s)![1];
const earlyLabel = plain(t('preise.discount.toggle.early', { months: early.months }));
const winterLabel = plain(t('preise.discount.toggle.winter')), weekdayLabel = plain(t('preise.discount.toggle.weekday'));
test('„Wann soll die Show sein?“: drei Schalter ohne Pflichtwahl, Winter und Mo–Do schließen sich aus, höchstens 15 %', async ({ page }) => {
  await page.goto(pricing);
  const total = section(page).locator('.px-total');
  const checkbox = (label: string) => option(page, label).locator('input[type=checkbox]');
  // nichts vorausgewählt: kein „Standard“, Listenpreise
  await expect(section(page).locator('.px-opts input[type=radio]')).toHaveCount(0);
  await expect(section(page).locator('.px-opt')).toHaveCount(3);
  for (const label of [earlyLabel, winterLabel, weekdayLabel]) await expect(checkbox(label)).not.toBeChecked();
  for (const [label, key] of [[earlyLabel, t('preise.discount.toggle.early', { months: early.months })], [winterLabel, t('preise.discount.toggle.winter')], [weekdayLabel, t('preise.discount.toggle.weekday')]]) {
    const strong = option(page, label).locator('strong.px-key');
    await expect(strong).toHaveText(bold(key));
    expect(Number(await strong.evaluate((el) => getComputedStyle(el).fontWeight))).toBeGreaterThanOrEqual(700);
  }
  await expect(option(page, winterLabel)).toContainText(t('preise.discount.toggle.winterHint'));
  // Runde 4 (Marc, 13.12.2026): keine Datumsspannen mehr („Nov–März“, „Mo–Do“, „April–Oktober“), nur Worte
  for (const label of [earlyLabel, winterLabel, weekdayLabel]) await expect(option(page, label)).not.toContainText(/Mo–Do|Nov|März|April|Oktober|Mon–Thu|Apr–Oct|ma–do/);
  await expect(option(page, weekdayLabel).locator('.px-opt-l')).toHaveText(weekdayLabel);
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
    if (width !== 320) await page.evaluate(() => sessionStorage.clear()); // Schalter sind gespeichert (show-state.mjs, sessionStorage)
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
  // Runde 3: die Design-Mitsprache geht als ?stufe= mit (das Formular wählt sie vor), nicht mehr als Text im Nachrichtenentwurf
  expect([href.pathname, href.hash, href.searchParams.get('drohnen'), href.searchParams.get('stufe'), href.searchParams.get('show')]).toEqual([pricing, '#anfrage', '490', TIERS[0].id, null]);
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
  expect([href.searchParams.get('drohnen'), href.searchParams.get('stufe')]).toEqual(['1000', 'gemeinsam']);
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
  // Runde 3: „Bis zu 15 % Rabatt“ fett, ohne HTML aus dem Text
  await expect(items.nth(2).locator('strong')).toHaveText(/^15\s%\sRabatt$/);
  expect((await items.nth(2).textContent())!.replace(/\u00ad/g, '').replace(/\s+/g, ' ')).toContain('z. B. für Frühbucher oder Shows unter der Woche.');
});

// Runde 7 (Marc, 13.12.2026): Lesebreite 28ch statt text-wrap: balance; die drei Zusagen sind gleich breit und keine läuft
// über drei Zeilen (löst die Runde-3-Regel „genau zwei Zeilen“ ab, die mit 28ch für die Rabatt-Zusage nicht erreichbar ist)
for (const width of [360, 701, 820, 1280, 1920]) for (const prefix of ['', '/en', '/nl']) test(`Preisversprechen: gleich breit, höchstens drei Zeilen bei ${width} px${prefix}`, async ({ page, isMobile }) => {
  test.skip(isMobile, 'feste Breiten');
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`${prefix}${pricing}`);
  await page.evaluate(() => document.fonts.ready);
  const items = await page.locator('.promise-sec .promise-list li').evaluateAll((els) => els.map((el) => {
    const range = document.createRange(); range.selectNodeContents(el.querySelector('span')!);
    const tops = new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top)));
    return { lines: tops.size, w: el.getBoundingClientRect().width };
  }));
  for (const item of items) expect(item.lines, JSON.stringify(items)).toBeLessThanOrEqual(3);
  expect(Math.max(...items.map((i) => i.w)) - Math.min(...items.map((i) => i.w)), JSON.stringify(items)).toBeLessThan(1);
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
  // Design-Mitsprache im Formular vorgewählt (Runde 3), Drohnenzahl vorbelegt, der Ab-Preis enthält den Aufpreis
  const form = page.locator('#inquiry-form');
  await expect(form.locator('[name=drohnen]')).toHaveValue('200');
  await expect(form.locator('[name=stufe][value=detail]')).toBeChecked();
  await expect(form.locator('[data-drones-price]')).toHaveText(startingPrice(fromPrice(200, 'detail'), 'de'));
  expect(await form.locator('[name=message]').inputValue()).toBe('');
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
    // Runde 5 auch ohne JavaScript: Listenpreis durchgestrichen, ohne „Liste“ davor
    const sub = first.locator('.px-v:visible .px-sub');
    await expect(sub).toHaveText(money(listPrice(n, 'gemeinsam'), 'de'));
    expect(await sub.evaluate((el) => getComputedStyle(el).textDecorationLine)).toBe('line-through');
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

// Runde 3 (13.12.2026): Preistabelle und Preisformular teilen einen Zustand (show-state.mjs): Drohnen, Stufe, Rabatte und
// Datum in beide Richtungen, gespeichert bis zum Versand
test('Preistabelle ↔ Formular: Stufe, Drohnen und Rabatte in beide Richtungen, Frühbucher trägt ein Datum ein, bleibt nach Neuladen', async ({ page }) => {
  await page.goto(pricing);
  const form = page.locator('#inquiry-form'), checkbox = (label: string) => option(page, label).locator('input[type=checkbox]');
  const price = form.locator('[data-drones-price]'), badge = form.locator('[data-drones-badge]'), list = form.locator('[data-drones-list]');
  const dateField = form.getByLabel(t('contactform.whenShouldItFly'));
  // Tabelle → Formular: das Formular lädt sein Skript erst in der Nähe (ContactForm.astro) und übernimmt dann den Zustand
  await section(page).locator('.px-tiers label').filter({ hasText: t('preise.tier.gemeinsam.name') }).click();
  await form.scrollIntoViewIfNeeded();
  await page.locator('#inquiry-form.has-extras-toggle').waitFor({ state: 'attached' }); // contact.ts ist geladen
  await expect(form.locator('[name=stufe][value=gemeinsam]')).toBeChecked();
  // Runde 6: die letzten Angaben öffnen sich nach Anlass, Ort und Datum; danach das Datum wieder leeren (bleibt offen)
  await answerStep1Top(page);
  await dateField.fill('');
  await expect(form.locator('[data-extras-add]')).toBeVisible();
  // … und folgt danach live: Klick auf eine Zeile
  await page.locator('#beispielpreise tr[data-base-drones="300"] td').first().click();
  await expect(form.locator('[name=drohnen]')).toHaveValue('300');
  await expect(price).toHaveText(startingPrice(fromPrice(300, 'gemeinsam'), 'de'));
  await expect(form.locator('[data-drones-deal]')).toBeHidden();
  // Formular → Tabelle: Stufe und Drohnenzahl
  await form.locator('label:has([name=stufe][value=detail])').click();
  await expect(section(page).locator('.px-tiers input[value=detail]')).toBeChecked();
  await form.locator('[name=drohnen]').fill('450');
  await form.locator('[name=drohnen]').blur();
  await expect(page.locator('#beispielpreise tr.is-active .px-count')).toHaveText('450');
  await expectTable(page, 'detail', 0, 450);
  // Frühbucher in der Tabelle: das Formular zeigt Abzeichen, Listenpreis durchgestrichen und einen Tag in über 6 Monaten
  await option(page, earlyLabel).click();
  await expect(badge).toHaveText(t('contactform.priceBadge.early', { percent: pct(early.percent) }));
  await expect(list).toHaveText(money(listPrice(450, 'detail'), 'de'));
  await expect(price).toHaveText(money(discountedPrice(450, 'detail', early.percent), 'de'));
  const auto = await dateField.inputValue();
  expect(auto).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(new Date(`${auto}T12:00:00`).getDay(), 'ein Samstag').toBe(6);
  // Winter dazu: Maximalrabatt, der eingetragene Tag rückt in den Winter
  await option(page, winterLabel).click();
  await expect(badge).toHaveText(t('preise.examples.discountCapped', { percent: pct(max) }));
  await expect(form.locator('.drones-price')).toHaveClass(/is-capped/);
  await expect(price).toHaveText(money(discountedPrice(450, 'detail', max), 'de'));
  // Neu laden: alles bleibt (sessionStorage, Runde 5)
  await page.reload();
  await expect(checkbox(earlyLabel)).toBeChecked();
  await expect(checkbox(winterLabel)).toBeChecked();
  await expect(section(page).locator('.px-tiers input[value=detail]')).toBeChecked();
  await form.scrollIntoViewIfNeeded();
  await answerStep1Top(page); // Datum kommt aus dem gespeicherten Zustand, Anlass und Ort gegebenenfalls neu
  await expect(form.locator('[data-extras-add]')).toBeVisible();
  await expect(form.locator('[name=stufe][value=detail]')).toBeChecked();
  await expect(form.locator('[name=drohnen]')).toHaveValue('450');
  await expect(price).toHaveText(money(discountedPrice(450, 'detail', max), 'de'));
  // Frühbucher ab: der automatisch eingetragene Tag verschwindet wieder
  await option(page, winterLabel).click();
  await option(page, earlyLabel).click();
  await expect(dateField).toHaveValue('');
  await expect(form.locator('[data-drones-deal]')).toBeHidden();
  await expect(price).toHaveText(startingPrice(fromPrice(450, 'detail'), 'de'));
  // eigenes Datum im Formular: Dienstag im Juni in über 6 Monaten → Frühbucher + Mo–Do in der Tabelle
  const year = new Date().getFullYear() + 2, tuesday = (() => { const d = new Date(year, 5, 1); while (d.getDay() !== 2) d.setDate(d.getDate() + 1); return d; })();
  const iso = `${year}-06-${String(tuesday.getDate()).padStart(2, '0')}`;
  await dateField.fill(iso);
  await expect(checkbox(earlyLabel)).toBeChecked();
  await expect(checkbox(weekdayLabel)).toBeChecked();
  await expect(checkbox(winterLabel)).not.toBeChecked();
  await expect(badge).toHaveText(t('preise.examples.discountCapped', { percent: pct(max) }));
  // ein von Hand gewählter Tag bleibt, wenn Frühbucher abgewählt wird
  await option(page, earlyLabel).click();
  await expect(dateField).toHaveValue(iso);
  await expect(badge).toHaveText(t('contactform.priceBadge.weekday', { percent: pct(weekday.percent) }));
  // Datum leeren nimmt die Datumsrabatte zurück
  await dateField.fill('');
  await expect(checkbox(weekdayLabel)).not.toBeChecked();
  await expect(form.locator('[data-drones-deal]')).toBeHidden();
});

// Runde 5 (Marc, 13.12.2026: „im Formular waren teilweise Express und Foto-Video automatisch vorausgewählt, warum?“): der
// gemeinsame Zustand lag bis Runde 4 ohne Ablauf in localStorage. Jetzt sessionStorage; ein alter Eintrag wird beim ersten
// Laden gelöscht und nicht übernommen, ein neuer Tab beginnt leer.
test('Alte Auswahl aus localStorage wird verworfen, ein neuer Tab beginnt ohne Extras', async ({ page, context }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('legacy-seeded')) return;
    sessionStorage.setItem('legacy-seeded', '1');
    localStorage.setItem('flyingstars.showState.v1', JSON.stringify({ drones: 450, tier: 'detail', early: true, winter: false, weekday: false, date: null, dateAuto: false, extras: ['express', 'film'], feedbackCount: 0 }));
  });
  await page.goto(`${pricing}#anfrage`);
  await expect(page.locator('#inquiry-form [name=extras][value=express]')).not.toBeChecked();
  await expect(page.locator('#inquiry-form [name=extras][value=film]')).not.toBeChecked();
  await expect(section(page).locator('.px-tiers input[value=freie-hand]')).toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('flyingstars.showState.v1'))).toBeNull();
  // im selben Tab bleibt eine neue Auswahl über Neuladen erhalten, ein neuer Tab beginnt leer
  await answerStep1Top(page, { date: 'open' });
  await page.locator('#inquiry-form [data-extras-add]').click();
  await page.locator('#inquiry-form [name=extras][value=film]').check({ force: true });
  await page.reload();
  await expect(page.locator('#inquiry-form [name=extras][value=film]')).toBeChecked();
  const fresh = await context.newPage();
  await fresh.goto(`${pricing}#anfrage`);
  await expect(fresh.locator('#inquiry-form [name=extras][value=film]')).not.toBeChecked();
  await fresh.close();
});
