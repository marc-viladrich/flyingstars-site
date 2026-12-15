import { percent } from '../src/content/offer-core.mjs';
import { test, expect, type Page } from '@playwright/test';
import { createTranslator } from '../src/i18n/ui.mjs';
import { showQuote, DRONES_START } from '../src/content/price-model.mjs';
import { SHOW_STATE_KEY, emptyShowState } from '../src/scripts/show-state.mjs';
import { answerStep1Top, plainDate } from './helpers/step1';
import { mockTurnstile } from './helpers/turnstile';

const t = createTranslator('de');
test.beforeEach(({ page }) => mockTurnstile(page));

const more = (page: Page) => page.locator('#inquiry-form [data-step1-more]');
const noSideScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

test.describe('Kalender: Hochsaison-Stufen und Frühbucher', () => {
  // Marc, 14.12.2026: Nebensaison ohne Markierung, „Hochsaison“ (Mo–Do, nur Kontur), „Hochsaison & Wochenende“ (Fr–So,
  // kräftig), im Dezember „Silvester“; kein Preis im Kalender. Frühbucher-Tage tragen einen Punkt, aber nur ab 150 Drohnen.
  const stage = (season: string, iso = '') => iso.endsWith('-12-31') ? t('contactform.season.nye')
    : season === 'peak' ? t('contactform.season.highWeekend') : season === 'weekday' ? t('contactform.season.high') : '';
  // Runde 5 (Marc, 15.12.2026): in Legende und Tages-Label ausgeschrieben „−10 % Frühbucher-Rabatt“
  const badge = t('contactform.earlyLegend', { percent: percent(10, 'de').replace(' ', '\u00a0') });
  const seasonRow = (page: Page) => page.locator('.cal .cal-legend-row').first();
  test('Stufen je Saison, Frühbucher-Punkt, Legende, kein Preis im Kalender', async ({ page }) => {
    // fester „heute“: Montag, 11.01.2027 → Frühbucher ab Sonntag, 11.07.2027; ohne Drohnenzahl gilt der Richtwert 200
    const now = new Date('2027-01-11T10:00:00');
    await page.clock.setFixedTime(now);
    await page.goto('/kontakt/');
    await expect(page.getByRole('button', { name: t('contactform.openCalendar') })).toBeVisible(); // Kalender ist eingehängt (sonst öffnet ein früher Klick das native Feld)
    await page.getByLabel(t('contactform.whenShouldItFly')).click();
    const dialog = page.getByRole('dialog', { name: t('contactform.chooseDate') });
    await expect(dialog).toBeVisible();
    const next = dialog.getByRole('button', { name: t('contactform.nextMonth') });
    const day = (iso: string) => dialog.locator(`td[data-iso="${iso}"]`);
    await expect(day('2027-01-05')).toHaveAttribute('aria-disabled','true');
    await expect(day('2027-01-05')).not.toHaveAttribute('data-season',/./);
    // Saisongrenzen und Frühbucherfrist: Januar Nebensaison, Juli Mo–Do Hochsaison, Fr–So Hochsaison & Wochenende, Silvester
    const expected: Record<string, [string, boolean]> = { '2027-01-12': ['off', false], '2027-01-16': ['off', false], '2027-07-08': ['weekday', false], '2027-07-09': ['peak', false],
      '2027-07-11': ['peak', true], '2027-07-12': ['weekday', true], '2027-12-30': ['off', true], '2027-12-31': ['peak', true] };
    for (const month of [1,7,12]) {
      const current = Number((await dialog.locator('[data-iso]').first().getAttribute('data-iso'))!.slice(5,7));
      for(let m=current;m<month;m++) await next.click();
      await expect(dialog).not.toContainText(/€|EUR/);
      await expect(dialog).not.toContainText(/Ruhige Zeit|gefragt/);
      await expect(dialog.locator('[data-discount]')).toHaveCount(0);
      // Legende (Runde 5): Zeile 1 die Saison des Monats, Januar „Nebensaison“ (ohne Zeichen), Juli beide Hochsaison-Stufen,
      // Dezember Nebensaison und Silvester; Zeile 2 Frühbucher nur in Monaten mit Frühbucher-Tagen
      const off = t('contactform.season.off');
      const legendFor: Record<number, string[]> = { 1: [off], 7: [stage('weekday'), stage('peak')], 12: [off, stage('peak', '-12-31')] };
      await expect(seasonRow(page).locator('.cal-key')).toHaveText(legendFor[month]);
      await expect(seasonRow(page).locator('.cal-key:not([data-season]) i')).toHaveCount(0);
      await expect(dialog.locator('.cal-legend-row')).toHaveCount(month === 1 ? 1 : 2);
      for (const [iso, [season, early]] of Object.entries(expected).filter(([iso]) => Number(iso.slice(5,7)) === month)) {
        const q = showQuote(DRONES_START,'freie-hand',iso,now);
        expect([q.season, q.early]).toEqual([season, early]);
        await expect(day(iso)).not.toHaveAccessibleName(/€|EUR/);
        await expect(day(iso)).not.toHaveAttribute('title');
        await expect(day(iso)).toHaveAttribute('data-season', season);
        const label = (await day(iso).getAttribute('aria-label'))!;
        if (stage(season, iso)) expect(label).toContain(stage(season, iso)); else expect(label).not.toMatch(/Hochsaison|Silvester/);
        if (early) {
          await expect(day(iso)).toHaveAttribute('data-early', '');
          expect(label).toContain(badge);
          await expect(dialog.locator('.cal-key[data-early]')).toHaveText(badge);
        } else await expect(day(iso)).not.toHaveAttribute('data-early',/.*/);
      }
      expect(await noSideScroll(page)).toBe(true);
    }
    // Nebensaison ohne Markierung, Hochsaison Mo–Do nur Kontur, Fr–So und Silvester gefüllt
    const look = (iso: string) => day(iso).locator('.cal-day').evaluate(el => { const cs = getComputedStyle(el); return { bg: cs.backgroundColor, ring: cs.boxShadow }; });
    const alpha = (c: string) => Number(c.match(/rgba?\([^)]*?([\d.]+)\)$/)?.[1] ?? 0);
    const off = await look('2027-12-30'), nye = await look('2027-12-31');
    expect(alpha(off.bg)).toBe(0);
    expect(off.ring).toMatch(/none|rgba\(245, 167, 60, 0\)/);
    expect(alpha(nye.bg)).toBeCloseTo(0.2, 2); // mittleres Orange (monochrom), nicht mehr das kräftige
    for (let m = 12; m > 7; m--) await dialog.getByRole('button', { name: t('contactform.prevMonth') }).click();
    const high = await look('2027-07-08');
    expect(alpha(high.bg)).toBe(0);
    expect(high.ring).toMatch(/rgba\(245, 167, 60, 0\.5\)/);
    // gewählter Tag: deckend, der Kalender bleibt offen
    await day('2027-07-08').click();
    await expect(dialog).toBeVisible();
    await expect(day('2027-07-08')).toHaveAttribute('aria-selected', 'true');
    expect((await look('2027-07-08')).bg).not.toMatch(/rgba/);
    // Frühbucher-Punkt in Orange statt Blau
    expect(await day('2027-07-12').locator('.cal-day').evaluate(el => getComputedStyle(el, '::after').backgroundColor)).toBe('rgb(245, 167, 60)');
  });

  // Runde 5 (Marc, 15.12.2026): die Höhe folgt der Zeilenzahl (Februar 2027 vier Wochen, Mai 2027 sechs) und gleitet beim
  // Wechsel; der Kopf bleibt oben stehen. Handy mittig im Bildschirm, Desktop mittig zum Feld, beides im Fenster.
  for (const size of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    test(`Höhe folgt den Wochen, gleitet, Kopf bleibt stehen, mittig (${size.width} px)`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.clock.setFixedTime(new Date('2027-01-11T10:00:00'));
      await page.goto('/kontakt/?drohnen=200');
      await expect(page.getByRole('button', { name: t('contactform.openCalendar') })).toBeVisible();
      await page.getByRole('button', { name: t('contactform.openCalendar') }).click();
      const dialog = page.getByRole('dialog', { name: t('contactform.chooseDate') });
      const next = dialog.getByRole('button', { name: t('contactform.nextMonth') });
      const geometry = () => page.evaluate(() => {
        const cal = document.querySelector('.cal')!.getBoundingClientRect(), head = document.querySelector('.cal-head')!.getBoundingClientRect();
        const field = document.querySelector('[data-date-box]')!.getBoundingClientRect(), form = document.querySelector('#inquiry-form')!.getBoundingClientRect();
        return { top: cal.top, left: cal.left, right: cal.right, height: Math.round(cal.height), head: head.top, rows: document.querySelectorAll('.cal tbody tr').length,
          fieldMid: field.left + field.width / 2, formLeft: form.left, formRight: form.right, vw: document.documentElement.clientWidth };
      });
      const sizing = () => dialog.evaluate((el) => el.getAnimations().some((a) => (a.effect as KeyframeEffect).getKeyframes().some((k) => 'height' in k)));
      const settled = async () => { await expect.poll(sizing).toBe(false); return geometry(); };
      await expect.poll(() => dialog.evaluate((el) => el.getAnimations().length)).toBe(0); // Einblenden fertig
      const jan = await settled();
      // Klick und Prüfung im selben Takt: die Höhe gleitet (Animation läuft), der Kopf steht. Unter Last brauchte ein
      // Playwright-Klick schon länger als die 240 ms Gleiten.
      expect(await dialog.evaluate((el) => { el.querySelectorAll<HTMLElement>('.cal-nav')[1].click();
        return el.getAnimations().some((a) => (a.effect as KeyframeEffect).getKeyframes().some((k) => 'height' in k)); })).toBe(true);
      const mid = await geometry();
      const feb = await settled();
      expect([jan.rows, feb.rows]).toEqual([5, 4]);
      expect(feb.height).toBeLessThan(jan.height - 30);
      expect(mid.head).toBeCloseTo(jan.head, 0);
      for (let m = 0; m < 3; m++) await next.click();
      const may = await settled();
      expect(may.rows).toBe(6);
      expect(may.height).toBeGreaterThan(jan.height + 30);
      for (const g of [jan, feb, may]) {
        expect(g.head).toBeCloseTo(jan.head, 0);
        expect(g.left).toBeGreaterThanOrEqual(15);
        expect(g.right).toBeLessThanOrEqual(g.vw - 15);
        if (size.width < 768) expect(Math.abs(g.left - (g.vw - g.right))).toBeLessThanOrEqual(1); // gleicher Rand links/rechts
        else {
          expect(Math.abs((g.left + g.right) / 2 - g.fieldMid)).toBeLessThanOrEqual(1); // mittig zum Feld
          expect(g.left).toBeGreaterThanOrEqual(g.formLeft - 1); expect(g.right).toBeLessThanOrEqual(g.formRight + 1);
        }
      }
      expect(await noSideScroll(page)).toBe(true);
    });
  }

  test('reduzierte Bewegung: die Höhe springt ohne Gleiten', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.setFixedTime(new Date('2027-01-11T10:00:00'));
    await page.goto('/kontakt/');
    await expect(page.getByRole('button', { name: t('contactform.openCalendar') })).toBeVisible();
    await page.getByRole('button', { name: t('contactform.openCalendar') }).click();
    const dialog = page.getByRole('dialog', { name: t('contactform.chooseDate') });
    await dialog.getByRole('button', { name: t('contactform.nextMonth') }).click();
    expect(await dialog.evaluate((el) => el.getAnimations().length)).toBe(0);
  });

  // Runde 5: Saison-Aufpreis des gewählten Termins im Kalender, in den freien Zellen der letzten Wochenzeile; ist sie voll
  // (Februar und Oktober 2027 enden am Sonntag), rechtsbündig direkt unter dem Raster. Ein anderer Tag im selben Monat ändert
  // die Höhe nicht.
  for (const size of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
    test(`Saison-Aufpreis in der letzten Zeile oder darunter (${size.width} px)`, async ({ page }) => {
      await page.setViewportSize(size);
      await page.clock.setFixedTime(new Date('2027-01-11T10:00:00'));
      await page.goto('/kontakt/');
      await expect(page.getByRole('button', { name: t('contactform.openCalendar') })).toBeVisible();
      await page.getByRole('button', { name: t('contactform.openCalendar') }).click();
      const dialog = page.getByRole('dialog', { name: t('contactform.chooseDate') });
      const next = dialog.getByRole('button', { name: t('contactform.nextMonth') });
      const fee = dialog.locator('.cal-fee');
      const settledHeight = async () => { await expect.poll(() => dialog.evaluate((el) => el.getAnimations().length)).toBe(0); return Math.round((await dialog.boundingBox())!.height); };
      await expect(fee).toBeHidden(); // ohne Termin kein Betrag
      await next.click(); // Februar 2027: vier volle Wochen
      await dialog.locator('td[data-iso="2027-02-10"]').click();
      await expect(fee).toHaveText(t('contactform.noSeasonFee'));
      await expect(fee.locator('.price-delta.is-static.is-quiet')).toHaveText(t('contactform.noSeasonFee')); // ruhig, ohne Orange
      await expect(fee).toHaveAttribute('data-slot', 'below');
      await expect.poll(() => dialog.evaluate((el) => el.getAnimations({ subtree: true }).length)).toBe(0);
      const [febTable, febFee] = await dialog.evaluate((el) => ['table', '.cal-fee'].map((sel) => el.querySelector(sel)!.getBoundingClientRect().toJSON()));
      expect(febFee.top).toBeGreaterThanOrEqual(febTable.bottom - 1);
      expect(febFee.right).toBeGreaterThan(febTable.right - 16);
      const feb = await settledHeight();
      await dialog.locator('td[data-iso="2027-02-26"]').click();
      expect(await settledHeight()).toBe(feb);
      for (let m = 2; m < 6; m++) await next.click();
      await expect(fee).toBeHidden(); // Juni: der gewählte Termin liegt im Februar
      await dialog.locator('td[data-iso="2027-06-10"]').click(); // Donnerstag
      await expect(fee).toHaveText(`${t('contactform.seasonFeeLabel')} +400\u00a0€`);
      await expect(fee).toHaveAttribute('data-slot', 'row');
      // Betrag = dieselbe Pill wie der aufsteigende Kassen-Betrag (gleiche Klasse, gleiche berechnete Form/Farbe/Schrift)
      const pill = fee.locator('.price-delta.is-static.is-up');
      await expect(pill).toHaveText('+400\u00a0€');
      const look = await pill.evaluate((el) => {
        const twin = document.createElement('i'); twin.className = 'price-delta is-up'; el.closest('.ask')!.append(twin);
        const pick = (x: Element) => { const c = getComputedStyle(x); return [c.color, c.backgroundColor, c.boxShadow, c.font, c.borderRadius, c.paddingLeft].join('|'); };
        const out = [pick(el), pick(twin)]; twin.remove(); return out;
      });
      expect(look[0]).toBe(look[1]);
      // in einem Zug gemessen, nachdem nichts mehr gleitet (die Seite und die Höhe bewegen sich sonst zwischen zwei Messungen)
      await expect.poll(() => dialog.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => !((a.effect as KeyframeEffect | null)?.target as Element | null)?.classList.contains('price-delta')).length)).toBe(0);
      const g = await dialog.evaluate((el) => {
        const r = (sel: string) => el.querySelector(sel)!.getBoundingClientRect().toJSON();
        return { pill: r('.cal-fee .price-delta'), day: r('td[data-iso="2027-06-30"] .cal-day'), last: r('td[data-iso="2027-06-30"]'), first: r('.cal-fee > :first-child') };
      });
      // mittig zur Zahlenreihe (±1 px), rechts neben dem letzten Tag in dessen Zeile
      expect(Math.abs((g.pill.top + g.pill.bottom) / 2 - (g.day.top + g.day.bottom) / 2)).toBeLessThanOrEqual(1);
      expect(g.first.left).toBeGreaterThanOrEqual(g.last.right - 1);
      expect(g.first.top).toBeGreaterThanOrEqual(g.last.top - 1); expect(g.pill.bottom).toBeLessThanOrEqual(g.last.bottom + 1);
      const jun = await settledHeight();
      await dialog.locator('td[data-iso="2027-06-12"]').click(); // Samstag
      await expect(fee).toHaveText(`${t('contactform.seasonFeeLabel')} +800\u00a0€`);
      expect(await settledHeight()).toBe(jun);
      for (let m = 6; m < 10; m++) await next.click();
      await dialog.locator('td[data-iso="2027-10-05"]').click(); // Oktober 2027: letzte Zeile voll
      await expect(fee).toHaveAttribute('data-slot', 'below');
      await expect(fee).toHaveText(`${t('contactform.seasonFeeLabel')} +400\u00a0€`);
      expect(await noSideScroll(page)).toBe(true);
    });
  }

  test('Wischen wechselt den Monat, kein Tag wird dabei gewählt', async ({ page, browserName, isMobile }) => {
    test.skip(browserName !== 'chromium' || !isMobile, 'Touch über CDP nur im Chromium-Handy');
    await page.clock.setFixedTime(new Date('2027-01-11T10:00:00'));
    await page.goto('/kontakt/');
    await expect(page.getByRole('button', { name: t('contactform.openCalendar') })).toBeVisible();
    await page.getByRole('button', { name: t('contactform.openCalendar') }).click();
    const dialog = page.getByRole('dialog', { name: t('contactform.chooseDate') });
    const title = dialog.locator('.cal-title');
    await expect(title).toHaveText('Januar 2027');
    // nur senkrechtes Scrollen und Pinch-Zoom bleiben beim Browser (wirksamer Wert am Tag: Schnittmenge mit manipulation)
    await expect(dialog.locator('.cal-grid')).toHaveCSS('touch-action', 'pan-y pinch-zoom');
    const cdp = await page.context().newCDPSession(page);
    const drag = async (dx: number, dy: number) => {
      const g = (await dialog.locator('.cal-grid').boundingBox())!;
      const x = g.x + g.width / 2, y = g.y + g.height / 2;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
      for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i / 6, y: y + dy * i / 6 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    };
    await drag(-120, 6); // nach links: nächster Monat
    await expect(title).toHaveText('Februar 2027');
    await drag(-120, 0);
    await expect(title).toHaveText('März 2027');
    await drag(120, 0); // nach rechts: zurück
    await expect(title).toHaveText('Februar 2027');
    await drag(-25, 0); // zu kurz: bleibt
    await page.waitForTimeout(300);
    await expect(title).toHaveText('Februar 2027');
    await expect(page.locator('#f-datum')).toHaveValue(''); // die Gesten haben keinen Tag gewählt
    await drag(120, 0); await drag(120, 0); // vor den laufenden Monat geht es nicht
    await expect(title).toHaveText('Januar 2027');
    await expect(dialog).toBeVisible();
  });

  test('Tippen aufs Feld: Kalender auf und zu, das Feld bekommt keinen Fokus (kein Datumsdialog des Systems)', async ({ page, isMobile }) => {
    test.skip(!isMobile, 'Tippen nur auf Touch-Geräten');
    await page.goto('/kontakt/');
    await expect(page.getByRole('button', { name: t('contactform.openCalendar') })).toBeVisible();
    const field = page.locator('#f-datum');
    const dialog = page.getByRole('dialog', { name: t('contactform.chooseDate') });
    const focused = () => page.evaluate(() => document.activeElement?.id ?? '');
    await field.tap();
    await expect(dialog).toBeVisible();
    expect(await focused()).not.toBe('f-datum');
    await page.waitForTimeout(250);
    await field.tap(); // zweiter Tipp: schließt, ohne das Feld zu fokussieren
    await expect(dialog).toBeHidden();
    expect(await focused()).not.toBe('f-datum');
    await field.tap();
    await expect(dialog).toBeVisible();
    // das Label des Felds verhält sich wie das Feld
    await page.locator('label[for="f-datum"]').tap();
    await expect(dialog).toBeHidden();
    expect(await focused()).not.toBe('f-datum');
    // Wert, Prüfung und Versandformat bleiben die des Datumsfelds
    await expect(field).toHaveAttribute('type', 'date');
  });

  test('bleibt nach der Wahl offen, Kassen-Moment über dem Tag (+800 €, dann −400 €), Nebensaison ohne Betrag', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-01-11T10:00:00'));
    await page.goto('/kontakt/');
    const field = page.getByLabel(t('contactform.whenShouldItFly'));
    await expect(page.getByRole('button', { name: t('contactform.openCalendar') })).toBeVisible(); // Kalender ist eingehängt (sonst öffnet ein früher Klick das native Feld)
    await field.click();
    const dialog = page.getByRole('dialog', { name: t('contactform.chooseDate') });
    const day = (iso: string) => dialog.locator(`td[data-iso="${iso}"]`);
    // jeder aufsteigende Betrag wird beim Einfügen mitgeschrieben (Text, Klasse, Tag, liegt er in der Kalenderfläche?):
    // er lebt nur 0,85 s, unter Last wäre ein späteres Nachsehen ein Glücksspiel
    await page.evaluate(() => {
      const seen: { text: string; down: boolean; iso: string; inside: boolean }[] = ((window as unknown as { __deltas: unknown[] }).__deltas = []) as never;
      new MutationObserver((list) => { for (const m of list) for (const n of m.addedNodes) {
        if (!(n instanceof HTMLElement) || !n.classList.contains('price-delta') || n.classList.contains('is-static')) continue; // die ruhende Pill im Kalender zählt nicht
        const cal = n.closest('.cal')!.getBoundingClientRect(), r = n.getBoundingClientRect();
        seen.push({ text: n.textContent!.replace(/\s/g, ' '), down: n.classList.contains('is-down'), iso: n.closest('td')?.dataset.iso ?? '',
          inside: r.left >= cal.left && r.right <= cal.right && r.top >= cal.top });
      } }).observe(document.body, { subtree: true, childList: true });
    });
    const deltas = () => page.evaluate(() => (window as unknown as { __deltas: unknown[] }).__deltas);
    await day('2027-01-20').click(); // Nebensaison: kein Aufpreis, kein Betrag
    await expect(field).toHaveValue('2027-01-20');
    await expect(dialog).toBeVisible();
    for (let m = 1; m < 7; m++) await dialog.getByRole('button', { name: t('contactform.nextMonth') }).click();
    await day('2027-07-10').click(); // Samstag in der Hochsaison
    await expect(field).toHaveValue('2027-07-10');
    await expect(day('2027-07-10')).toBeFocused();
    await day('2027-07-08').click(); // Donnerstag: 800 → 400
    await expect(dialog).toBeVisible();
    // genau zwei Beträge, über dem jeweils gewählten Tag, in der Kalenderfläche (nicht abgeschnitten)
    await expect.poll(deltas).toEqual([
      { text: '+800 €', down: false, iso: '2027-07-10', inside: true },
      { text: '−400 €', down: true, iso: '2027-07-08', inside: true },
    ]);
    // Tastatur: Enter wählt und lässt offen, Escape schließt und gibt den Fokus zurück
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(field).toHaveValue('2027-07-09');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(field).toBeFocused();
  });

  test('Kontur heißt nur Hochsaison: heute ohne Ring, Fokusring hell erst nach einer Taste', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-07-05T10:00:00')); // Montag in der Hochsaison
    await page.goto('/kontakt/');
    await expect(page.getByRole('button', { name: t('contactform.openCalendar') })).toBeVisible();
    await page.getByLabel(t('contactform.whenShouldItFly')).click();
    const dialog = page.getByRole('dialog', { name: t('contactform.chooseDate') });
    const ring = (iso: string) => dialog.locator(`td[data-iso="${iso}"] .cal-day`).evaluate(el => { const cs = getComputedStyle(el); return { shadow: cs.boxShadow, outline: cs.outlineStyle, color: cs.outlineColor, weight: cs.fontWeight }; });
    const today = dialog.locator('td[aria-current=date]');
    await expect(today).toBeFocused();
    // mit der Maus geöffnet: heute trägt nur die Hochsaison-Kontur des Tages, keinen eigenen Ring und noch keinen Fokusring
    const open = await ring('2027-07-05');
    expect(open.shadow).toMatch(/rgba\(245, 167, 60, 0\.5\)/);
    expect(open.outline).toBe('none');
    expect(Number(open.weight)).toBeGreaterThanOrEqual(700);
    // erste Taste: heller Fokusring (Textfarbe), zusätzlich zur Kontur
    await page.keyboard.press('ArrowRight');
    const focused = await ring('2027-07-06');
    expect(focused.outline).toBe('solid');
    expect(focused.color).toBe('rgb(246, 241, 232)');
    expect(focused.shadow).toMatch(/rgba\(245, 167, 60, 0\.5\)/);
    // gewählt: deckend, ohne Kontur, Fokusring bleibt sichtbar
    await page.keyboard.press('Enter');
    const chosen = await ring('2027-07-06');
    expect(chosen.shadow).toBe('none');
    expect(chosen.outline).toBe('solid');
  });

  test('nicht wählbare Tage: ohne Kreis, blass, Klick ändert nichts', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-01-11T10:00:00'));
    await page.goto('/kontakt/');
    const field = page.getByLabel(t('contactform.whenShouldItFly'));
    await expect(page.getByRole('button', { name: t('contactform.openCalendar') })).toBeVisible(); // Kalender ist eingehängt (sonst öffnet ein früher Klick das native Feld)
    await field.click();
    const dialog = page.getByRole('dialog', { name: t('contactform.chooseDate') });
    const past = dialog.locator('td[data-iso="2027-01-05"]'), free = dialog.locator('td[data-iso="2027-01-20"]');
    await expect(past).toHaveAttribute('aria-disabled', 'true');
    const [p, f] = await Promise.all([past, free].map((cell) => cell.locator('.cal-day').evaluate(el => { const cs = getComputedStyle(el); return { bg: cs.backgroundColor, ring: cs.boxShadow, color: cs.color }; })));
    expect(p.ring).toBe('none');
    expect(p.bg).toMatch(/rgba\(0, 0, 0, 0\)|transparent/);
    const alpha = (c: string) => Number(c.match(/rgba\([^)]*,\s*([\d.]+)\)$/)?.[1] ?? 1);
    expect(alpha(p.color)).toBeLessThan(0.5); expect(alpha(f.color)).toBe(1);
    await past.dispatchEvent('click'); // force-Klick träfe während der Einblendung womöglich die Zeile darunter
    await expect(field).toHaveValue('');
    await expect(dialog).toBeVisible();
  });

  test('schließt nicht beim Scrollen, nur bei einem Klick außerhalb', async ({ page, browserName, isMobile }) => {
    await page.setViewportSize({ width: 390, height: 700 });
    await page.goto('/kontakt/');
    const field = page.getByLabel(t('contactform.whenShouldItFly'));
    await field.scrollIntoViewIfNeeded();
    await expect(page.getByRole('button', { name: t('contactform.openCalendar') })).toBeVisible(); // Kalender ist eingehängt (sonst öffnet ein früher Klick das native Feld)
    await field.click();
    const dialog = page.getByRole('dialog', { name: t('contactform.chooseDate') });
    await expect(dialog).toBeVisible();
    const box = (await page.locator('#inquiry-form').boundingBox())!;
    // Mausrad (mobiles WebKit kennt in Playwright kein Rad)
    if (!(isMobile && browserName === 'webkit')) {
      await page.mouse.move(box.x + 20, box.y + 20);
      await page.mouse.wheel(0, 240);
      await page.waitForTimeout(300);
      await expect(dialog).toBeVisible();
    }
    if (browserName === 'chromium') {
      // echte Touch-Scroll-Geste außerhalb des Kalenders (früher schloss schon das pointerdown zu Beginn der Geste)
      const cdp = await page.context().newCDPSession(page);
      // Startpunkt sicher außerhalb des Kalenders (darunter, sonst darüber)
      const outsideY = async () => { const d = (await dialog.boundingBox())!; return d.y + d.height + 30 < 690 ? d.y + d.height + 30 : Math.max(10, d.y - 30); };
      const start = await page.evaluate(() => scrollY);
      let y = await outsideY();
      await cdp.send('Input.synthesizeScrollGesture', { x: 20, y, yDistance: -200, gestureSourceType: 'touch', speed: 800 });
      await expect.poll(() => page.evaluate(() => scrollY)).not.toBe(start);
      await expect(dialog).toBeVisible();
      y = await outsideY();
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 20, y }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 20, y: Math.max(5, y - 120) }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(300);
      await expect(dialog).toBeVisible();
    }
    // ein Klick außerhalb schließt
    await page.locator('#inquiry-form [name=ort]').click();
    await expect(dialog).toBeHidden();
  });

  // Runde 5: die Punkte bleiben auch unter 150 Drohnen sichtbar (man sieht vor der Wahl, welche Termine den Rabatt bringen
  // können), die Legende nennt dann die Grenze; ab 150 nur „−10 % Frühbucher-Rabatt“
  test('unter 150 Drohnen Frühbucher-Punkte mit Grenze in der Legende', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2027-01-11T10:00:00'));
    await page.goto('/kontakt/?drohnen=140');
    await expect(page.locator('#f-drohnen')).toHaveValue('140');
    await expect(page.getByRole('button', { name: t('contactform.openCalendar') })).toBeVisible(); // Kalender ist eingehängt (sonst öffnet ein früher Klick das native Feld)
    await page.getByRole('button', { name: t('contactform.openCalendar') }).click();
    const dialog = page.getByRole('dialog', { name: t('contactform.chooseDate') });
    const next = dialog.getByRole('button', { name: t('contactform.nextMonth') });
    for (let m = 1; m < 6; m++) await next.click();
    await expect(dialog.locator('[data-early]')).toHaveCount(0); // Juni 2027: noch keine Frühbucher-Tage
    await expect(dialog.locator('.cal-legend-row')).toHaveCount(1);
    await next.click();
    await expect(dialog.locator('td[data-iso="2027-07-12"]')).toHaveAttribute('data-early', '');
    const pct = percent(10, 'de').replace(' ', ' ');
    const limit = t('contactform.earlyLegendMin', { percent: pct, drones: '150' });
    await expect(dialog.locator('.cal-key[data-early]')).toHaveText(limit);
    expect(await dialog.locator('td[data-iso="2027-07-12"]').getAttribute('aria-label')).toContain(limit);
    // Termin mit Frist bei 140 Drohnen: unter dem Feld der Satz zur Grenze, grau mit Info-Icon, nicht orange
    await dialog.locator('td[data-iso="2027-07-12"]').click();
    const line = page.locator('[data-date-discount]');
    await expect(line).toHaveText(t('contactform.earlyMin', { percent: pct, drones: '150' }));
    expect(await line.evaluate((el) => getComputedStyle(el).color)).not.toBe('rgb(245, 167, 60)');
    await expect(page.locator('.hint-info:has([data-date-discount]) svg')).toBeVisible();
  });
});

