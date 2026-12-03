import { logoInquiryReady } from './logo-inquiry.mjs';
import { logoInquiryForm } from './logo-inquiry-form';
import {parseInquiry} from '../content/inquiry.mjs';
import {contact as CONTACT} from '../content/contact.mjs';
import { t } from '../i18n/ui.mjs';
import { INQUIRY_REF_KEY, INQUIRY_THREAD_KEY } from '../content/inquiry-source.mjs';
import { localizedHref, localeFromPath } from '../i18n/routing.mjs';
import { sendForm, SendError, setFieldError, clearErrorsOnInput } from './form-contract';
import { showBudget, type ShowArt } from '../content/show-packages';
import { money } from '../lib/price-core.mjs';
import { contactTurnstile } from './contact-turnstile';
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
    date.required = !dateOpen.checked; date.disabled = dateOpen.checked;
    if (dateOpen.checked) { date.value = ''; date.removeAttribute('aria-invalid'); const e = form.querySelector<HTMLElement>('[data-err-for="datum"]'); if (e) e.textContent = ''; }
  };
  dateOpen?.addEventListener('change', syncDate); syncDate();
  const validate = (container: Element) => {
    const fields = [...container.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>('input,select,textarea')];
    let first: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | undefined;
    fields.forEach((field) => {
      const valid = field.checkValidity();
      setFieldError(form, field.name, valid ? '' : field.type === 'radio' ? t('contact.pleaseChooseAnOccasion') : field.validity.tooLong ? t('contact.shortenInput') : field.type === 'email' && field.value ? t('contact.pleaseEnterAValidEmailAddress') : field.dataset.msg || t('contact.pleaseFillInThisField'));
      if (!valid) first ||= field;
    });
    first?.focus();
    return !first;
  };
  form.noValidate = true;
  form.querySelectorAll<HTMLElement>('.ask-steps').forEach((element) => { element.hidden = false; });
  form.querySelector<HTMLElement>('[data-next]')?.removeAttribute('hidden');
  form.querySelector('[data-next]')?.addEventListener('click', () => { if (validate(steps[step])) show(1); });
  form.querySelector('[data-back]')?.addEventListener('click', () => show(0));
  clearErrorsOnInput(form);
  const params = new URLSearchParams(location.search);
  const prefill=parseInquiry(params);
  // 02.12. (Marc): Art der Show, Drohnenzahl und Budget statt Paket. Vorbelegt aus der Adresse (Konfigurator, alte
  // ?paket=…-Links über parseInquiry), alles änderbar. Das Budget ist ein Richtwert aus Art, Drohnenzahl und Extras und
  // rechnet mit, solange niemand selbst etwas hineinschreibt.
  const artInputs = [...form.querySelectorAll<HTMLInputElement>('[name=art]')];
  const dronesInput = form.querySelector<HTMLInputElement>('[name=drohnen]')!;
  const budgetInput = form.querySelector<HTMLInputElement>('[name=budget]')!;
  const formatBudget = (amount: number) => money(amount, locale);
  let autoBudget = '';
  const chosenArt = () => artInputs.find((input) => input.checked)?.value;
  const syncBudget = () => {
    if (budgetInput.value && budgetInput.value !== autoBudget) return; // eigene Angabe bleibt stehen
    const art = chosenArt(), drones = Number(dronesInput.value);
    const extras = [...form.querySelectorAll<HTMLInputElement>('[name=extras]:checked')].map((input) => input.value);
    autoBudget = art && art !== 'offen' && drones ? formatBudget(showBudget(art as ShowArt, drones, extras)) : '';
    budgetInput.value = autoBudget;
  };
  const setShow = ({ art, drones, budget }: { art?: string; drones?: number; budget?: number }) => {
    const input = art ? artInputs.find((i) => i.value === art) : undefined;
    if (input) input.checked = true;
    if (drones) dronesInput.value = String(drones);
    // ein übergebener Betrag (Festpreis, Preisbox) gilt als Richtwert, solange er zur Auswahl passt
    if (budget) { autoBudget = formatBudget(budget); budgetInput.value = autoBudget; } else syncBudget();
  };
  setShow({ art: prefill.art, drones: prefill.drohnen, budget: prefill.budget });
  // eine Art mit höherem Einstieg hebt eine kleinere Drohnenzahl an (wie der Regler im Konfigurator)
  artInputs.forEach((input) => input.addEventListener('change', () => {
    const min = Number(input.dataset.artMin);
    if (min && dronesInput.value && Number(dronesInput.value) < min) dronesInput.value = String(min);
    syncBudget();
  }));
  dronesInput.addEventListener('input', syncBudget);
  form.addEventListener('change', (event) => { if ((event.target as HTMLInputElement).name === 'extras') syncBudget(); });
  window.addEventListener('flyingstars:logo-inquiry', () => {
    // Das im Konfigurator angehängte Logo bringt seine Drohnenzahl und Art mit (nur bei einem neuen Anhang)
    const shown = logoInquiry.takeShow();
    if (shown) setShow({ art: shown.art, drones: shown.drones });
  });
  // ein Anhang aus dieser Sitzung (andere Seite, neu geladen): Angaben aus der Adresse gehen vor
  void logoInquiryReady.then(() => { const shown = logoInquiry.takeShow(); if (shown && !prefill.drohnen) setShow({ art: shown.art, drones: shown.drones }); });
  // Text typed into the price calculator's sky preview and the show put together in the configurator, written into
  // the message as an editable draft. Values are only assigned, never parsed as HTML.
  const skyText = prefill.text;
  const showSummary = prefill.show;
  const message = form.querySelector<HTMLTextAreaElement>('[name=message]');
  const draft = [showSummary, skyText && t('contact.textInTheSkyValue', { v0: skyText })].filter(Boolean).join('\n');
  if (draft && message && !message.value) message.value = draft;
  // Paketkarten auf derselben Seite (Startseite): Klick wählt das Paket im Formular und springt hin, statt zu /kontakt/
  selectPackage = (name) => {
    const pack = parseInquiry(new URLSearchParams({ paket: name }));
    if (!pack.art) return;
    autoBudget = ''; budgetInput.value = '';
    setShow({ art: pack.art, drones: pack.drohnen, budget: pack.budget });
    show(0, false);
    form.closest('section')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    history.replaceState(null, '', '#anfrage');
  };
  // Extras von der Preisseite: Feld einblenden und vorbelegen
  const extras = prefill.extras;
  const extraInputs = [...form.querySelectorAll<HTMLInputElement>('[name=extras]')];
  const extraPicks = extraInputs.filter((input) => extras.includes(input.value));
  if (extraPicks.length) {
    extraPicks.forEach((input) => { input.checked = true; });
    form.querySelector<HTMLElement>('[data-extras-field]')!.hidden = false;
  }
  const occasion = prefill.anlass;
  // Ein Anlass aus der Adresse ist ausdrückliche Absicht (Fallstudie, Startseiten-Karte, Konfigurator) und schlägt die
  // Vorauswahl der Anlass-Seite; ändern kann man ihn danach frei.
  const occasionInput = occasion ? [...form.querySelectorAll<HTMLInputElement>('[name=anlass]')].find((input) => input.value === occasion) : undefined;
  if (occasionInput) occasionInput.checked = true;
  // Freitext gehört nicht dauerhaft in die URL. Der erste HTTP-Aufruf ist zu diesem
  // Zeitpunkt bereits beim Hoster angekommen; das ersetzt keine Log-Minimierung.
  if (params.has('text') || params.has('show')) {
    const clean = new URL(location.href);
    clean.searchParams.delete('text'); clean.searchParams.delete('show');
    history.replaceState(history.state, '', clean.pathname + clean.search + clean.hash);
  }
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
    if (button.disabled) return;
    if (step === 0) {
      if (validate(steps[0])) show(1);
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
        logoInquiry.clear(); form.reset(); restartTimer(); syncDate(); show(0, false);
        // Weiter zur Danke-Seite (Moritz 18.11.2026). Kurz warten, damit Bestätigung, Himmel-Gruß und eine erlaubte
        // Conversion-Meldung noch auf dieser Seite laufen.
        // Erst hier, nach bestätigtem `sent`: der Bezug ordnet die Herkunftsantwort der Danke-Seite dieser Anfrage zu.
        try {
          sessionStorage.setItem(INQUIRY_REF_KEY, ref);
          sessionStorage.setItem(INQUIRY_THREAD_KEY, JSON.stringify({ anlass: String(data.get('anlass') ?? ''), datum: data.get('datum-offen') ? '' : String(data.get('datum') ?? '') }));
        } catch { /* privat */ }
        setTimeout(() => location.assign(localizedHref('/danke/', localeFromPath(location.pathname))), 2400);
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
