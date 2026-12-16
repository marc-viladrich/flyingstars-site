import { localizedHref } from '../src/i18n/routing.mjs';
import {test,expect} from '@playwright/test';
import { tap } from './helpers/reach';
import {onRequestPost} from '../functions/api/contact';
import { fromPrice } from '../src/content/price-model.mjs';
import { startingPrice } from '../src/lib/price.mjs';

test.use({reducedMotion:'reduce'});

// Preismodell 2027 (12.12.2026): keine Festpakete, Show-Art und Upgrades mehr im Konfigurator. Der Weg geht von einer
// Beispielzeile der Preisseite (feste Drohnenzahl) über Regler, Anlass und eigenen Text bis ins Formular, das Drohnenzahl,
// Anlass und Ab-Preis übernimmt. Extras wählt man im Formular.
const labels = {
 de: {summary:'Unsere Show: 310 Drohnen', tier:'Mit dieser Auswahl anfragen'},
 en: {summary:'Our show: 310 drones', tier:'Enquire with this selection'},
 nl: {summary:'Onze show: 310 drones', tier:'Aanvragen met deze keuze'},
} as const;
for (const locale of ['de', 'en', 'nl'] as const) {
 const prefix = locale === 'de' ? '' : `/${locale}`;
 const pricing = localizedHref('/drohnenshow-preise/', locale);
 const from = (n: number) => startingPrice(fromPrice(n), locale);
 test(`${locale}: Beispielpreis anpassen, Anlass und Text bis ins Preisformular übernehmen`, async ({page}) => {
  await page.goto(pricing);
  await tap(page, page.locator('#beispielpreise a[data-cfg-drones="300"]'));
  await expect(page).toHaveURL(url => url.searchParams.get('drohnen') === '300' && url.hash === '#konfigurator');
  await expect(page.locator('#cfg-dronecount')).toHaveAttribute('data-n', '300');
  await expect(page.locator('#cfg-price')).toHaveText(from(300));

  await page.locator('#cfg-drones').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#cfg-drones')).toHaveAttribute('aria-valuenow', '310');
  await expect(page.locator('#cfg-price')).toHaveText(from(310));

  await tap(page, page.locator('[data-occasion=hochzeit]'));
  await expect(page.locator('#cfg-occasion input[value=hochzeit]')).toBeChecked();

  const skyText = 'Müller & Söhne + 50% #?';
  const input = page.locator('#cfg-text');
  await input.fill(skyText);
  await input.press('Enter');
  const cta = page.locator('#cfg-cta');
  await expect.poll(async () => new URL((await cta.getAttribute('href'))!, page.url()).searchParams.get('drohnen')).toBe('310');
  const url = new URL((await cta.getAttribute('href'))!, page.url());
  expect(url.pathname).toBe(pricing);
  expect(url.hash).toBe('#anfrage');
  expect(url.searchParams.has('paket')).toBe(false);
  expect(url.searchParams.get('drohnen')).toBe('310');
  expect(url.searchParams.has('show')).toBe(false); // Runde 4: keine Zusammenfassung in der Adresse
  await cta.click();

  const form = page.locator('#inquiry-form');
  await expect(page).toHaveURL(next => next.pathname === pricing && next.hash === '#anfrage' && !next.searchParams.has('show'));
  await expect(form.locator('[name=anlass][value=privat]')).toBeChecked();
  await expect(form.locator('[name=drohnen]')).toHaveValue('310');
  await expect(form.locator('[data-drones-price]')).toHaveText(from(310));
  await expect(form.locator('[name=art]')).toHaveCount(0);
  // Runde 4 (Marc, 13.12.2026): „Wollt ihr uns noch etwas mitteilen?“ bleibt leer, die Show reist in den eigenen Feldern
  await expect(form.locator('[name=message]')).toHaveValue('');
  // Extras bleiben im Formular wählbar (hinter dem kleinen Knopf „+ Extras“)
  await tap(page, form.locator('[data-extras-add]'));
  await tap(page, form.locator('label:has([name=extras][value=film])'));
  await expect(form.locator('[name=extras][value=film]')).toBeChecked();
 });
 test.describe('ohne JavaScript', () => {
  test.use({javaScriptEnabled:false});

  test(`${locale}: Link der Design-Stufe und native Formularabgabe ohne eingerichteten Versand`, async ({page}) => {
   let submitted: URLSearchParams | undefined;
   await page.route('**/api/contact', async route => {
    const request = route.request();
    const body = request.postData() ?? '';
    submitted = new URLSearchParams(body);
    const response = await onRequestPost({
     request: new Request(request.url(), {method:request.method(), headers:await request.allHeaders(), body}),
     env: {},
    });
    await route.fulfill({
     status: response.status,
     headers: Object.fromEntries(response.headers),
     body: await response.text(),
    });
   });

   await page.goto(pricing, {waitUntil:'domcontentloaded'});
   // der Anfrage-Link unter der Preistabelle trägt die aktuelle Auswahl („Freie Hand“ und Start-Drohnenzahl)
   await page.locator('#beispielpreise').getByRole('link', {name:labels[locale].tier}).press('Enter');
   await expect(page).toHaveURL(url => url.pathname === pricing && url.searchParams.get('stufe') === 'freie-hand' && !url.searchParams.has('show') && url.searchParams.get('drohnen') === '200' && url.hash === '#anfrage');

   const form = page.locator('#inquiry-form');
   await expect(form.locator('[name=art]')).toHaveCount(0);
   await form.locator('[name=drohnen]').fill('250');
   for (const selector of ['[name=anlass][value=unternehmen]', '[name=datum-offen]']) {
    const option = form.locator(selector);
    await option.press('Space');
    await expect(option).toBeChecked();
   }
   await form.locator('[name=ort]').fill('Köln & Düsseldorf');
   await form.locator('[name=name]').fill('Müller & Söhne');
   await form.locator('[name=email]').fill('test@example.test');
   await form.locator('[name=message]').fill('Eine Show + Musik, 50% Herzen <3');

   const response = page.waitForResponse(r => new URL(r.url()).pathname === '/api/contact' && r.request().method() === 'POST');
   await form.locator('[type=submit]').press('Enter');
   expect((await response).status()).toBe(503);
   await expect(page).toHaveURL(url => url.pathname === '/api/contact');
   await expect(page.locator('html')).toHaveAttribute('lang', locale);
   await expect(page.getByRole('main').locator('[data-status="503"]')).toBeVisible();
   await expect(page.getByRole('main').locator(`a[href="${pricing}#anfrage"]`)).toBeVisible();
   expect(submitted?.get('locale')).toBe(locale);
   expect(submitted?.get('name')).toBe('Müller & Söhne');
   expect(submitted?.get('ort')).toBe('Köln & Düsseldorf');
   expect(submitted?.get('message')).toBe('Eine Show + Musik, 50% Herzen <3');
   expect(submitted?.get('drohnen')).toBe('250');
   expect(submitted?.get('stufe')).toBe('freie-hand'); // ohne JavaScript die vorgewählte Design-Mitsprache
   expect(submitted?.has('feedbackschleifen')).toBe(false);
   expect(submitted?.has('art')).toBe(false);
   expect(submitted?.has('form-duration')).toBe(false);
  });
 });
}
