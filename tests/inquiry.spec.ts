import {createTranslator} from '../src/i18n/ui.mjs';
const t=createTranslator('de');
const occasion='Unternehmen';
import { test, expect } from '@playwright/test';
import { mockTurnstile } from './helpers/turnstile';
import { fromPrice, showQuote } from '../src/content/price-model.mjs';
import { percent } from '../src/content/offer-core.mjs';
import { startingPrice, money } from '../src/lib/price.mjs';
import { answerStep1Top, openStep1Rest } from './helpers/step1';
const from=(n:number)=>startingPrice(fromPrice(n),'de');
const drones=t('contactform.dronesQuestion');
// Seit Runde 7 (37c6c36b) steht „Noch nicht festgelegt“ zweimal im Formular (Datum und Drohnenzahl); gemeint ist hier das Datum
const dateOpen=(page:import('@playwright/test').Page)=>page.locator('#inquiry-form label:has([data-date-open])').getByText(t('contactform.notDecidedYet'));
// Zwei role=status-Regionen seit cc8671aa: sr-only Fortschritt ([data-send-live]) und die sichtbare Versandmeldung
const formStatus=(page:import('@playwright/test').Page)=>page.getByRole('status').and(page.locator('#inquiry-form [data-form-status]'));

// Der Versand braucht window.turnstile; das Skript kommt im Test aus dem Mock statt von Cloudflare
test.beforeEach(({ page }) => mockTurnstile(page));

test('Anfrage übernimmt Drohnenzahl aus einem Paketlink, zeigt den Ab-Preis, alle Showdetails und ehrlichen Versandstatus', async ({ page }) => {
  let submitted: string | undefined;
  await page.route('**/api/contact', async (route) => {
    submitted = route.request().postData() || '';
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok:true,state:'not-configured' }) });
  });
  await page.goto('/?paket=HORIZON&drohnen=220#anfrage');
  // Preismodell 2027 (12.12.2026): keine Art der Show mehr; die eigene Drohnenzahl gilt, daneben der Ab-Preis. Das Budget
  // bleibt leer und ohne errechneten Platzhalter
  await expect(page.locator('#inquiry-form [name=art]')).toHaveCount(0);
  await expect(page.getByLabel(drones)).toHaveValue('220');
  await expect(page.locator('#inquiry-form [data-drones-price]')).toHaveText(from(220));
  await expect(page.locator('#f-drohnen-hint')).toHaveText(t('showconfigurator.priceNote'));
  await expect(page.locator('#inquiry-form [name=budget]')).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  // Runde 7: gestapelt (mobil) ist das Formular das Sprungziel, nebeneinander die Section (src/scripts/inquiry-anchor.ts);
  // das jeweilige Ziel steht unter der festen Kopfzeile
  await expect.poll(() => page.evaluate(() => {
    const form = document.querySelector('#inquiry-form')!, intro = document.querySelector('#anfrage .inquiry > .intro')!;
    const stacked = form.getBoundingClientRect().top >= intro.getBoundingClientRect().bottom - 1;
    return (stacked ? form : document.querySelector('#anfrage-h')!).getBoundingClientRect().top;
  })).toBeGreaterThan(70);
  await page.getByRole('button',{name:t('contactform.next'),exact:true}).click();
  await expect(page.getByText(t('contact.pleaseChooseAnOccasion'))).toBeVisible();
  await page.locator('#inquiry-form').getByText('Unternehmen',{exact:true}).click();
  await page.getByLabel(t('contactform.whenShouldItFly')).fill('2027-12-01'); // vergangene Tage sind seit Runde 5 ein Fehler
  await page.getByLabel(t('contactform.whereWillItTakePlace')).fill('Osnabrück');
  await page.getByRole('button',{name:t('contactform.next'),exact:true}).click();
  // Freitext steht seit dem Fragebogen-Abgleich (30.10.2026) im zweiten Schritt
  // optionale Felder öffnet man über die kleinen Knöpfe (seit 02.11.2026)
  await page.getByRole('button', { name: t('contactform.addMessage') }).click();
  await page.getByLabel(t('contactform.anythingElseYouDLikeToTellUs')).fill('Produktlaunch mit Musik');
  await page.getByLabel(t('contactform.yourName')).fill('Marc Viladrich');
  await page.getByLabel(t('contactform.yourEmailAddress')).fill('marc@example.test');
  await page.getByRole('button', { name: 'Telefon', exact: false }).first().click();
  await page.getByLabel(t('contactform.yourPhoneNumber')).fill('01234');
  await page.getByRole('button',{name:t('contactform.sendEnquiry'),exact:true}).click();
  await expect(formStatus(page)).toContainText('Es wurde nichts gesendet.');
  for (const value of ['name="drohnen"\r\n\r\n220','Osnabrück','2027-12-01','Produktlaunch mit Musik','01234']) expect(submitted).toContain(value);
  expect(submitted).not.toContain('name="art"');
  await expect(page.getByLabel(t('contactform.yourName'))).toHaveValue('Marc Viladrich');
});

