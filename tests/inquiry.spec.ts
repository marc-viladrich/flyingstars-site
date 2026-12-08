import {createTranslator} from '../src/i18n/ui.mjs';
const t=createTranslator('de');
const occasion='Unternehmen';
import { test, expect } from '@playwright/test';
import { mockTurnstile } from './helpers/turnstile';

// Der Versand braucht window.turnstile; das Skript kommt im Test aus dem Mock statt von Cloudflare
test.beforeEach(({ page }) => mockTurnstile(page));

test('Anfrage übernimmt Art der Show, Drohnenzahl und Budget aus einem Paketlink, alle Showdetails und ehrlichen Versandstatus', async ({ page }) => {
  let submitted: string | undefined;
  await page.route('**/api/contact', async (route) => {
    submitted = route.request().postData() || '';
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok:true,state:'not-configured' }) });
  });
  await page.goto('/?paket=HORIZON&drohnen=220#anfrage');
  // 02.12.: ?paket=HORIZON wählt 3D; die eigene Drohnenzahl gilt. Runde 5 (03.12.): der errechnete Richtwert steht als
  // Platzhalter im Budget und als Satz darunter, nicht als Wert
  await expect(page.locator('#inquiry-form [name=art][value="3d"]')).toBeChecked();
  await expect(page.getByLabel(t('contactform.drones'))).toHaveValue('220');
  await expect(page.getByLabel(t('contactform.budget'))).toHaveValue('');
  await expect(page.getByLabel(t('contactform.budget'))).toHaveAttribute('placeholder', '20.800 €');
  await expect(page.locator('#show-price')).toContainText('20.800 €');
  await expect(page.locator('#inquiry-form [data-art-for="3d"]')).toBeVisible();
  await expect(page.locator('#inquiry-form [data-art-for="2d"]')).toBeHidden();
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => page.locator('#anfrage-h').evaluate(node => node.getBoundingClientRect().top)).toBeGreaterThan(70);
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
  await expect(page.getByRole('status')).toContainText('Es wurde nichts gesendet.');
  for (const value of ['name="art"\r\n\r\n3d','name="drohnen"\r\n\r\n220','Osnabrück','2027-12-01','Produktlaunch mit Musik','01234']) expect(submitted).toContain(value);
  await expect(page.getByLabel(t('contactform.yourName'))).toHaveValue('Marc Viladrich');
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
  await expect(page.getByRole('heading',{level:1})).toHaveText(/^Blog\s*Wie Drohnenshows entstehen\.$/);
});


test('Eine Art mit höherem Einstieg hebt die Drohnenzahl an, der Richtpreis rechnet mit, ein eigenes Budget bleibt', async ({page}) => {
  let submitted = '';
  await page.route('**/api/contact', async route => {
    submitted = route.request().postData() || '';
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,state:'not-configured'})});
  });
  await page.goto('/?art=2d&drohnen=150#anfrage');
  await expect(page.getByLabel(t('contactform.budget'))).toHaveAttribute('placeholder', '12.400 €');
  await page.locator('#inquiry-form').getByText('3D+',{exact:true}).click();
  await expect(page.getByLabel(t('contactform.drones'))).toHaveValue('300');
  await expect(page.getByLabel(t('contactform.budget'))).toHaveAttribute('placeholder', '34.900 €');
  // Runde 5: unter der Mindestzahl der Art geht nicht, die Korrektur steht am Feld
  await page.getByLabel(t('contactform.drones')).fill('100');
  await page.getByLabel(t('contactform.budget')).click();
  await expect(page.getByLabel(t('contactform.drones'))).toHaveValue('300');
  await expect(page.locator('#f-drohnen-note')).toHaveText(t('contactform.dronesRaised', { art: t('preise.artName.story'), n: 300 }));
  await page.getByLabel(t('contactform.budget')).fill('ca. 30.000 €');
  await page.getByLabel(t('contactform.drones')).fill('400');
  await expect(page.getByLabel(t('contactform.budget'))).toHaveValue('ca. 30.000 €');
  await page.locator('#inquiry-form').getByText('Unternehmen',{exact:true}).click();
  await page.getByLabel(t('contactform.whereWillItTakePlace')).fill('Essen');
  await page.getByText('Noch nicht festgelegt').click();
  await page.getByRole('button',{name:t('contactform.next'),exact:true}).click();
  await expect(page.getByLabel(t('contactform.yourName'))).toHaveAttribute('maxlength','120');
  await page.getByLabel(t('contactform.yourName')).fill('Marc');
  await page.getByLabel(t('contactform.yourEmailAddress')).fill('marc@example.test');
  await page.getByRole('button',{name:t('contactform.sendEnquiry'),exact:true}).click();
  await expect(page.getByRole('status')).toContainText('Es wurde nichts gesendet');
  for (const value of ['name="art"\r\n\r\nstory','name="drohnen"\r\n\r\n400','ca. 30.000 €']) expect(submitted).toContain(value);
  expect(submitted).not.toContain('name="paket"');
});

