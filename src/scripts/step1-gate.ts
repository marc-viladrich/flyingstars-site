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
// Runde 6b (Marc, 15.12.2026: „Formular Schritt für Schritt“): innerhalb dieses Bereichs dasselbe Muster ein zweites Mal.
// Zuerst steht nur „Wie viele Drohnen möchtet ihr?“ mit Preis; Design-Mitsprache, Extras und Logo-Anhang warten in
// [data-step1-rest] und gleiten auf, sobald eine Drohnenzahl festgelegt ist: getippt (nach kurzer Pause oder beim
// Verlassen), per Pfeiltaste oder Spinbutton gestept, mit Enter bestätigt (leeres Feld übernimmt dann den Platzhalter) oder
// von außen gekommen (Adresse, gespeicherter Zustand, Konfigurator, Paketkarte, Logo), oder „Noch nicht festgelegt“
// angekreuzt (Runde 7). Der Platzhalter allein zählt nicht.
// Steht die Zahl schon, wenn der erste Bereich aufgeht, öffnet der zweite im selben Zug ohne eigene Bewegung (kein
// zweites Aufgleiten, kein Flackern). Beide Bereiche liegen unter dem Tipp-Punkt, oberhalb verschiebt sich nichts.
// Bildschirmleser: der Fokus bleibt im Feld, der nächste Tab-Halt ist die Design-Mitsprache; eine höfliche Ansage
// („Darunter: Design-Mitsprache und Extras.“) meldet den neuen Abschnitt, nur wenn er durch eine Eingabe aufgeht.
//
// Ohne JavaScript ist alles sichtbar: erst die Klasse has-step1-gate am Formular klappt den Bereich zu (InquiryFormStyles).
// Zugeklappt ist er inert (kein Tab-Halt auf unsichtbaren Feldern). Während er aufgleitet, schneidet overflow: hidden den
// Inhalt; danach (is-settled) ist er sichtbar, damit aufsteigende Beträge (+900 €) und der Hinweis über den Extras nie
// abgeschnitten werden.

const OPENING_PARAMS = ['drohnen', 'stufe', 'extras', 'paket', 'art'];
const reveals = new WeakMap<HTMLFormElement, (instant?: boolean) => void>();
const rechecks = new WeakMap<HTMLFormElement, (instant?: boolean) => void>();

/** Öffnet die letzten Angaben von Schritt 1 ganz, also auch Design-Mitsprache und Extras (Logo-Anhang, Paketkarte, Stufe
 * aus der Preistabelle: sie bringen ihre Show mit). */
export function revealStep1More(form: HTMLFormElement, instant = false) { reveals.get(form)?.(instant); }
/** Prüft erneut, ob Anlass, Ort und Datum stehen und ob eine Drohnenzahl festgelegt ist: nach Werten, die ohne Ereignis
 * ins Formular kamen (contact.ts übernimmt Datum und Drohnenzahl aus dem gemeinsamen Zustand, z. B. „Über 6 Monate
 * Vorlauf“ in der Preistabelle trägt einen Tag ein, der Konfigurator eine Zahl). */
export function recheckStep1(form: HTMLFormElement, instant = false) { rechecks.get(form)?.(instant); }

/** Welche Bereiche von Schritt 1 offen stehen (reine Regel, src/scripts/formular-r6.test.mjs). `more` = Drohnenzahl,
 * `rest` = Design-Mitsprache, Extras, Logo. Eine Auswahl aus der Adresse öffnet beide; sonst öffnen Anlass, Ort und Datum
 * die Drohnenzahl, und eine festgelegte Drohnenzahl den Rest, aber nie vor der Drohnenzahl selbst. Was offen ist, bleibt
 * offen (das regelt step1Gate, nicht diese Funktion). */
export function step1Stages({ opening, answered, drones }: { opening: boolean; answered: boolean; drones: boolean }) {
  const more = opening || answered;
  return { more, rest: opening || (more && drones) };
}

/** Drohnenzahl festgelegt: das Feld hat einen Wert, oder der gemeinsame Zustand trägt genau den Startwert, der im Feld als
 * Platzhalter stehen bleibt (contact.ts markiert das mit data-drones-chosen), oder „Noch nicht festgelegt“ ist angekreuzt
 * (Runde 7: eine bewusste Wahl). Der Platzhalter allein zählt nicht. Dieselbe Regel öffnet Design-Mitsprache und Extras und
 * gibt „Weiter“ frei (contact.ts, Runde 7, Marc 15.12.2026: „erst enabled, wenn der User proaktiv eine Drohnenanzahl bestätigt
 * hat“). */
export const dronesChosen = (value: string, marked: boolean, open = false) => open || value.trim() !== '' || marked;

/** Ein Bereich, der aufgleitet (is-open) und danach ruht (is-settled); sofort, wenn instant oder ohne Bewegung. */
function stage(el: HTMLElement, motion: () => boolean) {
  let open = false, fallback = 0;
  const settle = () => { clearTimeout(fallback); el.classList.add('is-settled'); };
  return {
    isOpen: () => open,
    /** true, wenn der Bereich durch diesen Aufruf aufging */
    reveal(instant = false) {
      if (open) return false;
      open = true;
      el.inert = false;
      if (instant || !motion()) { el.classList.add('is-open', 'is-settled'); return true; }
      el.classList.add('is-open');
      el.addEventListener('transitionend', function done(event) {
        if (event.target !== el || event.propertyName !== 'grid-template-rows') return;
        el.removeEventListener('transitionend', done); settle();
      });
      fallback = window.setTimeout(settle, 900); // falls kein transitionend kommt (Tab im Hintergrund)
      return true;
    },
  };
}

