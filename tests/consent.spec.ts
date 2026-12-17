import { localizedHref } from '../src/i18n/routing.mjs';
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { isTurnstile, fulfillTurnstile } from './helpers/turnstile';
import { answerStep1Top, openStep1Rest } from './helpers/step1';

const enabled = process.env.CONSENT_TEST_ENABLED === '1';
const ga = process.env.PUBLIC_GA_ID || 'G-CONSENTTEST';
const ads = process.env.PUBLIC_GOOGLE_ADS_ID || 'AW-123456789';
const label = process.env.PUBLIC_GOOGLE_ADS_LABEL || 'TEST_LABEL';
// Set for a GTM build (CI: GTM-TEST123). The container then replaces the direct GA4/Ads tags.
const gtm = process.env.PUBLIC_GTM_ID || '';
const viaGtm = Boolean(gtm);
const denied = { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' };
const key = 'flyingstars:consent';
const id = '12345678-1234-4123-8123-123456789abc';
const requests = new WeakMap<Page, string[]>();
// Turnstile is a required, consent-independent part of the contact form (loaded only on submit). It is served by a
// mock and logged separately, so `requests` keeps meaning "tracking/external requests" and its assertions stay strict.
const turnstileLoads = new WeakMap<Page, string[]>();
const fathomLoads = new WeakMap<Page, string[]>();
// gtag commands (`arguments`) become arrays; plain dataLayer pushes (GTM path) stay objects.
const commands = (page: Page) => page.evaluate(() => ((window as any).dataLayer ?? []).map((value: any) =>
  Object.prototype.toString.call(value) === '[object Arguments]' ? Array.from(value) : value));
// Lead measurements in either path: gtag events (direct) or the neutral GTM event.
const events = async (page: Page) => (await commands(page)).filter((value: any) => Array.isArray(value) ? value[0] === 'event' : value?.event === 'fs_lead_confirmed');
const eventName = (value: any) => Array.isArray(value) ? value[1] : value.event;
const leadEvents = viaGtm ? ['fs_lead_confirmed'] : ['conversion', 'generate_lead'];
const tagUrl = viaGtm ? `https://www.googletagmanager.com/gtm.js?id=${gtm}` : `https://www.googletagmanager.com/gtag/js?id=${ga}`;
const emitLead = (page: Page, requestId = id) => page.evaluate((requestId) => window.dispatchEvent(new CustomEvent('flyingstars:lead-confirmed', { detail: { requestId } })), requestId);
const consent = (page: Page) => page.locator('.cm');
// Seit 03.11.2026 gibt es nur noch die Karte: das Cookie-Symbol im Footer öffnet sie wieder, mit dem gespeicherten Stand.
const settings = (page: Page) => page.locator('.cm');
const accept = async (page: Page) => {
  await consent(page).getByRole('button', { name: 'Akzeptieren', exact: true }).click();
  await expect(page.locator('script[data-consent-tag]')).toHaveCount(1);
  await expect(consent(page)).toBeHidden();
  // The library releases background interaction 500ms after hiding the notice.
  await expect(page.locator('html')).not.toHaveClass(/disable--interaction/);
};
/** consent.ts ist fertig initialisiert: Das Cookie-Symbol im Footer erscheint als letzter Schritt von initConsent, nach
 * CookieConsent.run und damit nach dem Wiederherstellen einer gespeicherten Wahl samt Tag. Ein eindeutiger Zustand statt
 * `networkidle`: Die Startseite hält WebKit Desktop unter Last so lange beschäftigt, dass `networkidle` die 30 s überschritt. */
const ready = (page: Page) => expect(page.locator('[data-consent-open]')).toBeVisible();
/** Zwei Frames und ein Task: Die Bibliothek ruft ihre aufgeschobenen Rückrufe (onChange, Ausblenden) per requestAnimationFrame
 * auf. Danach kann kein weiterer Tag mehr eingefügt werden, ohne dass es schon passiert wäre. */
const settled = (page: Page) => page.evaluate(() => new Promise<void>((resolve) =>
  requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0)))));
const openSettings = async (page: Page) => { await page.locator('[data-consent-open]').click(); await expect(settings(page)).toBeVisible(); };