// Marc, 12.12.2026: Extras nach Aufwand dürfen nicht kostenlos wirken. „*“ am Preis und ein kurzer Hinweis direkt über dem
// gewählten Chip, der auf 320–390 px im Formular bleibt. Runde 3 (13.12.2026): keine Fußnote mehr unter dem Preis (der Preis
// bleibt mittig), die Extras stehen in der Hinweiszeile. Runde 7 (15.12.2026): „netto zzgl. Anfahrt“, darunter „* Express nach
// Aufwand“; der Punkt dazwischen ist nur für Screenreader (contact.ts syncVariable), der Text lautet „… Anfahrt. * Express …“.
test('Extras nach Aufwand: „*“ am Preis, in der Hinweiszeile, Hinweis über dem Chip; kein seitliches Scrollen auf 320/390 px', async ({ page }) => {
  test.setTimeout(90_000); // drei Breiten, einmal das Ausblenden nach 3,8 s abwarten
  const form = page.locator('#inquiry-form');
  const priceBox = form.locator('.drones-price'), star = form.locator('[data-drones-star]'), foot = form.locator('#f-drohnen-hint'), tip = form.locator('[data-extra-tip]');
  const chip = (id: string) => form.locator(`label:has([name=extras][value=${id}])`);
  const noOverflow = async (label: string) => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), label).toBeLessThanOrEqual(0);
  const base = t('showconfigurator.priceNote');
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 860 });
    await page.goto(`/kontakt/?drohnen=700&breite=${width}#anfrage`); // eigene Adresse je Breite: sonst nur ein Sprung im Dokument
    // 700 Drohnen: Großanfrage nur für das Team (Mail), im Formular kein Großshow-Hinweis (erst über 1.500)
    await expect(form.getByLabel(drones)).toHaveValue('700');
    await expect(page.locator('#f-drohnen-note')).toHaveText('');
    await form.locator('[data-extras-add]').click();
    // ein Extra mit festem Betrag: Preis steigt, kein „*“, keine Fußnote
    await chip('film').click();
    await expect(form.locator('[data-drones-price]')).toHaveText(startingPrice(fromPrice(700) + 900, 'de'));
    await expect(priceBox).not.toHaveClass(/has-variable/);
    await expect(star).toHaveCSS('opacity', '0');
    await expect(foot).toHaveText(base);
    await expect(tip).not.toHaveClass(/is-on/);
    await expect(form.locator('[data-drones-foot]')).toHaveCount(0);
    // Express: Preis bleibt, „*“ erscheint, Fußnote und Hinweis über dem Chip
    await chip('express').click();
    await expect(form.locator('[data-drones-price]')).toHaveText(startingPrice(fromPrice(700) + 900, 'de'));
    await expect(priceBox).toHaveClass(/has-variable/);
    await expect(star).toHaveCSS('opacity', '1');
    await expect(foot).toHaveText(`${base}. * Express nach Aufwand`);
    // der Preis bleibt neben dem Feld mittig (keine Zeile mehr darunter)
    const pb = (await priceBox.boundingBox())!, ib = (await form.getByLabel(drones).boundingBox())!;
    if (width >= 600) expect(Math.abs((pb.y + pb.height / 2) - (ib.y + ib.height / 2)), `${width}: Preis mittig zum Feld`).toBeLessThan(3);
    await expect(tip).toHaveClass(/is-on/);
    await expect(tip).toBeVisible();
    await expect(tip).toHaveText(t('contactform.extraTip.express'));
    await expect(form.locator('[name=extras][value=express]')).toHaveAttribute('aria-describedby', 'extra-tip');
    // Hinweis liegt über dem Chip und innerhalb des Formulars
    await expect.poll(async () => { const tb = (await tip.boundingBox())!, cb = (await chip('express').boundingBox())!; return tb.y + tb.height <= cb.y + 1; }).toBe(true);
    const inside = async () => {
      const tb = (await tip.boundingBox())!, fb = (await form.locator('[data-extras-field]').boundingBox())!;
      expect(tb.x, `${width}: links im Feld`).toBeGreaterThanOrEqual(fb.x - 0.5);
      expect(tb.x + tb.width, `${width}: rechts im Feld`).toBeLessThanOrEqual(fb.x + fb.width + 0.5);
      expect(tb.x + tb.width).toBeLessThanOrEqual(width);
    };
    await inside();
    await noOverflow(`${width}: Express-Hinweis offen`);
    // Außerhalb Europas dazu: Hinweis wandert, die Fußnote nennt beide
    await chip('international').click();
    await expect(tip).toHaveText(t('contactform.extraTip.international'));
    await expect(foot).toHaveText(`${base}. * Express & Ausland nach Aufwand`);
    await expect.poll(async () => { const tb = (await tip.boundingBox())!, cb = (await chip('international').boundingBox())!; return tb.y + tb.height <= cb.y + 1 && tb.x < cb.x + cb.width && tb.x + tb.width > cb.x; }).toBe(true);
    await inside();
    await noOverflow(`${width}: Außerhalb-Hinweis offen`);
    // Escape schließt, der Hinweis verschwindet auch von selbst nach ~3,8 s
    await page.keyboard.press('Escape');
    await expect(tip).not.toHaveClass(/is-on/);
    await chip('international').click(); // ab
    await expect(foot).toHaveText(`${base}. * Express nach Aufwand`);
    await chip('international').click(); // wieder an
    await expect(tip).toHaveClass(/is-on/);
    if (width === 320) {
      await page.mouse.move(1, 1);
      await expect(tip).not.toHaveClass(/is-on/, { timeout: 7000 }); // von selbst nach ~3,8 s
    } else {
      await page.locator('#anfrage-h').click(); // Klick daneben schließt
      await expect(tip).not.toHaveClass(/is-on/);
    }
    // beide ab: Preisblock wieder ruhig
    await chip('express').click();
    await chip('international').click();
    await expect(foot).toHaveText(base);
    await expect(priceBox).not.toHaveClass(/has-variable/);
    await noOverflow(`${width}: Ende`);
    await chip('film').click(); // gespeicherte Auswahl für die nächste Breite leeren
    await expect(form.locator('[name=extras][value=film]')).not.toBeChecked();
  }
});