export function step1Gate(form: HTMLFormElement) {
  const more = form.querySelector<HTMLElement>('[data-step1-more]');
  if (!more || reveals.has(form)) return;
  const restEl = form.querySelector<HTMLElement>('[data-step1-rest]');
  const ort = form.querySelector<HTMLInputElement>('[name=ort]');
  const date = form.querySelector<HTMLInputElement>('[name=datum]');
  const dateOpen = form.querySelector<HTMLInputElement>('[data-date-open]');
  const drones = form.querySelector<HTMLInputElement>('[name=drohnen]');
  const dronesOpen = form.querySelector<HTMLInputElement>('[data-drones-open]');
  const say = form.querySelector<HTMLElement>('[data-step-label]');
  const motion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches && !document.documentElement.classList.contains('motion-paused');
  /** Ort zählt beim Tippen ab zwei Zeichen, nach dem Verlassen des Felds ab einem. */
  const answered = (typingOrt = false) => Boolean(form.querySelector('input[name=anlass]:checked'))
    && (ort?.value.trim().length ?? 0) >= (typingOrt ? 2 : 1)
    && Boolean(dateOpen?.checked || date?.value);
  const chosen = () => drones ? dronesChosen(drones.value, drones.hasAttribute('data-drones-chosen'), Boolean(dronesOpen?.checked)) : true;

  const first = stage(more, motion);
  const rest = restEl ? stage(restEl, motion) : undefined;
  let typingTimer = 0, dronesTimer = 0;
  /** Zweiter Bereich: geht er durch eine Eingabe auf, hört ein Bildschirmleser davon (der Fokus bleibt im Feld). */
  const openRest = (instant = false) => {
    clearTimeout(dronesTimer);
    if (rest?.reveal(instant) && !instant && say && restEl?.dataset.revealMsg) say.textContent = restEl.dataset.revealMsg;
  };
  /** Beide Bereiche nach der Regel öffnen; steht die Drohnenzahl schon, öffnet der Rest im selben Zug ohne eigene Bewegung. */
  const sync = (instant = false, typingOrt = false, opening = false) => {
    const next = step1Stages({ opening, answered: first.isOpen() || answered(typingOrt), drones: chosen() });
    if (next.more && !first.isOpen()) {
      clearTimeout(typingTimer);
      first.reveal(instant);
      if (next.rest) rest?.reveal(true);
      return;
    }
    if (next.rest) openRest(instant);
  };
  reveals.set(form, (instant = false) => sync(instant, false, true));
  rechecks.set(form, (instant = false) => sync(instant, document.activeElement === ort));

  form.classList.add('has-step1-gate');
  const params = new URLSearchParams(location.search);
  if (OPENING_PARAMS.some((key) => params.get(key))) { sync(true, false, true); return; }
  sync(true);
  if (!first.isOpen()) more.inert = true;
  if (restEl && !rest?.isOpen()) restEl.inert = true;
  if (first.isOpen() && rest?.isOpen()) return;

  // Ort beim Tippen erst nach einer kurzen Pause (nicht mitten in „Be…“), beim Verlassen sofort. Die Drohnenzahl genauso:
  // getippt nach einer Pause (nicht schon bei der „1“ von 150), gestept (Pfeiltaste, Spinbutton: kein Tippen) sofort.
  const check = () => sync(false, document.activeElement === ort);
  form.addEventListener('input', (event) => {
    if (rest?.isOpen()) return;
    const target = event.target as HTMLInputElement, name = target.name;
    if (name === 'ort' && !first.isOpen()) { clearTimeout(typingTimer); typingTimer = window.setTimeout(check, 450); }
    else if (name === 'datum' && !first.isOpen()) check();
    else if (name === 'drohnen' && first.isOpen()) {
      clearTimeout(dronesTimer);
      const typed = event instanceof InputEvent && Boolean(event.inputType);
      if (typed) dronesTimer = window.setTimeout(check, 450); else check();
    }
  });
  form.addEventListener('change', (event) => {
    if (rest?.isOpen()) return;
    const name = (event.target as HTMLInputElement).name;
    if (name === 'anlass' || name === 'ort' || name === 'datum' || name === 'datum-offen' || name === 'drohnen' || name === 'drohnen-offen') check();
  });
  ort?.addEventListener('blur', () => { if (!first.isOpen()) check(); });
  // Enter im Drohnenfeld bestätigt die Zahl, solange der Rest noch zu ist; ein leeres Feld übernimmt den Platzhalter. Das
  // Formular geht dabei nicht weiter (sonst spränge Enter über Design-Mitsprache und Extras hinweg in Schritt 2).
  drones?.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || !first.isOpen() || rest?.isOpen() !== false) return;
    event.preventDefault();
    if (!drones.value.trim() && drones.placeholder) {
      drones.value = drones.placeholder;
      drones.dispatchEvent(new Event('input', { bubbles: true }));
    }
    drones.dispatchEvent(new Event('change', { bubbles: true }));
  });
  // vom Browser wiederhergestellte Eingaben (Neuladen, Zurück im Verlauf)
  window.addEventListener('pageshow', () => sync(true));
}
