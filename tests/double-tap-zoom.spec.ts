import { test, expect, type Page } from '@playwright/test';
import { createTranslator } from '../src/i18n/ui.mjs';
import { mockTurnstile } from './helpers/turnstile';

// Doppeltipp-Zoom-Wächter (Runde 4b, Marc 14.12.2026, iPhone: „Generell sollte bei ALLEN interaktiven Elementen der Double-Tap
// NICHT zum Zoom führen“). Safari zoomt bei zwei schnellen Tipps auf dieselbe Stelle, solange am getippten Element und an
// seinen Vorfahren touch-action überall auto ist. Die Regel steht einmal in global.css; dieser Test sammelt jedes sichtbare
// interaktive Element der Seite (Tags, Rollen, tabindex und alles mit Zeiger-Cursor, also auch künftige Komponenten), tippt
// gedanklich auf seine Mitte (elementFromPoint) und prüft, dass auf dem Weg vom getroffenen Element nach oben bis zum
// nächsten Scroll-Container ein Wert ≠ auto steht. Pinch-Zoom bleibt erlaubt (kein user-scalable=no im Viewport).
const t = createTranslator('de');
test.skip(({ isMobile }) => !isMobile, 'Doppeltipp-Zoom gibt es nur auf Touch-Geräten (Projekte mobile, mobile-webkit)');
test.beforeEach(({ page }) => mockTurnstile(page));

type Miss = { el: string; hit: string };
const audit = (page: Page) => page.evaluate(() => {
  const SELECTOR = 'a[href], button, input, select, textarea, label, summary, [role="button"], [role="tab"], [role="option"], [role="slider"], [role="checkbox"], [role="radio"], [role="switch"], [role="gridcell"], [tabindex], td[data-iso], [onclick]';
  const name = (el: Element) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : ''}`;
  const scroller = (el: Element) => {
    const cs = getComputedStyle(el);
    return /(auto|scroll)/.test(cs.overflowX + cs.overflowY) && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1);
  };
  const guarded = (from: Element) => {
    for (let el: Element | null = from; el && el !== document.documentElement; el = el.parentElement) {
      if (getComputedStyle(el).touchAction !== 'auto') return true;
      if (scroller(el)) return false;
    }
    return getComputedStyle(document.documentElement).touchAction !== 'auto';
  };
  const visible = (el: Element) => {
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    return r.width > 2 && r.height > 2 && cs.visibility !== 'hidden' && cs.pointerEvents !== 'none' && !el.closest('[hidden], [inert], [aria-hidden="true"]:not(td)');
  };
  const all = new Set<Element>(document.querySelectorAll(SELECTOR));
  for (const el of document.body.querySelectorAll('*')) if (getComputedStyle(el).cursor === 'pointer') all.add(el);
  const misses: Miss[] = [];
  let checked = 0;
  for (const el of all) {
    if (!visible(el)) continue;
    // Eingabefelder, die nur Tastatur sind (sr-only Radios hinter Labels), werden über ihr Label getippt
    const r0 = el.getBoundingClientRect();
    if (el instanceof HTMLInputElement && r0.width <= 2) continue;
    if (!guarded(el)) misses.push({ el: name(el), hit: '(Element selbst)' });
    el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' as ScrollBehavior });
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    if (hit && !guarded(hit)) misses.push({ el: name(el), hit: name(hit) });
    checked++;
  }
  return { checked, misses, supported: CSS.supports('touch-action', 'manipulation') };
});

const expectGuarded = async (page: Page, min: number) => {
  const { checked, misses, supported } = await audit(page);
  test.skip(!supported, 'touch-action wird von diesem Browser nicht gemeldet');
  expect(checked, 'so viele interaktive Elemente geprüft').toBeGreaterThanOrEqual(min);
  expect(misses, 'Elemente, auf denen ein Doppeltipp zoomt').toEqual([]);
};

test('Startseite: kein interaktives Element erlaubt Doppeltipp-Zoom', async ({ page }) => {
  await page.goto('/');
  await expectGuarded(page, 20);
});

test('Preisseite mit Konfigurator: kein interaktives Element erlaubt Doppeltipp-Zoom', async ({ page }) => {
  await page.goto('/drohnenshow-preise/#konfigurator');
  await expect(page.locator('.cfg.is-live')).toHaveCount(1, { timeout: 15_000 });
  await expect(page.locator('#cfg-marks span').first()).toBeAttached();
  await expectGuarded(page, 40);
});

test('Kontakt mit geöffnetem Kalender: kein interaktives Element erlaubt Doppeltipp-Zoom', async ({ page }) => {
  await page.goto('/kontakt/');
  await expect(page.getByRole('button', { name: t('contactform.openCalendar') })).toBeVisible();
  await page.getByLabel(t('contactform.whenShouldItFly')).click();
  const dialog = page.getByRole('dialog', { name: t('contactform.chooseDate') });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('td[data-iso]').first()).toBeVisible();
  await expectGuarded(page, 30);
});