/** Nach bestätigtem Versand geht das Formular direkt zur Danke-Seite (Marc, 17.12.2026). Die Navigation wird hier
 * protokolliert und mit 204 (No Content) beantwortet: Der Browser bricht einen Seitenwechsel ohne Inhalt ab und bleibt auf
 * der Formularseite, deren dataLayer les- und bedienbar bleibt. Eine nie beantwortete Route hielte die Navigation offen,
 * und jedes page.evaluate wartete dann bis zum Testende. `at` hält fest, wann der Seitenwechsel angefragt wurde. */
const holdThanks = async (page: Page) => {
  const state = { requested: 0, at: 0 };
  await page.route('**/danke/', (route) => {
    state.requested++; state.at = Date.now();
    return route.fulfill({ status: 204 });
  });
  return state;
};
/** Anfrage nach dem heutigen Ablauf (Runde 6/7): Anlass, Ort, Datum offen; „Weiter“ wird erst frei, wenn die Drohnenzahl
 * festgelegt ist (contact.ts syncNext). Die geteilten Helfer aus tests/helpers/step1.ts beantworten beides. */
async function fillInquiry(page: Page) {
  await page.locator('label').filter({ has: page.locator('input[name=anlass][value=unternehmen]') }).click();
  await answerStep1Top(page, { ort: 'Osnabrück', date: 'open' });
  await openStep1Rest(page);
  await expect(page.locator('[data-next]')).not.toHaveAttribute('aria-disabled', 'true');
  // WebKit under serial load occasionally drops the first "Weiter" click (all fields valid, step 1 stays, no error).
  // Retry the step change instead of timing out on an invisible step-2 field.
  await expect(async () => {
    await page.locator('[data-next]').click({ timeout: 2_000 });
    await expect(page.locator('#f-name')).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 15_000 });
  await page.locator('#f-name').fill('Integration Test');
  await page.locator('#f-mail').fill('test@example.test');
}

// Die Spec prüft Einwilligung und Messung, nicht die Bühnen-Animation. Mit laufender Animation brauchte die Startseite in
// WebKit Desktop bei sechs parallelen Seiten 1–5 s je Frame (gemessen 17.12.2026); Klicks, evaluate und Reloads liefen in
// die 30 s. consent.ts, lead-handoff.ts und der Versand hängen nicht an prefers-reduced-motion (wie tests/a11y.spec.ts).
test.use({ reducedMotion: 'reduce' });

test.beforeEach(async ({ page }) => {
  const intercepted: string[] = [];
  const turnstile: string[] = [];
  requests.set(page, intercepted);
  turnstileLoads.set(page, turnstile);
  fathomLoads.set(page, []);
  await page.context().route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1') return route.continue();
    if (isTurnstile(url)) {
      turnstile.push(url.href);
      return fulfillTurnstile(route);
    }
    // Fathom (cookielos, ohne Einwilligung, Marc 16.12.2026) zählt nicht zu den einwilligungspflichtigen Anfragen.
    if (url.hostname === 'cdn.usefathom.com') {
      fathomLoads.get(page)!.push(url.href);
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* fathom stub */' });
    }
    intercepted.push(url.href);
    // Every external request is intercepted, including all secondary Google requests.
    return route.fulfill({ status: 200, contentType: 'application/javascript', body: '/* intercepted Google tag */' });
  });
});

test('without IDs no library, CSS, queue, dialog or reopen control downloads', async ({ page }) => {
  test.skip(enabled, 'OFF build');
  const assets: string[] = [];
  page.on('request', (request) => assets.push(request.url()));
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.locator('#cc-main, #consent-config')).toHaveCount(0);
  await expect(page.locator('[data-consent-open]')).toBeHidden();
  expect(assets.some((url) => /\/(?:cookieconsent|consent)\.[^/]+\.(js|css)/.test(url))).toBe(false);
  expect(await commands(page)).toEqual([]);
  expect(requests.get(page)).toEqual([]);
});

