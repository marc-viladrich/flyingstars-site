// Eigener Kalender für das Datumsfeld der Anfrage (Runde 5, 03.12.2026), nach dem Muster „Date Picker Dialog“ der ARIA
// Authoring Practices: Dialog mit Monatskopf und Tagesraster (role=grid), Pfeiltasten je Tag/Woche, Pos1/Ende je Woche,
// Bild auf/ab je Monat (mit Umschalt je Jahr), Eingabe/Leertaste wählt (der Kalender bleibt offen), Escape schließt; der Fokus kehrt zurück. Vergangene
// Tage sind sichtbar, aber nicht wählbar. Sprache und Wochentage über Intl, Woche ab Montag (DE/NL/EN-GB).
// Runde 5 (Marc, 15.12.2026): Höhe folgt der Zeilenzahl des Monats (sanft animiert, der Kopf bleibt stehen), Wischen
// wechselt den Monat, der Saison-Aufpreis des gewählten Termins steht im Raster, die Legende trägt Saison und Frühbucher.
import { revealPanel, transitionPanel } from './ui-motion';
import { getMotionPolicy } from './motion-policy';
import { t } from '../i18n/ui.mjs';
import { isoDay } from './date-field';
import { bookingDay, dateTerms, earlyEligible } from '../content/price-model.mjs';
import { earlyFee, earlyLegend, seasonFee, seasonLabel, stageLabel } from './discount-label';
import { calendarFoot, monthGrid, monthLegend, stageMark } from './calendar-model';
import { counter, recalcPulse } from './count-to.js';

type Options = { input: HTMLInputElement; box: HTMLElement; button: HTMLButtonElement; locale: string; drones: () => number; returnTo: HTMLElement; pointer?: boolean };
let current: { close: (focus: boolean) => void } | undefined;

/** Öffnet den Kalender oder schließt einen offenen. */
export function toggleCalendar(options: Options) {
  // mit Finger oder Maus geschlossen: kein Fokus zurück aufs Datumsfeld (iOS öffnete sonst beim zweiten Tipp den eigenen
  // Datumsdialog, Runde 5); per Tastatur kehrt der Fokus zurück
  if (current) { current.close(!options.pointer); return; }
  current = openCalendar(options);
}

