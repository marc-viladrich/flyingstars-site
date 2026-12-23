// Kontaktmails im FlyingStars-Stil (03.12.2026, Marcs Freigabe der Prototypen in
// freelance/clients/flyingstars/36-kontaktmails-2026-12-03 im Hub): Benachrichtigung ans Team (deutsch), Eingangsbestätigung
// an die anfragende Person (DE/EN/NL, Ansprache „ihr“ wie auf der Danke-Seite) und die Herkunftsantwort der Danke-Seite.
//
// Mailprogramme verstehen nur Tabellen mit Inline-Styles; deshalb kein Komponentensystem, sondern Vorlagen.
// Bilder kommen als eingebettete Anhänge (cid:), Space Grotesk als eingebettete Schrift (mail-font.mjs). Gmail und
// Outlook für Windows laden keine Webfonts und zeigen die Überschriften in Systemschrift (Marc, Runde 2: lieber echter
// Text als ein Bild). Das Logo ist ein Bild (scripts/mail-logo.mjs), mit dem Λ des echten FlyingStars-Logos.
//
// Die Bestätigung gibt alles zurück, was die Person geschickt hat, auch Freitext (Marc, Runde 2: „damit klar ist, dass
// alles angekommen ist“). Sie geht an eine Adresse, die jemand ins Formular getippt hat; vor dem Livegang deshalb
// Turnstile einschalten (docs/kontaktmails.md). Hochgeladene Dateien gehen nicht zurück, nur ihre Namen.

import { SPACE_GROTESK_500 } from './mail-font.mjs';
import LOGO from './mail-logo.json' with { type: 'json' };
import { localizedHref } from '../i18n/routing.mjs';
import { createTranslator } from '../i18n/ui.mjs';
import { LARGE_LEAD_DRONES } from '../content/inquiry.mjs';
import { confirmationLinks } from '../content/mail-links.mjs';

const localPath = (locale, path) => localizedHref(path, locale);

const C = { ground: '#0f0d0c', surface: '#161311', line: '#26231f', head: '#ede6da', text: '#f6f1e8', muted: '#a89c8b', faint: '#968b7b', accent: '#f5a73c', button: '#47433e' };
const DISPLAY = "'Space Grotesk','Segoe UI',Helvetica,Arial,sans-serif";
const BODY = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";

export const MAIL_ASSETS = {
  logo: { path: '/media/mail/logo.png', type: 'image/png' },
  line: { path: '/media/mail/verlauf.png', type: 'image/png' },
  chopper: { path: '/media/mail/chopper.gif', type: 'image/gif' },
};

export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const e = escapeHtml;
/** Gegen einzelne Wörter in der letzten Zeile: die letzten beiden Wörter fest verbinden. */
const keepLast = (html) => html.replace(/ (\S+)$/, '&nbsp;$1');

/** Vorname für Anrede und Knopf, nur wenn der Name wie ein Name aussieht (Buchstaben, Bindestrich, Apostroph). */
export function firstName(name) {
  const first = String(name ?? '').trim().split(/\s+/)[0] ?? '';
  return /^\p{L}[\p{L}'’-]{0,29}$/u.test(first) ? first : '';
}
const textBlock = (text) => e(text).replace(/\r\n|\r|\n/g, '<br>');

function head(title, { css = '' } = {}) {
  // Zwei Stilblöcke: Gmail verwirft bei Unverständlichem den ganzen Block, die Schrift steht deshalb allein.
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">`
    + `<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>${e(title)}</title>`
    + `<style>@font-face{font-family:"Space Grotesk";font-weight:500;font-style:normal;src:url(data:font/woff2;base64,${SPACE_GROTESK_500}) format("woff2");}</style>`
    + `<style>:root{color-scheme:dark;supported-color-schemes:dark}body{margin:0;padding:0;background:${C.ground}}a{color:${C.accent}}.num{font-feature-settings:"zero" 1}`
    + `@supports (-webkit-background-clip:text){.grad{background-image:linear-gradient(90deg,#ff9e29 0%,#db64e8 50%,#33edf2 100%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent}}`
    + `@media (max-width:620px){.wrap{padding-left:20px!important;padding-right:20px!important}.h1{font-size:30px!important}.hero{width:100%!important;height:auto!important}`
    + `.facts td.k{width:104px!important;padding-left:18px!important;padding-right:8px!important}.facts td.v{padding-right:18px!important}.facts td.cap{padding-left:18px!important;padding-right:18px!important}${css}}</style></head>`;
}
const shell = (preheader, rows) => `<body bgcolor="${C.ground}" style="margin:0;padding:0;background:${C.ground};">`
  + `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.ground};">${e(preheader)}</div>`
  + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.ground}" style="background:${C.ground};"><tr><td align="center" bgcolor="${C.ground}" style="padding:0;">`
  + `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">${rows}</table></td></tr></table></body></html>`;
