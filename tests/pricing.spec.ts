import { test, expect, type Page } from '@playwright/test';
import { PRICE_MODEL, fromPrice, showQuote } from '../src/content/price-model.mjs';
import { money } from '../src/lib/price-core.mjs';
import { startingPrice } from '../src/lib/price.mjs';
import { createTranslator } from '../src/i18n/ui.mjs';
import { answerStep1Top, openStep1Rest } from './helpers/step1';
const t = createTranslator('de');
const pricing = '/drohnenshow-preise/';
test.use({reducedMotion:'reduce'});
const tiers = (page:Page) => page.locator('[data-price-tiers]');
async function selectTier(page: Page, index: number) {
  if (await tiers(page).locator('.mtabs').isVisible()) await tiers(page).locator('.mtabs label').nth(index).click();
  return tiers(page).locator('[data-mtab]').nth(index);
}

test('Preisaufbau, drei Designpakete und nur ein Frühbuchungsrabatt', async ({page}) => {
  await page.goto(pricing);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('h1')).toContainText(t('preise.heroKicker'));
  const facts = page.locator('[data-price-formula] .fact-value');
  await expect(facts).toHaveCount(4);
  const formula = page.locator('[data-price-formula]');
  await expect(formula.locator('.cell svg, [data-price-extras]')).toHaveCount(0);
  const upgrades = formula.locator('a[href="#zusaetze"]');
  await expect(upgrades).toBeVisible();
  await expect(upgrades).toContainText(t('preise.upgradeShow'));
  await expect(page.locator('#zusaetze')).toHaveCount(1);
  await expect(facts.nth(1)).toContainText('+79');
  await expect(facts.nth(2)).toContainText('3 Pakete');
  await expect(facts.first()).toHaveText(money(PRICE_MODEL.base.price,'de'));
  await expect(facts.last()).toContainText(/−10\s*%/);
  await expect(page.locator('.px-table, .px-opt')).toHaveCount(0);
  for(const [i,tier] of PRICE_MODEL.tiers.entries()) {
    const card = await selectTier(page,i);
    await expect(card).toBeVisible();
    await expect(card).toContainText(t('preise.tier.'+tier.id+'.name'));
    const benefits = card.locator('ul > li');
    await expect(benefits).toHaveCount(tier.id === 'detail' ? 8 : 6);
    await expect(card.locator('.tier-benefits ul')).toHaveCSS('row-gap','14px');
    await expect(card.locator('.head h3')).toHaveCSS('font-weight','500');
    await expect(card.locator('.head h3')).toHaveCSS('letter-spacing', /^(normal|0px)$/);
    await expect(card.locator('.tier-numbers')).toHaveCount(0);
    for (const benefit of await benefits.all()) {
      await expect(benefit.locator('svg.lucide-check[aria-hidden="true"]')).toHaveCount(1);
      await expect(benefit).toHaveCSS('font-size','16px');
      expect(await benefit.evaluate(el => getComputedStyle(el, '::before').content)).toBe('none');
    }
    if (tier.id === 'freie-hand') {
      await expect(benefits.nth(4)).toContainText('Feedback');
      await expect(benefits.nth(5)).toContainText('Feedback');
    } else await expect(benefits.last()).toContainText(tier.feedbackLoops + ' Feedbackschleifen');
    if (tier.id === 'gemeinsam') {
      await expect(card).toHaveCSS('background-clip', 'padding-box, border-box');
      await expect(card).toHaveCSS('border-bottom-style', 'solid');
      await expect(card).toHaveCSS('border-bottom-width', '1px');
    }
    if (tier.id === 'detail') {
      await expect(benefits.nth(4)).toHaveText('Vor-Ort-Termin auf Wunsch');
      await expect(benefits.nth(5)).toHaveText('Feste Ansprechperson');
      await expect(benefits.nth(6)).toHaveText('Timecode-Sync vor Ort möglich');
    }
    await expect(card.locator('canvas[data-orb]')).toHaveAttribute('data-orb',tier.orb);
    await expect(card.locator('.tier-actions a')).toHaveAttribute('href',new RegExp('stufe='+tier.id));
  }
});