test('Mobiles Menü hält den Fokus und gibt ihn beim Schließen zurück', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('/');
  const opener=page.getByRole('button',{name:'Menü öffnen'});
  await opener.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(opener).toBeFocused();
  await opener.click();
  await page.getByRole('dialog').getByRole('link',{name:'Blog',exact:true}).click();
  await expect(page).toHaveURL(/\/blog\/$/);
  // Kicker und Schlagzeile bilden gemeinsam die Überschrift (SectionHead, Runde 6)
  await expect(page.getByRole('heading',{level:1})).toHaveText(/^Blog\s*Wie Drohnenshows entstehen\.?$/);
});


test('Drohnenzahl unter 100 wird angehoben, über 1.500 ohne Obergrenze als Großshow gerechnet, Extras zählen mit', async ({page}) => {
  let submitted = '';
  await page.route('**/api/contact', async route => {
    submitted = route.request().postData() || '';
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,state:'not-configured'})});
  });
  // alte Links: ?art=story wird zum Einstieg der früheren 3D+ Show (300 Drohnen)
  await page.goto('/?art=story#anfrage');
  await expect(page.locator('#inquiry-form [name=budget]')).toHaveCount(0);
  await expect(page.getByLabel(drones)).toHaveValue('300');
  await expect(page.locator('#inquiry-form [data-drones-price]')).toHaveText(from(300));
  await page.getByLabel(drones).fill('50');
  await page.getByLabel(t('contactform.whereWillItTakePlace')).click();
  await expect(page.getByLabel(drones)).toHaveValue('100');
  await expect(page.locator('#f-drohnen-note')).toHaveText(t('contactform.dronesMin', { n: '100' }));
  await expect(page.locator('#inquiry-form [data-drones-price]')).toHaveText(from(100));
  // keine Obergrenze: 2.500 Drohnen bleiben stehen und zeigen den Großshow-Hinweis + linearen Ab-Preis
  await page.getByLabel(drones).fill('2500');
  await page.getByLabel(t('contactform.whereWillItTakePlace')).click();
  await expect(page.getByLabel(drones)).toHaveValue('2500');
  await expect(page.locator('#f-drohnen-note')).toHaveText(t('contactform.dronesLargeShow', { n: '2.500' }));
  await expect(page.locator('#inquiry-form [data-drones-price]')).toHaveText(from(2500));
  // feste Extras zählen live dazu (+900 € Foto/Video)
  await page.locator('#inquiry-form [data-extras-add]').click();
  await page.locator('#inquiry-form label:has([name=extras][value=film])').click();
  await expect(page.locator('#inquiry-form [data-drones-price]')).toHaveText(startingPrice(fromPrice(2500) + 900, 'de'));
  // Marc, 12.12.2026: kein „inkl. Foto- & Videomaterial …“ mehr unter dem Preis, die gewählten Chips stehen direkt darunter
  await expect(page.locator('#f-drohnen-price')).not.toContainText('inkl.');
  await expect(page.locator('#f-drohnen-hint')).toHaveText(t('showconfigurator.priceNote'));
  await page.locator('#inquiry-form').getByText('Unternehmen',{exact:true}).click();
  await page.getByLabel(t('contactform.whereWillItTakePlace')).fill('Essen');
  await dateOpen(page).click();
  await page.getByRole('button',{name:t('contactform.next'),exact:true}).click();
  await expect(page.getByLabel(t('contactform.yourName'))).toHaveAttribute('maxlength','120');
  await page.getByLabel(t('contactform.yourName')).fill('Marc');
  await page.getByLabel(t('contactform.yourEmailAddress')).fill('marc@example.test');
  await page.getByRole('button',{name:t('contactform.sendEnquiry'),exact:true}).click();
  await expect(formStatus(page)).toContainText('Es wurde nichts gesendet');
  for (const value of ['name="drohnen"\r\n\r\n2500', 'name="extras"\r\n\r\nfilm']) expect(submitted).toContain(value);
  expect(submitted).not.toContain('name="paket"');
  expect(submitted).not.toContain('name="art"');
  expect(submitted).not.toContain('name="budget"');
});

