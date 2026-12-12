import { logoInquiryReady } from './logo-inquiry.mjs';
import { logoInquiryForm } from './logo-inquiry-form';
import {parseInquiry,inquiryEstimate} from '../content/inquiry.mjs';
import {contact as CONTACT} from '../content/contact.mjs';
import { t } from '../i18n/ui.mjs';
import { INQUIRY_REF_KEY, INQUIRY_THREAD_KEY, INQUIRY_FOLLOWUP_KEY } from '../content/inquiry-source.mjs';
import { localizedHref, localeFromPath, formatNumber, localeFormat } from '../i18n/routing.mjs';
import { sendForm, SendError, setFieldError, clearErrorsOnInput } from './form-contract';
import { DRONES_MIN, DRONES_MAX, DRONES_START, DRONES_STEP, discountsFor, dronesForPackage } from '../content/price-model.mjs';
import { percent } from '../content/offer-core.mjs';
import { startingPrice } from '../lib/price.mjs';
import { counter } from './count-to.js';
import { contactTurnstile } from './contact-turnstile';
import { dateCalendar, isoDay } from './date-field';
import { unsureHint } from './unsure-hint';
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
  // Preismodell 2027 (12.12.2026): nur noch die Drohnenzahl, als letztes Feld der Show direkt über den Extras. Daneben der
  // Ab-Preis (dieselbe Funktion wie Konfigurator und Preisseite, price-model.mjs) plus die Extras mit festem Betrag
  // (inquiryEstimate, inquiry.mjs), ohne Eingabe für den Platzhalter 200. Vorbelegt aus der Adresse (?drohnen=…, alte
  // ?paket=…/?art=…-Links über parseInquiry), dem Logo aus dem Konfigurator oder dem Konfigurator auf derselben Seite.
  // Marc, 12.12.2026: kein Budgetfeld (die Drohnenzahl sagt es schon) und keine Obergrenze. Unter 100 wird beim Verlassen
  // des Felds angehoben; über DRONES_MAX bleibt die Zahl stehen, mit ruhigem Hinweis „Großshow“, und der Ab-Preis rechnet
  // linear weiter. Die Mails kennzeichnen solche Anfragen als Großanfrage.
  const dronesInput = form.querySelector<HTMLInputElement>('[name=drohnen]')!;
  const dronesNote = form.querySelector<HTMLElement>('#f-drohnen-note')!;
  const priceEl = form.querySelector<HTMLElement>('[data-drones-price]')!;
  const priceBox = priceEl.closest<HTMLElement>('.drones-price')!;
  const starEl = form.querySelector<HTMLElement>('[data-drones-star]');
  const footEl = form.querySelector<HTMLElement>('[data-drones-foot]');
  const extraInputs = [...form.querySelectorAll<HTMLInputElement>('[name=extras]')];
  // Zwischenwerte des Zähllaufs auf volle 50 € wie im Konfigurator, der Endwert genau (Extras wie 490 € sind keine 50er)
  let target = 0;
  const setPrice = counter(priceEl, { format: (v: number) => startingPrice(v === target ? v : Math.round(v / 50) * 50, locale) });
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
  // Extras nach Aufwand (Marc, 12.12.2026: „unmissverständlich sichtbar, dass das nicht kostenlos ist“): „*“ am Preis, eine
  // Fußnote darunter, beim Zuschalten ein kurzes Leuchten (nur mit Bewegung, CSS). Ohne solche Extras bleibt der Block ruhig.
  let variableCount = 0, variablePulse = 0;
  const syncVariable = (variable: string[]) => {
    const on = variable.length > 0, grew = variable.length > variableCount;
    variableCount = variable.length;
    priceBox.classList.toggle('has-variable', on);
    if (footEl) {
      footEl.hidden = !on;
      footEl.textContent = on ? t('contactform.variableExtras', { extras: extraInputs.filter((input) => variable.includes(input.value)).map((input) => input.dataset.short ?? input.value).join(' & ') }) : '';
    }
    if (starEl) starEl.title = on ? footEl?.textContent ?? '' : '';
    if (grew) {
      priceBox.classList.remove('is-variable-on'); void priceBox.offsetWidth; priceBox.classList.add('is-variable-on');
      clearTimeout(variablePulse); variablePulse = window.setTimeout(() => priceBox.classList.remove('is-variable-on'), 1200);
    } else if (!on) priceBox.classList.remove('is-variable-on');
  };
  /** Ab-Preis zur Zahl im Feld und den gewählten Extras; solange getippt wird, mindestens 100, ohne Obergrenze. */
  const syncPrice = () => {
    const picked = extraInputs.filter((input) => input.checked);
    const { amount, variable } = inquiryEstimate(Math.max(DRONES_MIN, typedDrones() ?? DRONES_START), picked.map((input) => input.value));
    syncVariable(variable);
    if (amount === target) return;
    const first = target === 0;
    target = amount; setPrice(amount);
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
  /** Drohnenzahl von außen (Adresse, Logo, Paketkarte, Konfigurator); zählt nicht als eigene Eingabe. */
  const setShow = ({ drones }: { drones?: number }) => {
    if (drones) { dronesInput.value = String(drones); commit(); }
    syncPrice();
  };
  setShow({ drones: prefill.drohnen });
  // Konfigurator auf derselben Seite (Preisseite): seine Drohnenzahl übernimmt das Formular, solange niemand selbst eine Zahl
  // eingetippt hat. Das Formular sendet selbst kein flyingstars:drones-change, also keine Schleife. Was vor dem Laden dieses
  // Moduls passiert ist, merkt sich ContactForm.astro in data-cfg-drones.
  let dronesTyped = Boolean(prefill.drohnen);
  const fromConfigurator = (value: unknown) => {
    const n = Math.round(Number(value));
    if (dronesTyped || !Number.isFinite(n) || n < DRONES_MIN || n === typedDrones()) return;
    if (!dronesInput.value && n === DRONES_START) return; // Startwert des Konfigurators = Platzhalter, Feld bleibt leer (Richtwert)
    setShow({ drones: n });
  };
  window.addEventListener('flyingstars:drones-change', (event) => {
    const detail = (event as CustomEvent<{ drones?: number; source?: string }>).detail;
    if (detail?.source !== 'contact-form') fromConfigurator(detail?.drones);
  });
  if (form.dataset.cfgDrones) fromConfigurator(form.dataset.cfgDrones);
  // Pfeiltasten und Bild-Tasten: in Zehnerschritten wie der Regler des Konfigurators (Bild ±100). Eintippen bleibt frei.
  dronesInput.addEventListener('keydown', (e) => {
    const step = { ArrowUp: DRONES_STEP, ArrowDown: -DRONES_STEP, PageUp: 10 * DRONES_STEP, PageDown: -10 * DRONES_STEP }[e.key];
    if (!step) return;
    e.preventDefault();
    const n = typedDrones() ?? DRONES_START;
    const snapped = step > 0 ? Math.floor(n / DRONES_STEP) * DRONES_STEP + step : Math.ceil(n / DRONES_STEP) * DRONES_STEP + step;
    dronesInput.value = String(Math.max(DRONES_MIN, snapped)); // nach oben offen, auch über 1.500
    dronesTyped = true; largeNote(); syncPrice();
    dronesInput.dispatchEvent(new Event('input', { bubbles: true })); // Himmel und Hinweis sehen die Änderung
    hint.note('drohnen', true);
  });
  dronesInput.addEventListener('input', (event) => { if (event.isTrusted) dronesTyped = true; largeNote(); syncPrice(); });
  dronesInput.addEventListener('change', commit);
  // Rabatte zum gewählten Datum (Moritz, 12.12.2026): ein kurzer Satz unter dem Feld, sobald ein Datum steht
  const discountLine = form.querySelector<HTMLElement>('[data-date-discount]');
  const DISCOUNT_NAME = { early: t('contactform.discountEarly'), winter: t('contactform.discountWinter'), weekday: t('contactform.discountWeekday') };
  const syncDiscount = () => {
    if (!discountLine) return;
    const { discounts, total } = date && !date.disabled ? discountsFor(date.value) : { discounts: [], total: 0 };
    discountLine.textContent = total ? t('contactform.dateDiscount', { percent: percent(total, locale), list: discounts.map((d) => DISCOUNT_NAME[d.id]).join(', ') }) : '';
  };
  date?.addEventListener('input', syncDiscount); date?.addEventListener('change', syncDiscount); dateOpen?.addEventListener('change', syncDiscount);
  syncDiscount();
  window.addEventListener('flyingstars:logo-inquiry', () => {
    // Das im Konfigurator angehängte Logo bringt seine Drohnenzahl mit (nur bei einem neuen Anhang)
    const shown = logoInquiry.takeShow();
    if (shown) { setShow({ drones: shown.drones }); hint.skip(); }
  });
  // ein Anhang aus dieser Sitzung (andere Seite, neu geladen): Angaben aus der Adresse gehen vor
  void logoInquiryReady.then(() => { const shown = logoInquiry.takeShow(); if (shown && !prefill.drohnen) { setShow({ drones: shown.drones }); hint.skip(); } });
  // Text typed into the price calculator's sky preview and the show put together in the configurator, written into
  // the message as an editable draft. Values are only assigned, never parsed as HTML.
  const skyText = prefill.text;
  const showSummary = prefill.show;
  const message = form.querySelector<HTMLTextAreaElement>('[name=message]');
  const draft = [showSummary, skyText && t('contact.textInTheSkyValue', { v0: skyText })].filter(Boolean).join('\n');
  if (draft && message && !message.value) message.value = draft;
  // Paketkarten auf derselben Seite (Startseite): Klick setzt die Drohnenzahl des Pakets im Formular und springt hin, statt
  // zu /kontakt/
  selectPackage = (name) => {
    const drones = dronesForPackage(name);
    if (!drones) return;
    setShow({ drones });
    show(0, false);
    form.closest('section')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    history.replaceState(null, '', '#anfrage');
  };
  // Extras (Runde 5): im ersten Schritt bei der Show, eingeklappt hinter einem Knopf. Von der Preisseite gewählte Extras (?extras=…) sind vorbelegt und offen. Ohne JavaScript ist das Feld offen.
  const extras = prefill.extras;
  const extrasField = form.querySelector<HTMLElement>('[data-extras-field]')!;
  const extrasAdd = form.querySelector<HTMLButtonElement>('[data-extras-add]')!;
  const openExtras = (focus: boolean) => {
    extrasField.classList.add('open'); extrasAdd.setAttribute('aria-expanded', 'true');
    if (focus) extraInputs[0]?.focus({ preventScroll: true });
  };
  form.classList.add('has-extras-toggle'); extrasAdd.hidden = false;
  extrasAdd.addEventListener('click', () => openExtras(true));
  const extraPicks = extraInputs.filter((input) => extras.includes(input.value));
  if (extraPicks.length) { extraPicks.forEach((input) => { input.checked = true; }); openExtras(false); }
  extraInputs.forEach((input) => input.addEventListener('change', syncPrice));
  syncPrice();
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
      if (!text || !chip || !input.checked || !extrasField.classList.contains('open') && form.classList.contains('has-extras-toggle')) return;
      if (tipFor && tipFor !== input) tipFor.removeAttribute('aria-describedby');
      tipFor = input;
      tip.textContent = text;
      tip.style.setProperty('--tip-x', '0%');
      const field = extrasField.getBoundingClientRect(), box = chip.getBoundingClientRect();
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
        logoInquiry.clear(); form.reset(); restartTimer(); syncDate(); show(0, false); note(''); dronesTyped = false; syncPrice(); syncDiscount();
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
  // Delayed enhancement must keep the field someone is already using visible.
  show(Math.max(0, steps.findIndex((fieldset) => fieldset.contains(document.activeElement))), false);
}
