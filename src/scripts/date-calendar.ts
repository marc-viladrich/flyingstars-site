// Eigener Kalender für das Datumsfeld der Anfrage (Runde 5, 03.12.2026), nach dem Muster „Date Picker Dialog“ der ARIA
// Authoring Practices: Dialog mit Monatskopf und Tagesraster (role=grid), Pfeiltasten je Tag/Woche, Pos1/Ende je Woche,
// Bild auf/ab je Monat (mit Umschalt je Jahr), Eingabe/Leertaste wählt, Escape schließt; der Fokus kehrt zurück. Vergangene
// Tage sind sichtbar, aber nicht wählbar. Sprache und Wochentage über Intl, Woche ab Montag (DE/NL/EN-GB).
import { revealPanel, transitionPanel } from './ui-motion';
import { money } from '../lib/price.mjs';
import { t } from '../i18n/ui.mjs';
import { isoDay } from './date-field';
import type { DayQuote } from './date-field';
import { bookingDay } from '../content/price-model.mjs';
import { percent } from '../content/offer-core.mjs';

type Options = { quote: DayQuote; input: HTMLInputElement; box: HTMLElement; button: HTMLButtonElement; locale: string; returnTo: HTMLElement };
let current: { close: (focus: boolean) => void } | undefined;

/** Öffnet den Kalender oder schließt einen offenen. */
export function toggleCalendar(options: Options) {
  if (current) { current.close(true); return; }
  current = openCalendar(options);
}

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addMonths = (d: Date, n: number) => {
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last));
};
const sameDay = (a?: Date, b?: Date) => Boolean(a && b && a.getTime() === b.getTime());
const parse = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(+value.slice(0, 4), +value.slice(5, 7) - 1, +value.slice(8, 10)) : undefined;
let seq = 0;