// Die gemeinsame Pausenfunktion für die Formationsbühne entfällt seit 16.12.2026: keine Fallstudie zeigt noch eine Formation
// (Ford und PUMA entfernt, NFL und Bokkenrijders mit Showfolge).

test('Porträtlogos behalten ihr Seitenverhältnis nach der Bildoptimierung', async ({page}) => {
  await page.goto('/');
  await page.getByRole('button',{name:'Bewegung pausieren',exact:true}).click();
  await page.locator('.band').scrollIntoViewIfNeeded();
  const nfl = page.locator('.logo-marquee img[alt="NFL"]');
  await expect.poll(()=>nfl.evaluate((node)=>{
    const image=node as HTMLImageElement;
    return image.complete && image.naturalWidth/image.naturalHeight;
  })).toBeGreaterThan(0.65);
  const ratio=await nfl.evaluate(node=>node.getBoundingClientRect().width/node.getBoundingClientRect().height);
  expect(ratio).toBeGreaterThan(0.65);expect(ratio).toBeLessThan(0.8);
});

test('Optionale Angaben stehen hinter kleinen Knöpfen, vorbelegte Felder sind offen', async ({ page }) => {
  // Runde 4: eine alte Zusammenfassung in der Adresse füllt die Nachricht nicht mehr
  await page.goto('/kontakt/?show=Anlass%3A%20Launch#anfrage');
  await page.getByText('Unternehmen', { exact: true }).click();
  await page.getByLabel(t('contactform.whereWillItTakePlace')).fill('Essen');
  await dateOpen(page).click();
  // „Weiter“ wird erst frei, wenn eine Drohnenzahl festgelegt ist (Runde 7, contact.ts syncNext)
  await openStep1Rest(page);
  await page.getByRole('button', { name: t('contactform.next'), exact: true }).click();
  // Nachricht und Telefon stehen hinter ihren Knöpfen, die Nachricht ist leer
  await expect(page.getByLabel(t('contactform.anythingElseYouDLikeToTellUs'))).toBeHidden();
  await expect(page.getByLabel(t('contactform.yourPhoneNumber'))).toBeHidden();
  await page.getByRole('button', { name: t('contactform.addMessage') }).click();
  await expect(page.getByLabel(t('contactform.anythingElseYouDLikeToTellUs'))).toHaveValue('');
  await page.getByRole('button', { name: 'Telefon' }).click();
  await expect(page.getByLabel(t('contactform.yourPhoneNumber'))).toBeFocused();
});

