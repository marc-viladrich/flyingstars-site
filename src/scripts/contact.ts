import { logoInquiryReady } from './logo-inquiry.mjs';
import { logoInquiryForm } from './logo-inquiry-form';
import {parseInquiry} from '../content/inquiry.mjs';
import {contact as CONTACT} from '../content/contact.mjs';
import { t } from '../i18n/ui.mjs';
import { INQUIRY_REF_KEY, INQUIRY_THREAD_KEY, INQUIRY_FOLLOWUP_KEY } from '../content/inquiry-source.mjs';
import { localizedHref, localeFromPath } from '../i18n/routing.mjs';
import { sendForm, SendError, setFieldError, clearErrorsOnInput } from './form-contract';
import { showBudget, extrasBreakdown, artMin, dronesAfterArtChange, commitDrones, droneStops, stopAtLeast, stopStep, DRONES_MIN, DRONES_MAX, TWO_D_LIMIT, type ShowArt } from '../content/show-packages';
import { money } from '../lib/price-core.mjs';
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
  // 02.12. (Marc): Art der Show, Drohnenzahl und Budget statt Paket. Vorbelegt aus der Adresse (Konfigurator, alte
  // ?paket=…-Links über parseInquiry), alles änderbar.
  // Runde 5 (Marc, 03.12.2026): dieselbe Logik wie im Konfigurator mit denselben Funktionen (show-packages.ts). Nach der
  // Wahl der Art stehen Drohnenzahl und Richtpreis als Platzhalter im Feld, nicht als Wert; der Richtpreis steht zusätzlich
  // als Satz darunter und folgt Art, Drohnenzahl und Extras. Ein Wechsel der Art setzt eine eingetragene Drohnenzahl wie der
  // Konfigurator (dronesAfterArtChange), eine getippte Zahl unter der Mindestzahl der Art wird beim Verlassen des Felds
  // angehoben, mit Hinweis am Feld (commitDrones). Ein eigenes Budget bleibt stehen; ein Budget aus der Adresse ist ein
  // Richtwert und rechnet mit, solange es niemand ändert.
  const artInputs = [...form.querySelectorAll<HTMLInputElement>('[name=art]')];
  const dronesInput = form.querySelector<HTMLInputElement>('[name=drohnen]')!;
  const budgetInput = form.querySelector<HTMLInputElement>('[name=budget]')!;
  const dronesNote = form.querySelector<HTMLElement>('#f-drohnen-note')!;
  const priceLine = form.querySelector<HTMLElement>('[data-show-price]')!;
  const formatBudget = (amount: number) => money(amount, locale);
  const ART_NAME: Record<ShowArt, string> = { '2d': t('preise.artName.2d'), '3d': t('preise.artName.3d'), story: t('preise.artName.story') };
  let autoBudget = '';
  let lastArt: ShowArt | undefined;
  const chosenArt = () => { const value = artInputs.find((input) => input.checked)?.value; return value && value !== 'offen' ? value as ShowArt : undefined; };
  const typedDrones = () => { const n = Number(dronesInput.value); return dronesInput.value && Number.isFinite(n) && n > 0 ? Math.round(n) : undefined; };
  const note = (text: string) => { dronesNote.textContent = text; };
  const syncBudget = () => {
    const art = chosenArt();
    dronesInput.min = String(art ? artMin(art) : DRONES_MIN);
    dronesInput.placeholder = art ? String(artMin(art)) : '';
    const extras = [...form.querySelectorAll<HTMLInputElement>('[name=extras]:checked')].map((input) => input.value);
    // Solange die Zahl noch getippt wird, gilt für den Preis mindestens die Mindestzahl der Art (wie showArtPrice)
    const drones = art ? Math.max(typedDrones() ?? artMin(art), artMin(art)) : 0;
    const price = art ? formatBudget(showBudget(art, drones, extras)) : '';
    budgetInput.placeholder = price;
    // ein Richtwert aus der Adresse rechnet mit (ohne Art bleibt er stehen), ein eigenes Budget nie
    if (price && budgetInput.value && budgetInput.value === autoBudget) { budgetInput.value = price; autoBudget = price; }
    priceLine.hidden = !art;
    priceLine.replaceChildren();
    if (art) {
      const [before, after] = t('contactform.guidePrice', { art: ART_NAME[art], n: drones, price: '\u0000' }).split('\u0000');
      const strong = document.createElement('b'); strong.textContent = price;
      priceLine.append(before, strong, after ?? '');
      // Runde 6 (Marc, 03.12.2026): je eine eigene Zeile, was die Extras beitragen; Namen wie an den Pills
      const name = (id: string) => form.querySelector<HTMLInputElement>(`[name=extras][value="${id}"]`)?.nextElementSibling?.textContent?.trim() ?? id;
      // Runde 7 (Marc, 03.12.2026): Foto & Video ist bei 3D+ inklusive (kein Aufpreis), die Schweiz kostet den Betrag der
      // Paketdetails. Eine getippte Zahl zwischen zwei Preisstufen kostet wie die nächste Stufe: das sagt eine eigene Zeile.
      const { fixed, included, floor, effort } = extrasBreakdown(extras, art);
      const typed = typedDrones(), stop = typed !== undefined && typed >= artMin(art) && typed <= DRONES_MAX && !droneStops(art).includes(typed) ? stopAtLeast(art, typed) : 0;
      const lines = [
        ...(stop > typed! ? [t('contactform.guidePriceSameUpTo', { n: stop })] : []),
        ...fixed.map((x) => x.id === 'schweiz' ? t('contactform.guidePriceSwiss', { price: formatBudget(x.amount) }) : t('contactform.guidePriceIncluded', { price: formatBudget(x.amount), name: name(x.id) })),
        ...included.map(() => t('contactform.guidePriceFilmIncluded')),
        ...(floor ? [t('contactform.guidePriceIndoor', { price: formatBudget(floor.amount) })] : []),
        ...(effort.length ? [t('contactform.guidePriceEffortList', { list: effort.map(name).join(', ') })] : []),
      ];
      for (const text of lines) { const line = document.createElement('span'); line.className = 'show-price-x'; line.textContent = text; priceLine.append(line); }
    }
  };
  /** Getippte Drohnenzahl übernehmen: unter der Mindestzahl anheben, über 1000 kappen, 2D ab 400 wird 3D (wie der Regler). */
  const commit = () => {
    const art = chosenArt(), n = typedDrones();
    if (!art || n === undefined) return;
    const next = commitDrones(art, n);
    if (next.drones !== n) dronesInput.value = String(next.drones);
    if (next.art !== art) { const input = artInputs.find((i) => i.value === next.art); if (input) { input.checked = true; lastArt = next.art; input.dispatchEvent(new Event('input', { bubbles: true })); } } // der Himmel zeigt die neue Art
    if (next.note === 'floor') note(t('contactform.dronesRaised', { art: ART_NAME[art], n: next.drones }));
    else if (next.note === 'max') note(t('contactform.dronesMax', { n: next.drones }));
    else if (next.note === 'twoDMax') note(t('preise.art2dMax', { n: TWO_D_LIMIT }));
    setFieldError(form, 'drohnen', '');
    syncBudget();
  };
  const setShow = ({ art, drones, budget }: { art?: string; drones?: number; budget?: number }) => {
    const input = art ? artInputs.find((i) => i.value === art) : undefined;
    if (input) input.checked = true;
    lastArt = chosenArt();
    if (drones) { dronesInput.value = String(drones); commit(); note(''); }
    // ein übergebener Betrag (Festpreis, Preisbox) ist ein Richtwert: er rechnet mit, solange niemand ihn ändert
    if (budget) { autoBudget = formatBudget(budget); budgetInput.value = autoBudget; }
    syncBudget();
  };
  setShow({ art: prefill.art, drones: prefill.drohnen, budget: prefill.budget });
  artInputs.forEach((input) => input.addEventListener('change', () => {
    const art = chosenArt(), n = typedDrones();
    note('');
    if (art && n !== undefined) {
      const next = dronesAfterArtChange(lastArt, art, n);
      dronesInput.value = String(next.drones);
      // Runde 8 (Marc, 03.12.2026): derselbe kurze Satz wie beim Eintippen, für jede Art („Eine 3D+ Show beginnt bei 300 Drohnen.“)
      if (next.note === 'floor') note(t('contactform.dronesRaised', { art: ART_NAME[art], n: artMin(art) }));
      else if (next.note === 'twoDMax') note(t('preise.art2dMax', { n: TWO_D_LIMIT }));
    }
    lastArt = art;
    syncBudget();
  }));
  // Runde 7 (Marc, 03.12.2026): Pfeiltasten, Bild-Tasten und die Pfeile im Feld springen zur nächsten Preisstufe wie der
  // Regler des Konfigurators (droneStops/stopStep), jeder Schritt ändert also den Preis. Eintippen bleibt frei.
  let stepFrom: number | undefined;
  const stepTo = (dir: number, steps = 1) => {
    const art = chosenArt(); if (!art) return false;
    const n = stepFrom ?? typedDrones();
    dronesInput.value = String(n === undefined ? artMin(art) : n < artMin(art) && dir > 0 ? artMin(art) : stopStep(art, n, dir, steps));
    note(''); commit(); stepFrom = typedDrones();
    hint.note('drohnen', true); // per Taste oder Pfeil im Feld: eine echte Änderung, auch ohne change-Ereignis
    return true;
  };
  dronesInput.addEventListener('focus', () => { stepFrom = typedDrones(); });
  dronesInput.addEventListener('keydown', (e) => {
    const dir = { ArrowUp: 1, ArrowDown: -1, PageUp: 1, PageDown: -1 }[e.key];
    if (dir && stepTo(dir, e.key.startsWith('Page') ? 5 : 1)) e.preventDefault();
  });
  dronesInput.addEventListener('input', (e) => {
    // Die Pfeile im Feld (Maus, Mausrad) melden sich ohne inputType und um genau 1 versetzt: dann zur nächsten Stufe
    const kind = (e as InputEvent).inputType, n = typedDrones();
    if (!kind && stepFrom !== undefined && n !== undefined && Math.abs(n - stepFrom) === 1 && stepTo(Math.sign(n - stepFrom))) return;
    stepFrom = n; note(''); syncBudget();
  });
  dronesInput.addEventListener('change', () => { commit(); stepFrom = typedDrones(); });
  budgetInput.addEventListener('input', () => { autoBudget = ''; });
  form.addEventListener('change', (event) => { if ((event.target as HTMLInputElement).name === 'extras') syncBudget(); });
  window.addEventListener('flyingstars:logo-inquiry', () => {
    // Das im Konfigurator angehängte Logo bringt seine Drohnenzahl und Art mit (nur bei einem neuen Anhang)
    const shown = logoInquiry.takeShow();
    if (shown) { setShow({ art: shown.art, drones: shown.drones }); hint.skip(); }
  });
  // ein Anhang aus dieser Sitzung (andere Seite, neu geladen): Angaben aus der Adresse gehen vor
  void logoInquiryReady.then(() => { const shown = logoInquiry.takeShow(); if (shown && !prefill.drohnen) { setShow({ art: shown.art, drones: shown.drones }); hint.skip(); } });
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
    autoBudget = ''; budgetInput.value = ''; dronesInput.value = '';
    setShow({ art: pack.art, drones: pack.drohnen, budget: pack.budget });
    show(0, false);
    form.closest('section')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    history.replaceState(null, '', '#anfrage');
  };
  // Extras (Runde 5): im ersten Schritt bei Drohnenzahl und Budget, weil sie den Richtpreis ändern; eingeklappt hinter einem
  // Knopf. Von der Preisseite gewählte Extras (?extras=…) sind vorbelegt und offen. Ohne JavaScript ist das Feld offen.
  const extras = prefill.extras;
  const extraInputs = [...form.querySelectorAll<HTMLInputElement>('[name=extras]')];
  const extrasField = form.querySelector<HTMLElement>('[data-extras-field]')!;
  const extrasAdd = form.querySelector<HTMLButtonElement>('[data-extras-add]')!;
  const openExtras = (focus: boolean) => {
    extrasField.classList.add('open'); extrasAdd.setAttribute('aria-expanded', 'true');
    if (focus) extraInputs[0]?.focus({ preventScroll: true });
  };
  form.classList.add('has-extras-toggle'); extrasAdd.hidden = false;
  extrasAdd.addEventListener('click', () => openExtras(true));
  const extraPicks = extraInputs.filter((input) => extras.includes(input.value));
  if (extraPicks.length) { extraPicks.forEach((input) => { input.checked = true; }); openExtras(false); syncBudget(); }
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
        logoInquiry.clear(); form.reset(); restartTimer(); syncDate(); show(0, false); syncBudget();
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