const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const addMonths = (d: Date, n: number) => {
  const last = new Date(d.getFullYear(), d.getMonth() + n + 1, 0).getDate();
  return new Date(d.getFullYear(), d.getMonth() + n, Math.min(d.getDate(), last));
};
const sameDay = (a?: Date, b?: Date) => Boolean(a && b && a.getTime() === b.getTime());
const motion = () => { const policy = getMotionPolicy(); return !policy.reduced && !policy.globalPaused; };
/** Wischweg in px, ab dem eine waagrechte Geste den Monat wechselt. */
const SWIPE = 40;
const parse = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(+value.slice(0, 4), +value.slice(5, 7) - 1, +value.slice(8, 10)) : undefined;
let seq = 0;
function openCalendar({ input, box, button, locale, drones, returnTo, pointer = false }: Options) {
  const tag = locale === 'en' ? 'en-GB' : locale === 'nl' ? 'nl-NL' : 'de-DE';
  const today = dayStart(bookingDay());
  let selected = parse(input.value);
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
  // Saison-Aufpreis des gewählten Termins (Runde 5): immer eine eigene Zeile unter dem Raster (Marc 15.12.2026: in den freien
  // Zellen der letzten Wochenzeile war es zu eng). Live-Region, damit die Wahl auch vorgelesen wird.
  // Runde 6 (Marc, 15.12.2026): linksbündig, und ändert sich der Betrag durch eine Wahl (erste Wahl, anderer Tag mit anderem
  // Aufpreis), zeigt die Pill denselben „Neurechnen“-Moment wie der Preis am Feld: sie zählt mit (counter) und leuchtet kurz
  // auf (recalcPulse, beides count-to.js). Ohne Bewegung steht nur der neue Wert. Die Pill bleibt dasselbe Element, damit sie
  // vom alten Wert aus zählen kann; vorgelesen wird nur der Endwert (eigene Live-Region, die Zwischenwerte sind stumm).
  // Runde 7 (Marc, 15.12.2026): darunter eine zweite Zeile mit dem Frühbucher-Rabatt, der für den Termin gilt (calendarFoot),
  // als dieselbe Pill wie der aufsteigende Rabatt-Betrag (.price-delta is-down) und mit demselben Neurechnen-Moment. Beide
  // Zeilen teilen ein zweispaltiges Raster (Label | Pill), damit die Pills untereinander stehen (.cal-fee, CSS).
  const fee = document.createElement('p'); fee.className = 'cal-fee'; fee.hidden = true;
  const pillRow = (kind: 'up' | 'down') => {
    const label = Object.assign(document.createElement('span'), { className: 'cal-fee-label' });
    const pill = Object.assign(document.createElement('b'), { className: `price-delta is-static is-${kind}` });
    pill.setAttribute('aria-hidden', 'true');
    return [label, pill] as const;
  };
  const [feeLabel, feeAmount] = pillRow('up'), [earlyLabel, earlyAmount] = pillRow('down');
  earlyAmount.classList.add('is-early'); // Frühbucher in der Orange-Palette (Marc, 15.12.2026), nicht im Rabatt-Teal
  fee.append(feeLabel, ' ', feeAmount, ' ', earlyLabel, ' ', earlyAmount);
  const feeSay = Object.assign(document.createElement('span'), { className: 'sr-only' }); feeSay.setAttribute('aria-live', 'polite');
  const setFee = counter(feeAmount, { format: (n: number) => seasonFee(n, locale).pill, fromZero: true });
  const setEarly = counter(earlyAmount, { format: (n: number) => earlyFee(n, locale).pill, fromZero: true });
  /** Wert einer Pill setzen: nach einer Wahl zählt sie vom alten Wert (erster Auftritt: von 0) und leuchtet auf; sonst (Monat
   * zurück zum Termin, Öffnen mit Termin) steht der Wert ohne Effekt. */
  const pillTo = (set: (n: number, instant?: boolean) => void, pill: HTMLElement, from: number | undefined, to: number, picked: boolean) => {
    if (to === from) return;
    if (picked) { if (from === undefined) set(0, true); set(to); recalcPulse(pill); }
    else set(to, true);
  };
  let feeShown: number | undefined, earlyShown: number | undefined, feePicked = false; // zuletzt gezeigte Werte; die nächste Zeichnung folgt einer Wahl
  const grid = document.createElement('div'); grid.className = 'cal-grid';
  grid.append(table, fee, feeSay);
  const legend = document.createElement('div'); legend.className = 'cal-legend'; legend.setAttribute('aria-hidden', 'true');
  dialog.append(head, grid, legend);
  const monthTitle = new Intl.DateTimeFormat(tag, { month: 'long', year: 'numeric' });
  const fullDate = new Intl.DateTimeFormat(tag, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const render = (moveFocus: boolean) => {
    title.textContent = monthTitle.format(focusDay);
    const year = focusDay.getFullYear(), month = focusDay.getMonth();
    const { offset, days } = monthGrid(year, month);
    tbody.replaceChildren();
    // Marc, 14.12.2026: Nebensaison ohne Markierung (seit Runde 7 gestrichelter Kreis), Hochsaison Mo–Do nur Kontur, Hochsaison Fr–So und Silvester kräftig;
    // kein Preis am Tag. Nicht wählbare Tage ohne Kreis, nur blass. Frühbucher-Tage (Frist erfüllt) tragen einen eigenen
    // Punkt, Runde 5 auch unter discounts.early.minDrones Drohnen: die Legende nennt dann die Grenze („ab 150 Drohnen“), so
    // sieht man vor der Wahl, welche Termine den Rabatt bringen können (Marc: „hättest du mir früher sagen können“).
    const count = drones(), eligible = earlyEligible(count);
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
        const { season, early } = dateTerms(cell.dataset.iso, today);
        const nye = cell.dataset.iso.endsWith('-12-31');
        if (season) cell.dataset.season = season;
        if (nye) cell.dataset.nye = '';
        if (season && season !== 'off') label += ' · ' + seasonLabel(season, nye);
        if (early) { cell.dataset.early = ''; label += ' · ' + earlyLegend(locale, eligible); }
      }
      cell.setAttribute('aria-label', label);
      cell.tabIndex = sameDay(date, focusDay) ? 0 : -1;
      cell.setAttribute('aria-selected', String(sameDay(date, selected)));
      if (sameDay(date, today)) { cell.classList.add('is-today'); cell.setAttribute('aria-current', 'date'); }
      row.append(cell);
      if (row.children.length === 7) { tbody.append(row); row = document.createElement('tr'); }
    }
    if (row.children.length) { while (row.children.length < 7) row.append(document.createElement('td')); tbody.append(row); }
    // Runde 5: so viele Zeilen wie der Monat Wochen hat (Februar 2027: vier), keine Leerzeilen bis sechs mehr; die
    // Höhenänderung gleitet (resize)
    // Saison-Aufpreis und Frühbucher-Rabatt des gewählten Termins bleiben beim Monatswechsel stehen (Marc, 15.12.2026: sonst
    // verwirrend, wenn man in einem anderen Monat weiterblättert); bis Runde 7 nur im Monat des Termins
    const foot = selected ? calendarFoot(dateTerms(isoDay(selected), today), count) : null;
    fee.hidden = !foot;
    const picked = feePicked; feePicked = false;
    if (foot) {
      // Betrag als dieselbe Pill wie der aufsteigende Kassen-Betrag (contact.ts floatDelta, Klasse .price-delta), hier ruhend
      // (is-static). Sie wechselt im selben Moment, in dem über dem Tag die Änderung aufsteigt; nach einer Wahl zählt sie
      // vom alten Betrag (erste Wahl: von +0 €) und leuchtet auf. Monatswechsel zurück zum Termin: der Wert steht, ohne Effekt.
      const surcharge = seasonFee(foot.surcharge, locale);
      feeLabel.textContent = surcharge.label;
      pillTo(setFee, feeAmount, feeShown, foot.surcharge, picked); feeShown = foot.surcharge;
      // Frühbucher-Zeile (Runde 7): nur wenn der Rabatt für den Termin gilt; erscheint sie neu, zählt sie von 0 (−0 % → −10 %)
      const discount = foot.discount ? earlyFee(foot.discount, locale) : undefined;
      earlyLabel.hidden = earlyAmount.hidden = !discount;
      if (discount) { earlyLabel.textContent = discount.label; pillTo(setEarly, earlyAmount, earlyShown, foot.discount, picked); }
      earlyShown = foot.discount || undefined;
      const say = [surcharge, discount].filter(Boolean).map((part) => `${part!.label} ${part!.pill}`).join(', ');
      if (feeSay.textContent !== say) feeSay.textContent = say;
    } else feeSay.textContent = '';
    // Legende (Runde 5): Zeile 1 die Saison des Monats (Nebensaison ODER die vorkommenden Hochsaison-Stufen, im Dezember
    // Nebensaison und Silvester), Zeile 2 Frühbucher, nur wenn der Monat Frühbucher-Tage hat
    const { stages, early } = monthLegend(year, month, today, count);
    const key = (text: string, mark?: (el: HTMLElement) => void) => {
      const el = document.createElement('span'); el.className = 'cal-key';
      if (mark) { mark(el); el.append(document.createElement('i')); }
      el.append(text); return el;
    };
    const seasonRow = document.createElement('span'); seasonRow.className = 'cal-legend-row';
    // Runde 7 (Marc, 15.12.2026): jede Stufe mit Zeichen, Nebensaison mit gestricheltem Kreis wie ihre Tage im Raster
    seasonRow.append(...stages.map((stage) => key(stageLabel(stage), (el) => {
      const mark = stageMark(stage); el.dataset.season = mark.season; if (mark.nye) el.dataset.nye = '';
    })));
    const rows = [seasonRow];
    if (early) {
      const earlyRow = document.createElement('span'); earlyRow.className = 'cal-legend-row';
      earlyRow.append(key(earlyLegend(locale, early === 'applies'), (el) => { el.dataset.early = ''; }));
      rows.push(earlyRow);
    }
    legend.replaceChildren(...rows);
    prev.disabled = focusDay.getFullYear() === today.getFullYear() && focusDay.getMonth() === today.getMonth();
    if (moveFocus) tbody.querySelector<HTMLElement>('td[tabindex="0"]')?.focus();
  };
  // Runde 5 (Marc, 15.12.2026): die Höhe folgt der Zeilenzahl des Monats und gleitet beim Wechsel; der Kopf bleibt oben
  // stehen, nur die Unterkante wandert (der Kalender liegt als Popover über dem Formular, darunter verschiebt sich nichts).
  // Ohne Bewegung (reduced motion, Bewegung pausiert) springt sie.
  let sizing: Animation | undefined;
  const resize = (change: () => void) => {
    const from = dialog.getBoundingClientRect().height;
    sizing?.cancel();
    change();
    const to = dialog.getBoundingClientRect().height;
    if (Math.abs(to - from) < 1 || !dialog.isConnected || !dialog.animate || !motion()) return;
    dialog.classList.add('is-sizing'); // ohne Rollbalken, solange der Inhalt größer ist als die gleitende Höhe
    const run = sizing = dialog.animate([{ height: `${from}px` }, { height: `${to}px` }], { duration: 240, easing: 'cubic-bezier(.2,.7,.25,1)' });
    const done = () => { if (sizing === run) { dialog.classList.remove('is-sizing'); sizing = undefined; } };
    run.addEventListener('finish', done); run.addEventListener('cancel', done);
  };
  const moveTo = (day: Date, moveFocus = true, distance = 9) => {
    const previous = title.textContent;
    const direction = day < focusDay ? -1 : 1;
    resize(() => { focusDay = day < today ? today : day; render(moveFocus); });
    if (title.textContent !== previous) revealPanel(tbody, direction * distance, 0);
  };
  const choose = (cell: HTMLElement) => {
    if (!cell.dataset.iso || cell.getAttribute('aria-disabled') === 'true') return;
    // Marc, 14.12.2026: der Kalender bleibt nach der Wahl offen (Leute probieren Termine aus, der Kassen-Moment steigt über
    // dem gewählten Tag auf, contact.ts); erst ein Tipp außerhalb, Escape oder der Kalender-Knopf schließen
    const day = parse(cell.dataset.iso)!;
    if (sameDay(day, selected)) return;
    input.value = cell.dataset.iso; selected = day; feePicked = true;
    moveTo(day); // neu gezeichnet, Fokus bleibt auf dem gewählten Tag
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };
  prev.addEventListener('click', () => moveTo(addMonths(focusDay, -1), false));
  next.addEventListener('click', () => moveTo(addMonths(focusDay, 1), false));
  // Wischen (Runde 5): auf dem Handy waagrecht wischen = Monat vor (nach links) oder zurück (nach rechts). Das Raster lässt
  // dem Browser nur senkrechtes Scrollen und Pinch-Zoom (touch-action: pan-y pinch-zoom, CSS), senkrechte Gesten scrollen also
  // weiter. Während der Geste folgt das Raster ein Stück dem Finger, danach gleitet der neue Monat aus der Wischrichtung herein.
  let swipe: { id: number; x: number; y: number; dx: number; horizontal?: boolean } | undefined;
  let swallowClick = false;
  grid.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' || !event.isPrimary) return;
    swipe = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0 };
  });
  grid.addEventListener('pointermove', (event) => {
    if (!swipe || event.pointerId !== swipe.id) return;
    const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y;
    if (swipe.horizontal === undefined && Math.hypot(dx, dy) > 10) swipe.horizontal = Math.abs(dx) > Math.abs(dy);
    if (!swipe.horizontal) return;
    swipe.dx = dx;
    if (motion()) tbody.style.translate = `${(Math.max(-1, Math.min(1, dx / 160)) * 18).toFixed(1)}px 0`;
  });
  const endSwipe = (event: PointerEvent) => {
    if (!swipe || event.pointerId !== swipe.id) return;
    const { dx, horizontal } = swipe; swipe = undefined;
    if (!horizontal) return;
    swallowClick = true; window.setTimeout(() => { swallowClick = false; }, 400); // der Tipp am Ende der Geste wählt keinen Tag
    const pulled = tbody.style.translate; tbody.style.translate = '';
    const step = dx < 0 ? 1 : -1;
    if (event.type === 'pointercancel' || Math.abs(dx) < SWIPE || (step < 0 && prev.disabled)) {
      if (pulled) transitionPanel(tbody, [{ translate: pulled }, { translate: '0 0' }], 160); // zurückfedern
      return;
    }
    moveTo(addMonths(focusDay, step), false, 28);
  };
  grid.addEventListener('pointerup', endSwipe); grid.addEventListener('pointercancel', endSwipe);
  tbody.addEventListener('click', (event) => {
    if (swallowClick) { swallowClick = false; return; }
    const cell = (event.target as HTMLElement).closest('td'); if (cell) choose(cell);
  });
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
  // Mit Maus/Finger geöffnet: der Starttag hat den Fokus, aber noch keinen Ring; die erste Taste zeigt ihn (14.12.2026)
  dialog.classList.toggle('is-pointer', pointer);
  dialog.addEventListener('keydown', (event) => {
    dialog.classList.remove('is-pointer');
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(true); return; }
    if (event.key !== 'Tab') return;
    // Fokus bleibt im Dialog: vorheriger Monat, nächster Monat, Tagesraster
    const stops = [prev, next, tbody.querySelector<HTMLElement>('td[tabindex="0"]')].filter((el): el is HTMLElement => Boolean(el) && !(el as HTMLButtonElement).disabled);
    const at = stops.indexOf(document.activeElement as HTMLElement);
    event.preventDefault();
    stops[(at + (event.shiftKey ? -1 : 1) + stops.length) % stops.length]?.focus();
  });
  // Schließt nur bei einem echten Tipp/Klick außerhalb (click), nicht schon beim Beginn einer Scroll-Geste: pointerdown
  // feuerte auf dem Handy beim Antippen zum Scrollen und schloss den Kalender (Marc, 14.12.2026). Ein Klick auf das Label
  // des Felds zählt als Klick aufs Feld (der Browser leitet ihn weiter, das Feld schaltet selbst um).
  const outside = (event: MouseEvent) => {
    const target = event.target as Node;
    if (dialog.contains(target) || button.contains(target) || target === input) return;
    if ([...(input.labels ?? [])].some((label) => label.contains(target))) return;
    close(false);
  };
  document.addEventListener('click', outside, true);
  function close(focus: boolean) {
    document.removeEventListener('click', outside, true);
    window.removeEventListener('resize', fit);
    dialog.inert = true;
    const exit = transitionPanel(dialog, [{opacity:1}, {opacity:0, translate:'0 -4px'}], 130);
    if (exit) void exit.finished.then(() => dialog.remove(), () => dialog.remove());
    else dialog.remove();
    button.setAttribute('aria-expanded', 'false'); button.removeAttribute('aria-controls');
    current = undefined;
    if (focus) returnTo.focus({ preventScroll: true });
  }
  // Lage: Marc, 14.12.2026: auf dem Handy (unter 48rem) mittig im Bildschirm, gleicher Rand links und rechts. Runde 5 (Marc,
  // 15.12.2026): auf dem Desktop ebenfalls mittig, und zwar zum Feld statt rechtsbündig; geklemmt in die Formularfläche und
  // das Fenster (1rem Rand), damit er nie aus der Inhaltsbreite läuft. Breite: wie das Feld, mindestens 23rem.
  const narrow = matchMedia('(max-width: 47.99rem)');
  const fit = () => {
    const field = box.getBoundingClientRect(), vw = document.documentElement.clientWidth;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const area = narrow.matches ? { left: 0, right: vw } : (input.form ?? box).getBoundingClientRect();
    const left = Math.max(rem, area.left), right = Math.min(vw - rem, area.right);
    const width = Math.min(Math.max(field.width, 23 * rem), Math.max(right - left, field.width));
    const ideal = narrow.matches ? (vw - width) / 2 : field.left + (field.width - width) / 2;
    const x = Math.max(left, Math.min(ideal, right - width));
    dialog.style.setProperty('--cal-w', width + 'px');
    dialog.style.setProperty('--cal-x', (x - field.left) + 'px');
  };
  fit();
  window.addEventListener('resize', fit, {passive:true});
  box.append(dialog);
  button.setAttribute('aria-expanded', 'true'); button.setAttribute('aria-controls', id);
  render(true); revealPanel(dialog, 0, -6);
  return { close };
}