test('Datum: mit Maus der eigene Kalender, per Tastatur bedienbar, vergangene Tage nicht wählbar', async ({page, isMobile}) => {
  test.skip(isMobile, 'Tastaturablauf am Desktop');
  await page.goto('/kontakt/');
  await page.getByLabel(t('contactform.whereWillItTakePlace')).click();
  const opener = page.getByRole('button', { name: t('contactform.openCalendar') });
  await expect(opener).toBeVisible();
  await page.getByLabel(t('contactform.whenShouldItFly')).click();
  const dialog = page.getByRole('dialog', { name: t('contactform.chooseDate') });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('grid')).toBeVisible();
  await expect(dialog.locator('td[aria-current=date]')).toBeFocused();
  await page.keyboard.press('PageDown');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  // Marc, 14.12.2026: die Wahl lässt den Kalender offen, der Fokus bleibt auf dem gewählten Tag; Escape schließt
  await expect(dialog).toBeVisible();
  await expect(page.getByLabel(t('contactform.whenShouldItFly'))).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
  await expect(dialog.locator('td[aria-selected=true]')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel(t('contactform.whenShouldItFly'))).toBeFocused();
  const chosen = await page.getByLabel(t('contactform.whenShouldItFly')).inputValue();
  await opener.click();
  await page.getByRole('button', { name: t('contactform.prevMonth') }).click();
  const past = dialog.locator('td[aria-disabled=true]');
  if (await past.count()) await past.first().click({ force: true }); // aria-disabled: Playwright klickt sonst gar nicht
  await expect(page.getByLabel(t('contactform.whenShouldItFly'))).toHaveValue(chosen);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('Reihenfolge: Anlass → Ort/Datum → Drohnenzahl → Extras; Pfeiltasten gehen 10 Drohnen, das Datum zeigt seinen Rabatt', async ({page}) => {
  await page.goto('/kontakt/');
  await page.clock.setFixedTime(new Date('2027-01-11T12:00:00'));
  await answerStep1Top(page,{date:'open'});
  const form = page.locator('#inquiry-form');
  const field = form.getByLabel(drones), price = form.locator('[data-drones-price]');
  await expect(field).toBeVisible();
  await expect(field).toHaveAttribute('placeholder', '200');
  await expect(field).toHaveValue('');
  await expect(price).toHaveText(from(200));
  // neue Reihenfolge: Anlass zuerst, Ort/Datum danach, Drohnenzahl direkt vor den Extras
  const namesOrder = await form.locator('input[name]:not([type=hidden])').evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute('name')))]);
  expect(namesOrder.indexOf('anlass')).toBe(0);
  expect(namesOrder.indexOf('ort')).toBeGreaterThan(namesOrder.indexOf('anlass'));
  expect(namesOrder.indexOf('drohnen')).toBeGreaterThan(namesOrder.indexOf('datum'));
  expect(namesOrder.indexOf('extras')).toBeGreaterThan(namesOrder.indexOf('drohnen'));
  await expect(form.locator('[name=art]')).toHaveCount(0);
  await expect(form.locator('[name=budget]')).toHaveCount(0);
  await field.fill('300');
  await expect(price).toHaveText(from(300));
  await field.press('ArrowUp');
  await expect(field).toHaveValue('310');
  await expect(price).toHaveText(from(310));
  await field.press('PageUp');
  await expect(field).toHaveValue('410');
  await expect(price).toHaveText(from(410));
  const discount = form.locator('[data-date-discount]');
  await form.locator('[data-date-open]').uncheck();
  // Runde 5 (Marc, 15.12.2026): kein Dauersatz unter dem Feld; nur wenn der Termin die Frühbucher-Frist erfüllt: angewandt
  // (dezent hervorgehoben) oder der Satz zur 150er-Grenze. Saisonaufpreis steht im Kalender, nicht mehr hier.
  const pct = percent(10,'de').replace(' ', '\u00a0');
  // Runde 7 (Marc, 15.12.2026): der angewandte Rabatt steht nur noch als Chip am Preis (und im Kalender), hier nur der Upsell
  const hint = (q: ReturnType<typeof showQuote>) => !q.discount && q.early ? t('contactform.earlyMin',{percent:pct,drones:'150'}) : '';
  await expect(discount).toHaveText('');
  await expect(form.locator('.hint-info:has([data-date-discount])')).toBeHidden();
  for (const iso of ['2027-07-08','2027-07-10','2027-07-11','2027-11-12','2028-01-12']) {
    await form.getByLabel(t('contactform.whenShouldItFly')).fill(iso);
    const q = showQuote(410,'freie-hand',iso,new Date('2027-01-11T12:00:00'));
    await expect(price).toHaveText(money(q.amount,'de'));
    await expect(discount).toHaveText(hint(q));
    // nichts in Orange (Marc, 14.12.2026); Runde 7: keine hervorgehobene Rabatt-Zeile mehr
    await expect(discount.locator('.deal')).toHaveCount(0);
    expect(await discount.evaluate(el => getComputedStyle(el).color)).not.toBe('rgb(245, 167, 60)');
  }
  expect(hint(showQuote(410,'freie-hand','2027-07-11',new Date('2027-01-11T12:00:00')))).toBe(''); // Runde 7: Rabatt nur als Chip am Preis
  expect(hint(showQuote(410,'freie-hand','2027-07-10',new Date('2027-01-11T12:00:00')))).toBe('');
  // unter 150 Drohnen kein Frühbuchungsrabatt, auch bei sechs Monaten Vorlauf: ein Satz zur Grenze
  await field.fill('140');
  const small = showQuote(140,'freie-hand','2028-01-12',new Date('2027-01-11T12:00:00'));
  expect(small.discount).toBe(0);
  await expect(price).toHaveText(money(small.amount,'de'));
  await expect(discount).toHaveText('Ab 150 Drohnen gilt für diesen Termin 10\u00a0% Frühbucher-Rabatt.');
  await field.fill('410');
  await form.locator('[data-date-open]').check();
  await expect(discount).toHaveText('');
  await expect(price).toHaveText(from(410));
});