const row = (pad, html, attrs = '') => `<tr><td class="wrap"${attrs} style="padding:${pad};">${html}</td></tr>`;
const label = (text, extra = '') => `<span style="font:500 12px/1 ${DISPLAY};letter-spacing:0.08em;text-transform:uppercase;color:${C.faint};${extra}">${e(text)}</span>`;
/** Kopfzeile in Orange; die letzten drei Wörter bleiben zusammen („um 14:32 Uhr“ bricht nicht auseinander). */
const kicker = (text) => `<p style="margin:0 0 10px;font:500 13px/1.4 ${DISPLAY};letter-spacing:0.08em;text-transform:uppercase;color:${C.accent};">${e(text).replace(/ (\S+) (\S+)$/, '&nbsp;$1&nbsp;$2')}</p>`;
/** Logo wie im Original: Punktzeichen, darunter FLYINGSTΛRS. */
const logo = (href) => {
  const img = `<img src="cid:logo" width="${LOGO.width}" height="${LOGO.height}" alt="FlyingStars" style="display:block;width:${LOGO.width}px;height:${LOGO.height}px;border:0;font:500 15px/1 ${DISPLAY};letter-spacing:0.2em;color:${C.head};">`;
  return href ? `<a href="${e(href)}" style="display:inline-block;text-decoration:none;">${img}</a>` : img;
};
const h1 = (html) => `<h1 class="h1" style="margin:0;font:500 36px/1.12 ${DISPLAY};letter-spacing:-0.02em;color:${C.head};">${html}</h1>`;
/** Verlaufswort *so* wie auf der Website; ohne Verlauf (Gmail, Outlook) in Orange. */
const gradWord = (escaped) => escaped.replace(/\*([^*]+)\*/, `<span class="grad" style="color:${C.accent};">$1</span>`);
/** Nachricht mit Akzentlinie links. */
const quote = (text) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>`
  + `<td width="2" bgcolor="${C.accent}" style="width:2px;background:${C.accent};"></td><td style="padding:2px 0 2px 18px;font:400 16px/1.6 ${BODY};color:${C.text};">${textBlock(text)}</td></tr></table>`;
const mailLink = (email) => `<a href="mailto:${e(email)}" style="color:${C.text};text-decoration:underline;text-decoration-color:#5a544d;">${e(email)}</a>`;
const telLink = (phone) => `<a href="tel:${e(phone.replace(/[^\d+]/g, ''))}" style="color:${C.text};text-decoration:none;">${e(phone)}</a>`;
const gradientLine = (opacity = 1) => `<tr><td style="padding:0;"><img src="cid:line" width="600" height="2" alt="" style="display:block;width:100%;height:2px;border:0;${opacity < 1 ? `opacity:${opacity};` : ''}"></td></tr>`;
/** Eckdaten-Karte: Zeilen [Label, Wert-HTML]; leere Werte fallen weg. */
function facts(caption, rows, note = '') {
  const filled = rows.filter(([, v]) => v);
  const cell = (k, v, last) => `<tr><td class="k num" width="120" style="padding:12px 0 ${last ? 22 : 0}px 24px;vertical-align:top;font:400 14px/1.5 ${BODY};color:${C.faint};">${e(k)}</td>`
    + `<td class="v num" style="padding:12px 24px ${last ? 22 : 0}px 0;vertical-align:top;font:400 16px/1.5 ${BODY};color:${C.text};">${v}</td></tr>`;
  return `<table role="presentation" class="facts" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.surface}" style="background:${C.surface};border:1px solid ${C.line};border-radius:6px;">`
    + `<tr><td class="cap" colspan="2" style="padding:22px 24px 6px;">${label(caption)}</td></tr>`
    + filled.map(([k, v], i) => cell(k, v, !note && i === filled.length - 1)).join('')
    + (note ? `<tr><td class="cap" colspan="2" style="padding:18px 24px 22px;font:400 14px/1.6 ${BODY};color:${C.muted};">${e(note)}</td></tr>` : '')
    + `</table>`;
}

