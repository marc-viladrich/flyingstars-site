// Runde 6 (13.12.2026): Drohnenzahl, Design-Mitsprache und Extras öffnen sich erst, wenn Anlass, Ort und Datum stehen
// (src/scripts/step1-gate.ts). Tests, die diese Felder ohne vorbelegende Adresse bedienen, beantworten zuerst die drei.
import { expect, type Page } from '@playwright/test';
import { dateTerms } from '../../src/content/price-model.mjs';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Erster Tag ab morgen ohne Rabatt und ohne Saisonaufpreis: der Basispreis gilt. */
export function plainDate(now = new Date()) {
  for (let i = 1; i < 400; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const terms = dateTerms(iso(day), now);
    if (!terms.early && !terms.surcharge) return iso(day);
  }
  throw new Error('kein Datum ohne Rabatt und Aufpreis gefunden');
}

/** Beantwortet Anlass, Ort und Datum (nur, was noch leer ist) und wartet, bis die letzten Angaben ganz offen stehen.
 * `date: 'open'` kreuzt „Noch nicht festgelegt“ an statt ein Datum einzutragen. */
export async function answerStep1Top(page: Page, { ort = 'Köln', date = 'plain' as 'plain' | 'open' | string } = {}) {
  const form = page.locator('#inquiry-form');
  if (!(await form.locator('input[name=anlass]:checked').count())) await form.locator('label:has(input[name=anlass])').first().click();
  const place = form.locator('[name=ort]');
  if (!(await place.inputValue()).trim()) { await place.fill(ort); await place.blur(); }
  const dateInput = form.locator('[name=datum]'), open = form.locator('[data-date-open]');
  if (!(await dateInput.inputValue()) && !(await open.isChecked())) {
    if (date === 'open') await open.check();
    else await dateInput.fill(date === 'plain' ? plainDate() : date);
  }
  await expect(form.locator('[data-step1-more]')).toHaveClass(/is-settled/);
}

/** Runde 6b (Marc, 15.12.2026: „Formular Schritt für Schritt“): Design-Mitsprache und Extras öffnen sich erst, wenn eine
 * Drohnenzahl festgelegt ist ([data-step1-rest], step1-gate.ts). Bestätigt die Zahl mit Enter (ein leeres Feld übernimmt den
 * Platzhalter 200, der Preis bleibt gleich) und wartet, bis der Bereich ganz offen steht. Enter erzeugt keine echte
 * Eingabe: der Zähler des Konfigurator-Hinweises (unsure-hint) zählt das nicht als Änderung. */
export async function openStep1Rest(page: Page) {
  const form = page.locator('#inquiry-form');
  const rest = form.locator('[data-step1-rest]');
  if (!(await rest.evaluate((el) => el.classList.contains('is-open')))) {
    // anklicken statt focus(): in WebKit landete ein per Skript gesetzter Fokus nach dem Ankreuzen von „Noch nicht
    // festgelegt“ nicht zuverlässig im Feld (Mitte des Felds, nicht der Spinbutton am rechten Rand)
    const drones = form.locator('[name=drohnen]');
    await drones.click();
    await expect(drones).toBeFocused();
    await page.keyboard.press('Enter');
  }
  await expect(rest).toHaveClass(/is-settled/);
}
