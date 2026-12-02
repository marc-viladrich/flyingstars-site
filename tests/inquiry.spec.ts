import {createTranslator} from '../src/i18n/ui.mjs';
const t=createTranslator('de');
import { test, expect } from '@playwright/test';

test('Anfrage übernimmt Art der Show, Drohnenzahl und Budget aus einem Paketlink, alle Showdetails und ehrlichen Versandstatus', async ({ page }) => {
  let submitted: string | undefined;
  await page.route('**/api/contact', async (route) => {
    submitted = route.request().postData() || '';
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok:true,state:'not-configured' }) });
  });
  await page.goto('/?paket=HORIZON&drohnen=220#anfrage');
  // 02.12.: ?paket=HORIZON wählt 3D; die eigene Drohnenzahl gilt, das Budget ist der Richtwert dazu
  await expect(page.locator('#inquiry-form [name=art][value="3d"]')).toBeChecked();
  await expect(page.getByLabel(t('contactform.drones'))).toHaveValue('220');
  await expect(page.getByLabel(t('contactform.budget'))).toHaveValue('20.800 €');
  await expect(page.locator('#inquiry-form [data-art-for="3d"]')).toBeVisible();
  await expect(page.locator('#inquiry-form [data-art-for="2d"]')).toBeHidden();
  await page.evaluate(() => document.fonts.ready);
  await expect.poll(() => page.locator('#anfrage-h').evaluate(node => node.getBoundingClientRect().top)).toBeGreaterThan(70);
  await page.getByRole('button',{name:t('contactform.next'),exact:true}).click();
  await expect(page.getByText(t('contact.pleaseChooseAnOccasion'))).toBeVisible();
  await page.locator('#inquiry-form').getByText('Unternehmen',{exact:true}).click();
  await page.getByLabel(t('contactform.whenShouldItFly')).fill('2026-12-01');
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
  for (const value of ['name="art"\r\n\r\n3d','name="drohnen"\r\n\r\n220','20.800 €','Osnabrück','2026-12-01','Produktlaunch mit Musik','01234']) expect(submitted).toContain(value);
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


test('Eine Art mit höherem Einstieg hebt die Drohnenzahl an, das Budget rechnet mit, ein eigenes Budget bleibt', async ({page}) => {
  let submitted = '';
  await page.route('**/api/contact', async route => {
    submitted = route.request().postData() || '';
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({ok:true,state:'not-configured'})});
  });
  await page.goto('/?art=2d&drohnen=150#anfrage');
  await expect(page.getByLabel(t('contactform.budget'))).toHaveValue('12.400 €');
  await page.locator('#inquiry-form').getByText('3D+',{exact:true}).click();
  await expect(page.getByLabel(t('contactform.drones'))).toHaveValue('300');
  await expect(page.getByLabel(t('contactform.budget'))).toHaveValue('34.900 €');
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
for (const route of ['/musikalischer-teaser-bokkenrijders/']) {
  test(`Gemeinsame Pausenfunktion hält die Formation an: ${route}`, async ({page}) => {
    await page.goto(route);
    const canvas = page.locator('canvas[data-formation]');
    await canvas.scrollIntoViewIfNeeded();
    await expect(page.locator('[data-tally]')).toContainText('600 Drohnen');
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
  await page.getByRole('button', { name: t('contactform.next'), exact: true }).click();
  // Nachricht ist durch den Entwurf vorbelegt und deshalb offen, Telefon noch nicht
  await expect(page.getByLabel(t('contactform.anythingElseYouDLikeToTellUs'))).toBeVisible();
  await expect(page.getByLabel(t('contactform.yourPhoneNumber'))).toBeHidden();
  await page.getByRole('button', { name: 'Telefon' }).click();
  await expect(page.getByLabel(t('contactform.yourPhoneNumber'))).toBeFocused();
});