function openCalendar({ quote, input, box, button, locale, returnTo }: Options) {
  const tag = locale === 'en' ? 'en-GB' : locale === 'nl' ? 'nl-NL' : 'de-DE';
  const pct = (n: number) => percent(n, locale).replace(' ', '\u00a0'); // „10 %“ bricht nie um
  const today = dayStart(bookingDay());
  const selected = parse(input.value);
  let focusDay = selected && selected >= today ? selected : today;
  const id = `cal-${++seq}`;
  const dialog = document.createElement('div');
  dialog.className = 'cal'; dialog.id = id;
  dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', t('contactform.chooseDate'));
  const head = document.createElement('div'); head.className = 'cal-head';
  const navButton = (label: string, text: string) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'cal-nav';
    b.setAttribute('aria-label', label); b.textContent = text; return b;
  };
  const prev = navButton(t('contactform.prevMonth'), '‹'), next = navButton(t('contactform.nextMonth'), '›');
  const title = document.createElement('p'); title.className = 'cal-title'; title.id = `${id}-title`; title.setAttribute('aria-live', 'polite');
  head.append(prev, title, next);
  const table = document.createElement('table'); table.setAttribute('role', 'grid'); table.setAttribute('aria-labelledby', title.id);
  const weekday = new Intl.DateTimeFormat(tag, { weekday: 'short' }), weekdayLong = new Intl.DateTimeFormat(tag, { weekday: 'long' });
  const headRow = document.createElement('tr');
  for (let i = 0; i < 7; i++) {
    const day = new Date(2024, 0, 1 + i); // 1.1.2024 ist ein Montag
    const th = document.createElement('th'); th.scope = 'col'; th.abbr = weekdayLong.format(day); th.textContent = weekday.format(day).replace(/\.$/, '');
    headRow.append(th);
  }
  const thead = document.createElement('thead'); thead.append(headRow);
  const tbody = document.createElement('tbody');
  table.append(thead, tbody);
  const legend = document.createElement('p'); legend.className = 'cal-legend'; legend.setAttribute('aria-hidden', 'true');
  dialog.append(head, table, legend);
  const monthTitle = new Intl.DateTimeFormat(tag, { month: 'long', year: 'numeric' });
  const fullDate = new Intl.DateTimeFormat(tag, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const render = (moveFocus: boolean) => {
    title.textContent = monthTitle.format(focusDay);
    const first = new Date(focusDay.getFullYear(), focusDay.getMonth(), 1);
    const offset = (first.getDay() + 6) % 7, days = new Date(focusDay.getFullYear(), focusDay.getMonth() + 1, 0).getDate();
    tbody.replaceChildren();
    const prices = new Map<number, HTMLElement[]>();
    let variable = false;
    let row = document.createElement('tr');
    for (let i = 0; i < offset; i++) row.append(document.createElement('td'));
    for (let d = 1; d <= days; d++) {
      const date = new Date(focusDay.getFullYear(), focusDay.getMonth(), d);
      const cell = document.createElement('td');
      // der Kreis sitzt auf einem eigenen Tag-Element mit fester Seitenlänge (die Zelle ist breiter als hoch, Runde 6)
      const day = document.createElement('span'); day.className = 'cal-day'; day.textContent = String(d);
      cell.append(day); cell.dataset.iso = isoDay(date);
      let label = fullDate.format(date);
      if (date < today) cell.setAttribute('aria-disabled', 'true');
      else {
        const result = quote(cell.dataset.iso);
        const { amount, discount } = result;
        variable = result.variable.length > 0;
        const cells = prices.get(amount) ?? [];
        cells.push(cell); prices.set(amount, cells);
        const note = money(amount, locale) + (variable ? '*' : '') +
          (discount ? ' · ' + t('contactform.priceBadge', {percent: pct(discount)}) : '');
        cell.title = note; label += ' · ' + note;
      }
      cell.setAttribute('aria-label', label);
      cell.tabIndex = sameDay(date, focusDay) ? 0 : -1;
      cell.setAttribute('aria-selected', String(sameDay(date, selected)));
      if (sameDay(date, today)) { cell.classList.add('is-today'); cell.setAttribute('aria-current', 'date'); }
      row.append(cell);
      if (row.children.length === 7) { tbody.append(row); row = document.createElement('tr'); }
    }
    if (row.children.length) { while (row.children.length < 7) row.append(document.createElement('td')); tbody.append(row); }
    while (tbody.children.length < 6) tbody.insertRow().insertCell().colSpan = 7;
    legend.replaceChildren(t('contactform.calLegend'));
    [...prices.keys()].sort((a,b) => a-b).forEach((value,i) => {
      const rate = String.fromCharCode(65+i);
      const key = document.createElement('span'); key.className = 'cal-key'; key.dataset.rate = rate;
      const swatch = document.createElement('i'); swatch.textContent = rate;
      key.append(swatch, money(value, locale) + (variable ? '*' : '')); legend.append(key);
      for (const cell of prices.get(value)!) {
        cell.dataset.rate = rate;
        if (prices.size > 1) {
          const marker = document.createElement('sup'); marker.textContent = rate;
          cell.firstElementChild!.append(marker);
        }
      }
    });
    prev.disabled = focusDay.getFullYear() === today.getFullYear() && focusDay.getMonth() === today.getMonth();
    if (moveFocus) tbody.querySelector<HTMLElement>('td[tabindex="0"]')?.focus();
  };
  const moveTo = (day: Date, moveFocus = true) => {
    const previous = title.textContent;
    const direction = day < focusDay ? -1 : 1;
    focusDay = day < today ? today : day; render(moveFocus);
    if (title.textContent !== previous) revealPanel(tbody, direction * 9, 0);
  };
  const choose = (cell: HTMLElement) => {
    if (!cell.dataset.iso || cell.getAttribute('aria-disabled') === 'true') return;
    input.value = cell.dataset.iso;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    close(true);
  };
  prev.addEventListener('click', () => moveTo(addMonths(focusDay, -1), false));
  next.addEventListener('click', () => moveTo(addMonths(focusDay, 1), false));
  tbody.addEventListener('click', (event) => { const cell = (event.target as HTMLElement).closest('td'); if (cell) choose(cell); });
  table.addEventListener('keydown', (event) => {
    const cell = (event.target as HTMLElement).closest('td');
    if (!cell?.dataset.iso) return;
    const weekdayIndex = (focusDay.getDay() + 6) % 7;
    const moves: Record<string, () => Date> = {
      ArrowLeft: () => addDays(focusDay, -1), ArrowRight: () => addDays(focusDay, 1), ArrowUp: () => addDays(focusDay, -7), ArrowDown: () => addDays(focusDay, 7),
      Home: () => addDays(focusDay, -weekdayIndex), End: () => addDays(focusDay, 6 - weekdayIndex),
      PageUp: () => addMonths(focusDay, event.shiftKey ? -12 : -1), PageDown: () => addMonths(focusDay, event.shiftKey ? 12 : 1),
    };
    if (moves[event.key]) { event.preventDefault(); moveTo(moves[event.key]()); }
    else if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(cell); }
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); return; }
    if (event.key !== 'Tab') return;
    // Fokus bleibt im Dialog: vorheriger Monat, nächster Monat, Tagesraster
    const stops = [prev, next, tbody.querySelector<HTMLElement>('td[tabindex="0"]')].filter((el): el is HTMLElement => Boolean(el) && !(el as HTMLButtonElement).disabled);
    const at = stops.indexOf(document.activeElement as HTMLElement);
    event.preventDefault();
    stops[(at + (event.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
  });
  const outside = (event: PointerEvent) => {
    const target = event.target as Node;
    if (dialog.contains(target) || button.contains(target) || target === input) return;
    close(false);
  };
  document.addEventListener('pointerdown', outside, true);
  function close(focus: boolean) {
    document.removeEventListener('pointerdown', outside, true);
    window.removeEventListener('resize', fit);
    dialog.inert = true;
    const exit = transitionPanel(dialog, [{opacity:1}, {opacity:0, translate:'0 -4px'}], 130);
    if (exit) void exit.finished.then(() => dialog.remove(), () => dialog.remove());
    else dialog.remove();
    button.setAttribute('aria-expanded', 'false'); button.removeAttribute('aria-controls');
    current = undefined;
    if (focus) returnTo.focus({ preventScroll: true });
  }
  // The field is inset inside the form. Keep the left edge inside the viewport.
  const fit = () => dialog.style.setProperty('--cal-room', Math.max(0,box.getBoundingClientRect().right - 10) + 'px');
  fit();
  window.addEventListener('resize', fit, {passive:true});
  box.append(dialog);
  button.setAttribute('aria-expanded', 'true'); button.setAttribute('aria-controls', id);
  render(true); revealPanel(dialog, 0, -6);
  return { close };
}
