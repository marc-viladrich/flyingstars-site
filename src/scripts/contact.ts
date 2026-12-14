import { logoInquiryReady, getLogoInquiry } from './logo-inquiry.mjs';
import { logoInquiryForm } from './logo-inquiry-form';
import {parseInquiry,inquiryEstimate,FEEDBACK_MAX,VARIABLE_EXTRAS,EXTRA_AMOUNTS} from '../content/inquiry.mjs';
import {contact as CONTACT} from '../content/contact.mjs';
import { t } from '../i18n/ui.mjs';
import { INQUIRY_REF_KEY, INQUIRY_THREAD_KEY, INQUIRY_FOLLOWUP_KEY } from '../content/inquiry-source.mjs';
import { localizedHref, localeFromPath, formatNumber, localeFormat } from '../i18n/routing.mjs';
import { sendForm, SendError, setFieldError, clearErrorsOnInput } from './form-contract';
import { DRONES_MIN, DRONES_MAX, DRONES_START, DRONES_STEP, MAX_DISCOUNT, PRICE_MODEL, discountsFor, dronesForPackage } from '../content/price-model.mjs';
import { loadShowState, updateShowState, clearShowState, computeDateDiscounts, discountPercent, type ShowState } from './show-state.mjs';
import { percent } from '../content/offer-core.mjs';
import { startingPrice, money } from '../lib/price.mjs';
import { counter } from './count-to.js';
import { contactTurnstile } from './contact-turnstile';
import { dateCalendar, isoDay } from './date-field';
import { unsureHint } from './unsure-hint';
import { revealStep1More, recheckStep1 } from './step1-gate';
import { scrollToInquiry } from './inquiry-anchor';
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
  const turnstile = contactTurnstile(form.querySelector<HTMLElement>('[data-turnstile]')!, locale);
  let step = 0;
  const show = (index: number, focus = true) => {
    step = index;
    steps.forEach((fieldset, i) => { fieldset.hidden = i !== index; });
    marks.forEach((mark, i) => mark.classList.toggle('on', i <= index));
    form.classList.toggle('is-2', index === 1);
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
  // Runde 5 (Marc, 03.12.2026: der native Kalender ist in Safari sehr klein): mit Maus ein eigener Kalender, nachgeladen beim
  // ersten Öffnen (date-calendar.ts). Vergangene Tage sind nicht wählbar, getippt meldet das Feld es als Fehler.
  const calendar = date ? dateCalendar(date, locale) : undefined;
  if (date) date.min = isoDay(new Date());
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
  form.querySelector('[data-next]')?.addEventListener('click', () => { if (validate(steps[step])) { show(1); hint.settle(); } });
  form.querySelector('[data-back]')?.addEventListener('click', () => show(0));
  clearErrorsOnInput(form);
  const params = new URLSearchParams(location.search);
  const prefill=parseInquiry(params);
  // Runde 8 (Marc, 03.12.2026): wer viel herumprobiert, bekommt einmal je Sitzung den Hinweis auf den Konfigurator; nicht,
  // wer schon von dort kommt (der Konfigurator schickt immer die Zusammenfassung `show` mit)
  const hint = unsureHint(form, { fromConfigurator: params.has('show') });
  // Preismodell 2027 (12.12.2026): die Drohnenzahl als letztes Feld der Show, darunter Design-Mitsprache und Extras. Daneben
  // der Preis mit derselben Rechnung wie die Preistabelle (inquiryEstimate, inquiry.mjs): ohne Rabatt der Ab-Preis, mit
  // Rabatt der rabattierte Listenpreis samt Abzeichen und durchgestrichenem Listenpreis, plus Extras mit festem Betrag.
  // Marc, 12.12.2026: kein Budgetfeld und keine Obergrenze. Unter 100 wird beim Verlassen des Felds angehoben; über
  // DRONES_MAX bleibt die Zahl stehen, mit ruhigem Hinweis „Großshow“, und der Preis rechnet linear weiter.
  // Runde 3 (13.12.2026): Drohnenzahl, Stufe, Rabatte, Datum, Extras und Feedbackschleifen sind ein gemeinsamer Zustand mit
  // Preistabelle und Konfigurator (show-state.mjs, gespeichert bis zum Versand). Vorrang beim Laden: Adresse (?drohnen=,
  // ?stufe=, ?extras=, alte ?paket=/?art=-Links über parseInquiry), dann Gespeichertes, dann der Konfigurator.
  const dronesInput = form.querySelector<HTMLInputElement>('[name=drohnen]')!;
  const dronesNote = form.querySelector<HTMLElement>('#f-drohnen-note')!;
  const priceEl = form.querySelector<HTMLElement>('[data-drones-price]')!;
  const priceBox = priceEl.closest<HTMLElement>('.drones-price')!;
  const dealEl = form.querySelector<HTMLElement>('[data-drones-deal]');
  const badgeEl = form.querySelector<HTMLElement>('[data-drones-badge]');
  const listEl = form.querySelector<HTMLElement>('[data-drones-list]');
  const wasEl = form.querySelector<HTMLElement>('[data-drones-was]');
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
  const floatDelta = (anchor: Element | null | undefined, amount: number) => {
    if (!amount || !anchor || !deltaMotion()) return;
    const el = document.createElement('i');
    el.className = `price-delta ${amount > 0 ? 'is-up' : 'is-down'}`;
    el.setAttribute('aria-hidden', 'true');
    el.textContent = `${amount > 0 ? '+' : '−'}${shown$(Math.abs(amount))}`;
    anchor.append(el);
    const box = form.getBoundingClientRect(), r = el.getBoundingClientRect();
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const shift = r.left < box.left ? box.left - r.left : r.right > box.right ? box.right - r.right : 0;
    if (shift) el.style.setProperty('--dx', `${(shift / rem).toFixed(3)}rem`);
    const done = () => el.remove();
    el.addEventListener('animationend', done, { once: true });
    window.setTimeout(done, 1400);
  };
  const surcharge = (id: string) => PRICE_MODEL.tiers.find((x) => x.id === id)?.surcharge ?? 0;
  const pctText = (n: number) => percent(n, locale).replace(' ', ' '); // „10 %“ bricht nie um
  // Zwischenwerte des Zähllaufs auf volle 50 € wie im Konfigurator, der Endwert genau (Extras wie 490 € sind keine 50er).
  // Ohne Rabatt „ab …“ (Ab-Preis), mit Rabatt der genaue Betrag wie in der Tabelle.
  let target = 0, exact = false;
  const rounded = (v: number) => v === target ? v : Math.round(v / 50) * 50;
  const setPrice = counter(priceEl, { format: (v: number) => exact ? shown$(rounded(v)) : startingPrice(rounded(v), locale) });
  const typedDrones = () => { const n = Number(dronesInput.value); return dronesInput.value && Number.isFinite(n) && n > 0 ? Math.round(n) : undefined; };
  const note = (text: string) => { dronesNote.textContent = text; };
  const shownNumber = (n: number) => formatNumber(n, localeFormat(locale)); // 1.000 statt 1000
  /** Hinweis bei einer Großshow (über DRONES_MAX), sonst leer; eine Korrektur unter 100 überschreibt ihn in commit(). */
  const largeNote = () => { const n = typedDrones(); note(n !== undefined && n > DRONES_MAX ? t('contactform.dronesLargeShow', { n: shownNumber(n) }) : ''); };
  // Kurzes Aufleuchten beim Neurechnen, damit man sieht: das ändert den Preis (ohne Bewegung: nur der neue Wert)
  let pulse = 0;
  const flash = () => {
    priceBox.classList.remove('is-recalc');
    void priceBox.offsetWidth; // Animation neu starten
    priceBox.classList.add('is-recalc');
    clearTimeout(pulse); pulse = window.setTimeout(() => priceBox.classList.remove('is-recalc'), 700);
  };
  // Extras nach Aufwand (Marc, 12.12.2026: „unmissverständlich sichtbar, dass das nicht kostenlos ist“): „*“ am Preis, beim
  // Zuschalten ein kurzes Leuchten (nur mit Bewegung, CSS). Welche es sind, sagt die Hinweiszeile unter dem Feld (Runde 3:
  // „… netto zzgl. Anfahrt & Express*“), damit der Preis neben dem Feld mittig bleibt.
  const NOTE_EXTRA: Record<string, string> = { express: t('contactform.noteExtra.express'), international: t('contactform.noteExtra.international') };
  let variableCount = 0, variablePulse = 0;
  const syncVariable = (variable: string[]) => {
    const on = variable.length > 0, grew = variable.length > variableCount;
    variableCount = variable.length;
    priceBox.classList.toggle('has-variable', on);
    if (priceNoteEl) {
      const base = t('showconfigurator.priceNote');
      const names = VARIABLE_EXTRAS.filter((id) => variable.includes(id)).map((id) => NOTE_EXTRA[id] ?? id);
      const text = names.length === 0 ? base : names.length === 1 ? t('contactform.priceNoteOne', { note: base, a: names[0] }) : t('contactform.priceNoteTwo', { note: base, a: names[0], b: names[1] });
      const star = document.createElement('span');
      star.className = 'note-star'; star.setAttribute('aria-hidden', 'true'); star.textContent = '*';
      priceNoteEl.replaceChildren(text, ...(on ? [star] : []));
    }
    if (grew) {
      priceBox.classList.remove('is-variable-on'); void priceBox.offsetWidth; priceBox.classList.add('is-variable-on');
      clearTimeout(variablePulse); variablePulse = window.setTimeout(() => priceBox.classList.remove('is-variable-on'), 1200);
    } else if (!on) priceBox.classList.remove('is-variable-on');
  };
  // Rabatt am Preis (Runde 3, Runde 6 Marc 14.12.2026): in einer Zeile rabattierter Preis, Listenpreis durchgestrichen, Abzeichen
  // „−10 % Frühbucher“ bzw. beim Höchstrabatt „−15 % Maximalrabatt“ (ohne Mittelpunkt) in Bernstein mit weichem Leuchten (nur
  // mit Bewegung). Rechnung wie in der Preistabelle.
  let shownDiscount = 0, cheer = 0;
  const syncDeal = (state: ShowState, pct: number, list: number) => {
    if (!dealEl || !badgeEl || !listEl) return;
    const capped = pct >= MAX_DISCOUNT;
    dealEl.hidden = pct === 0;
    priceBox.classList.toggle('has-deal', pct > 0);
    priceBox.classList.toggle('is-capped', pct > 0 && capped);
    if (pct > 0) {
      badgeEl.textContent = capped ? t('preise.examples.discountCapped', { percent: pctText(MAX_DISCOUNT) })
        : state.early ? t('contactform.priceBadge.early', { percent: pctText(pct) })
        : state.winter ? t('contactform.priceBadge.winter', { percent: pctText(pct) })
        : t('contactform.priceBadge.weekday', { percent: pctText(pct) });
      listEl.textContent = shown$(list);
      if (wasEl) wasEl.textContent = t('contactform.priceWas', { price: shown$(list) });
    }
    if (pct !== shownDiscount && pct > 0) {
      priceBox.classList.remove('is-cheer'); void priceBox.offsetWidth; priceBox.classList.add('is-cheer');
      clearTimeout(cheer); cheer = window.setTimeout(() => priceBox.classList.remove('is-cheer'), 1200);
    }
    shownDiscount = pct;
  };
  const selectedTier = () => tierInputs.find((input) => input.checked)?.value ?? 'freie-hand';
  let feedbackCount = 0;
  /** Preis zur Zahl im Feld, zur Stufe, zum Rabatt im gemeinsamen Zustand und zu den gewählten Extras; solange getippt
   * wird, mindestens 100, ohne Obergrenze. */
  const syncPrice = () => {
    const state = loadShowState();
    const picked = extraInputs.filter((input) => input.checked && input.value !== 'feedback').map((input) => input.value);
    const { amount, list, discount, variable } = inquiryEstimate(Math.max(DRONES_MIN, typedDrones() ?? DRONES_START), picked, { tier: selectedTier(), discount: discountPercent(state), feedbackCount });
    syncVariable(variable);
    syncDeal(state, discount, list);
    const nextExact = discount > 0;
    if (amount === target && nextExact === exact) return;
    const first = target === 0;
    exact = nextExact; target = amount; setPrice(amount);
    if (!first) flash();
  };
  /** Getippte Drohnenzahl übernehmen: unter 100 anheben, nach oben offen. */
  const commit = () => {
    const n = typedDrones();
    if (n === undefined) { note(''); syncPrice(); return; }
    const next = Math.max(DRONES_MIN, n);
    if (String(next) !== dronesInput.value) dronesInput.value = String(next);
    if (next > n) note(t('contactform.dronesMin', { n: shownNumber(next) }));
    else largeNote();
    setFieldError(form, 'drohnen', '');
    syncPrice();
  };
  /** Drohnenzahl im Feld an alle melden (Preistabelle, Konfigurator), erst ab 100: „1“ und „15“ beim Tippen von 150 nicht. */
  const shareDrones = () => {
    const n = typedDrones();
    if (n === undefined) { if (!dronesInput.value) updateShowState({ drones: null }, 'form'); return; }
    if (n >= DRONES_MIN && n !== loadShowState().drones) updateShowState({ drones: n }, 'form');
  };
  /** Drohnenzahl von außen (Adresse, Logo, Paketkarte, Konfigurator, Preistabelle); zählt nicht als eigene Eingabe. */
  const setShow = ({ drones }: { drones?: number }) => {
    if (drones) { dronesInput.value = String(drones); commit(); }
    syncPrice();
  };
  /** Zahl aus dem gemeinsamen Zustand übernehmen, außer während jemand im Feld tippt. Der Startwert 200 bei leerem Feld
   * bleibt Platzhalter (Richtwert), der Preis ist derselbe. */
  const takeDrones = (value: unknown) => {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n) || n < DRONES_MIN || n === typedDrones() || document.activeElement === dronesInput) return;
    if (!dronesInput.value && n === DRONES_START) return;
    setShow({ drones: n });
  };
  const initial = loadShowState();
  if (prefill.drohnen) { setShow({ drones: prefill.drohnen }); if (prefill.drohnen !== initial.drones) updateShowState({ drones: prefill.drohnen }, 'form'); }
  else if (initial.drones !== null) takeDrones(initial.drones);
  else if (form.dataset.cfgDrones) takeDrones(form.dataset.cfgDrones); // Konfigurator vor dem Laden dieses Moduls
  // Pfeiltasten und Bild-Tasten: in Zehnerschritten wie der Regler des Konfigurators (Bild ±100). Eintippen bleibt frei.
  dronesInput.addEventListener('keydown', (e) => {
    const step = { ArrowUp: DRONES_STEP, ArrowDown: -DRONES_STEP, PageUp: 10 * DRONES_STEP, PageDown: -10 * DRONES_STEP }[e.key];
    if (!step) return;
    e.preventDefault();
    const n = typedDrones() ?? DRONES_START;
    const snapped = step > 0 ? Math.floor(n / DRONES_STEP) * DRONES_STEP + step : Math.ceil(n / DRONES_STEP) * DRONES_STEP + step;
    dronesInput.value = String(Math.max(DRONES_MIN, snapped)); // nach oben offen, auch über 1.500
    largeNote(); syncPrice(); shareDrones();
    dronesInput.dispatchEvent(new Event('input', { bubbles: true })); // Himmel und Hinweis sehen die Änderung
    hint.note('drohnen', true);
  });
  dronesInput.addEventListener('input', (event) => { largeNote(); syncPrice(); if (event.isTrusted) shareDrones(); });
  dronesInput.addEventListener('change', () => { commit(); shareDrones(); });
  // Design-Mitsprache (Runde 3): wie die Chips der Preistabelle, Aufpreis im Preis
  let lastTier = 'freie-hand';
  const applyTier = (id: string | null) => { for (const input of tierInputs) input.checked = input.value === (id ?? 'freie-hand'); lastTier = selectedTier(); };
  applyTier(prefill.stufe ?? initial.tier);
  tierInputs.forEach((input) => input.addEventListener('change', () => {
    const next = selectedTier();
    floatDelta(input.closest('label'), surcharge(next) - surcharge(lastTier)); lastTier = next;
    syncPrice(); updateShowState({ tier: next as ShowState['tier'] }, 'form');
  }));

  // Rabatte zum gewählten Datum (Moritz, 12.12.2026): ein kurzer Satz unter dem Feld, sobald ein Datum steht
  const discountLine = form.querySelector<HTMLElement>('[data-date-discount]');
  const DISCOUNT_NAME = { early: t('contactform.discountEarly'), winter: t('contactform.discountWinter'), weekday: t('contactform.discountWeekday') };
  const syncDiscount = () => {
    if (!discountLine) return;
    const { discounts, total } = date && !date.disabled ? discountsFor(date.value) : { discounts: [], total: 0 };
    discountLine.textContent = total ? t('contactform.dateDiscount', { percent: percent(total, locale), list: discounts.map((d) => DISCOUNT_NAME[d.id]).join(', ') }) : '';
  };
  // Datum und Rabatte (Runde 3): ein selbst gewähltes Datum schaltet die Rabatte der Preistabelle passend (früher als
  // 6 Monate: kein Frühbucher; Winter; Mo–Do). Leeren nimmt die Datumsrabatte zurück. „Über 6 Monate Vorlauf“ in der
  // Tabelle trägt einen Tag ein (dateAuto); den nimmt das Abwählen wieder heraus (PriceExamples.astro).
  const today = isoDay(new Date());
  /** Datum aus dem Zustand ins Feld (ohne Ereignis, zählt nicht als eigene Wahl); ein vergangenes fällt weg. */
  const takeDate = (state: ShowState) => {
    if (!date || dateOpen?.checked) return;
    if (state.date && state.date < today) { updateShowState({ date: null }, 'form'); return; }
    if (state.date && date.value !== state.date) date.value = state.date;
    else if (!state.date && date.value && date.dataset.auto === date.value) date.value = '';
    if (state.dateAuto && state.date) date.dataset.auto = state.date; else delete date.dataset.auto;
    calendar?.sync();
  };
  const onDateEdit = () => {
    if (!date || date.disabled) return;
    delete date.dataset.auto;
    const value = date.value, state = loadShowState();
    if (!value) {
      if (state.date !== null) updateShowState({ date: null, dateAuto: false, early: false, winter: false, weekday: false }, 'form');
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(value) && value >= today && (value !== state.date || state.dateAuto)) {
      updateShowState({ ...computeDateDiscounts(value), date: value, dateAuto: false }, 'form');
    }
    syncDiscount(); syncPrice();
  };
  date?.addEventListener('input', onDateEdit); date?.addEventListener('change', onDateEdit);
  dateOpen?.addEventListener('change', () => { if (dateOpen.checked) { delete date?.dataset.auto; updateShowState({ date: null, dateAuto: false }, 'form'); } syncDiscount(); });
  takeDate(initial);
  syncDiscount();
  recheckStep1(form, true); // ein Datum aus dem gemeinsamen Zustand zählt wie ein eingetragenes (step1-gate.ts)
  // Runde 6: ein angehängtes Logo gehört zu den letzten Angaben von Schritt 1 (step1-gate.ts), die stehen dann offen
  const revealForLogo = () => { const selected = getLogoInquiry(); if (selected?.original || selected?.preview) revealStep1More(form); };
  window.addEventListener('flyingstars:logo-inquiry', revealForLogo); void logoInquiryReady.then(revealForLogo);
  window.addEventListener('flyingstars:logo-inquiry', () => {
    // Das im Konfigurator angehängte Logo bringt seine Drohnenzahl mit (nur bei einem neuen Anhang)
    const shown = logoInquiry.takeShow();
    if (shown) { setShow({ drones: shown.drones }); shareDrones(); hint.skip(); }
  });
  // ein Anhang aus dieser Sitzung (andere Seite, neu geladen): Angaben aus der Adresse gehen vor
  void logoInquiryReady.then(() => { const shown = logoInquiry.takeShow(); if (shown && !prefill.drohnen) { setShow({ drones: shown.drones }); shareDrones(); hint.skip(); } });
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
    const open = extrasOpen(), count = extraInputs.filter((input) => input.checked).length;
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
  let setFeedback = (_n: number, _share = true) => {};
  if (feedbackInput) {
    const label = feedbackInput.closest('label')!, chip = label.querySelector('span')!;
    const short = feedbackInput.dataset.short ?? '';
    const wrap = document.createElement('div');
    wrap.className = 'fb-chip';
    label.before(wrap); wrap.append(label);
    const countEl = document.createElement('b');
    countEl.className = 'fb-n'; countEl.setAttribute('aria-hidden', 'true');
    chip.append(countEl);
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
      if (feedbackCount) feedbackInput.setAttribute('aria-label', t('contactform.feedbackCount', { label: short, n: feedbackCount }));
      else feedbackInput.removeAttribute('aria-label');
      if (feedbackCount) { wrap.classList.remove('is-bump'); void wrap.offsetWidth; wrap.classList.add('is-bump'); }
      if (share && feedbackCount !== loadShowState().feedbackCount) updateShowState({ feedbackCount }, 'form');
      syncPrice(); renderExtrasButton();
    };
    // vor den übrigen change-Hörern: der Klick hat den Haken schon umgeschaltet, hier zählt er weiter
    const loop = EXTRA_AMOUNTS.feedback;
    feedbackInput.addEventListener('change', () => { const prev = feedbackCount; setFeedback((feedbackCount + 1) % (FEEDBACK_MAX + 1)); floatDelta(label, (feedbackCount - prev) * loop); });
    reset.addEventListener('click', () => { const prev = feedbackCount; setFeedback(0); floatDelta(label, -prev * loop); feedbackInput.focus({ preventScroll: true }); });
  }
  /** Extras und Feedbackschleifen aus dem Zustand (ohne eigene Meldung). */
  const takeExtras = (state: ShowState) => {
    for (const input of extraInputs) if (input.value !== 'feedback') input.checked = state.extras.includes(input.value);
    if (state.feedbackCount !== feedbackCount) setFeedback(state.feedbackCount, false);
  };
  const extras = [...new Set([...initial.extras, ...prefill.extras])];
  takeExtras({ ...initial, extras: extras.filter((id) => id !== 'feedback'), feedbackCount: Math.max(initial.feedbackCount, prefill.extras.includes('feedback') ? 1 : 0) });
  if (extraInputs.some((input) => input.checked)) setExtrasOpen(true);
  else renderExtrasButton();
  const shareExtras = () => {
    const picked = extraInputs.filter((input) => input.checked && input.value !== 'feedback').map((input) => input.value);
    if (picked.join() !== loadShowState().extras.join()) updateShowState({ extras: picked }, 'form');
  };
  extraInputs.forEach((input) => input.addEventListener('change', () => {
    const amount = input.value === 'feedback' ? 0 : (EXTRA_AMOUNTS as Record<string, number>)[input.value] ?? 0;
    floatDelta(input.closest('label'), input.checked ? amount : -amount);
    syncPrice(); shareExtras(); renderExtrasButton();
  }));
  syncPrice();
  // gemeinsamer Zustand: was Preistabelle oder Konfigurator ändern, übernimmt das Formular (das eigene Echo nicht)
  window.addEventListener('flyingstars:state-change', (event) => {
    const { state, source, reset: cleared } = (event as CustomEvent<{ state: ShowState; source?: string; reset?: boolean }>).detail;
    if (source === 'form' || cleared) return;
    if (state.drones !== null) takeDrones(state.drones);
    applyTier(state.tier);
    takeExtras(state);
    takeDate(state);
    syncDiscount(); syncPrice(); recheckStep1(form);
  });
  // Hinweis über einem gerade zugeschalteten Extra nach Aufwand (Marc, 12.12.2026): blendet direkt über dem Chip ein und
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
      const text = input.dataset.variable, chip = input.closest('label');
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
    for (const input of extraInputs.filter((i) => i.dataset.variable)) {
      const chip = input.closest('label')!;
      input.addEventListener('change', () => { if (input.checked) showTip(input); else if (tipFor === input) hideTip(); });
      input.addEventListener('focus', () => { if (input.checked) showTip(input); });
      input.addEventListener('blur', () => { if (tipFor === input) hideTip(); });
      // Hover nur auf Geräten mit Maus; Wegziehen schließt nur einen Hinweis, den das Hovern geöffnet hat (ein Fingertipp
      // meldet kurz nach dem Antippen pointerleave, der frische Hinweis bleibt seine 3,8 s stehen)
      chip.addEventListener('pointerenter', (e) => { if (canHover.matches && e.pointerType === 'mouse' && input.checked && tipFor !== input) showTip(input, 0); });
      chip.addEventListener('pointerleave', () => { if (tipFor === input && tipByHover && document.activeElement !== input) hideTip(); });
    }
    extraInputs.filter((i) => !i.dataset.variable).forEach((input) => input.addEventListener('change', hideTip));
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
  hint.seed(); // Vorbelegung ist der Ausgangswert, zählt nicht als Änderung
  // Freitext gehört nicht dauerhaft in die URL. Der erste HTTP-Aufruf ist zu diesem
  // Zeitpunkt bereits beim Hoster angekommen; das ersetzt keine Log-Minimierung.
  if (params.has('text') || params.has('show')) {
    const clean = new URL(location.href);
    clean.searchParams.delete('text'); clean.searchParams.delete('show');
    history.replaceState(history.state, '', clean.pathname + clean.search + clean.hash);
  }
  const sentNext = form.querySelector<HTMLElement>('[data-sent-next]')!;
  const SENT_DELAY = 2400;
  // Zurück aus dem Verlauf (bfcache): wieder das Formular, nicht die Bestätigung
  window.addEventListener('pageshow', (event) => { if (event.persisted) { form.classList.remove('is-sent'); sentNext.hidden = true; status.textContent = ''; } });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
    if (button.disabled) return;
    if (step === 0) {
      if (validate(steps[0])) { show(1); hint.settle(); }
      return;
    }
    const invalid = steps.findIndex((fieldset) => !validate(fieldset));
    if (invalid >= 0) { show(invalid, false); validate(steps[invalid]); return; }
    form.querySelectorAll<HTMLButtonElement>('[data-logo-inquiry] button').forEach(b => b.disabled = true);
    button.disabled = true; status.textContent = '';
    try {
      await logoInquiryReady;
      let token: string | undefined;
      if (turnstile) {
        status.textContent = t('contact.checkingForSpam');
        try {
          token = await turnstile.getToken();
        } catch {
          throw new SendError(t('contact.turnstileRetry'));
        }
      }
      button.textContent = t('contact.sending'); status.textContent = '';
      started.value = String(Math.floor(performance.now() - opened));
      const data = new FormData(form); logoInquiry.append(data);
      if (token) {
        data.set('cf-turnstile-response', token);
        // A request can redeem the token even if the response never reaches the browser.
        turnstile?.discard();
      }
      // Zufallswert als Bezug für die freiwillige Quellen-Frage auf der Danke-Seite (kein Tracking, nur diese Sitzung)
      const ref = [...crypto.getRandomValues(new Uint8Array(6))].map((b) => b.toString(16).padStart(2, '0')).join('');
      data.set('ref', ref);
      const result = await sendForm(form.action, data);
      if (result.state === 'not-configured') {
        status.textContent = t('contact.formDeliveryHasNotBeenSetUpYetNothingWas', {email:CONTACT.email});
      } else {
        status.textContent = t('contact.yourEnquiryHasBeenSentWeLlGetBackTo');
        // Only the provider-confirmed response carries an opaque request UUID.
        // Honeypots intentionally show success but never carry this confirmation.
        if (typeof result.requestId === 'string') window.dispatchEvent(new CustomEvent('flyingstars:lead-confirmed', { detail: { requestId: result.requestId } }));
        logoInquiry.clear(); form.reset(); restartTimer(); syncDate(); show(0, false); note('');
        // Auswahl ist verschickt: der gemeinsame Zustand (Preistabelle, Konfigurator, gespeicherte Angaben) beginnt leer
        clearShowState('form'); delete date?.dataset.auto; setFeedback(0, false); setExtrasOpen(false); syncPrice(); syncDiscount();
        // Weiter zur Danke-Seite (Moritz 18.11.2026). Kurz warten, damit Bestätigung, Himmel-Gruß und eine erlaubte
        // Conversion-Meldung noch auf dieser Seite laufen. Runde 5 (Marc, 03.12.2026: Danke-Zeichen und volles Formular
        // zugleich ist uneindeutig): bis dahin steht nur die Bestätigung mit „Gleich geht es weiter“ und einem Link.
        // Erst hier, nach bestätigtem `sent`: der Bezug ordnet die Herkunftsantwort der Danke-Seite dieser Anfrage zu.
        try {
          sessionStorage.setItem(INQUIRY_REF_KEY, ref);
          sessionStorage.setItem(INQUIRY_THREAD_KEY, JSON.stringify({ anlass: String(data.get('anlass') ?? ''), datum: data.get('datum-offen') ? '' : String(data.get('datum') ?? '') }));
          if (result.followUp) sessionStorage.setItem(INQUIRY_FOLLOWUP_KEY, JSON.stringify(result.followUp)); else sessionStorage.removeItem(INQUIRY_FOLLOWUP_KEY);
        } catch { /* privat */ }
        form.classList.add('is-sent'); sentNext.hidden = false;
        sentNext.style.setProperty('--sent-delay', `${SENT_DELAY}ms`);
        setTimeout(() => location.assign(localizedHref('/danke/', localeFromPath(location.pathname))), SENT_DELAY);
      }
    } catch (error) {
      // Servermeldungen (Validierung, Provider) wörtlich; Netz- und Formatfehler als lokalisierter Ersatztext.
      const detail = error instanceof SendError ? error.detail : undefined;
      status.textContent = t('contact.valuePleaseTryAgainLaterOrEmailTeamFlyingstarsArt', { email:CONTACT.email, v0: detail ?? t('contact.deliveryFailed') });
    }
    finally { form.querySelectorAll<HTMLButtonElement>('[data-logo-inquiry] button').forEach(b => b.disabled = false); button.disabled = false; button.textContent = logoInquiry.buttonText(); status.focus(); }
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