for (const width of [320,390]) test('Mobile Preiswahl ohne Überlauf bei '+width, async ({page}) => {
  await page.setViewportSize({width,height:800});
  await page.goto(pricing);
  for (const [i,tier] of PRICE_MODEL.tiers.entries()) {
    const card = await selectTier(page,i);
    await expect(card).toBeVisible();
    await expect(tiers(page).locator('[data-mtab]:visible')).toHaveCount(1);
    await expect(page.locator('#inquiry-form [name=stufe][value="'+tier.id+'"]')).toBeChecked();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

// Der Reiterbereich ist bei jeder Stufe gleich hoch (alle Karten in einer Rasterzelle). Die Stufe wechselt auch über das
// Formular weiter unten; eine wechselnde Höhe verschob dort die Seite, in Safari ohne Scroll-Anchoring sichtbar (Runde 4).
for (const loc of ['', '/en', '/nl']) test('Paketreiter gleich hoch bei jeder Stufe '+(loc || '/de'), async ({page}) => {
  for (const width of [320,360,390,430,600,700]) {
    await page.setViewportSize({width,height:800});
    await page.goto(loc+pricing);
    const heights = new Set<number>();
    for (const i of [0,1,2,0]) {
      await tiers(page).locator('.mtabs label').nth(i).click();
      await expect(tiers(page).locator('[data-mtab]:visible')).toHaveCount(1);
      await expect(tiers(page).locator(`[data-mtab="${i}"]`)).toBeVisible();
      heights.add(Math.round((await tiers(page).boundingBox())!.height));
    }
    expect([...heights], `${width} px`).toHaveLength(1);
  }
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
  // Nur der Frühbucherrabatt wird hervorgehoben.
  await expect(items.nth(2).locator('strong')).toHaveText(/^10\s%\sRabatt$/);
  expect((await items.nth(2).textContent())!.replace(/\u00ad/g, '').replace(/\s+/g, ' ')).toContain('sechs Monate');
  // FlyingStars 14.12.2026: Frühbuchungsrabatt überall mit Bedingung (ab 150 Drohnen), Ab-Preis 7.900 €
  expect((await items.nth(2).textContent())!.replace(/\u00ad/g, '').replace(/\s+/g, ' ')).toContain(`ab ${PRICE_MODEL.discounts.early.minDrones} Drohnen`);
  await expect(page.locator('[data-price-formula]')).toContainText(`ab ${PRICE_MODEL.discounts.early.minDrones} Drohnen`);
  await expect(page.locator('#konfigurator dl.fact-list dt').filter({ hasText: 'Frühbucher' })).toHaveText(`Frühbucher ab ${PRICE_MODEL.discounts.early.minDrones} Drohnen`); // Marc, 23.12.2026: ohne „Indoor immer“, die Ausnahme steht in den ausführlichen Texten
  expect(fromPrice(100)).toBe(7900);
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
  const card = await selectTier(page,2);
  await card.locator('.tier-actions a').click();
  await expect(page).toHaveURL(url => url.pathname === pricing && url.hash === '#anfrage');
  const form = page.locator('#inquiry-form');
  await expect(form.locator('[name=drohnen]')).toBeVisible();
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

  test('Designpakete behalten ihre direkten Anfragelinks', async ({page}) => {
    await page.goto(pricing);
    for(const [i,tier] of PRICE_MODEL.tiers.entries()){
      const card = await selectTier(page,i);
      await expect(card.locator('.tier-actions a')).toHaveAttribute('href','/drohnenshow-preise/?stufe='+tier.id+'#anfrage');
    }
    // Runde 5: ohne JS kein Kalender, die Frühbucher-Bedingung steht als Satz unter dem Datumsfeld (noscript)
    // (Playwright schaltet nur die Skriptausführung ab, der Parser liest noscript dann als Text: geprüft wird der Inhalt)
    expect(await page.locator('.field:has(#f-datum) noscript').evaluate((el) => el.textContent)).toMatch(/10\s*%/);
  });
});

test('Stufe, Datum und Drohnen überleben Neuladen, offenes Datum setzt den Preis zurück', async ({page}) => {
  const today = new Date('2027-01-11T12:00:00');
  await page.clock.setFixedTime(today);
  await page.goto(pricing);
  await answerStep1Top(page,{date:'2027-07-10'});
  const form=page.locator('#inquiry-form'),price=form.locator('[data-drones-price]');
  await form.locator('[name=drohnen]').fill('450');
  await form.locator('label:has([name=stufe][value=detail])').click();
  await expect(tiers(page).locator('[data-mtab="2"]')).toHaveAttribute('data-selected','');
  await expect(price).toHaveText(money(showQuote(450,'detail','2027-07-10',today).amount,'de'));
  await expect(form.locator('[data-drones-deal]')).toBeHidden();
  await form.locator('#f-datum').fill('2027-07-11');
  const expected = money(showQuote(450,'detail','2027-07-11',today).amount,'de');
  await expect(price).toHaveText(expected);
  await expect(form.locator('[data-drones-badge]')).toHaveText(/10\s*% Frühbucher/);
  await page.reload();
  await expect(form.locator('#f-datum')).toHaveValue('2027-07-11');
  await answerStep1Top(page);
  await expect(price).toHaveText(expected);
  await form.locator('[data-date-open]').check();
  await expect(price).toHaveText(startingPrice(fromPrice(450,'detail'),'de'));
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
  await expect(tiers(page).locator('.mtabs input[value="0"]')).toBeChecked();
  expect(await page.evaluate(() => localStorage.getItem('flyingstars.showState.v1'))).toBeNull();
  // im selben Tab bleibt eine neue Auswahl über Neuladen erhalten, ein neuer Tab beginnt leer
  await answerStep1Top(page, { date: 'open' });
  await openStep1Rest(page); // Runde 6b: Extras erst mit festgelegter Drohnenzahl
  await page.locator('#inquiry-form [data-extras-add]').click();
  // Über das Label, das auf das Ende der Aufklapp-Bewegung wartet (force traf in WebKit mitten in der Bewegung daneben)
  await page.locator('#inquiry-form label:has([name=extras][value=film])').click();
  await expect(page.locator('#inquiry-form [name=extras][value=film]')).toBeChecked();
  await page.reload();
  await expect(page.locator('#inquiry-form [name=extras][value=film]')).toBeChecked();
  const fresh = await context.newPage();
  await fresh.goto(`${pricing}#anfrage`);
  await expect(fresh.locator('#inquiry-form [name=extras][value=film]')).not.toBeChecked();
  await fresh.close();
});