test.describe('Schritt 1: die letzten drei Angaben gleiten auf', () => {
  test('erst Anlass, Ort und Datum; zwei von drei reichen nicht; einmal offen bleibt offen; nichts abgeschnitten', async ({ page }) => {
    await page.goto('/kontakt/');
    const form = page.locator('#inquiry-form');
    await expect(form).toHaveClass(/has-step1-gate/);
    await expect(more(page)).not.toHaveClass(/is-open/);
    await expect(more(page)).toHaveAttribute('inert', '');
    await expect(form.locator('#f-drohnen')).toBeHidden();
    await expect(form.locator('.tier-chips')).toBeHidden();
    // die ersten drei stehen da
    await expect(form.locator('#occasion-label')).toBeVisible();
    await expect(form.locator('#f-ort')).toBeVisible();
    await expect(form.locator('#f-datum')).toBeVisible();
    await page.screenshot({ path: `/tmp/round6-ui-shots/step1-before-${test.info().project.name}.png`, fullPage: false }).catch(() => undefined);
    await form.locator('#f-ort').scrollIntoViewIfNeeded();
    await form.screenshot({ path: `/tmp/round6-ui-shots/step1-before-form-${test.info().project.name}.png` });
    // Anlass + Ort: noch zu
    await form.locator('label:has(input[name=anlass])').first().click();
    await form.locator('#f-ort').fill('Köln');
    await form.locator('#f-ort').blur();
    await page.waitForTimeout(700);
    await expect(more(page)).not.toHaveClass(/is-open/);
    // Weiter mit leerem Datum: die Prüfung meldet das Datum, nicht ein verstecktes Feld
    await form.locator('[data-next]').click();
    await expect(form.locator('[data-err-for="datum"]')).not.toBeEmpty();
    await expect(form.locator('#f-datum')).toBeFocused();
    // Datum → öffnet
    await form.locator('#f-datum').fill(plainDate());
    await expect(more(page)).toHaveClass(/is-open/);
    await expect(more(page)).not.toHaveAttribute('inert', /.*/);
    await expect(more(page)).toHaveClass(/is-settled/);
    expect(await more(page).locator('.step1-more-inner').evaluate((el) => getComputedStyle(el).overflow)).toBe('visible');
    await expect(form.locator('#f-drohnen')).toBeVisible();
    await expect(form.locator('#f-drohnen')).toHaveAttribute('placeholder', String(DRONES_START));
    await expect(form.locator('.tier-chips')).toBeVisible();
    await expect(form.locator('[data-extras-add]')).toBeVisible();
    // Ort leeren, um eine andere Stadt zu tippen: bleibt offen
    await form.locator('#f-ort').fill('');
    await page.waitForTimeout(600);
    await expect(more(page)).toHaveClass(/is-open/);
    await form.locator('#f-ort').fill('Düsseldorf');
    // Hinweis über einem Extra nach Aufwand ragt über den Bereich hinaus und bleibt ganz sichtbar
    await form.locator('[data-extras-add]').click();
    await form.locator('label:has([name=extras][value=express])').click();
    const tip = form.locator('[data-extra-tip]');
    await expect(tip).toHaveClass(/is-on/);
    const [tb, fb] = [await tip.boundingBox(), await form.locator('[data-extras-field]').boundingBox()];
    expect(tb!.y).toBeLessThan(fb!.y + fb!.height);
    // kein Vorfahr schneidet ihn ab (der Hinweis selbst nimmt keine Klicks an, elementFromPoint sieht ihn nicht)
    const clipped = await tip.evaluate((el) => {
      const r = el.getBoundingClientRect();
      for (let a = el.parentElement; a && a.id !== 'inquiry-form'; a = a.parentElement) {
        const s = getComputedStyle(a), b = a.getBoundingClientRect();
        if (s.overflow !== 'visible' && (r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5 || r.left < b.left - 0.5 || r.right > b.right + 0.5)) return a.className;
      }
      return '';
    });
    expect(clipped).toBe('');
    expect(await noSideScroll(page)).toBe(true);
    await form.screenshot({ path: `/tmp/round6-ui-shots/step1-after-form-${test.info().project.name}.png` });
  });

  test('Auswahl aus Designpaketen und Konfigurator wartet zu und gleitet vorbelegt auf', async ({ page }) => {
    await page.addInitScript(([key, state]) => { if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, JSON.stringify(state)); }, [SHOW_STATE_KEY, { ...emptyShowState(), drones: 500, tier: 'gemeinsam' }] as const);
    await page.goto('/kontakt/');
    const form = page.locator('#inquiry-form');
    await expect(more(page)).not.toHaveClass(/is-open/);
    await answerStep1Top(page, { date: 'open' });
    await expect(form.locator('#f-drohnen')).toHaveValue('500');
    await expect(form.locator('[name=stufe][value=gemeinsam]')).toBeChecked();
  });

  test('Ein selbst gewähltes Frühbucherdatum öffnet den Rest und aktiviert das Abzeichen', async ({page}) => {
    await page.clock.setFixedTime(new Date('2027-01-11T12:00:00'));
    await page.goto('/drohnenshow-preise/');
    await expect(page.locator('#f-datum')).toHaveValue('');
    await answerStep1Top(page,{date:'2027-07-11'});
    await expect(page.locator('#inquiry-form [data-drones-badge]')).toBeVisible();
  });

  for (const query of ['?drohnen=300', '?stufe=detail', '?extras=film', '?paket=HORIZON']) {
    test(`Knopf mit Auswahl (${query}) öffnet sofort`, async ({ page }) => {
      await page.goto(`/drohnenshow-preise/${query}#anfrage`);
      await expect(more(page)).toHaveClass(/is-open/);
      await expect(more(page)).toHaveClass(/is-settled/);
      await expect(more(page)).not.toHaveAttribute('inert', /.*/);
      await expect(page.locator('#f-drohnen')).toBeVisible();
    });
  }

  // Runde 5 (Marc, 15.12.2026: „würde ich genauso handeln wie bei den FAQs“): Die Extras sind ein natives <details> mit derselben
  // Mechanik wie die FAQ (data-disclosure, details-disclosure.ts). Ohne JavaScript stehen sie zugeklappt im HTML, der Knopf
  // klappt sie nativ auf, und das Formular schickt sie mit. Geprüft wird genau das, nicht „sofort sichtbar“.
  test.describe('ohne JavaScript', () => {
    test.use({ javaScriptEnabled: false });
    test('alle Felder vorhanden, Extras per nativem Aufklappen erreichbar, Formular absendbar', async ({ page }) => {
      let posted = '';
      await page.route('**/api/contact', async (route) => {
        posted = route.request().postData() ?? '';
        await route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>ok</title><p>ok</p>' });
      });
      await page.goto('/kontakt/');
      const form = page.locator('#inquiry-form');
      await expect(form).not.toHaveClass(/has-step1-gate/);
      await expect(page.locator('#f-drohnen')).toBeVisible();
      await expect(form.locator('.tier-chips')).toBeVisible();
      // dieselbe Mechanik wie die FAQ: natives details mit data-disclosure, zugeklappt, Knopf sichtbar
      const extras = form.locator('details[data-show-extras][data-disclosure]');
      await expect(extras).toHaveCount(1);
      await expect(extras.locator(':scope > [data-disclosure-panel] > [data-disclosure-content] [data-extras-field]')).toHaveCount(1);
      await expect(extras).not.toHaveAttribute('open', /.*/);
      expect(await form.locator('[data-extras-field] [name=extras]').count()).toBeGreaterThan(0);
      await form.locator('[data-extras-add]').click();
      await expect(extras).toHaveAttribute('open', '');
      await expect(form.locator('[data-extras-field]')).toBeVisible();
      await form.locator('label:has([name=extras][value=film])').click();
      await expect(form.locator('[name=extras][value=film]')).toBeChecked();
      // ohne Skript sind beide Schritte offen; Pflichtfelder ausfüllen und nativ absenden
      await form.locator('label:has(input[name=anlass])').first().click();
      await form.locator('[name=ort]').fill('Köln');
      await form.locator('[name=name]').fill('Marc');
      await form.locator('[name=email]').fill('marc@example.test');
      await form.locator('button[type=submit]').click();
      await expect.poll(() => posted).toContain('extras=film');
      expect(posted).toContain('ort=K%C3%B6ln');
    });
  });
});

