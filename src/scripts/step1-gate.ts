// Anfrage, Schritt 1 (Runde 6, Marc 13.12.2026: „ich fänds besser, wenn die 3 letzten Felder erst angezeigt und smoothly
// animiert werden, nachdem die ersten drei ausgefüllt wurden“). Anlass, Ort und Datum stehen sofort da; Drohnenzahl,
// Design-Mitsprache, Extras (und ein Logo-Anhang) warten in [data-step1-more] und gleiten auf, sobald die drei beantwortet sind,
// schon mit dem, was Preistabelle oder Konfigurator vorher eingestellt haben (contact.ts füllt sie, auch solange sie zu sind).
//
// Sofort offen, ohne Animation:
// - die Adresse trägt eine Auswahl, die ein Knopf ausdrücklich ins Formular mitnimmt (?drohnen=, ?stufe=, ?extras=, alte
//   ?paket=/?art=-Links): „Mit dieser Show anfragen“ verspricht, die Show im Formular wiederzufinden;
// - Anlass, Ort und Datum stehen schon beim Laden (Zurück im Verlauf, wiederhergestellte Eingaben).
// Ein Logo-Anhang und die Paketkarten der Startseite öffnen über revealStep1More (contact.ts). Einmal offen, bleibt es offen,
// auch wenn jemand den Ort leert, um eine andere Stadt zu tippen.
//
// Ohne JavaScript ist alles sichtbar: erst die Klasse has-step1-gate am Formular klappt den Bereich zu (InquiryFormStyles).
// Zugeklappt ist er inert (kein Tab-Halt auf unsichtbaren Feldern). Während er aufgleitet, schneidet overflow: hidden den
// Inhalt; danach (is-settled) ist er sichtbar, damit aufsteigende Beträge (+900 €) und der Hinweis über den Extras nie
// abgeschnitten werden.

const OPENING_PARAMS = ['drohnen', 'stufe', 'extras', 'paket', 'art'];
const reveals = new WeakMap<HTMLFormElement, (instant?: boolean) => void>();
const rechecks = new WeakMap<HTMLFormElement, (instant?: boolean) => void>();

/** Öffnet die letzten Angaben von Schritt 1 (Logo-Anhang, Paketkarte). */
export function revealStep1More(form: HTMLFormElement, instant = false) { reveals.get(form)?.(instant); }
/** Prüft erneut, ob Anlass, Ort und Datum stehen: nach Werten, die ohne Ereignis ins Formular kamen (contact.ts übernimmt
 * das Datum aus dem gemeinsamen Zustand, z. B. „Über 6 Monate Vorlauf“ in der Preistabelle trägt einen Tag ein). */
export function recheckStep1(form: HTMLFormElement, instant = false) { rechecks.get(form)?.(instant); }

export function step1Gate(form: HTMLFormElement) {
  const more = form.querySelector<HTMLElement>('[data-step1-more]');
  if (!more || reveals.has(form)) return;
  const ort = form.querySelector<HTMLInputElement>('[name=ort]');
  const date = form.querySelector<HTMLInputElement>('[name=datum]');
  const dateOpen = form.querySelector<HTMLInputElement>('[data-date-open]');
  const motion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches && !document.documentElement.classList.contains('motion-paused');
  /** Ort zählt beim Tippen ab zwei Zeichen, nach dem Verlassen des Felds ab einem. */
  const answered = (typingOrt = false) => Boolean(form.querySelector('input[name=anlass]:checked'))
    && (ort?.value.trim().length ?? 0) >= (typingOrt ? 2 : 1)
    && Boolean(dateOpen?.checked || date?.value);

  let open = false, fallback = 0, typingTimer = 0;
  const settle = () => { clearTimeout(fallback); more.classList.add('is-settled'); };
  const reveal = (instant = false) => {
    if (open) return;
    open = true; clearTimeout(typingTimer);
    more.inert = false;
    if (instant || !motion()) { more.classList.add('is-open', 'is-settled'); return; }
    more.classList.add('is-open');
    more.addEventListener('transitionend', function done(event) {
      if (event.target !== more || event.propertyName !== 'grid-template-rows') return;
      more.removeEventListener('transitionend', done); settle();
    });
    fallback = window.setTimeout(settle, 900); // falls kein transitionend kommt (Tab im Hintergrund)
  };
  reveals.set(form, reveal);
  rechecks.set(form, (instant = false) => { if (!open && answered(document.activeElement === ort)) reveal(instant); });

  form.classList.add('has-step1-gate');
  const params = new URLSearchParams(location.search);
  if (OPENING_PARAMS.some((key) => params.get(key))) { reveal(true); return; }
  if (answered()) { reveal(true); return; }
  more.inert = true;

  // Ort beim Tippen erst nach einer kurzen Pause (nicht mitten in „Be…“), beim Verlassen sofort
  const check = () => { if (!open && answered(document.activeElement === ort)) reveal(); };
  form.addEventListener('input', (event) => {
    if (open) return;
    const name = (event.target as HTMLInputElement).name;
    if (name === 'ort') { clearTimeout(typingTimer); typingTimer = window.setTimeout(check, 450); }
    else if (name === 'datum') check();
  });
  form.addEventListener('change', (event) => {
    if (open) return;
    const name = (event.target as HTMLInputElement).name;
    if (name === 'anlass' || name === 'ort' || name === 'datum' || name === 'datum-offen') check();
  });
  ort?.addEventListener('blur', () => { if (!open && answered()) reveal(); });
  // vom Browser wiederhergestellte Eingaben (Neuladen, Zurück im Verlauf)
  window.addEventListener('pageshow', () => { if (!open && answered()) reveal(true); });
}