const LOCALE_NAME = { de: 'Deutsch', en: 'Englisch', nl: 'Niederländisch' };
const dateFormat = (locale) => new Intl.DateTimeFormat({ de: 'de-DE', en: 'en-GB', nl: 'nl-NL' }[locale] ?? 'de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const formatDate = (iso, locale) => (iso ? dateFormat(locale).format(new Date(`${iso}T00:00:00Z`)) : '');
const RECEIVED = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' });
const DAY = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Berlin' });
/** „Donnerstag, 3. Dezember um 14:32 Uhr“ */
export const receivedAt = (date) => `${RECEIVED.format(date ?? new Date())} Uhr`;
const shortDate = (iso) => (iso ? new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`)) : '');

/** Betreff der Team-Mail; die Herkunftsantwort braucht denselben Betreff, damit Gmail sie in den Verlauf hängt. */
export const teamSubject = (occasion, date) => ['Neue Anfrage', occasion, date ? shortDate(date) : ''].filter(Boolean).join(' · ');

/** Neue Angabe der Ergänzungsmail ganz oben: Mailprogramme blenden in Verläufen Text aus, der schon in der ersten Mail
 * stand („See More“, „Gekürzten Inhalt anzeigen“). Was oben und anders aussieht, bleibt sichtbar. */
const sourceBox = (text) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 0;"><tr>`
  + `<td style="padding:14px 18px;border:1px solid ${C.accent};border-radius:6px;font:400 16px/1.5 ${BODY};color:${C.text};">`
  + `<span style="font:500 12px/1 ${DISPLAY};letter-spacing:0.08em;text-transform:uppercase;color:${C.accent};">Ergänzt · Wo habt ihr von uns gehört?</span><br>`
  + `<span style="display:inline-block;margin-top:8px;">${e(text)}</span></td></tr></table>`;

/** Großanfrage (Marc, 12.12.2026): ab LARGE_LEAD_DRONES (700, inquiry.mjs) Drohnen. Das Formular kappt
 * nicht mehr; die Team-Mail kennzeichnet solche Anfragen in Betreff, Kopf und einem Kasten. Die Zahl selbst bleibt
 * unverändert im Feld „Show“, damit die Pipeline sie liest. Gilt auch für die Ergänzungsmail aus signierten Daten. */
export const LARGE_LEAD_BADGE = createTranslator('de')('contactMail.largeLeadBadge');
export const isLargeLead = (drones) => /^\d+$/.test(String(drones ?? '')) && Number(drones) >= LARGE_LEAD_DRONES;
const largeBox = (drones) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:18px 0 0;"><tr>`
  + `<td class="num" bgcolor="${C.surface}" style="padding:14px 18px;border:1px solid ${C.accent};border-radius:6px;background:${C.surface};font:500 18px/1.4 ${DISPLAY};color:${C.text};">`
  + `<span style="font:500 12px/1 ${DISPLAY};letter-spacing:0.08em;text-transform:uppercase;color:${C.accent};">${e(LARGE_LEAD_BADGE)}</span><br>`
  + `<span style="display:inline-block;margin-top:8px;">${e(drones)} Drohnen</span></td></tr></table>`;

/** Kopfzeile der Team-Mails: Logo links, Kennzeichnung rechts, darunter die Verlaufslinie. */
const teamHeader = (tag) => row('32px 40px 0', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="vertical-align:middle;">${logo()}</td>`
    + `<td align="right" style="vertical-align:middle;">${label(tag)}</td></tr></table>`)
  + `<tr><td style="padding:20px 0 0;"><img src="cid:line" width="600" height="2" alt="" style="display:block;width:100%;height:2px;border:0;"></td></tr>`;
const teamFooter = (lines) => row('40px 40px 36px', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="num" style="border-top:1px solid ${C.line};padding-top:18px;font:400 13px/1.7 ${BODY};color:${C.faint};">`
  + lines.filter(Boolean).join('<br>') + `</td></tr></table>`);
const MAILTO_QUOTE = 900; // Zeichen der Nachricht im vorbefüllten Antworttext; lange mailto-Links schneiden manche Programme ab

/**
 * Benachrichtigung ans Team. `inquiry`: Angaben aus dem Formular mit deutschen Bezeichnungen.
 * { name, email, phone, company, occasion, date (ISO), dateOpen, place, drones, dronesSuggested, dronesOpen (Drohnenzahl
 *   „Noch nicht festgelegt“, Runde 7), from (Ab-Preis, formatiert), individual (Indoor: individuelle Kalkulation, Runde 7),
 *   season (Saisonaufpreis „+800 €“, leer ohne), early (Frühbuchungsrabatt „−10 %“, leer ohne),
 *   tier (Design-Mitsprache, formatiert, fehlt bei alten Formularen), budget (nur noch aus alten Formularen), extras: [], message,
 *   attachments: [], locale, page, ref, receivedAt (Date), site }
 */
export function teamMail(q) {
  const who = q.name;
  const when = q.date ? shortDate(q.date) : '';
  const lead = [q.occasion, when && `am ${when}`, q.place && `in ${q.place}`].filter(Boolean).join(' ');
  const large = !q.dronesSuggested && isLargeLead(q.drones);
  const subject = (q.source ? 'Re: ' : '') + (large ? `[${LARGE_LEAD_BADGE}] ` : '') + teamSubject(q.occasion, q.date);
  const received = receivedAt(q.receivedAt);
  // Preismodell 2027 (12.12.2026): Drohnenzahl und Ab-Preis statt Art der Show; ältere signierte Daten (Ergänzungsmail)
  // tragen noch art und einen Richtwert-Betrag, die bleiben lesbar
  const show = [q.art, q.dronesOpen ? 'Drohnenzahl offen' : q.drones && `${q.drones} Drohnen${q.dronesSuggested ? ' (Richtwert)' : ''}`, q.from && `ab ${q.from}${q.individual ? ' (individuelle Kalkulation)' : ''}`].filter(Boolean).join(' · ');
  const budget = q.budget && (q.budgetSuggested ? `${q.budget} (Richtwert)` : q.budget);
  const sourceText = q.source && [q.source.answer, q.source.text].filter(Boolean).join(': ');
  const language = LOCALE_NAME[q.locale] ?? q.locale;
  const pageUrl = q.page ? `https://${q.page}` : '';
  const dateText = q.date ? formatDate(q.date, 'de') : q.dateOpen ? 'noch offen' : '';
  const factList = [['Anlass', q.occasion], ['Anliegen', q.comparison ? 'Angebotsvergleich' : ''], ['Datum', dateText], ['Ort', q.place], ['Show', show], ['Hochsaison', q.season], ['Frühbucher', q.early], ['Design-Mitsprache', q.tier], ['Budget', budget], ['Extras', q.extras?.join(', ')], ['Firma', q.company]];

  // „Anfrage beantworten“: neue Mail an die anfragende Person mit Betreff, Anrede und der Anfrage als Zitat darunter
  const first = firstName(who);
  const reSubject = q.date ? `Eure Drohnenshow am ${when}` : 'Eure Anfrage bei FlyingStars';
  const message = q.message && q.message.length > MAILTO_QUOTE ? `${q.message.slice(0, MAILTO_QUOTE)} […]` : q.message;
  const body = [first ? `Hallo ${first},` : 'Hallo,', '', '', '', `Eure Anfrage vom ${DAY.format(q.receivedAt ?? new Date())}:`,
    ...factList.filter(([, v]) => v).map(([k, v]) => `> ${k}: ${v}`), ...(message ? ['>', ...message.split(/\r\n|\r|\n/).map((l) => `> ${l}`)] : [])].join('\r\n');
  const replyHref = `mailto:${q.email}?subject=${encodeURIComponent(reSubject)}&body=${encodeURIComponent(body)}`;

  const button = (href, text, primary) => primary
    ? `<a href="${e(href)}" style="display:inline-block;padding:15px 22px;border-radius:4px;background:${C.text};color:${C.ground};font:500 15px/1 ${BODY};text-decoration:none;">${e(text)}</a>`
    : `<a href="${e(href)}" class="num" style="display:inline-block;padding:14px 21px;border-radius:4px;border:1px solid ${C.button};color:${C.text};font:500 15px/1 ${BODY};text-decoration:none;">${e(text)}</a>`;
  const buttons = `<table role="presentation" class="btns" cellpadding="0" cellspacing="0" border="0"><tr>`
    + `<td class="btn-cell" style="padding:0 10px 0 0;">${button(replyHref, 'Anfrage beantworten', true)}</td>`
    + (q.phone ? `<td class="btn-cell" style="padding:0;">${button(`tel:${q.phone.replace(/[^\d+]/g, '')}`, `Anrufen: ${q.phone}`, false)}</td>` : '')
    + `</tr></table>`;

  const rows = [
    teamHeader('Website-Anfrage'),
    row('36px 40px 0', kicker(`${large ? `${LARGE_LEAD_BADGE} · ` : ''}Neue Anfrage · ${received}`) + h1(e(who))
      + (lead ? `<p class="num" style="margin:12px 0 0;font:400 17px/1.55 ${BODY};color:${C.muted};">${keepLast(e(lead))}</p>` : '')
      + (large ? largeBox(q.drones) : '')
      + (q.source ? sourceBox(sourceText) : '')),
    row('28px 40px 0', buttons),
    row('32px 40px 0', facts('Eckdaten', [
      ...factList.map(([k, v]) => [k, v && e(v)]),
      ['Kontakt', [mailLink(q.email), q.phone && telLink(q.phone)].filter(Boolean).join('<br>')],
      ['Sprache', e(language)],
      ['Formular', pageUrl && `<a href="${e(pageUrl)}" style="color:${C.text};text-decoration:underline;text-decoration-color:#5a544d;word-break:break-all;">${e(q.page)}</a>`],
      ['Herkunft', sourceText && e(sourceText)],
    ])),
    q.message ? row('32px 40px 0', `<p style="margin:0 0 12px;">${label('Nachricht')}</p>${quote(q.message)}`) : '',
    q.attachments?.length ? row('28px 40px 0', `<p style="margin:0;font:400 14px/1.6 ${BODY};color:${C.muted};"><span style="color:${C.faint};">Anhang${q.source ? ' (an der ersten Mail)' : ''}</span><br>${q.attachments.map(e).join('<br>')}</p>`) : '',
    teamFooter([
      q.ref && `Anfrage-Nr.&nbsp;${e(q.ref)}`,
      `„Anfrage beantworten“ und „Antworten“ gehen direkt an ${keepLast(e(who))}.`,
    ]),
  ].join('');

  const text = [
    `${large ? `[${LARGE_LEAD_BADGE}] ` : ''}Neue Anfrage über ${q.site ?? 'FlyingStars'} · ${received}`, '', who, lead, '',
    ...(q.source ? [`Ergänzt · Wo habt ihr von uns gehört? ${sourceText}`, ''] : []),
    ...[...factList, ['E-Mail', q.email], ['Telefon', q.phone], ['Sprache', language], ['Formular', pageUrl], ['Herkunft', sourceText]].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`),
    ...(q.message ? ['', 'Nachricht:', q.message] : []),
    ...(q.attachments?.length ? ['', `Anhang${q.source ? ' (an der ersten Mail)' : ''}: ${q.attachments.join(', ')}`] : []),
    '', q.ref ? `Anfrage-Nr. ${q.ref}` : '', '',
  ].join('\n');
  const css = '.btn-cell{display:block!important;padding:0 0 10px!important}.btn-cell a{display:block!important;text-align:center}.btns{width:100%!important}';
  return { subject, text, html: head(subject, { css }) + shell([lead, show].filter(Boolean).join(' · ') + ` · Antworten geht direkt an ${who}`, rows), images: ['logo', 'line'] };
}

/** Bezeichnungen der Extras in den Mails (Übersetzungsschlüssel); unbekannte Extras erscheinen mit großem Anfangsbuchstaben.
 * film: „Foto- & Videomaterial“ überall gleich (Marc, 03.12.2026 abends: einheitlich, nicht „Aftermovie“, nicht „Rohaufnahmen“) */
export const EXTRA_LABEL = {
  film: 'packageDetails.rawFootage', behoerden: 'packageDetails.authorityLiaison', kontrollzone: 'packageDetails.nearAirports', schweiz: 'packageDetails.switzerland', international: 'packageDetails.international',
};

/** Antworten der Herkunftsfrage auf der Danke-Seite, wie sie dort heißen (src/content/pages/danke.yaml, Test wacht). */
export const SOURCE_LABEL = {
  suchmaschine: 'Suchmaschine (Google, Ecosia, …)', 'google-werbung': 'Werbung auf Google', ki: 'KI-System (ChatGPT, Claude, Gemini, …)',
  linkedin: 'LinkedIn', instagram: 'Instagram', empfehlung: 'Persönliche Empfehlung', andere: 'Andere',
};

/**
 * Herkunftsantwort der Danke-Seite ans Team. { value, text, ref, locale, receivedAt, site, replyTo? }
 * `replyTo` = Betreff der Team-Mail: dann geht sie als „Re: …“ in deren Gmail-Verlauf (Marc, 03.12.2026), sonst
 * (ohne JavaScript, neue Sitzung) mit eigenem Betreff.
 */
export function sourceMail(q) {
  const answer = SOURCE_LABEL[q.value] ?? q.value;
  const headline = q.text ? `${answer}: ${q.text}` : answer;
  const subject = q.replyTo ? `Re: ${q.replyTo}` : ['Quelle zur Anfrage', answer, q.ref && `Nr. ${q.ref}`].filter(Boolean).join(' · ');
  const received = receivedAt(q.receivedAt);
  const rows = [
    teamHeader('Herkunft'),
    row('36px 40px 0', kicker(`Quelle zur Anfrage · ${received}`) + h1(e(headline))
      + `<p style="margin:12px 0 0;font:400 17px/1.55 ${BODY};color:${C.muted};">${keepLast(e('Antwort auf der Danke-Seite: „Wo habt ihr das erste Mal von uns gehört?“'))}</p>`),
    row('32px 40px 0', facts('Antwort', [
      ['Auswahl', e(answer)],
      ['Wo genau', q.text && e(q.text)],
      ['Zur Anfrage', q.ref ? `Nr.&nbsp;${e(q.ref)}` : 'ohne Bezug'],
    ], q.ref ? 'Dieselbe Nummer steht unten in der Mail zur Anfrage.' : 'Die Seite wurde direkt aufgerufen, ohne JavaScript oder in einer neuen Sitzung; die Antwort lässt sich keiner Anfrage zuordnen.')),
    teamFooter([`Sprache: ${e(LOCALE_NAME[q.locale] ?? q.locale)}`]),
  ].join('');
  const text = [`Quelle zur Anfrage über ${q.site ?? 'FlyingStars'} · ${received}`, '', 'Wo habt ihr das erste Mal von uns gehört?', `Antwort: ${answer}`,
    ...(q.text ? [`Wo genau: ${q.text}`] : []), `Anfrage-Nr.: ${q.ref || 'ohne Bezug (direkter Aufruf, ohne JavaScript oder neue Sitzung)'}`, ''].join('\n');
  return { subject, text, html: head(subject) + shell(`${headline} · Anfrage-Nr. ${q.ref || 'ohne Bezug'}`, rows), images: ['logo', 'line'] };
}

/**
 * Eingangsbestätigung. `t` = Übersetzer der Anfragesprache. `q`: { locale, name, email, phone, company, occasion, date,
 * dateOpen, place, drones, dronesSuggested, dronesOpen, from (Ab-Preis, formatiert), individual, tier (Design-Mitsprache, formatiert), budget, extras: [],
 * message, attachments: [], origin, contact }
 */
export function confirmationMail(q, t) {
  const L = q.locale;
  const site = new URL(q.origin).host;
  const link = (path) => new URL(path, q.origin).toString();
  // Videogespräch über /termin/, beide mit Kampagnenparametern für Fathom (src/content/mail-links.mjs)
  const links = confirmationLinks(L);
  const headline = t('mail.confirm.headline');
  const name = firstName(q.name);
  const greeting = name ? t('mail.confirm.greeting', { name }) : t('mail.confirm.greetingNoName');
  const intro = `${greeting} ${t('mail.confirm.text')}`;
  const show = [q.dronesOpen ? t('mail.confirm.dronesOpen') : q.drones && t('mail.confirm.drones', { n: q.drones }) + (q.dronesSuggested ? ` (${t('mail.confirm.guideValue')})` : ''),
    q.from && t('mail.confirm.fromPrice', { price: q.from }) + (q.individual ? ` (${t('mail.confirm.individual')})` : '')].filter(Boolean).join(' · ');
  const budget = q.budget;
  const factList = [
    [t('mail.confirm.name'), q.name], [t('mail.confirm.email'), q.email], [t('mail.confirm.phone'), q.phone], [t('mail.confirm.company'), q.company],
    [t('mail.confirm.occasion'), q.occasion], [t('mail.confirm.date'), q.date ? formatDate(q.date, L) : q.dateOpen ? t('mail.confirm.dateOpen') : ''],
    [t('mail.confirm.place'), q.place], [t('mail.confirm.show'), show], [t('mail.confirm.season'), q.season], [t('mail.confirm.early'), q.early],
    [t('mail.confirm.tier'), q.tier], [t('mail.confirm.budget'), budget],
    [t('mail.confirm.extras'), q.extras?.join(', ')], [t('mail.confirm.logo'), q.attachments?.join(', ')],
  ];
  // Dateinamen untereinander, sonst bricht der Name am Bindestrich
  const linkRow = (q1, href, text, last) => `<tr><td style="padding:12px 0;${last ? '' : `border-bottom:1px solid ${C.line};`}font:400 16px/1.5 ${BODY};color:${C.text};">${e(q1)}<br><a href="${e(href)}" style="color:${C.accent};text-decoration:none;">${keepLast(e(text))}&nbsp;→</a></td></tr>`;
  const phone = q.contact.phone;
  const post = q.contact.post;

  const rows = [
    `<tr><td align="center" style="padding:32px 40px 0;">${logo(link(localPath(L, '/')))}</td></tr>`,
    `<tr><td align="center" style="padding:16px 0 0;"><img class="hero" src="cid:chopper" width="420" height="312" alt="${e(t('mail.confirm.chopperAlt'))}" style="display:block;width:420px;height:312px;border:0;border-radius:6px;margin:0 auto;"></td></tr>`,
    row('16px 40px 0', kicker(t('mail.confirm.kicker')) + h1(gradWord(e(headline)))
      + `<p style="margin:18px 0 0;font:400 17px/1.6 ${BODY};color:${C.muted};">${keepLast(e(intro))}</p>`),
    row('32px 40px 0', facts(t('mail.confirm.summary'), factList.map(([k, v]) => [k, k === t('mail.confirm.logo') ? q.attachments?.map(e).join('<br>') : v && e(v)]))),
    q.message ? row('32px 40px 0', `<p style="margin:0 0 12px;">${label(t('mail.confirm.message'))}</p>${quote(q.message)}`) : '',
    row('36px 40px 0', `<p style="margin:0 0 6px;">${label(t('mail.confirm.until'))}</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">`
      + linkRow(t('mail.confirm.callQ'), link(links.booking), t('mail.confirm.callLink'))
      + linkRow(t('mail.confirm.refsQ'), link(links.references), t('mail.confirm.refsLink'), true)
      + `</table><p class="num" style="margin:24px 0 0;font:400 16px/1.6 ${BODY};color:${C.muted};">${e(t('mail.confirm.questions'))} <a href="${e(phone.href)}" style="color:${C.text};text-decoration:none;white-space:nowrap;">${e(phone.international)}</a></p>`),
    `<tr><td style="padding:40px 0 0;"><img src="cid:line" width="600" height="2" alt="" style="display:block;width:100%;height:2px;border:0;opacity:0.6;"></td></tr>`,
    row('20px 40px 40px', `<span style="font:400 13px/1.7 ${BODY};color:${C.faint};">${e(post[0])}<br>${keepLast(e(post.slice(1).join(', ')))}<br>`
      + `<a href="${e(link(localPath(L, '/impressum/')))}" style="color:${C.faint};">${e(t('mail.confirm.imprint'))}</a> · <a href="${e(link(localPath(L, '/datenschutz/')))}" style="color:${C.faint};">${e(t('mail.confirm.privacy'))}</a><br><br>`
      + `${keepLast(e(t('mail.confirm.why', { site })))}</span>`),
  ].join('');

  const text = [
    headline.replace(/\*/g, ''), '', intro, '',
    `${t('mail.confirm.summary')}:`,
    ...factList.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`),
    ...(q.message ? ['', `${t('mail.confirm.message')}:`, q.message] : []), '',
    `${t('mail.confirm.callQ')} ${t('mail.confirm.callLink')}: ${link(links.booking)}`,
    `${t('mail.confirm.refsQ')} ${t('mail.confirm.refsLink')}: ${link(links.references)}`,
    `${t('mail.confirm.questions')} ${phone.international}`, '',
    [...post].join(', '), t('mail.confirm.why', { site }), '',
  ].join('\n');
  const subject = t('mail.confirm.subject');
  return { subject, text, html: head(subject) + shell(t('mail.confirm.preheader'), rows), images: ['logo', 'line', 'chopper'] };
}