// Marc, 14.12.2026: „why is choosing a pill scrolling my screen“. Auf der Preisseite ändert eine Wahl im Formular über den
// gemeinsamen Zustand die Paketkarten weiter oben (andere Höhe); Safari kennt kein Scroll-Anchoring. Wächter: jedes
// Auswahl-Element bleibt nach dem Antippen an seiner Stelle (±1 px). In Chromium ist das Anchoring abgeschaltet, damit der
// Test Safaris Verhalten prüft und nicht das des Browsers.
test('Keine Auswahl im Formular verschiebt die Seite (Handy)', async ({ page, isMobile, browserName }) => {
  test.skip(!isMobile, 'Fingertipp auf dem Handy');
  await page.goto('/drohnenshow-preise/?drohnen=200#anfrage');
  if (browserName === 'chromium') await page.addStyleTag({ content: '* { overflow-anchor: none !important; }' });
  const form = page.locator('#inquiry-form');
  await form.locator('label:has(input[name=anlass])').first().tap();
  await form.locator('[name=ort]').fill('Köln');
  await form.locator('label:has([data-date-open])').tap();
  await expect(form.locator('#f-drohnen')).toBeVisible();
  await form.locator('[data-extras-add]').tap();
  await expect(form.locator('[data-extras-field]')).toBeVisible();
  const targets = [
    ...[1, 2, 0].map((i) => form.locator('.tier-chips label').nth(i)),
    ...(await form.locator('[data-extras-field] .chips label').all()),
    form.locator('label:has(input[name=anlass])').nth(1),
    form.locator('label:has([data-date-open])'),
  ];
  for (const target of targets) {
    await target.scrollIntoViewIfNeeded();
    await page.waitForTimeout(150);
    const before = (await target.boundingBox())!.y;
    await target.tap();
    await page.waitForTimeout(700);
    const after = (await target.boundingBox())!.y;
    expect(Math.abs(after - before), `${await target.textContent()}`).toBeLessThanOrEqual(1);
  }
});
