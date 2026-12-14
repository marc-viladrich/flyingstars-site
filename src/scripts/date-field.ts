// Native Eingabe als Rückfall. Der nachgeladene Kalender funktioniert auch auf Touchgeräten.
import { t } from '../i18n/ui.mjs';

const pad = (n: number) => String(n).padStart(2, '0');
/** Lokaler Kalendertag als YYYY-MM-DD (Wert von input[type=date]). */
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** `drones`: aktuelle Drohnenzahl des Formulars; der Kalender markiert Frühbucher-Tage erst ab discounts.early.minDrones. */
export function dateCalendar(input: HTMLInputElement, locale: string, drones: () => number): { sync: () => void } | undefined {
  const box = input.closest<HTMLElement>('[data-date-box]');
  if (!box) return undefined;
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'cal-btn';
  button.setAttribute('aria-label', t('contactform.openCalendar'));
  button.setAttribute('aria-haspopup', 'dialog'); button.setAttribute('aria-expanded', 'false');
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
  box.classList.add('has-cal'); box.append(button);
  let module: Promise<typeof import('./date-calendar') | undefined> | undefined;
  const load = () => (module ??= import('./date-calendar').catch(() => {
    module = undefined; box.classList.remove('has-cal'); button.hidden = true;
    return undefined;
  }));
  // pointer: mit Maus oder Finger geöffnet (click mit detail > 0); dann zeigt der Kalender erst nach einer Taste einen Fokusring
  const toggle = (from: HTMLElement, pointer = false) => { void load().then((m) => m?.toggleCalendar({ input, box, button, locale, drones, returnTo: from, pointer })); };
  button.addEventListener('click', (event) => toggle(button, event.detail > 0));
  for (const target of [button, input]) target.addEventListener('pointerenter', () => { void load(); }, { once: true });
  input.addEventListener('click', (event) => {
    if (input.disabled || button.hidden) return;
    event.preventDefault(); toggle(input, event.detail > 0);
  });
  input.addEventListener('keydown', (event) => { if (event.altKey && event.key === 'ArrowDown') { event.preventDefault(); toggle(input); } });
  const sync = () => { button.disabled = input.disabled; };
  sync();
  return { sync };
}