test.describe('configured public IDs', () => {
  test.skip(!enabled, 'Requires an explicitly configured build');

  test('all v2 defaults deny before choice; rejection persists across languages without Google requests', async ({ page }) => {
    await page.goto('/');
    await expect(consent(page)).toBeVisible(); await ready(page);
    // GTM path: not even a local dataLayer before a grant. Direct path: a local queue starting with all four denied.
    if (viaGtm) expect(await commands(page)).toEqual([]);
    else expect((await commands(page))[0]).toEqual(['consent', 'default', denied]);
    expect(requests.get(page)).toEqual([]);
    expect(fathomLoads.get(page)).toEqual(['https://cdn.usefathom.com/script.js']);
    await emitLead(page);
    await consent(page).getByRole('button', { name: 'Ablehnen', exact: true }).click();
    await expect(consent(page)).toBeHidden();
    await emitLead(page);
    await page.goto('/nl/'); await ready(page);
    await expect(consent(page)).toBeHidden();
    expect(requests.get(page)).toEqual([]);
    expect(await events(page)).toEqual([]);
    const record = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
    expect(record.categories).toEqual(['necessary']);
    expect(record.expirationTime - Date.parse(record.lastConsentTimestamp)).toBeCloseTo(180 * 86400000, -3);
  });

  test('accept loads exactly one intercepted tag, restores consent and deduplicates only consented leads', async ({ page }) => {
    await page.goto('/');
    await emitLead(page);
    await accept(page);
    await expect.poll(() => requests.get(page)!.length).toBe(1);
    expect(requests.get(page)![0]).toBe(tagUrl);
    const location = new URL(page.url()).origin + '/';
    if (viaGtm) {
      // Consent and page context first, then gtm.js; no direct gtag configuration at all (no double counting).
      expect(await commands(page)).toEqual([
        ['consent', 'default', denied],
        ['consent', 'update', { analytics_storage: 'granted', ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted' }],
        { fs_site: 'astro-2026', fs_lang: 'de', fs_page_location: location },
        { 'gtm.start': expect.any(Number), event: 'gtm.js' },
      ]);
      await emitLead(page, 'email@example.test');
      await emitLead(page); await emitLead(page);
      expect(await events(page)).toEqual([{ event: 'fs_lead_confirmed', fs_lead_id: id, fs_lang: 'de', fs_page_location: location }]);
      await page.reload(); await ready(page);
      await expect(consent(page)).toBeHidden();
      await expect.poll(() => requests.get(page)).toEqual([tagUrl, tagUrl]);
      return;
    }
    let queue = await commands(page);
    expect(queue.filter((value: any) => value[0] === 'config').map((value: any) => value[1])).toEqual([ga, ads]);
    expect(await events(page)).toEqual([]); // no replay
    expect(queue.find((value: any) => value[0] === 'consent' && value[1] === 'update')?.[2]).toEqual({ analytics_storage: 'granted', ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'granted' });
    expect(queue.filter((value: any) => value[0] === 'config').every((value: any) => value[2].allow_enhanced_conversions === false)).toBe(true);
    await emitLead(page, 'email@example.test');
    await emitLead(page); await emitLead(page);
    expect(await events(page)).toEqual([
      ['event', 'conversion', { send_to: `${ads}/${label}`, transaction_id: id, page_location: new URL(page.url()).origin + '/', page_referrer: '', page_title: '' }],
      ['event', 'generate_lead', { send_to: ga, page_location: new URL(page.url()).origin + '/', page_referrer: '', page_title: '' }],
    ]);
    await page.reload(); await ready(page);
    await expect(consent(page)).toBeHidden();
    // Die gespeicherte Wahl lädt beim Neuladen genau ein weiteres Mal gtag/js (das zweite GA/Ads-Ziel teilt sich das Skript).
    await expect.poll(() => requests.get(page)).toEqual([tagUrl, tagUrl]);
  });

  for (const purpose of ['analytics', 'marketing']) test(`settings grant only ${purpose}`, async ({ page }) => {
    await page.goto('/?text=private&show=private#anfrage');
    await expect(consent(page).locator('input[data-purpose]:checked')).toHaveCount(0);
    const input = consent(page).locator(`input[data-purpose="${purpose}"]`);
    await consent(page).locator(`label:has(input[data-purpose="${purpose}"])`).click();
    await expect(input).toBeChecked();
    // Wer einen Schalter umlegt, speichert genau diese Auswahl; der Knopf sagt es
    await consent(page).getByRole('button', { name: 'Auswahl speichern' }).click();
    await expect.poll(() => requests.get(page)!.length).toBe(1);
    // Direct path: gtag/js loads with the ID of the granted target; GTM path: always the container.
    expect(requests.get(page)![0]).toBe(viaGtm ? tagUrl : `https://www.googletagmanager.com/gtag/js?id=${purpose === 'analytics' ? ga : ads}`);
    if (viaGtm) {
      const analytics = purpose === 'analytics';
      expect(await commands(page)).toEqual([
        ['consent', 'default', denied],
        ['consent', 'update', { ...denied, analytics_storage: analytics ? 'granted' : 'denied', ad_storage: analytics ? 'denied' : 'granted', ad_user_data: analytics ? 'denied' : 'granted', ad_personalization: analytics ? 'denied' : 'granted' }],
        ...(analytics ? [['set', 'ads_data_redaction', true]] : []),
        { fs_site: 'astro-2026', fs_lang: 'de', fs_page_location: new URL(page.url()).origin + '/' },
        { 'gtm.start': expect.any(Number), event: 'gtm.js' },
      ]);
      await emitLead(page); await emitLead(page);
      expect((await events(page)).map(eventName)).toEqual(['fs_lead_confirmed']);
      return;
    }
    const configs = (await commands(page)).filter((value: any) => value[0] === 'config');
    expect(configs).toHaveLength(1);
    expect(configs[0][1]).toBe(purpose === 'analytics' ? ga : ads);
    expect(configs[0][2]).toMatchObject({ page_location: new URL(page.url()).origin + '/', page_referrer: '', page_title: '' });
    await emitLead(page);
    expect((await events(page)).map(eventName)).toEqual([purpose === 'marketing' ? 'conversion' : 'generate_lead']);
  });

  test('footer withdrawal clears accessible Google cookies and unloads tags without another Google request', async ({ page }) => {
    await page.goto('/'); await accept(page);
    await expect.poll(() => requests.get(page)!.length).toBe(1);
    await page.evaluate(() => { document.cookie = '_ga=test; Path=/'; document.cookie = '_gcl_aw=test; Path=/'; });
    await openSettings(page);
    await settings(page).getByRole('button', { name: 'Ablehnen', exact: true }).click();
    await expect(page.locator('script[data-consent-tag]')).toHaveCount(0);
    await settled(page);
    expect(requests.get(page)).toHaveLength(1);
    expect(await page.evaluate(() => document.cookie)).not.toMatch(/_ga=|_gcl_aw=/);
    await emitLead(page); expect(await events(page)).toEqual([]);
  });

  test('corrupt, expired, future-dated, old native and changed-revision records never restore tracking', async ({ page }) => {
    test.setTimeout(60_000); // Five real reloads, including a fresh dialog each time.
    await page.goto('/');
    await consent(page).getByRole('button', { name: 'Ablehnen', exact: true }).click();
    await expect.poll(() => page.evaluate((key) => localStorage.getItem(key), key)).not.toBeNull();
    const record = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!), key);
    for (const raw of ['{', JSON.stringify({ ...record, expirationTime: 1 }), JSON.stringify({ ...record, lastConsentTimestamp: new Date(Date.now() + 86400000).toISOString() }), JSON.stringify({ ...record, revision: 0, categories: ['necessary', 'analytics', 'marketing'] }), JSON.stringify({ version: 1, ads: true, analytics: true })]) {
      await page.evaluate(({ key, raw }) => localStorage.setItem(key, raw), { key, raw });
      await page.reload();
      await expect(consent(page)).toBeVisible(); await ready(page);
    }
    expect(requests.get(page)).toEqual([]);
  });

  test('second tab also stops after revocation', async ({ page, context }) => {
    await page.goto('/'); await accept(page);
    const other = await context.newPage();
    await other.goto('/en/'); await ready(other);
    await expect.poll(() => requests.get(page)!.length).toBe(2);
    await openSettings(page);
    const reloaded = other.waitForEvent('framenavigated', frame => frame === other.mainFrame());
    await settings(page).getByRole('button', { name: 'Ablehnen', exact: true }).click();
    await expect(page.locator('script[data-consent-tag]')).toHaveCount(0);
    // Arm before withdrawal: an already-idle old document must not satisfy this wait.
    await reloaded; await other.waitForLoadState('load');
    await ready(other); await settled(other);
    await expect(other.locator('script[data-consent-tag]')).toHaveCount(0);
    expect(requests.get(page)).toHaveLength(2);
    await other.close();
  });

  test('blocked storage reports session-only consent and fails closed on next page', async ({ page }) => {
    await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error('blocked'); }; });
    await page.goto('/');
    await consent(page).getByRole('button', { name: 'Ablehnen', exact: true }).click();
    await expect(page.locator('[data-consent-error]')).toBeVisible();
    await page.reload();
    await expect(consent(page)).toBeVisible(); await ready(page);
    expect(requests.get(page)).toEqual([]);
  });

  test('read-only storage cannot restore its stale grant after withdrawal', async ({ page }) => {
    await page.goto('/'); await accept(page);
    const block = () => {
      Storage.prototype.setItem = () => { throw new Error('read-only'); };
      Storage.prototype.removeItem = () => { throw new Error('read-only'); };
    };
    await page.addInitScript(block); await page.evaluate(block);
    await openSettings(page);
    // Laufende Tags stoppt consent.ts per Neuladen (reloadWithoutTags). Vorher scharf schalten, damit das alte Dokument
    // nicht zählt; danach erscheint die Karte im neuen Dokument, weil die veraltete Zustimmung nicht mehr gilt.
    const reloaded = page.waitForEvent('framenavigated', frame => frame === page.mainFrame());
    await settings(page).getByRole('button', { name: 'Ablehnen', exact: true }).click();
    await expect(page.locator('script[data-consent-tag]')).toHaveCount(0);
    await reloaded; await page.waitForLoadState('load'); await ready(page);
    await expect(consent(page)).toBeVisible();
    await page.reload(); await ready(page); await settled(page);
    await expect(page.locator('script[data-consent-tag]')).toHaveCount(0);
    expect(requests.get(page)).toHaveLength(1);
  });

  test('legal pages show the banner and stay readable; EN/NL footer settings close back to their trigger', async ({ page }) => {
    for (const [locale, label] of [['en', 'Privacy settings'], ['nl', 'Privacyinstellingen']]) {
      await page.goto(localizedHref('/datenschutz/', locale));
      await expect(consent(page)).toBeVisible(); // Marc, 17.12.2026: also here, so readers can decline right away.
      await expect(page.locator('main')).not.toHaveAttribute('inert');
      await expect(page.locator('main h1')).toBeVisible(); // The text stays readable next to the small banner.
      // Decline right here; the banner covers the reopen control until a decision, as on every page.
      await consent(page).locator('[data-role=necessary]').click(); await expect(consent(page)).toBeHidden();
      const reopen = page.getByRole('button', { name: label, exact: true });
      await reopen.click(); await expect(settings(page)).toBeVisible();
      await page.keyboard.press('Escape'); await expect(reopen).toBeFocused();
      await expect(page.locator('main')).not.toHaveAttribute('inert');
      await page.evaluate(() => localStorage.clear()); // Next locale starts undecided again.
    }
    expect(requests.get(page)).toEqual([]);
  });

  // One test per width: both passes with axe in one test exceeded 30 s in mobile WebKit.
  for (const width of [1440, 390]) test(`banner and settings at ${width}: equal decisions, keyboard, no overflow and axe`, async ({ page, browserName }, testInfo) => {
    {
      await page.setViewportSize({ width, height: 900 }); await page.goto('/');
      await expect(consent(page)).toBeVisible();
      await expect.poll(() => consent(page).evaluate(el => getComputedStyle(el).opacity)).toBe('1');
      await page.bringToFront(); // Keyboard input requires the same foreground tab a person uses.
      const reject = consent(page).getByRole('button', { name: 'Ablehnen', exact: true });
      const accept = consent(page).getByRole('button', { name: 'Akzeptieren', exact: true });
      const a = await accept.boundingBox(); const r = await reject.boundingBox();
      expect(a?.width).toBe(r?.width); expect(a?.height).toBe(r?.height);
      expect(await accept.getAttribute('class')).toBe(await reject.getAttribute('class'));
      await expect.poll(() => page.locator(':focus').evaluate((element) => !!element.closest('.cm'))).toBe(true);
      const tab = browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab';
      await page.keyboard.press(tab); await expect(consent(page).locator('input[data-purpose=analytics]')).toBeFocused();
      await page.keyboard.press(tab); await expect(consent(page).locator('input[data-purpose=marketing]')).toBeFocused();
      await page.keyboard.press(tab); await expect(consent(page).locator('.cm__desc a')).toBeFocused();
      await page.keyboard.press(tab); await expect(page.locator(':focus')).toHaveText('Ablehnen');
      await page.screenshot({ path: testInfo.outputPath(`consent-de-${width}.png`) });
      expect((await new AxeBuilder({ page }).include('#cc-main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);
      expect(await consent(page).evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
      await expect(page.locator('#cc-main .pm')).toHaveCount(0);
      // Escape on initial notice must never grant anything.
      await page.keyboard.press('Escape'); await expect(consent(page)).toBeVisible();
      expect(await events(page)).toEqual([]);
    }
    expect(requests.get(page)).toEqual([]);
  });

  for (const state of ['confirmed', 'honeypot', 'not-configured', 'missing-state', 'failed', 'timeout']) test(`inquiry ${state}: conversions only after confirmed successful submit`, async ({ page }) => {
    let submits = 0, answeredAt = 0;
    await page.route('**/api/contact', async (route) => {
      submits++; answeredAt = Date.now();
      if (state === 'timeout') return route.abort('timedout');
      const result = state === 'confirmed' ? { ok: true, state: 'sent', requestId: id }
        : state === 'honeypot' ? { ok: true, state: 'sent' }
        : state === 'not-configured' ? { ok: true, state, requestId: id }
        : state === 'missing-state' ? { ok: true, requestId: id } : { ok: false, state: 'sent', requestId: id };
      return route.fulfill({ status: state === 'failed' ? 502 : 200, contentType: 'application/json', body: JSON.stringify(result) });
    });
    const thanks = await holdThanks(page);
    await page.goto('/kontakt/'); await accept(page);
    expect(await events(page)).toEqual([]);
    await fillInquiry(page);
    await page.locator('button[type=submit]').click();
    // Success (confirmed, honeypot) goes straight to the thank-you page once the button reads "sent" and the tags had
    // their chance; every other outcome stays with a message and re-enables the button after the whole attempt.
    if (state === 'confirmed' || state === 'honeypot') await expect.poll(() => thanks.requested).toBe(1);
    else { await expect(page.locator('[data-form-status]')).not.toHaveText(''); await expect(page.locator('button[type=submit]')).toBeEnabled(); }
    // Mit Einwilligung wartet der Seitenwechsel auf die Tags (GTM eventCallback bzw. gtag event_callback), höchstens 1 s
    // (lead-handoff.ts LEAD_WAIT_MAX). Die abgefangenen Test-Tags melden nie zurück: Der Wechsel kommt also erst nach der
    // vollen Sekunde und trotzdem, statt ewig zu warten. Die obere Grenze lässt Spielraum für Last, nicht für eine zweite Sekunde.
    if (state === 'confirmed') {
      expect(thanks.at - answeredAt).toBeGreaterThanOrEqual(1000);
      expect(thanks.at - answeredAt).toBeLessThan(2000);
    }
    expect(submits).toBe(1);
    expect(turnstileLoads.get(page)).toHaveLength(1);
    expect(requests.get(page)!.every((url) => url.startsWith('https://www.googletagmanager.com/'))).toBe(true);
    expect((await events(page)).map(eventName)).toEqual(state === 'confirmed' ? leadEvents : []);
    await page.unroute('**/danke/');
    await page.goto('/danke/'); expect(await events(page)).toEqual([]);
  });

  test('confirmed inquiry without consent never replays after later acceptance', async ({ page }) => {
    await page.route('**/api/contact', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, state: 'sent', requestId: id }) }));
    const thanks = await holdThanks(page);
    await page.goto('/kontakt/');
    await consent(page).getByRole('button', { name: 'Ablehnen', exact: true }).click();
    await fillInquiry(page); await page.locator('button[type=submit]').click();
    await expect.poll(() => thanks.requested).toBe(1);
    expect(await events(page)).toEqual([]);
    await openSettings(page);
    // The reopened card animates in; on small viewports a click during the transition hits a re-rendered node.
    await expect.poll(() => consent(page).evaluate(el => getComputedStyle(el).opacity)).toBe('1');
    await settings(page).getByRole('button', { name: 'Akzeptieren', exact: true }).click();
    await expect(page.locator('script[data-consent-tag]')).toHaveCount(1);
    expect(await events(page)).toEqual([]);
  });

  test('pending confirmation is blocked immediately on revocation, before deferred library callbacks', async ({ page }) => {
    let pending: import('@playwright/test').Route | undefined;
    await page.route('**/api/contact', (route) => { pending = route; });
    const thanks = await holdThanks(page);
    await page.goto('/kontakt/'); await accept(page);
    await fillInquiry(page); await page.locator('button[type=submit]').click();
    await expect.poll(() => Boolean(pending)).toBe(true);
    await openSettings(page);
    // Hold the library's after-paint callback to expose the real revocation window.
    // The form must already obey acceptedCategory(), not the previous callback state.
    await settings(page).getByRole('button', { name: 'Ablehnen', exact: true }).evaluate((button: HTMLButtonElement) => {
      window.requestAnimationFrame = () => 0;
      button.click();
    });
    await pending!.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, state: 'sent', requestId: id }) });
    await expect.poll(() => thanks.requested).toBe(1);
    expect(await events(page)).toEqual([]);
  });

  test('notice sits small in the bottom-right corner, leaves the page usable and undimmed, also when reopened', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 }); await page.goto('/');
    await expect(consent(page)).toBeVisible();
    await expect.poll(() => consent(page).evaluate(el => getComputedStyle(el).opacity)).toBe('1');
    await expect(consent(page)).toHaveAttribute('role', 'region');
    await expect(page.locator('main')).not.toHaveAttribute('inert');
    await expect(page.locator('html')).not.toHaveClass(/disable--interaction/);
    await expect(page.locator('#cc-main .cm-wrapper .cm-overlay, #cc-main .cm-overlay')).toHaveCount(0);
    const box = (await consent(page).boundingBox())!;
    expect(box.width).toBeLessThanOrEqual(380);
    expect(box.height).toBeLessThanOrEqual(360);
    expect(1440 - (box.x + box.width)).toBeLessThanOrEqual(40);
    expect(900 - (box.y + box.height)).toBeLessThanOrEqual(40);
    // The page beside the notice stays clickable.
    await page.locator('header a[href]').first().click({ trial: true });
    await consent(page).getByRole('button', { name: 'Ablehnen', exact: true }).click();
    await expect(consent(page)).toBeHidden();
    await openSettings(page);
    await expect(page.locator('main')).not.toHaveAttribute('inert');
    await expect(consent(page).locator('input[data-purpose]:checked')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(consent(page)).toBeHidden();
    await expect(page.locator('[data-consent-open]')).toBeFocused();
  });

  test('Tab leaves the notice instead of cycling inside it', async ({ page, browserName }) => {
    await page.goto('/');
    await expect.poll(() => consent(page).evaluate(el => getComputedStyle(el).opacity)).toBe('1');
    await page.bringToFront();
    await consent(page).getByRole('button', { name: 'Akzeptieren', exact: true }).focus();
    const tab = browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab';
    await page.keyboard.press(`Shift+${tab}`);
    await expect.poll(() => page.locator(':focus').evaluate((element) => !!element.closest('.cm'))).toBe(true);
    await consent(page).locator('input[data-purpose=analytics]').focus();
    await page.keyboard.press(`Shift+${tab}`);
    await expect.poll(() => page.evaluate(() => !document.activeElement?.closest('.cm'))).toBe(true);
  });

  test('notice stays compact on a short mobile viewport and keeps both switches', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 600 }); await page.goto('/');
    await expect.poll(() => consent(page).evaluate(el => getComputedStyle(el).opacity)).toBe('1');
    const box = (await consent(page).boundingBox())!;
    expect(box.height).toBeLessThanOrEqual(600 * 0.7);
    await expect(consent(page).locator('input[data-purpose][role=switch]')).toHaveCount(2);
    const description = consent(page).locator('.cm__desc');
    if (await description.evaluate(el => el.scrollHeight > el.clientHeight)) await expect(description).toHaveAttribute('tabindex', '0');
  });
});
