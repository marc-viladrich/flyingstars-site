import { revealPanel } from './ui-motion';
import { logoInquiryReady, getLogoInquiry } from './logo-inquiry.mjs';
import { logoInquiryForm } from './logo-inquiry-form';
import {parseInquiry,inquiryEstimate,includedExtra,FEEDBACK_MAX,VARIABLE_EXTRAS,EXTRA_AMOUNTS,INDOOR_DRONES,fitDrones,indoorSwitch,tierIncludes,extraState,occasionExtras,dronesRange} from '../content/inquiry.mjs';
import {contact as CONTACT} from '../content/contact.mjs';
import { t } from '../i18n/ui.mjs';
import { INQUIRY_REF_KEY, INQUIRY_THREAD_KEY, INQUIRY_FOLLOWUP_KEY } from '../content/inquiry-source.mjs';
import { localizedHref, localeFromPath, formatNumber, localeFormat } from '../i18n/routing.mjs';
import { sendForm, SendError, setFieldError, clearErrorsOnInput } from './form-contract';
import { DRONES_MIN, DRONES_MAX, DRONES_START, DRONES_STEP, PRICE_MODEL, bookingDay, dateTerms, dronesForPackage, earlyBasis } from '../content/price-model.mjs';
import { loadShowState, updateShowState, clearShowState, type ShowState } from './show-state.mjs';
import { discountBadge, dateHint } from './discount-label';
import { startingPrice, money } from '../lib/price.mjs';
import { counter, recalcPulse } from './count-to.js';
import { contactTurnstile } from './contact-turnstile';
import { sendProgress, setSendLabel } from './send-progress';
import { confirmLead } from './lead-handoff';
import { dateCalendar, isoDay } from './date-field';
import { unsureHint } from './unsure-hint';
import { revealStep1More, recheckStep1, dronesChosen } from './step1-gate';
import { scrollToInquiry } from './inquiry-anchor';
import { stepDrones, spinStep, spinDirection } from './drones-step.mjs';
let selectPackage: ((name: string) => void) | undefined;
export function pickPackage(name: string) { selectPackage?.(name); }
const form = document.querySelector<HTMLFormElement>('#inquiry-form');
if (form) {
  const logoInquiry = logoInquiryForm(form);
  const steps = [...form.querySelectorAll<HTMLFieldSetElement>('[data-step]')];
  const status = form.querySelector<HTMLElement>('[data-form-status]')!;
  const label = form.querySelector<HTMLElement>('[data-step-label]')!;
  const marks = [...form.querySelectorAll<HTMLElement>('.ask-steps span')];
  // Nur Laufzeit im Browser, kein Cookie/Storage. Ohne JS fehlt das Feld bewusst.
  const started = document.createElement('input');
  started.type = 'hidden'; started.name = 'form-duration';
  let opened = performance.now();
  const restartTimer = () => { opened = performance.now(); started.value = ''; };
  restartTimer(); form.append(started);
  const locale = localeFromPath(location.pathname);
  // Labor (nur Dev-Server, im Build entfernt): ?ts=ok|klick|fehler nimmt Cloudflares Testschlüssel, ?mock=<ms>[,fehler]
  // ersetzt den Versand durch eine Attrappe, ?vorab=aus|sofort|<ms> stellt die stille Vorab-Prüfung ein. docs/sende-ablauf.md
  const lab = import.meta.env.DEV ? new URLSearchParams(location.search) : undefined;
  const slot = form.querySelector<HTMLElement>('[data-turnstile]')!;
  if (lab) {
    const key = { ok: '1x00000000000000000000AA', klick: '3x00000000000000000000FF', fehler: '2x00000000000000000000AB' }[lab.get('ts') ?? ''];
    if (key) slot.dataset.turnstile = key;
  }
  const submitButton = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
  const backButton = form.querySelector<HTMLButtonElement>('[data-back]');
  const progress = sendProgress(form, submitButton);
  // Verlangt Cloudflare beim Senden eine sichtbare Bestätigung, bleibt der Fortschritt stehen und ein Satz sagt, was fehlt
  const turnstile = contactTurnstile(slot, locale, { interactive: (open) => {
    if (!progress.active) return;
    progress.phase(open ? 'wait' : 'check'); status.textContent = open ? t('contact.confirmCheck') : '';
  } });
  let step = 0;
  const show = (index: number, focus = true) => {
    const direction = index - step;
    step = index;
    steps.forEach((fieldset, i) => { fieldset.hidden = i !== index; });
    marks.forEach((mark, i) => mark.classList.toggle('on', i <= index));
    form.classList.toggle('is-2', index === 1);
    if (direction) revealPanel(steps[index], direction * 10, 0);
    turnstile?.showStep(index);
    if (focus) label.textContent = t('contact.stepValueOfValue', { v0: index + 1, v1: steps.length });
    if (focus) steps[index].querySelector<HTMLInputElement>('input,select,textarea')?.focus();
  };
  // Datum: Pflicht, außer „Noch nicht festgelegt“ ist angekreuzt (ohne JS bleibt es freiwillig)
  const date = form.querySelector<HTMLInputElement>('[name=datum]');
  const dateOpen = form.querySelector<HTMLInputElement>('[data-date-open]');
  const syncDate = () => {
    if (!date || !dateOpen) return;
    date.required = !dateOpen.checked; date.disabled = dateOpen.checked; calendar?.sync();
    if (dateOpen.checked) { date.value = ''; date.removeAttribute('aria-invalid'); const e = form.querySelector<HTMLElement>('[data-err-for="datum"]'); if (e) e.textContent = ''; }
  };
  // Frühbucher-Grenze im Kalender: bei Indoor gilt der Rabatt unabhängig von der Drohnenzahl (earlyBasis, Runde 6)
  const calendar = date ? dateCalendar(date, locale, () => earlyBasis(showDrones(), { indoor: indoorOn() })) : undefined;
  if (date) date.min = isoDay(bookingDay());
  dateOpen?.addEventListener('change', syncDate); syncDate();
  const validate = (container: Element) => {
    if (container.contains(dronesInput)) commit(); // eine noch nicht übernommene Drohnenzahl erst korrigieren, dann prüfen
    const fields = [...container.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input,select,textarea')];
    let first: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | undefined;
    fields.forEach((field) => {
      const valid = field.checkValidity();
      setFieldError(form, field.name, valid ? '' : field.type === 'radio' ? field.dataset.msg || t('contact.pleaseChooseAnOccasion') : field.validity.tooLong ? t('contact.shortenInput') : field.type === 'email' && field.value ? t('contact.pleaseEnterAValidEmailAddress') : field.validity.rangeUnderflow && field.dataset.msgPast ? field.dataset.msgPast : field.dataset.msg || t('contact.pleaseFillInThisField'));
      if (!valid) first ||= field;
    });
    first?.focus();
    return !first;
  };
  form.noValidate = true;
  form.querySelectorAll<HTMLElement>('.ask-steps').forEach((element) => { element.hidden = false; });
  form.querySelector<HTMLElement>('[data-next]')?.removeAttribute('hidden');
  form.querySelector('[data-next]')?.addEventListener('click', () => next());
  form.querySelector('[data-back]')?.addEventListener('click', () => show(0));
  clearErrorsOnInput(form);
  const params = new URLSearchParams(location.search);
  const prefill=parseInquiry(params);
  const comparison = params.get('anliegen') === 'vergleich';
  // Runde 8 (Marc, 03.12.2026): wer viel herumprobiert, bekommt einmal je Sitzung den Hinweis auf den Konfigurator; nicht,
  // wer schon von dort kommt (der Konfigurator schickt immer die Zusammenfassung `show` mit)
  const hint = unsureHint(form, { fromConfigurator: params.has('show') });
  // Preismodell 2027 (12.12.2026): die Drohnenzahl als letztes Feld der Show, darunter Design-Mitsprache und Extras. Daneben
  // der günstigste Preis vor der Terminwahl, danach der Tagespreis, jeweils zuzüglich fester Extras.
  // Marc, 12.12.2026: kein Budgetfeld und keine Obergrenze. Unter 100 wird beim Verlassen des Felds angehoben; über
  // DRONES_MAX bleibt die Zahl stehen, mit ruhigem Hinweis „Großshow“, und der Preis rechnet linear weiter.
  // Runde 3 (13.12.2026): Drohnenzahl, Stufe, Datum, Extras und Feedbackschleifen sind ein gemeinsamer Zustand mit
  // Paketwahl und Konfigurator (show-state.mjs, gespeichert bis zum Versand). Vorrang beim Laden: Adresse (?drohnen=,
  // ?stufe=, ?extras=, alte ?paket=/?art=-Links über parseInquiry), dann Gespeichertes, dann der Konfigurator.
  const dronesInput = form.querySelector<HTMLInputElement>('[name=drohnen]')!;
  const dronesNote = form.querySelector<HTMLElement>('#f-drohnen-note')!;
  const priceEl = form.querySelector<HTMLElement>('[data-drones-price]')!;
  const priceBox = priceEl.closest<HTMLElement>('.drones-price')!;
  const dealEl = form.querySelector<HTMLElement>('[data-drones-deal]');
  const badgeEl = form.querySelector<HTMLElement>('[data-drones-badge]');
  const priceNoteEl = form.querySelector<HTMLElement>('[data-price-note]');
  const tierInputs = [...form.querySelectorAll<HTMLInputElement>('[name=stufe]')];
  const extraInputs = [...form.querySelectorAll<HTMLInputElement>('[name=extras]')];
  const feedbackInput = extraInputs.find((input) => input.value === 'feedback');
  const shown$ = (n: number) => money(n, locale);
  // Runde 4 (Marc, 13.12.2026): „Kassen-Moment“ beim Antippen eines Extras mit festem Betrag, einer Feedbackschleife oder
  // einer Design-Stufe: über dem Chip steigt der Betrag der Änderung auf und verblasst (+900 € warm, −900 € kühl). Listenwert
  // wie auf dem Chip, ohne Rabatt. Nur mit Bewegung; für Bildschirmleser stumm (der Preis daneben ist die Live-Region).
  // Waagrecht in die Formular-Box geklemmt (kein seitliches Scrollen auf 320 px), entfernt nach animationend.
  const deltaMotion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches && !document.documentElement.classList.contains('motion-paused');
  // Indoor (Runde 7): der Preis bleibt „ab 15.000 €*“, Paket, Extras und Termin ändern ihn nicht, also auch kein Kassen-Moment
  const floatDelta = (anchor: Element | null | undefined, amount: number) => {
    if (!amount || !anchor || !deltaMotion() || indoorOn()) return;
    const within = anchor.closest('.cal') ?? form; // im Kalender in dessen Fläche geklemmt (overflow: auto schneidet sonst)
    const el = document.createElement('i');
    el.className = `price-delta ${amount > 0 ? 'is-up' : 'is-down'}`;
    el.setAttribute('aria-hidden', 'true');
    el.textContent = `${amount > 0 ? '+' : '−'}${shown$(Math.abs(amount))}`;
    anchor.append(el);
    const box = within.getBoundingClientRect(), r = el.getBoundingClientRect();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const shift = r.left < box.left ? box.left - r.left : r.right > box.right ? box.right - r.right : 0;
    if (shift) el.style.setProperty('--dx', `${(shift / rem).toFixed(3)}rem`);
    const done = () => el.remove();
    el.addEventListener('animationend', done, { once: true });
    window.setTimeout(done, 1400);
  };
  const extraCost = (id: string, tier: string) => includedExtra(id, tier) ? 0 : (EXTRA_AMOUNTS as Record<string, number>)[id] ?? 0;
  // Runde 5 (Marc, 15.12.2026): Was das Paket enthält, ist im Formular angehakt (Paketfarbe, gesperrt); was jemand selbst
  // gewählt hat, steht in `own`. Preis, gemeinsamer Zustand und Versand gehen allein von `own` aus.
  const own = new Set<string>();
  // Runde 6 (Marc, 15.12.2026): Extras, die der Anlass gesetzt hat (Anlass Indoor → Extra Indoor), und solche, die der Anlass
  // gerade sperrt (occasionExtras in inquiry.mjs); beide sind Teil von `own` und kosten wie selbst gewählte
  let autoExtras: string[] = [], lockedExtras: string[] = [];
  const occasionInputs = [...form.querySelectorAll<HTMLInputElement>('[name=anlass]')];
  const occasionNow = () => occasionInputs.find((input) => input.checked)?.value ?? null;
  const occasionName = () => occasionInputs.find((input) => input.checked)?.nextElementSibling?.textContent?.trim() ?? '';
  let beforeIndoor: string | undefined; // Feldinhalt vor der Wahl von Indoor (indoorSwitch)
  const ownList = () => extraInputs.filter((input) => input.value !== 'feedback' && own.has(input.value)).map((input) => input.value);
  const tierCost = (tier: string, rounds: number) => {
    const design = PRICE_MODEL.tiers.find((x) => x.id === tier)?.surcharge ?? 0;
    return ownList().reduce((sum, id) => sum + extraCost(id, tier), design + rounds * EXTRA_AMOUNTS.feedback);
  };
  // Zwischenwerte des Zähllaufs auf volle 50 € wie im Konfigurator, der Endwert genau (Extras wie 490 € sind keine 50er).
  // Ohne Termin „ab …“, mit Termin der genaue Betrag.
  let target = 0, exact = false;
  const rounded = (v: number) => v === target ? v : Math.round(v / 50) * 50;
  const setPrice = counter(priceEl, { format: (v: number) => exact ? shown$(rounded(v)) : startingPrice(rounded(v), locale) });
  const typedDrones = () => { const n = Number(dronesInput.value); return dronesInput.value && Number.isFinite(n) && n > 0 ? Math.round(n) : undefined; };
  /** Indoor gewählt? Dann gilt dessen Drohnenspanne (show-extras.json indoor.drones, Runde 5). */
  const indoorOn = () => own.has('indoor');
  /** Richtwert bei leerem Feld: Indoor mit seiner kleinsten Zahl, sonst der Startwert (Platzhalter). */
  const startDrones = () => indoorOn() ? INDOOR_DRONES.min : DRONES_START;
  // „Noch nicht festgelegt“ unter dem Drohnenfeld (Runde 7, Marc 15.12.2026), dieselbe Komponente wie beim Datum: angekreuzt
  // ist das Feld ruhig gestellt (disabled, also nicht gesendet), die Anfrage meldet „Drohnenzahl offen“ (drohnen-offen=ja),
  // der Preis ist der Einstieg für die kleinste Zahl der Auswahl („ab …“). Die Zahl davor merkt sich das Formular
  // (beforeOpen) und gibt sie beim Abwählen zurück; der gemeinsame Zustand (Konfigurator, Paketwahl) bleibt unberührt.
  const dronesOpen = form.querySelector<HTMLInputElement>('[data-drones-open]');
  const openOn = () => Boolean(dronesOpen?.checked);
  let beforeOpen = '';
  /** Drohnenzahl für Preis und Frühbucher: die Eingabe oder der Richtwert; outdoor mindestens DRONES_MIN. Offen: die kleinste
   * Zahl der Auswahl (inquiryEstimate rechnet mit derselben). */
  const showDrones = () => {
    if (openOn()) return dronesRange(ownList()).min;
    const n = typedDrones() ?? startDrones(); return indoorOn() ? n : Math.max(DRONES_MIN, n);
  };
  // Runde 6 (Marc, 15.12.2026): ein Hinweis, kein Fehler: ruhige Hinweisfarbe mit Info-Icon wie die Zeile unter dem Datum
  const noteText = dronesNote.querySelector<HTMLElement>('[data-note-text]') ?? dronesNote;
  const note = (text: string) => { noteText.textContent = text; };
  const shownNumber = (n: number) => formatNumber(n, localeFormat(locale)); // 1.000 statt 1000
  /** Hinweis bei einer Großshow (über DRONES_MAX), sonst leer; eine Korrektur unter 100 überschreibt ihn in commit(). */
  const largeNote = () => { const n = typedDrones(); note(n !== undefined && n > DRONES_MAX && !indoorOn() ? t('contactform.dronesLargeShow', { n: shownNumber(n) }) : ''); };
  const indoorNote = () => t('contactform.dronesIndoor', { min: shownNumber(INDOOR_DRONES.min), max: shownNumber(INDOOR_DRONES.max) });
  // Kurzes Aufleuchten beim Neurechnen, damit man sieht: das ändert den Preis (ohne Bewegung: nur der neue Wert). Derselbe
  // Moment am Saison-Aufpreis im Kalender (Runde 6, date-calendar.ts): recalcPulse aus count-to.js.
  const flash = () => recalcPulse(priceBox);
  // Extras nach Aufwand (Marc, 12.12.2026: „unmissverständlich sichtbar, dass das nicht kostenlos ist“): „*“ am Preis, beim
  // Zuschalten ein kurzes Leuchten (nur mit Bewegung, CSS). Welche es sind, sagt die Fußzeile unter dem Preis (Runde 7, Marc
  // 15.12.2026: „netto zzgl. Anfahrt“, darunter „* Express nach Aufwand“). Indoor (Runde 7): „ab 15.000 €*“ mit „* Wir
  // kalkulieren jedes Paket individuell“; das schließt Extras nach Aufwand ein, darum dann nur dieser eine Satz.
  const NOTE_EXTRA: Record<string, string> = { express: t('contactform.noteExtra.express'), international: t('contactform.noteExtra.international') };
  let variableCount = 0, variablePulse = 0;
  const syncVariable = (variable: string[], individual = false) => {
    const marks = variable.length + (individual ? 1 : 0), on = marks > 0, grew = marks > variableCount;
    variableCount = marks;
    priceBox.classList.toggle('has-variable', on);
    if (priceNoteEl) {
      const base = t('showconfigurator.priceNote');
      const names = VARIABLE_EXTRAS.filter((id) => variable.includes(id)).map((id) => NOTE_EXTRA[id] ?? id);
      const text = individual ? t('contactform.priceNoteIndividual')
        : names.length < 2 ? t('contactform.priceNoteOne', { a: names[0] ?? '' }) : t('contactform.priceNoteTwo', { a: names[0], b: names[1] });
      const star = document.createElement('span');
      star.className = 'note-star'; star.setAttribute('aria-hidden', 'true'); star.textContent = '*';
      const more = document.createElement('span');
      more.className = 'note-more'; more.append(star, '\u00a0' + text);
      // vorgelesen als „netto zzgl. Anfahrt. Express nach Aufwand“ (der Stern ist stumm)
      priceNoteEl.replaceChildren(base);
      if (on) priceNoteEl.append(Object.assign(document.createElement('span'), { className: 'sr-only', textContent: '. ' }), more);
    }
    if (grew) {
      priceBox.classList.remove('is-variable-on'); void priceBox.offsetWidth; priceBox.classList.add('is-variable-on');
      clearTimeout(variablePulse); variablePulse = window.setTimeout(() => priceBox.classList.remove('is-variable-on'), 1200);
    } else if (!on) priceBox.classList.remove('is-variable-on');
  };
  // In der Anfrage genügt der rabattierte Betrag mit dem aktuellen Nachlass.
  let shownDiscount = 0, cheer = 0;
  const syncDeal = (pct: number) => {
    if (!dealEl || !badgeEl) return;
    dealEl.hidden = pct === 0;
    priceBox.classList.toggle('has-deal', pct > 0);
    priceBox.classList.toggle('is-capped', pct > 0);
    if (pct > 0) badgeEl.textContent = discountBadge(locale);
    if (pct !== shownDiscount && pct > 0) {
      priceBox.classList.remove('is-cheer'); void priceBox.offsetWidth; priceBox.classList.add('is-cheer');
      clearTimeout(cheer); cheer = window.setTimeout(() => priceBox.classList.remove('is-cheer'), 1200);
    }
    shownDiscount = pct;
  };
  const selectedTier = () => tierInputs.find((input) => input.checked)?.value ?? 'freie-hand';
  // Paketname aus dem gerenderten Label: lokalisiert, ohne dynamischen UI-Schlüssel
  const tierName = (tier: string | null) => form.querySelector<HTMLInputElement>(`[name=stufe][value="${tier}"]`)?.nextElementSibling?.firstChild?.textContent?.trim() ?? '';
  let feedbackCount = 0;
  const quoteFor = (day: string | null) => {
    const picked = ownList();
    return inquiryEstimate(showDrones(), picked, { tier: selectedTier(), date: day, feedbackCount, open: openOn() });
  };
  const syncPrice = () => {
    // exact: Termin bekannt, Zahl festgelegt, nicht Indoor; sonst „ab …“ (Indoor immer „ab 15.000 €*“, Runde 7)
    const { amount, discount, variable, exact: nextExact, individual } = quoteFor(date && !date.disabled ? date.value : null);
    syncVariable(variable, individual);
    syncDeal(discount);
    syncDiscount(); // Frühbucher hängt auch an der Drohnenzahl (ab discounts.early.minDrones)
    syncNext();
    if (amount === target && nextExact === exact) return;
    const first = target === 0;
    exact = nextExact; target = amount; setPrice(amount);
    if (!first) flash();
  };
  /** Getippte Drohnenzahl übernehmen: unter 100 anheben, nach oben offen; mit Indoor in dessen Spanne (fitDrones). */
  const commit = () => {
    const n = typedDrones();
    if (n === undefined) { note(''); syncPrice(); return; }
    const { drones: next, note: why } = fitDrones(n, ownList());
    if (String(next) !== dronesInput.value) dronesInput.value = String(next);
    if (why === 'indoor') note(indoorNote());
    else if (why === 'min') note(t('contactform.dronesMin', { n: shownNumber(next) }));
    else largeNote();
    setFieldError(form, 'drohnen', '');
    syncPrice();
  };
  /** Drohnenzahl im Feld an alle melden (Paketwahl, Konfigurator), erst ab 100: „1“ und „15“ beim Tippen von 150 nicht. */
  const shareDrones = () => {
    const n = typedDrones();
    if (n === undefined) { if (!dronesInput.value) updateShowState({ drones: null }, 'form'); return; }
    if (n >= DRONES_MIN && n !== loadShowState().drones) updateShowState({ drones: n }, 'form');
  };
  /** Drohnenzahl von außen (Adresse, Logo, Paketkarte, Konfigurator, Paketwahl); zählt nicht als eigene Eingabe. Eine
   * ausdrücklich mitgebrachte Zahl hebt „Noch nicht festgelegt“ auf (Runde 7). */
  const setShow = ({ drones }: { drones?: number }) => {
    if (drones) { if (openOn()) setOpen(false, false); dronesInput.value = String(drones); commit(); }
    syncPrice();
  };
  /** Zahl aus dem gemeinsamen Zustand übernehmen, außer während jemand im Feld tippt. Der Startwert 200 bei leerem Feld
   * bleibt Platzhalter (Richtwert), der Preis ist derselbe. */
  const takeDrones = (value: unknown) => {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n) || n < DRONES_MIN || n === typedDrones() || document.activeElement === dronesInput) return;
    if (indoorOn()) { beforeIndoor = String(n); return; } // gilt wieder, sobald Indoor abgewählt ist
    if (openOn()) { beforeOpen = String(n); return; } // „Noch nicht festgelegt“ bleibt; die Zahl gilt beim Abwählen
    // Startwert bleibt Platzhalter; dass er gewählt ist, zählt trotzdem als festgelegte Zahl (step1-gate.ts, Runde 6b)
    if (!dronesInput.value && n === DRONES_START) { dronesInput.toggleAttribute('data-drones-chosen', true); syncNext(); return; }
    setShow({ drones: n });
  };
  /** „Noch nicht festgelegt“ an oder ab: Feld ruhig stellen und leeren (die Zahl merken) oder die gemerkte Zahl zurückgeben
   * und in die Spanne holen. `user`: Wahl im Formular (dann auch der Kassen-Moment des Preises). */
  function setOpen(on: boolean, user = true) {
    if (!dronesOpen) return;
    dronesOpen.checked = on;
    if (on && !dronesInput.disabled) { beforeOpen = dronesInput.value; dronesInput.value = ''; }
    else if (!on && dronesInput.disabled) { dronesInput.value = beforeOpen; beforeOpen = ''; }
    dronesInput.disabled = on;
    // offen: kein Vorschlag im ruhigen Feld, sonst stünde dort 200 neben dem Einstiegspreis für die kleinste Zahl
    dronesInput.placeholder = on ? '' : String(startDrones());
    setFieldError(form!, 'drohnen', '');
    if (on) note(''); else if (dronesInput.value) commit(); else largeNote();
    if (user) syncPrice();
  }
  dronesOpen?.addEventListener('change', () => { setOpen(dronesOpen.checked); hint.note('drohnen', true); });
  // „Weiter“ erst mit festgelegter Drohnenzahl (Runde 7, Marc 15.12.2026: „Das geht nicht. Der Button sollte erst enabled
  // werden, wenn der User proaktiv eine Drohnenanzahl bestätigt hat“). Festgelegt heißt dasselbe wie für das Aufdecken von
  // Design-Mitsprache und Extras (dronesChosen in step1-gate.ts): getippt, gestept, mit Enter bestätigt, von außen übernommen
  // oder „Noch nicht festgelegt“ angekreuzt. Gespeicherter Zustand oder Konfigurator mit Zahl: sofort frei.
  // Barrierearm: aria-disabled statt disabled. Der Knopf bleibt im Tab-Ablauf und sagt, warum er nicht weitergeht; ein
  // stummes disabled fiele für Tastatur und Bildschirmleser einfach weg. Ein Tipp prüft zuerst die sichtbaren Angaben
  // (Anlass, Ort, Datum melden ihre Fehler wie bisher); stehen die, erscheint unter dem Knopf ruhig „Bitte zuerst die
  // Drohnenzahl festlegen“ (Hinweisfarbe, kein Fehler). Tastatur-Fokus zeigt denselben Satz. Ohne JavaScript gibt es weder
  // Weiter noch Sperre, das Formular ist ganz offen und absendbar.
  const nextBtn = form.querySelector<HTMLButtonElement>('[data-next]');
  const nextHint = form.querySelector<HTMLElement>('[data-next-hint]');
  const dronesReady = () => dronesChosen(dronesInput.value, dronesInput.hasAttribute('data-drones-chosen'), openOn());
  function syncNext() {
    if (!nextBtn) return;
    if (dronesReady()) {
      nextBtn.removeAttribute('aria-disabled'); nextBtn.removeAttribute('aria-describedby');
      if (nextHint) nextHint.hidden = true;
    } else {
      nextBtn.setAttribute('aria-disabled', 'true');
      if (nextHint) nextBtn.setAttribute('aria-describedby', nextHint.id);
    }
  }
  const explainNext = () => { if (nextHint && !dronesReady()) nextHint.hidden = false; };
  function next() {
    if (!validate(steps[0])) return; // Anlass, Ort, Datum (und eine getippte Zahl) wie bisher
    if (!dronesReady()) { recheckStep1(form!); explainNext(); return; }
    show(1); hint.settle();
  }
  nextBtn?.addEventListener('focus', () => { if (document.documentElement.dataset.input !== 'pointer') explainNext(); });
  form.addEventListener('input', syncNext);
  form.addEventListener('change', syncNext);
  const initial = loadShowState();
  if (prefill.drohnen) { setShow({ drones: prefill.drohnen }); if (prefill.drohnen !== initial.drones) updateShowState({ drones: prefill.drohnen }, 'form'); }
  else if (initial.drones !== null) takeDrones(initial.drones);
  else if (form.dataset.cfgDrones) takeDrones(form.dataset.cfgDrones); // Konfigurator vor dem Laden dieses Moduls
  // Spinbutton und Mausrad (Runde 6, Marc 15.12.2026: „200 im Feld, Pfeil hoch landet bei 100“): ein leeres Feld zählt der
  // Browser von 0 aus und klemmt auf min. Runde 7 (Marc, 15.12.2026): Pfeilknöpfe zählen wie die Pfeiltasten in
  // Zehnerschritten (drones-step.mjs spinStep): 200 → 210/190, Indoor 20 → 30. Das Feld behält step="1" (getippte Zahlen
  // wie 205 bleiben gültig, auch ohne JavaScript); den Einerschritt des Browsers ersetzt dieser Hörer, bevor Preis und Zustand
  // ihn sehen (er steht vor den übrigen). Grundlage ist der Feldinhalt vor dem Klick (`before`), gedrückt gehalten zählt
  // jede Wiederholung weiter. Die Richtung kommt aus der Klickhälfte bzw. dem Rad. Getipptes (InputEvent mit inputType)
  // bleibt unberührt und beendet den Stepper.
  let spin: { dir: 1 | -1; at: number; before: string } | undefined;
  dronesInput.addEventListener('pointerdown', (e) => { spin = { dir: spinDirection(e.offsetY, dronesInput.clientHeight), at: performance.now(), before: dronesInput.value }; });
  dronesInput.addEventListener('wheel', (e) => { spin = e.deltaY ? { dir: e.deltaY < 0 ? 1 : -1, at: performance.now(), before: dronesInput.value } : undefined; }, { passive: true });
  dronesInput.addEventListener('input', (e) => {
    const typed = e instanceof InputEvent && Boolean(e.inputType);
    if (typed || !spin || !e.isTrusted || performance.now() - spin.at > 1500) { if (typed) spin = undefined; return; }
    dronesInput.value = String(fitDrones(spinStep(spin.before, startDrones(), spin.dir, DRONES_STEP), ownList()).drones);
    spin.before = dronesInput.value; spin.at = performance.now();
  });
  // Pfeiltasten und Bild-Tasten: in Zehnerschritten wie der Regler des Konfigurators (Bild ±100), bei leerem Feld vom
  // Platzhalter aus (200 → 210). Eintippen bleibt frei. Eine Taste beendet einen laufenden Spinbutton-Schritt.
  dronesInput.addEventListener('keydown', (e) => {
    const step = { ArrowUp: DRONES_STEP, ArrowDown: -DRONES_STEP, PageUp: 10 * DRONES_STEP, PageDown: -10 * DRONES_STEP }[e.key];
    if (!step) return;
    e.preventDefault(); spin = undefined;
    dronesInput.value = String(fitDrones(stepDrones(dronesInput.value, startDrones(), step, DRONES_STEP), ownList()).drones); // nach oben offen, auch über 1.500; Indoor 20–50
    largeNote(); syncPrice(); shareDrones();
    dronesInput.dispatchEvent(new Event('input', { bubbles: true })); // Himmel und Hinweis sehen die Änderung
    hint.note('drohnen', true);
  });
  dronesInput.addEventListener('input', (event) => { largeNote(); syncPrice(); if (event.isTrusted) shareDrones(); });
  dronesInput.addEventListener('change', () => { commit(); shareDrones(); });
  // Design-Mitsprache (Runde 3): wie die Chips der Paketwahl, Aufpreis im Preis
  let lastTier = 'freie-hand';
  let renderExtras = () => {}; // unten bei den Extras: enthaltene in Paketfarbe, gesperrt
  const applyTier = (id: string | null) => {
    for (const input of tierInputs) input.checked = input.value === (id ?? 'freie-hand');
    lastTier = selectedTier();
    renderExtras();
  };
  applyTier(prefill.stufe ?? initial.tier);
  tierInputs.forEach((input) => input.addEventListener('change', () => {
    const next = selectedTier();
    const state = updateShowState({ tier: next as ShowState['tier'] }, 'form');
    const change = tierCost(next, state.feedbackCount) - tierCost(lastTier, feedbackCount);
    floatDelta(input.closest('label'), change);
    applyTier(state.tier);
    takeExtras(state);
    syncPrice();
  }));

  // Zeile unter dem Datum (Runde 5, Marc 15.12.2026): nur Frühbucher für Termin und Drohnenzahl, sonst leer. Runde 7: nur
  // noch der Satz zur 150er-Grenze; der angewandte Rabatt steht als Chip am Preis und im Kalender-Fuß, den Saison-Aufpreis
  // zeigt der Kalender, die Bedingung die Kalenderlegende (discount-label.ts dateHint, calendar-model.ts).
  function syncDiscount() {
    const discountLine = form!.querySelector<HTMLElement>('[data-date-discount]');
    if (!discountLine) return;
    const text = dateHint(quoteFor(date && !date.disabled ? date.value : null), locale).map((part) => part.text).join(' · ');
    if (discountLine.textContent !== text) discountLine.textContent = text;
  }
  let shownDate: string | null = null, shownSurcharge = 0; // Termin, dessen Aufpreis zuletzt gezeigt wurde
  const takeDate = (state: ShowState) => {
    if (!date || dateOpen?.checked) return;
    if (state.date && !dateTerms(state.date).dated) { updateShowState({ date: null }, 'form'); return; }
    if (state.date) date.value = state.date;
    shownDate = state.date ?? null; shownSurcharge = state.date ? dateTerms(state.date).surcharge : 0; // ohne Kassen-Moment
    calendar?.sync();
  };
  // Kassen-Moment bei der Datumswahl (Marc, 14.12.2026): derselbe floatDelta wie bei Extras und Stufen, Betrag = Änderung
  // des Saisonaufpreises (erste Wahl Fr–So +800 €, Fr–So → Mo–Do −400 €, Nebensaison → Nebensaison nichts). Steigt über
  // dem gewählten Tag im offenen Kalender auf, sonst über dem Feld. Ein Wechsel des Frühbucherstatus zeigt der Badge-Cheer.
  const onDateEdit = () => {
    const value = date && !date.disabled && dateTerms(date.value).dated ? date.value : null;
    if (value !== loadShowState().date) updateShowState({ date: value }, 'form');
    if (value !== shownDate) {
      const surcharge = value ? dateTerms(value).surcharge : 0;
      const box = date?.closest('[data-date-box]');
      floatDelta(box?.querySelector('.cal td[aria-selected="true"] .cal-day') ?? box, surcharge - shownSurcharge);
      shownDate = value; shownSurcharge = surcharge;
    }
    syncDiscount(); syncPrice();
  };
  date?.addEventListener('input', onDateEdit); date?.addEventListener('change', onDateEdit);
  dateOpen?.addEventListener('change', onDateEdit);
  takeDate(initial);
  syncDiscount();
  recheckStep1(form, true); // ein Datum aus dem gemeinsamen Zustand zählt wie ein eingetragenes (step1-gate.ts)
  window.addEventListener('flyingstars:logo-inquiry', () => {
    // Das im Konfigurator angehängte Logo bringt seine Drohnenzahl mit (nur bei einem neuen Anhang)
    const shown = logoInquiry.takeShow();
    if (shown && Number.isFinite(shown.drones)) { setShow({ drones: shown.drones }); shareDrones(); hint.skip(); }
  });
  // ein Anhang aus dieser Sitzung (andere Seite, neu geladen): Angaben aus der Adresse gehen vor
  void logoInquiryReady.then(() => { const shown = logoInquiry.takeShow(); if (shown && Number.isFinite(shown.drones) && !prefill.drohnen) { setShow({ drones: shown.drones }); shareDrones(); hint.skip(); } });
  // Runde 4 (Marc, 13.12.2026): „Wollt ihr uns noch etwas mitteilen?“ bleibt leer für eigene Worte. Früher stand hier eine
  // Zusammenfassung aus dem Konfigurator (`show`, mit Drohnenzahl und Motiven) oder der Himmelstext (`text`); änderte man
  // danach die Zahl in Schritt 1, war der Entwurf veraltet. Alles Strukturierte reist in den eigenen Feldern (anlass, drohnen,
  // stufe, extras, feedbackschleifen, datum, ort, Logo-Anhang). Alte Links mit ?show=/?text= werden unten nur aus der Adresse
  // entfernt.
  // Paketkarten auf derselben Seite (Startseite): Klick setzt die Drohnenzahl des Pakets im Formular und springt hin, statt
  // zu /kontakt/
  selectPackage = (name) => {
    const drones = dronesForPackage(name);
    if (!drones) return;
    setShow({ drones }); shareDrones();
    show(0, false); revealStep1More(form); // die Paketkarte trägt ihre Show ins Formular (Runde 6)
    scrollToInquiry(); // gestapelt das Formular, nebeneinander die Section (inquiry-anchor.ts)
    history.replaceState(null, '', '#anfrage');
  };
  // Extras (Runde 5): im ersten Schritt bei der Show, eingeklappt hinter einem Knopf. Von der Preisseite gewählte Extras
  // (?extras=…) oder gespeicherte sind vorbelegt und offen. Ohne JavaScript ist das Feld offen. Runde 3 (13.12.2026): der
  // Knopf klappt auch wieder zu („Extras ausblenden“); zugeklappt nennt er die Zahl der gewählten („Extras anzeigen (2)“).
  // Runde 6 (Marc, 14.12.2026): Auf- und Zuklappen übernimmt dieselbe Mechanik wie die FAQ (details[data-disclosure], global.css
  // und details-disclosure.ts: Höhe und Deckkraft in beide Richtungen, Richtungswechsel mitten im Gleiten, reduzierte Bewegung).
  // Hier steht nur die Beschriftung; der Fokus bleibt auf dem Knopf (Disclosure-Muster).
  const extrasDetails = form.querySelector<HTMLDetailsElement>('details[data-show-extras]')!;
  const extrasAdd = form.querySelector<HTMLElement>('[data-extras-add]')!;
  // Ohne interpolate-size (WebKit) bleibt details beim Zuklappen bis zum Ende offen und trägt solange data-closing
  const extrasOpen = () => extrasDetails.open && !extrasDetails.hasAttribute('data-closing');
  const renderExtrasButton = () => {
    const open = extrasOpen(), count = own.size + (feedbackCount ? 1 : 0); // nur selbst gewählte, nicht die des Pakets
    const icon = document.createElement('span');
    icon.setAttribute('aria-hidden', 'true'); icon.textContent = open ? '−' : '+';
    extrasAdd.replaceChildren(icon, ` ${open ? t('contactform.hideExtras') : count ? t('contactform.showExtras', { n: count }) : t('contactform.addExtras')}`);
  };
  const setExtrasOpen = (open: boolean) => {
    if (extrasDetails.open !== open) extrasDetails.open = open;
    renderExtrasButton();
  };
  // Ruhend offen schneidet die Klapp-Fläche nichts ab (Fokusring der letzten Chipreihe, aufsteigender Betrag der
  // Feedbackschleife); während des Gleitens bleibt das clip aus global.css
  const extrasPanel = extrasDetails.querySelector<HTMLElement>(':scope > [data-disclosure-panel]')!;
  const gliding = () => extrasPanel.getAnimations().some((a) => a instanceof CSSTransition && a.transitionProperty === 'height');
  const settleExtras = () => extrasDetails.classList.toggle('is-settled', extrasOpen() && !gliding());
  extrasPanel.addEventListener('transitionrun', (e) => { if (e.target === extrasPanel && e.propertyName === 'height') extrasDetails.classList.remove('is-settled'); });
  for (const type of ['transitionend', 'transitioncancel'] as const) extrasPanel.addEventListener(type, (e) => { if (e.target === extrasPanel && e.propertyName === 'height') settleExtras(); });
  extrasDetails.addEventListener('toggle', () => { renderExtrasButton(); requestAnimationFrame(() => requestAnimationFrame(settleExtras)); });
  // der Klick schaltet erst nach allen Listenern um (natives details); die WebKit-Rückfallebene setzt data-closing sofort
  extrasAdd.addEventListener('click', () => { setTimeout(renderExtrasButton, 0); });
  // Feedbackschleife als Zähler (Runde 3): jeder Klick zählt eine weitere Schleife (+1 … +4), danach wieder aus; das kleine
  // × daneben setzt direkt auf null. Je Schleife PRICE_MODEL.extras.feedback (inquiry.mjs). Gesendet als Extra „feedback“
  // (wie bisher) und als Anzahl im Feld `feedbackschleifen`; ohne JavaScript bleibt es ein einfacher Schalter (eine Schleife).
  // Runde 5 (Marc, 15.12.2026: „inklusive“ ist schlecht): Der Chip nennt die Schleifen des Pakets („3 Feedbackschleifen“) und
  // steht in der Paketfarbe; jede weitere zählt als weißes „+1“ … „+4“ dahinter (renderFeedback).
  let setFeedback = (_n: number, _share = true) => {};
  let renderFeedback = () => {};
  if (feedbackInput) {
    const label = feedbackInput.closest('label')!, chip = label.querySelector('span')!;
    const wrap = document.createElement('div');
    wrap.className = 'fb-chip';
    label.before(wrap); wrap.append(label);
    // Textknoten statt <span>: jedes span in .chips bekommt sonst die Pill-Gestalt (global.css „.chips span“)
    const nameEl = document.createTextNode('');
    const countEl = document.createElement('b');
    countEl.className = 'fb-n'; countEl.setAttribute('aria-hidden', 'true');
    chip.replaceChildren(nameEl, countEl);
    const reset = document.createElement('button');
    reset.type = 'button'; reset.className = 'fb-x'; reset.hidden = true; reset.textContent = '×';
    reset.setAttribute('aria-label', t('contactform.feedbackReset'));
    wrap.append(reset);
    const field = document.createElement('input');
    field.type = 'hidden'; field.name = 'feedbackschleifen'; field.disabled = true;
    form.append(field);
    setFeedback = (n, share = true) => {
      feedbackCount = Math.min(FEEDBACK_MAX, Math.max(0, n));
      feedbackInput.checked = feedbackCount > 0;
      field.value = feedbackCount ? String(feedbackCount) : ''; field.disabled = feedbackCount === 0;
      countEl.textContent = feedbackCount ? `+${feedbackCount}` : '';
      wrap.classList.toggle('has-count', feedbackCount > 0);
      reset.hidden = feedbackCount === 0;
      renderFeedback();
      if (feedbackCount) { wrap.classList.remove('is-bump'); void wrap.offsetWidth; wrap.classList.add('is-bump'); }
      if (share && feedbackCount !== loadShowState().feedbackCount) updateShowState({ feedbackCount }, 'form');
      syncPrice(); renderExtrasButton();
    };
    renderFeedback = () => {
      const tier = selectedTier(), loops = tierIncludes(tier).feedbackLoops, included = Number.parseInt(loops, 10) > 0;
      nameEl.textContent = included ? t('contactform.feedbackChip', { n: loops }) : feedbackInput.dataset.short ?? '';
      label.classList.toggle('is-included', included);
      // ohne Zusatzrunden kein „zusätzlich 0“: dann nur Anzahl und Paket
      if (included) feedbackInput.setAttribute('aria-label', feedbackCount
        ? t('contactform.feedbackAria', { n: loops, tier: tierName(tier), extra: feedbackCount })
        : `${t('contactform.feedbackChip', { n: loops })} (${t('contactform.includedIn', { tier: tierName(tier) })})`);
      else feedbackInput.removeAttribute('aria-label');
    };
    // vor den übrigen change-Hörern: der Klick hat den Haken schon umgeschaltet, hier zählt er weiter
    const loop = EXTRA_AMOUNTS.feedback;
    feedbackInput.addEventListener('change', () => { const prev = feedbackCount; setFeedback((feedbackCount + 1) % (FEEDBACK_MAX + 1)); floatDelta(label, (feedbackCount - prev) * loop); });
    reset.addEventListener('click', () => { const prev = feedbackCount; setFeedback(0); floatDelta(label, -prev * loop); feedbackInput.focus({ preventScroll: true }); });
  }
  // Runde 5 (Marc, 15.12.2026): Extras, die das gewählte Paket enthält (price-model.json includedFrom), sind angehakt, gesperrt
  // und in der Farbe des Pakets (--tier-c); Bildschirmleser hören „im Paket … enthalten“. Wechselt das Paket, wechselt die
  // Farbe mit; enthält das neue Paket das Extra nicht, ist es wieder aus, außer es war selbst gewählt (dann weiß gewählt).
  // Nachtrag (Marc): die enthaltenen bilden eine eigene Gruppe mit gedämpfter Zwischenzeile, darunter „Weitere Extras“;
  // dasselbe Muster wie die Gruppen im Logo-Schaufenster (Trennzeile, global.css :is(.cfg-sc-divider, .chips-divider)). Nur der Paketwechsel ordnet um, und
  // die Pakete stehen über den Extras: was sich in der Höhe ändert, liegt unter dem Tipp-Punkt (Form-Scroll-Wächter).
  // Umordnen ohne Flugbahn: Chips, die die Gruppe wechseln, blenden kurz auf (is-regrouped, ohne Bewegung: gar nicht).
  const extrasChips = form.querySelector<HTMLElement>('[data-extras-field]');
  const extrasList = extrasChips?.querySelector<HTMLElement>('.chips') ?? null;
  const extrasOrder = extrasList ? [...extrasList.children] as HTMLElement[] : [];
  const divider = (text = '') => Object.assign(document.createElement('div'), { className: 'chips-divider', textContent: text });
  const headIncluded = divider(), headMore = divider(t('contactform.extrasMore'));
  for (const head of [headIncluded, headMore]) head.setAttribute('aria-hidden', 'true'); // jeder Chip sagt es selbst
  headIncluded.classList.add('chips-divider--top');
  const groupExtras = (tier: string) => {
    if (!extrasList) return;
    const isIncluded = (el: HTMLElement) => (el.matches('label') ? el : el.querySelector('label'))?.classList.contains('is-included') ?? false;
    const inc = extrasOrder.filter(isIncluded), more = extrasOrder.filter((el) => !isIncluded(el));
    headIncluded.textContent = t('contactform.includedIn', { tier: tierName(tier) });
    const next = inc.length ? [headIncluded, ...inc, ...(more.length ? [headMore, ...more] : [])] : more;
    if (next.length === extrasList.children.length && next.every((el, i) => extrasList.children[i] === el)) return;
    const animate = extrasList.dataset.grouped === '1'; // beim ersten Aufbau nichts aufblenden
    for (const el of extrasOrder) {
      const group = inc.includes(el) ? 'in' : 'more';
      el.classList.toggle('is-regrouped', animate && el.dataset.group !== group);
      el.dataset.group = group;
    }
    extrasList.replaceChildren(...next);
    extrasList.dataset.grouped = '1';
  };
  for (const el of extrasOrder) el.addEventListener('animationend', () => el.classList.remove('is-regrouped'));
  renderExtras = () => {
    const tier = selectedTier(), { color } = tierIncludes(tier);
    extrasChips?.style.setProperty('--tier-c', `rgb(${color.join(',')})`);
    for (const input of extraInputs) {
      if (input === feedbackInput) continue;
      const state = extraState(input.value, tier, own), label = input.closest('label')!;
      input.checked = state !== 'off';
      label.classList.toggle('is-included', state === 'included');
      label.querySelector('[data-included-sr]')?.remove();
      // Runde 6: vom Anlass gesperrt (Anlass Indoor → Extra Indoor): gewählt wie ein eigenes (weiß, kostet), aber nicht
      // abwählbar, solange der Anlass gilt; Bildschirmleser hören „(gehört zum Anlass Indoor)“
      const locked = state === 'own' && lockedExtras.includes(input.value);
      label.classList.toggle('is-locked', locked);
      if (state === 'included' || locked) {
        input.setAttribute('aria-disabled', 'true');
        const why = locked ? t('contactform.lockedByOccasion', { occasion: occasionName() }) : t('contactform.includedIn', { tier: tierName(tier) });
        const sr = Object.assign(document.createElement('span'), { className: 'sr-only', textContent: ` (${why})` });
        sr.dataset.includedSr = '';
        label.querySelector(':scope > span')?.append(sr);
      } else input.removeAttribute('aria-disabled');
    }
    renderFeedback();
    groupExtras(tier);
  };
  // gesperrt heißt: der Klick (Maus, Finger, Leertaste) schaltet nichts um
  for (const input of extraInputs) input.addEventListener('click', (e) => { if (input.getAttribute('aria-disabled') === 'true') e.preventDefault(); });
  /** Indoor an oder ab (Runde 5, Marc 15.12.2026: „Indoor begrenzt die Drohnenzahl“): an → kleinste Indoor-Zahl und Grenzen
   * 20–50 am Feld; ab → die Zahl von vorher kommt zurück, es gelten wieder die normalen Grenzen (indoorSwitch). */
  const dronesMsg = dronesInput.dataset.msg ?? '';
  const syncIndoor = (was: boolean) => {
    const on = indoorOn();
    if (on === was) return;
    // „Noch nicht festgelegt“ (Runde 7): das Feld bleibt leer, der Wechsel gilt für die gemerkte Zahl
    const switched = indoorSwitch(on, openOn() ? beforeOpen : dronesInput.value, beforeIndoor, String(loadShowState().drones ?? ''));
    beforeIndoor = switched.saved;
    if (openOn()) beforeOpen = switched.value; else dronesInput.value = switched.value;
    dronesInput.min = String(on ? INDOOR_DRONES.min : DRONES_MIN);
    if (on) dronesInput.max = String(INDOOR_DRONES.max); else dronesInput.removeAttribute('max');
    dronesInput.placeholder = openOn() ? '' : String(startDrones());
    dronesInput.dataset.msg = on ? indoorNote() : dronesMsg;
    setFieldError(form, 'drohnen', '');
    largeNote();
    if (!on && switched.value && !openOn()) shareDrones(); // die alte Zahl gilt wieder auch für Paketwahl und Konfigurator
  };
  /** Selbst gewählte Extras setzen (Zustand, Zurücksetzen) und alles nachziehen, ohne eigene Meldung. */
  const setOwn = (ids: Iterable<string>) => {
    const was = indoorOn();
    own.clear();
    for (const id of ids) if (id !== 'feedback' && extraInputs.some((input) => input.value === id)) own.add(id);
    renderExtras(); syncIndoor(was);
  };
  /** Extras und Feedbackschleifen aus dem Zustand (ohne eigene Meldung). */
  const takeExtras = (state: ShowState) => {
    autoExtras = state.autoExtras ?? [];
    setOwn(state.extras);
    if (state.feedbackCount !== feedbackCount) setFeedback(state.feedbackCount, false);
  };
  const extras = [...new Set([...initial.extras, ...prefill.extras])];
  takeExtras({ ...initial, extras: extras.filter((id) => id !== 'feedback'), feedbackCount: Math.max(initial.feedbackCount, prefill.extras.includes('feedback') ? 1 : 0) });
  autoExtras = autoExtras.filter((id) => !prefill.extras.includes(id)); // ?extras= ist ausdrückliche Wahl (Preisseite)
  if (own.size || feedbackCount) setExtrasOpen(true);
  else renderExtrasButton();
  const shareExtras = () => {
    const picked = ownList(), state = loadShowState();
    if (picked.join() !== state.extras.join() || autoExtras.join() !== (state.autoExtras ?? []).join()) updateShowState({ extras: picked, autoExtras }, 'form');
  };
  /** Anlass → Extra (Runde 6): Extras nach dem gewählten Anlass setzen oder lösen, sperren, teilen (occasionExtras). */
  function applyOccasion() {
    const next = occasionExtras(occasionNow(), ownList(), autoExtras);
    autoExtras = next.auto; lockedExtras = next.locked;
    if (next.extras.length === own.size && next.extras.every((id) => own.has(id))) renderExtras(); else setOwn(next.extras);
    shareExtras(); renderExtrasButton();
  }
  extraInputs.forEach((input) => input.addEventListener('change', () => {
    const amount = input.value === 'feedback' ? 0 : extraCost(input.value, selectedTier());
    if (input.value !== 'feedback') {
      const was = indoorOn();
      if (input.checked) own.add(input.value); else own.delete(input.value);
      autoExtras = autoExtras.filter((id) => id !== input.value); // selbst angefasst: nicht mehr vom Anlass gesetzt
      syncIndoor(was);
    }
    floatDelta(input.closest('label'), input.checked ? amount : -amount);
    syncPrice(); shareExtras(); renderExtrasButton();
  }));
  syncPrice();
  // gemeinsamer Zustand: was Paketwahl oder Konfigurator ändern, übernimmt das Formular (das eigene Echo nicht)
  window.addEventListener('flyingstars:state-change', (event) => {
    const { state, source, reset: cleared } = (event as CustomEvent<{ state: ShowState; source?: string; reset?: boolean }>).detail;
    if (source === 'form' || cleared) return;
    if (source === 'tier-inquiry') show(0, false);
    if (state.drones !== null) takeDrones(state.drones);
    applyTier(state.tier);
    takeExtras(state);
    applyOccasion(); // ein Extra des Anlasses bleibt, solange der Anlass gilt (Runde 6)
    takeDate(state);
    syncDiscount(); syncPrice(); recheckStep1(form);
  });
  // Eine Auswahl im Formular verschiebt die Seite nicht (Marc, 14.12.2026: „why is choosing a pill scrolling my screen“).
  // Die Ursache lag oberhalb: die Stufe geht über den gemeinsamen Zustand an die Paketreiter der Preisseite, deren Karten
  // je Stufe verschieden hoch waren; Safari kennt kein Scroll-Anchoring. Behoben an der Wurzel (data-mtabs-stack in
  // PriceExamples.astro: alle Karten in einer Rasterzelle). Wächter: tests/formular-runde-6.spec.ts „Keine Auswahl …“.
  // Hinweis über einem gerade zugeschalteten Extra nach Aufwand oder Indoor (Marc, 12./14.12.2026): blendet direkt über dem Chip ein und
  // nach 3,8 s wieder aus, sofort bei Abwahl, Escape oder Klick daneben; solange gewählt auch bei Hover und Fokus.
  // Lage in Prozent des Extras-Felds, links und rechts ins Feld geklemmt (keine px-Werte, kein seitliches Scrollen).
  const tip = form.querySelector<HTMLElement>('[data-extra-tip]');
  if (tip) {
    tip.hidden = false;
    let tipFor: HTMLInputElement | undefined, tipTimer = 0, tipByHover = false;
    const hideTip = () => {
      clearTimeout(tipTimer); tipByHover = false;
      tip.classList.remove('is-on');
      tipFor?.removeAttribute('aria-describedby');
      tipFor = undefined;
    };
    const showTip = (input: HTMLInputElement, ms = 3800) => {
      // vom Anlass gesperrt (Runde 6): der Hinweis sagt zuerst, warum sich der Chip nicht abwählen lässt
      const why = lockedExtras.includes(input.value) ? t('contactform.lockedByOccasion', { occasion: occasionName() }) : '';
      // nur der Grund: der Hinweis bleibt einzeilig (Runde 4), Preis und Grenze stehen beim ersten Tipp ohne Sperre
      const text = why ? `${why[0].toUpperCase()}${why.slice(1)}` : input.dataset.tip, chip = input.closest('label');
      if (!text || !chip || !input.checked || !extrasOpen()) return;
      if (tipFor && tipFor !== input) tipFor.removeAttribute('aria-describedby');
      tipFor = input;
      tip.textContent = text;
      tip.style.setProperty('--tip-x', '0%');
      // Lage relativ zu den ganzen Extras (der Hinweis steht außerhalb der Klapp-Fläche, die beim Gleiten abschneidet)
      const field = extrasDetails.getBoundingClientRect(), box = chip.getBoundingClientRect();
      const w = tip.offsetWidth, center = box.left + box.width / 2 - field.left;
      const x = Math.min(Math.max(0, center - w / 2), Math.max(0, field.width - w));
      tip.style.setProperty('--tip-x', `${(x / field.width) * 100}%`);
      tip.style.setProperty('--tip-y', `${((box.top - field.top) / field.height) * 100}%`);
      tip.style.setProperty('--tip-arrow', `${(Math.min(Math.max(12, center - x), w - 12) / w) * 100}%`);
      input.setAttribute('aria-describedby', tip.id);
      tip.classList.add('is-on');
      clearTimeout(tipTimer);
      tipByHover = !ms;
      if (ms) tipTimer = window.setTimeout(hideTip, ms);
    };
    const canHover = matchMedia('(hover: hover) and (pointer: fine)');
    for (const input of extraInputs.filter((i) => i.dataset.tip)) {
      const chip = input.closest('label')!;
      input.addEventListener('change', () => { if (input.checked) showTip(input); else if (tipFor === input) hideTip(); });
      // gesperrt: kein change; der Haken springt erst nach dem Klick zurück, darum danach (am Chip, nicht am Feld: WebKit
      // meldet den weitergereichten Klick auf ein gesperrtes Feld nicht verlässlich)
      chip.addEventListener('click', () => { if (lockedExtras.includes(input.value)) setTimeout(() => showTip(input), 0); });
      input.addEventListener('focus', () => { if (input.checked && document.documentElement.dataset.input !== 'pointer') showTip(input); });
      input.addEventListener('blur', () => { if (tipFor === input) hideTip(); });
      // Hover nur auf Geräten mit Maus; Wegziehen schließt nur einen Hinweis, den das Hovern geöffnet hat (ein Fingertipp
      // meldet kurz nach dem Antippen pointerleave, der frische Hinweis bleibt seine 3,8 s stehen)
      chip.addEventListener('pointerenter', (e) => { if (canHover.matches && e.pointerType === 'mouse' && input.checked && tipFor !== input) showTip(input, 0); });
      chip.addEventListener('pointerleave', () => { if (tipFor === input && tipByHover) hideTip(); });
    }
    extraInputs.filter((i) => !i.dataset.tip).forEach((input) => input.addEventListener('change', hideTip));
    extrasAdd.addEventListener('click', hideTip); // zugeklappt steht kein Hinweis über einem verborgenen Chip
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && tip.classList.contains('is-on')) hideTip(); });
    document.addEventListener('pointerdown', (e) => { if (tipFor && !tipFor.closest('label')!.contains(e.target as Node)) hideTip(); });
    // iOS meldet beim Scrollen resize (Adressleiste): nur eine echte Breitenänderung verschiebt die Chips
    let tipWidth = window.innerWidth;
    window.addEventListener('resize', () => { if (window.innerWidth !== tipWidth) { tipWidth = window.innerWidth; if (tipFor) hideTip(); } });
  }
  const occasion = prefill.anlass;
  // Ein Anlass aus der Adresse ist ausdrückliche Absicht (Fallstudie, Startseiten-Karte, Konfigurator) und schlägt die
  // Vorauswahl der Anlass-Seite; ändern kann man ihn danach frei.
  const occasionInput = occasion ? [...form.querySelectorAll<HTMLInputElement>('[name=anlass]')].find((input) => input.value === occasion) : undefined;
  if (occasionInput) occasionInput.checked = true;
  // Anlass → Extra (Runde 6, Marc 15.12.2026): der Anlass „Indoor“ wählt das Extra Indoor mit allen Folgen (20–50 Drohnen,
  // Startwert 20, Indoor-Preis), umgekehrt nicht. Solange der Anlass gilt, ist das Extra gesperrt (wie ein Paket-Extra, aber
  // weiß und mit Preis): ein Indoor-Anlass mit Outdoor-Preis und 100+ Drohnen wäre eine widersprüchliche Anfrage. Wechselt
  // der Anlass, geht das Extra nur, wenn der Anlass es gesetzt hat (autoExtras, im gemeinsamen Zustand gemerkt, damit Neuladen
  // und Seitenwechsel es wissen). Regel: occasionExtras in inquiry.mjs.
  applyOccasion();
  syncPrice();
  occasionInputs.forEach((input) => input.addEventListener('change', () => { applyOccasion(); syncPrice(); }));
  hint.seed(); // Vorbelegung ist der Ausgangswert, zählt nicht als Änderung
  // Freitext gehört nicht dauerhaft in die URL. Der erste HTTP-Aufruf ist zu diesem
  // Zeitpunkt bereits beim Hoster angekommen; das ersetzt keine Log-Minimierung.
  if (params.has('text') || params.has('show')) {
    const clean = new URL(location.href);
    clean.searchParams.delete('text'); clean.searchParams.delete('show');
    history.replaceState(history.state, '', clean.pathname + clean.search + clean.hash);
  }
  // Stille Vorab-Prüfung (Marc, 17.12.2026): Die Spam-Prüfung beginnt nicht erst beim Tipp auf Senden, sondern sobald in
  // Schritt 2 das erste Feld ausgefüllt ist: beim Verlassen des Felds oder nach einer kurzen Tipp-Pause, nie mitten in
  // einem Tastendruck und nicht beim Öffnen des Schritts (dort ruckelte sie den Himmel, contact-turnstile.ts). Beim Senden
  // liegt der Token dann meist schon vor und die Prüfphase entfällt. Mehrfache Eingaben starten genau eine Prüfung.
  if (turnstile) {
    const mode = lab?.get('vorab') ?? '';
    const PAUSE = Number(mode) > 0 ? Number(mode) : 700;
    let warmTimer = 0;
    const warm = () => { clearTimeout(warmTimer); if (step === 1) turnstile.prewarm(); };
    const filled = (e: Event) => {
      const el = e.target;
      return (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && steps[1].contains(el) && el.type !== 'file' && el.name !== 'website' && el.value.trim() !== '';
    };
    if (mode !== 'aus') {
      steps[1].addEventListener('input', (e) => {
        if (!filled(e)) return;
        if (mode === 'sofort') return warm();
        clearTimeout(warmTimer); warmTimer = window.setTimeout(warm, PAUSE);
      });
      steps[1].addEventListener('change', (e) => { if (filled(e)) warm(); });
    }
  }
  // Nach dem Versand bleibt das Formular bis zum Seitenwechsel, wie es war (Knopf „Gesendet“); geleert wird es erst, wenn
  // jemand aus dem Verlauf zurückkommt (bfcache). Ohne bfcache lädt die Seite neu und der gemeinsame Zustand ist schon leer.
  let delivered = false;
  const clearSent = () => {
    delivered = false;
    logoInquiry.clear(); form.reset(); restartTimer(); syncDate(); show(0, false); note('');
    dronesInput.disabled = false; beforeOpen = ''; dronesInput.removeAttribute('data-drones-chosen');
    clearShowState('form'); beforeIndoor = undefined; autoExtras = []; lockedExtras = []; setOwn([]); applyTier(null); setFeedback(0, false); setExtrasOpen(false); syncPrice(); syncDiscount();
    status.textContent = ''; progress.reset(); setSendLabel(submitButton, logoInquiry.buttonText());
    submitButton.disabled = false; if (backButton) backButton.disabled = false;
    form.querySelectorAll<HTMLButtonElement>('[data-logo-inquiry] button').forEach(b => b.disabled = false);
  };
  window.addEventListener('pageshow', (event) => { if (event.persisted && delivered) clearSent(); });
  // Verschickte Auswahl vergessen, sobald die Danke-Seite übernimmt: der gemeinsame Zustand (Paketwahl, Konfigurator,
  // gespeicherte Angaben) und das Logo beginnen leer. Erst beim Verlassen, damit sich bis dahin nichts sichtbar ändert
  // (das Logo zu vergessen schreibt sonst die Beschriftung des Knopfs neu).
  window.addEventListener('pagehide', () => { if (delivered) { clearShowState('form'); logoInquiry.clear(); } });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = submitButton;
    if (button.disabled) return;
    if (step === 0) { next(); return; } // Enter in Schritt 1 wie „Weiter“, auch mit dessen Sperre (Runde 7)
    const invalid = steps.findIndex((fieldset) => !validate(fieldset));
    if (invalid >= 0) { show(invalid, false); validate(steps[invalid]); return; }
    form.querySelectorAll<HTMLButtonElement>('[data-logo-inquiry] button').forEach(b => b.disabled = true);
    button.disabled = true; status.textContent = '';
    let sent = false;
    try {
      await logoInquiryReady;
      let token: string | undefined;
      if (turnstile) {
        // Liegt der Token aus der Vorab-Prüfung bereit, entfällt die Prüfphase: es bleibt nur das Senden
        if (!turnstile.ready) { progress.phase(turnstile.interactive ? 'wait' : 'check'); if (turnstile.interactive) status.textContent = t('contact.confirmCheck'); }
        try {
          token = await turnstile.getToken();
        } catch {
          throw new SendError(t('contact.turnstileRetry'));
        }
      }
      progress.phase('send'); status.textContent = ''; backButton && (backButton.disabled = true); // ab hier ist die Anfrage unterwegs
      started.value = String(Math.floor(performance.now() - opened));
      const data = new FormData(form); logoInquiry.append(data);
      if (comparison) data.set('anliegen', 'vergleich');
      // enthaltene Extras sind angehakt, aber nicht bestellt: gesendet wird die eigene Auswahl (wie ohne Paketwechsel)
      data.delete('extras');
      for (const id of [...ownList(), ...(feedbackCount ? ['feedback'] : [])]) data.append('extras', id);
      if (token) {
        data.set('cf-turnstile-response', token);
        // A request can redeem the token even if the response never reaches the browser.
        turnstile?.discard();
      }
      // Zufallswert als Bezug für die freiwillige Quellen-Frage auf der Danke-Seite (kein Tracking, nur diese Sitzung)
      const ref = [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, '0')).join('');
      data.set('ref', ref);
      // Labor: Attrappe statt Versand (nur Dev-Server). Ohne requestId, also ohne Conversion-Meldung.
      const mock = lab?.get('mock')?.split(',');
      const result = mock
        ? await new Promise<Awaited<ReturnType<typeof sendForm>>>((resolve, reject) => setTimeout(() => mock[1] === 'fehler' ? reject(new SendError('Attrappe: Versand fehlgeschlagen.')) : resolve({ state: 'sent' }), Number(mock[0]) || 2500))
        : await sendForm(form.action, data);
      if (result.state === 'not-configured') {
        status.textContent = t('contact.formDeliveryHasNotBeenSetUpYetNothingWas', {email:CONTACT.email});
      } else {
        // Only the provider-confirmed response carries an opaque request UUID.
        // Honeypots intentionally show success but never carry this confirmation.
        // Die Meldung geht wie bisher direkt mit der Antwort raus; consent.ts darf den Seitenwechsel aufhalten, bis GTM bzw.
        // gtag.js sie verarbeitet hat, höchstens 1 s (lead-handoff.ts). Ohne Einwilligung meldet sich niemand: keine Wartezeit.
        const tracked = typeof result.requestId === 'string' ? confirmLead(window, result.requestId) : Promise.resolve();
        sent = true; delivered = true;
        // Erst hier, nach bestätigtem `sent`: der Bezug ordnet die Herkunftsantwort der Danke-Seite dieser Anfrage zu.
        try {
          sessionStorage.setItem(INQUIRY_REF_KEY, ref);
          sessionStorage.setItem(INQUIRY_THREAD_KEY, JSON.stringify({ anlass: String(data.get('anlass') ?? ''), datum: data.get('datum-offen') ? '' : String(data.get('datum') ?? '') }));
          if (result.followUp) sessionStorage.setItem(INQUIRY_FOLLOWUP_KEY, JSON.stringify(result.followUp)); else sessionStorage.removeItem(INQUIRY_FOLLOWUP_KEY);
        } catch { /* privat */ }
        // Marc, 17.12.2026: eine Fortschrittsanzeige. Der Knopf schließt mit „Gesendet“ ab (420 ms), dann direkt zur
        // Danke-Seite (Moritz 18.11.2026), ohne Zwischenbestätigung und ohne künstliche Wartezeit.
        await Promise.all([progress.done(), tracked]);
        location.assign(localizedHref('/danke/', localeFromPath(location.pathname)));
      }
    } catch (error) {
      // Servermeldungen (Validierung, Provider) wörtlich; Netz- und Formatfehler als lokalisierter Ersatztext.
      const detail = error instanceof SendError ? error.detail : undefined;
      status.textContent = t('contact.valuePleaseTryAgainLaterOrEmailTeamFlyingstarsArt', { email:CONTACT.email, v0: detail ?? t('contact.deliveryFailed') });
    }
    finally {
      // Nach Erfolg bleibt der Knopf bis zum Seitenwechsel auf „Gesendet“ und gesperrt (kein zweiter Versand)
      if (!sent) {
        form.querySelectorAll<HTMLButtonElement>('[data-logo-inquiry] button').forEach(b => b.disabled = false); button.disabled = false;
        progress.reset(); setSendLabel(button, logoInquiry.buttonText()); if (backButton) backButton.disabled = false;
        // Fokus zur Fehlermeldung; der Bildschirmleser liest sie über role=status
        status.focus();
      }
    }
  });
  // Optionale Angaben (Marc, 02.11.2026: „aus dem Weg räumen“): ein Knopf je Feld blendet es ein; Felder mit Inhalt
  // (Entwurf aus dem Konfigurator, Autofill des Browsers) sind von Anfang an offen. Ohne JavaScript bleibt alles sichtbar.
  const optBar = form.querySelector<HTMLElement>('[data-opt-bar]');
  if (optBar) {
    form.classList.add('has-opt');
    optBar.hidden = false;
    const buttons = [...optBar.querySelectorAll<HTMLButtonElement>('[data-opt-add]')];
    const openOpt = (key: string, focus: boolean) => {
      const box = form.querySelector<HTMLElement>(`[data-opt="${key}"]`);
      if (!box || box.classList.contains('open')) return;
      box.classList.add('open');
      buttons.find((b) => b.dataset.optAdd === key)?.setAttribute('aria-expanded', 'true');
      if (focus) box.querySelector<HTMLElement>('input, select, textarea')?.focus({ preventScroll: true });
      if (buttons.every((b) => b.getAttribute('aria-expanded') === 'true')) optBar.hidden = true;
    };
    buttons.forEach((b) => b.addEventListener('click', () => openOpt(b.dataset.optAdd!, true)));
    form.querySelectorAll<HTMLElement>('[data-opt]').forEach((box) => {
      const field = box.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input, select, textarea');
      if (field?.value) openOpt(box.dataset.opt!, false);
      field?.addEventListener('change', () => { if (field.value) openOpt(box.dataset.opt!, false); });
    });
    if (comparison) {
      openOpt('msg', false);
      const note = form.querySelector<HTMLElement>('#f-compare');
      if (note) {
        note.hidden = false;
        form.querySelector('#f-msg')?.setAttribute('aria-describedby', note.id);
      }
    }
    // ein Logo aus dieser Sitzung (Schritt 2, logo-inquiry-form.ts) steht offen wie ein ausgefülltes Feld
    const openForLogo = () => { const selected = getLogoInquiry(); if (selected?.original || selected?.preview) openOpt('logo', false); };
    window.addEventListener('flyingstars:logo-inquiry', openForLogo); void logoInquiryReady.then(openForLogo);
  }
  // Runde 4 (Marc, 13.12.2026, Bildschirmaufnahme iPhone): Ein Tipp in ein Feld öffnete die Tastatur, und die Seite schob
  // das Feld über den oberen Rand hinaus; erst die erste Eingabe holte es zurück. Safari blendet das Feld beim Fokus ein und
  // rechnet, sobald die Tastatur steht, noch einmal; lief die erste Bewegung noch weich (scroll-behavior: smooth), schoss die
  // zweite um etwa die Tastaturhöhe übers Ziel. global.css schaltet das weiche Scrollen während des Fokus ab; hier die
  // Nachkorrektur: Auf Touch-Geräten liegt das Feld nach dem Fokus und während die Tastatur ein- oder ausfährt
  // (visualViewport) im sichtbaren Streifen zwischen Kopfzeile und Tastatur, mit etwas Luft. Nur kurz nach dem Fokus und nie,
  // sobald jemand selbst wischt: dann gehört die Seite wieder der Hand.
  const coarse = matchMedia('(pointer: coarse)');
  const nav = document.querySelector<HTMLElement>('header.nav');
  const TYPING = 'input:not([type=checkbox], [type=radio], [type=hidden], [type=file]), textarea, select';
  let guardUntil = 0, guardTimer = 0, swiped = false;
  /** Sichtbares Label eines Felds: <label for>, umschließendes <label> oder die Legende seiner Gruppe (nicht sr-only). */
  const labelOf = (field: HTMLElement) => {
    const candidates = [
      field.id ? form.querySelector<HTMLElement>(`label[for="${CSS.escape(field.id)}"]`) : null,
      field.closest<HTMLElement>('label'),
      field.closest('fieldset:not(.step)')?.querySelector<HTMLElement>(':scope > legend'),
    ];
    return candidates.find((el): el is HTMLElement => !!el && !el.classList.contains('sr-only') && el.getClientRects().length > 0 && el.getBoundingClientRect().height > 0) ?? null;
  };
  const keepFieldInView = () => {
    const field = document.activeElement;
    if (swiped || performance.now() > guardUntil || !(field instanceof HTMLElement) || !form.contains(field) || !field.matches(TYPING)) return;
    const vv = window.visualViewport, rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const head = nav?.getBoundingClientRect(), headBottom = head && head.bottom > 0 ? head.bottom : 0;
    const top = Math.max(vv ? vv.offsetTop : 0, headBottom) + 0.75 * rem;
    const bottom = (vv ? vv.offsetTop + vv.height : innerHeight) - 0.75 * rem;
    // Runde 5 (Marc, 13.12.2026, iPhone: „aktuell wird noch das input label abgeschnitten. Das muss vollständig sichtbar
    // sein“): Oberkante ist die des Labels über dem Feld, nicht die des Felds. Reicht der Streifen nicht für Label und Feld
    // (hohe Nachricht über der Tastatur), bleibt das Label oben stehen und das Feld läuft unten weiter.
    const r = field.getBoundingClientRect(), label = labelOf(field)?.getBoundingClientRect();
    const fieldTop = label ? Math.min(label.top, r.top) : r.top;
    const dy = fieldTop < top ? fieldTop - top : r.bottom > bottom ? Math.min(r.bottom - bottom, fieldTop - top) : 0;
    if (Math.abs(dy) > 1) window.scrollBy({ top: dy, behavior: 'instant' });
  };
  const guard = (ms: number) => { clearTimeout(guardTimer); guardTimer = window.setTimeout(keepFieldInView, ms); };
  const armGuard = () => { if (!coarse.matches) return; guardUntil = performance.now() + 1500; swiped = false; guard(160); };
  const typing = (el: unknown): el is HTMLElement => el instanceof HTMLElement && form.contains(el) && el.matches(TYPING);
  form.addEventListener('focusin', (e) => { if (typing(e.target)) armGuard(); });
  const onViewport = () => { if (performance.now() < guardUntil) { guardUntil = Math.max(guardUntil, performance.now() + 500); guard(90); } };
  window.visualViewport?.addEventListener('resize', onViewport);
  window.visualViewport?.addEventListener('scroll', onViewport);
  window.addEventListener('touchmove', () => { swiped = true; }, { passive: true });
  // Delayed enhancement must keep the field someone is already using visible.
  show(Math.max(0, steps.findIndex((fieldset) => fieldset.contains(document.activeElement))), false);
  // Der erste Tipp lädt dieses Modul erst (ContactForm.astro, whenNear): dann hat das Feld den Fokus schon
  if (typing(document.activeElement)) armGuard();
}