// Runde 3 (13.12.2026): Feedbackschleife als Zähler (+1 … +4, dann wieder aus), × setzt zurück, je Schleife 450 €
test('Feedbackschleifen zählen, Extras klappen auf und zu, Design-Mitsprache im Preis, nach dem Versand ist alles leer', async ({ page }) => {
  let submitted = '';
  await page.route('**/api/contact', async (route) => {
    submitted = route.request().postData() || '';
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, state: 'sent', requestId: '00000000-0000-4000-8000-000000000000' }) });
  });
  // Ohne Bewegung (wie a11y.spec.ts, consent.spec.ts): Nichts hier hängt an Animationen, aber die Bühne der Kontaktseite
  // kostete WebKit Desktop unter Parallel-Last 0,5–1,2 s je Klick, und die gut 40 Schritte überschritten die 30 s.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/kontakt/?drohnen=300#anfrage');
  const form = page.locator('#inquiry-form'), price = form.locator('[data-drones-price]');
  const toggle = form.locator('[data-extras-add]'), field = form.locator('[data-extras-field]');
  await expect(price).toHaveText(from(300));
  // Design-Mitsprache: Aufpreis im Ab-Preis
  await form.locator('label:has([name=stufe][value=gemeinsam])').click();
  await expect(price).toHaveText(startingPrice(fromPrice(300, 'gemeinsam'), 'de'));
  // Extras auf und wieder zu
  await expect(form.locator('[data-show-extras]')).not.toHaveAttribute('open', '');
  await toggle.click();
  await expect(form.locator('[data-show-extras]')).toHaveAttribute('open', '');
  await expect(toggle).toContainText(t('contactform.hideExtras'));
  const fb = form.locator('label:has([name=extras][value=feedback])'), count = form.locator('.fb-n'), reset = form.locator('.fb-x');
  await expect(reset).toBeHidden();
  await form.locator('label:has([name=stufe][value=freie-hand])').click();
  await fb.click(); await fb.click();
  await form.locator('label:has([name=stufe][value=gemeinsam])').click();
  await expect(count).toHaveText('+1');
  await expect(price).toHaveText(startingPrice(fromPrice(300, 'gemeinsam') + 450, 'de'));
  await form.locator('label:has([name=stufe][value=detail])').click();
  await expect(form.locator('[name=feedbackschleifen]')).toBeDisabled();
  await expect(price).toHaveText(startingPrice(fromPrice(300, 'detail'), 'de'));
  await form.locator('label:has([name=stufe][value=gemeinsam])').click();
  await expect(count).toHaveText('');
  for (const n of [1, 2, 3]) {
    await fb.click();
    await expect(count).toHaveText(`+${n}`);
    await expect(price).toHaveText(startingPrice(fromPrice(300, 'gemeinsam') + n * 450, 'de'));
  }
  await expect(form.locator('[name=extras][value=feedback]')).toBeChecked();
  await expect(reset).toBeVisible();
  await expect(reset).toHaveAttribute('aria-label', t('contactform.feedbackReset'));
  expect(Number(await count.evaluate((el) => getComputedStyle(el).fontWeight))).toBeGreaterThanOrEqual(700);
  await fb.click(); await expect(count).toHaveText('+4');
  await fb.click(); await expect(count).toHaveText(''); // nach 4 wieder aus
  await expect(form.locator('[name=extras][value=feedback]')).not.toBeChecked();
  await expect(price).toHaveText(startingPrice(fromPrice(300, 'gemeinsam'), 'de'));
  await fb.click(); await fb.click();
  await expect(count).toHaveText('+2');
  await reset.click();
  await expect(count).toHaveText('');
  await expect(reset).toBeHidden();
  for (let i = 0; i < 3; i++) await fb.click();
  await expect(count).toHaveText('+3');
  await form.locator('label:has([name=extras][value=film])').click();
  // zuklappen: der Knopf nennt die Zahl der gewählten Extras
  await toggle.click();
  await expect(form.locator('[data-show-extras]')).not.toHaveAttribute('open', '');
  await expect(toggle).toContainText(t('contactform.showExtras', { n: 2 }));
  await expect(field.locator('[name=extras][value=film]')).toBeHidden();
  // neu laden: Stufe, Extras und Anzahl bleiben gespeichert
  await page.reload();
  await expect(form.locator('[name=stufe][value=gemeinsam]')).toBeChecked();
  await expect(count).toHaveText('+3');
  await expect(form.locator('[name=extras][value=film]')).toBeChecked();
  await expect(price).toHaveText(startingPrice(fromPrice(300, 'gemeinsam') + 3 * 450 + 900, 'de'));
  // versenden
  await form.getByText(occasion, { exact: true }).click();
  await form.getByLabel(t('contactform.whereWillItTakePlace')).fill('Essen');
  await dateOpen(page).click();
  await page.getByRole('button', { name: t('contactform.next'), exact: true }).click();
  await form.getByLabel(t('contactform.yourName')).fill('Marc');
  await form.getByLabel(t('contactform.yourEmailAddress')).fill('marc@example.test');
  await page.getByRole('button', { name: t('contactform.sendEnquiry'), exact: true }).click();
  // direkt zur Danke-Seite (Marc, 17.12.2026)
  await expect(page).toHaveURL(/\/danke\/$/);
  for (const value of ['name="stufe"\r\n\r\ngemeinsam', 'name="feedbackschleifen"\r\n\r\n3', 'name="extras"\r\n\r\nfilm,feedback', 'name="drohnen"\r\n\r\n300']) expect(submitted).toContain(value);
  // gemeinsamer Zustand ist geleert; zurück im Verlauf beginnt das Formular leer
  expect(await page.evaluate(() => sessionStorage.getItem('flyingstars.showState.v1'))).toBeNull();
  await page.goBack();
  await expect(count).toHaveText('');
  await expect(form.locator('[name=stufe][value=freie-hand]')).toBeChecked();
});
