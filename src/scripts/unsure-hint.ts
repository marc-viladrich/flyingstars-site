// Anfrageformular Runde 8 (Marc, 03.12.2026): „Noch unsicher? Im Konfigurator könnt ihr eure Show zusammenstellen und seht
// sie gleich am Himmel.“ Ein kleiner, eingebetteter Hinweis oben im Formular, einmal je Sitzung, für alle, die an Art der
// Show, Drohnenzahl, Budget und Extras viel herumprobieren (Zählregel: unsure-count.mjs). Kein Modal, nichts blockiert,
// der Fokus bleibt, wo er ist; Bildschirmleser hören ihn höflich (eigene, stets vorhandene Live-Region). Schließen per Knopf
// oder Escape. Nicht für Anfragen, die schon aus dem Konfigurator kommen (Vorbelegung per Adresse, angehängtes Logo).
// Erscheint erst, wenn der Kopf des Formulars im Bild ist: ein Hinweis außerhalb des Blicks hilft niemandem, und er soll
// nichts verschieben, woran gerade jemand arbeitet, das außer Sicht liegt.
import { unsureCounter } from './unsure-count.mjs';
import { t } from '../i18n/ui.mjs';
import { localizedHref, localeFromPath } from '../i18n/routing.mjs';

/** Sitzungsmerker: „shown“ (einmal gezeigt, kommt nicht wieder) oder „skip“ (Anfrage kam aus dem Konfigurator). */
export const UNSURE_KEY = 'flyingstars:formular-unsicher';
const FIELDS = new Set(['art', 'drohnen', 'budget', 'extras']);

const read = () => { try { return sessionStorage.getItem(UNSURE_KEY); } catch { return null; } };
const write = (v: string) => { try { sessionStorage.setItem(UNSURE_KEY, v); } catch { /* privater Modus: dann je Seitenaufruf */ } };

export function unsureHint(form: HTMLFormElement, { fromConfigurator }: { fromConfigurator: boolean }) {
  let done = Boolean(read()), pending = false, el: HTMLElement | null = null, lastField: HTMLElement | null = null;
  if (fromConfigurator) { write('skip'); done = true; }
  const counter = unsureCounter();
  const valueOf = (name: string) => name === 'extras'
    ? [...form.querySelectorAll<HTMLInputElement>('[name=extras]:checked')].map((i) => i.value).sort().join(',')
    : name === 'art' ? form.querySelector<HTMLInputElement>('[name=art]:checked')?.value ?? ''
    : form.querySelector<HTMLInputElement>(`[name=${name}]`)?.value ?? '';
  /** Ausgangswerte nach der Vorbelegung: zählen nicht als Änderung. */
  const seed = () => { for (const name of FIELDS) counter.seed(name, valueOf(name)); };
  const head = form.querySelector<HTMLElement>('.ask-steps')!;
  // Live-Region von Anfang an im Dokument (eine erst eingefügte Region lesen manche Bildschirmleser nicht vor)
  const live = document.createElement('p');
  live.className = 'sr-only'; live.setAttribute('aria-live', 'polite');
  form.append(live);
  const locale = localeFromPath(location.pathname);

  const close = () => {
    if (!el) return;
    const had = el.contains(document.activeElement), box = el;
    el = null; live.textContent = '';
    box.classList.add('is-leaving');
    const remove = () => box.remove();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('motion-paused')) remove();
    else { box.addEventListener('animationend', remove, { once: true }); setTimeout(remove, 600); }
    // Wer per Tastatur geschlossen hat, landet wieder dort, wo er im Formular war
    if (had) (lastField?.isConnected ? lastField : form.querySelector<HTMLElement>('[name=art]:checked, [name=art]'))?.focus({ preventScroll: true });
  };
  const reveal = () => {
    if (el || !pending) return;
    pending = false; write('shown');
    el = document.createElement('div');
    el.className = 'unsure';
    el.dataset.unsure = '';
    const text = document.createElement('p');
    const title = document.createElement('b'); title.textContent = t('contactform.unsureTitle');
    text.append(title, ' ', t('contactform.unsureText'));
    const link = document.createElement('a');
    link.className = 'link'; link.href = localizedHref('/drohnenshow-preise/#konfigurator', locale);
    link.append(t('contactform.unsureLink'), ' ');
    const arrow = document.createElement('span'); arrow.setAttribute('aria-hidden', 'true'); arrow.textContent = '→'; link.append(arrow);
    const x = document.createElement('button');
    x.type = 'button'; x.className = 'unsure-x'; x.setAttribute('aria-label', t('contactform.unsureClose'));
    x.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>';
    x.addEventListener('click', close);
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    el.append(text, link, x);
    head.before(el);
    live.textContent = `${t('contactform.unsureTitle')} ${t('contactform.unsureText')}`;
  };
  // erst zeigen, wenn der Kopf des Formulars ganz im Bild ist
  let inView = false;
  new IntersectionObserver(([e]) => { inView = e.isIntersecting; if (inView) reveal(); }, { threshold: 1 }).observe(head);

  const onInput = (e: Event) => {
    const target = e.target as HTMLInputElement;
    if (done || !e.isTrusted || !FIELDS.has(target.name)) return;
    if (counter.note(target.name, valueOf(target.name))) { done = true; pending = true; if (inView) reveal(); }
  };
  form.addEventListener('change', onInput);
  form.addEventListener('focusin', (e) => { if (!el?.contains(e.target as Node)) lastField = e.target as HTMLElement; });
  return {
    seed,
    /** Eine Änderung, die nicht als change-Ereignis ankommt (Pfeiltasten springen per Skript zur nächsten Preisstufe). */
    note(name: string, trusted: boolean) { onInput({ isTrusted: trusted, target: { name } } as unknown as Event); },
    /** Logo aus dem Konfigurator angehängt: diese Anfrage kommt von dort. */
    skip() { done = true; pending = false; write('skip'); close(); },
    /** Weiter zum zweiten Schritt: die Show steht, ein wartender Hinweis entfällt. */
    settle() { pending = false; },
  };
}
