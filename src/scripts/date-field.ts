// Datumsfeld der Anfrage (Runde 5, Marc 03.12.2026: „die native Kalenderauswahl ist in Safari sehr klein“). Das native
// <input type=date> bleibt das Feld: Wert, Tastatureingabe, Prüfung und der Weg ohne JavaScript. Auf Geräten mit Maus
// kommt ein Kalender-Knopf dazu, und ein Klick ins Feld öffnet den eigenen, größeren Kalender statt des nativen
// (date-calendar.ts, erst beim ersten Öffnen geladen). Touch-Geräte behalten ihren großen nativen Picker.
import { t } from '../i18n/ui.mjs';

const pad = (n: number) => String(n).padStart(2, '0');
/** Lokaler Kalendertag als YYYY-MM-DD (Wert von input[type=date]). */
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function dateCalendar(input: HTMLInputElement, locale: string): { sync: () => void } | undefined {
  const box = input.closest<HTMLElement>('[data-date-box]');
  if (!box || !matchMedia('(pointer: fine)').matches) return undefined;
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'cal-btn';
  button.setAttribute('aria-label', t('contactform.openCalendar'));
  button.setAttribute('aria-haspopup', 'dialog'); button.setAttribute('aria-expanded', 'false');
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
  box.classList.add('has-cal'); box.append(button);
  let module: Promise<typeof import('./date-calendar')> | undefined;
  const load = () => (module ??= import('./date-calendar'));
  const toggle = (from: HTMLElement) => { void load().then((m) => m.toggleCalendar({ input, box, button, locale, returnTo: from })); };
  button.addEventListener('click', () => toggle(button));
  for (const target of [button, input]) target.addEventListener('pointerenter', () => { void load(); }, { once: true });
  // Mausklick ins Feld: der eigene Kalender statt des nativen (in Safari klein); Tippen geht per Tastatur wie bisher
  input.addEventListener('mousedown', (event) => {
    if (event.button !== 0 || input.disabled) return;
    event.preventDefault(); toggle(input);
  });
  input.addEventListener('click', (event) => event.preventDefault());
  input.addEventListener('keydown', (event) => { if (event.altKey && event.key === 'ArrowDown') { event.preventDefault(); toggle(input); } });
  const sync = () => { button.disabled = input.disabled; };
  sync();
  return { sync };
}