// Die Preisseite hat seit dem 30.10.2026 keinen eigenen Schwarm mehr (Rechner durch den Show-Konfigurator ersetzt).
// Bokkenrijders hat seit dem 02.12.2026 eine Showfolge statt der Formationsbühne (CaseStudy.astro: formation && !sequence);
// geprüft wird deshalb eine Fallstudie, die noch die Formationsbühne zeigt.
for (const route of ['/referenzen/exploring-reinvented-der-neue-ford-explorer/']) {
  test(`Gemeinsame Pausenfunktion hält die Formation an: ${route}`, async ({page}) => {
    await page.goto(route);
    const canvas = page.locator('canvas[data-formation]');
    await canvas.scrollIntoViewIfNeeded();
    await expect(page.locator('[data-tally]')).toContainText(/\d Drohnen/);
    const frame = () => canvas.evaluate(node => (node as HTMLCanvasElement).toDataURL());
    await expect.poll(frame).not.toBe(await frame());
    await page.getByRole('button',{name:'Bewegung pausieren',exact:true}).click();
    const stopped = await frame();
    await page.waitForTimeout(250);
    expect(await frame()).toBe(stopped);
    await page.getByRole('button',{name:'Bewegung fortsetzen',exact:true}).click();
    await expect.poll(frame).not.toBe(stopped);
  });
}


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
  await page.goto('/kontakt/?show=Anlass%3A%20Launch#anfrage');
  await page.getByText('Unternehmen', { exact: true }).click();
  await page.getByLabel(t('contactform.whereWillItTakePlace')).fill('Essen');
  await page.getByText('Noch nicht festgelegt').click();
  await page.locator('#inquiry-form').getByText(t('contactform.notSureYet'), { exact: true }).click(); // Pflicht seit Runde 5
  await page.getByRole('button', { name: t('contactform.next'), exact: true }).click();
  // Nachricht ist durch den Entwurf vorbelegt und deshalb offen, Telefon noch nicht
  await expect(page.getByLabel(t('contactform.anythingElseYouDLikeToTellUs'))).toBeVisible();
  await expect(page.getByLabel(t('contactform.yourPhoneNumber'))).toBeHidden();
  await page.getByRole('button', { name: 'Telefon' }).click();
  await expect(page.getByLabel(t('contactform.yourPhoneNumber'))).toBeFocused();
});

test('Datum: mit Maus der eigene Kalender, per Tastatur bedienbar, vergangene Tage nicht wählbar', async ({page, isMobile}) => {
  test.skip(isMobile, 'Touch-Geräte behalten den nativen Picker');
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
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel(t('contactform.whenShouldItFly'))).toHaveValue(/^\d{4}-\d{2}-\d{2}$/);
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

test('Art der Show ist Pflicht; Drohnenzahl und Richtpreis erst nach der Wahl, als Platzhalter aus der Konfigurator-Logik', async ({page}) => {
  await page.goto('/kontakt/');
  const form = page.locator('#inquiry-form');
  await expect(form.getByLabel(t('contactform.drones'))).toBeHidden();
  await form.getByText(occasion, { exact: true }).click();
  await form.getByLabel(t('contactform.whereWillItTakePlace')).fill('Essen');
  await form.getByText(t('contactform.notDecidedYet')).click();
  await form.getByRole('button', { name: t('contactform.next'), exact: true }).click();
  await expect(form.locator('[data-err-for=art]')).toHaveText(t('contactform.artRequired'));
  await form.getByText(t('preise.art.3d'), { exact: true }).click();
  await expect(form.getByLabel(t('contactform.drones'))).toHaveAttribute('placeholder', '200');
  await expect(form.getByLabel(t('contactform.drones'))).toHaveValue('');
  await expect(form.getByLabel(t('contactform.budget'))).toHaveAttribute('placeholder', '15.900 €');
  await form.getByLabel(t('contactform.drones')).fill('300');
  await expect(form.getByLabel(t('contactform.budget'))).toHaveAttribute('placeholder', '25.700 €');
  await expect(form.locator('#show-price')).toContainText('25.700 €');
});
