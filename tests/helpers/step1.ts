// Runde 6 (13.12.2026): Drohnenzahl, Design-Mitsprache und Extras öffnen sich erst, wenn Anlass, Ort und Datum stehen
// (src/scripts/step1-gate.ts). Tests, die diese Felder ohne vorbelegende Adresse bedienen, beantworten zuerst die drei.
import { expect, type Page } from '@playwright/test';
import { discountsFor } from '../../src/content/price-model.mjs';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Erster Tag ab morgen ohne jeden Rabatt: ein Datum, das keinen Preis im Test verschiebt. */
export function plainDate(now = new Date()) {
  for (let i = 1; i < 400; i++) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    if (!discountsFor(iso(day), now).total) return iso(day);
  }
  throw new Error('kein Datum ohne Rabatt gefunden');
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
