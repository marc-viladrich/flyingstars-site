// Kontaktmails im FlyingStars-Stil (03.12.2026, Marcs Freigabe der Prototypen in
// freelance/clients/flyingstars/36-kontaktmails-2026-12-03 im Hub): Benachrichtigung ans Team (deutsch) und
// Eingangsbestätigung an die anfragende Person (DE/EN/NL, Ansprache „ihr“ wie auf der Danke-Seite).
//
// Mailprogramme verstehen nur Tabellen mit Inline-Styles; deshalb kein Komponentensystem, sondern zwei Vorlagen.
// Bilder kommen als eingebettete Anhänge (cid:), Space Grotesk als eingebettete Schrift (mail-font.mjs). Die
// Schlagzeile der Bestätigung ist zusätzlich ein Bild (mail-headlines.json), damit sie auch in Gmail und Outlook für
// Windows in Space Grotesk mit Verlaufswort erscheint; weicht der Text vom Bild ab, steht er als Text da.
//
// Missbrauchsschutz: Die Bestätigung geht an eine Adresse, die jemand ins Formular getippt hat. Sie gibt deshalb nur
// Auswahlwerte zurück (Anlass, Datum, Art, Drohnen, Budget nur als Betrag, Extras), keinen Freitext, und den Namen nur
// als Vornamen, wenn er wie ein Name aussieht. So lässt sich über FlyingStars kein fremder Text an Dritte schicken.

import { SPACE_GROTESK_500 } from './mail-font.mjs';
import HEADLINES from './mail-headlines.json' with { type: 'json' };
import { localizedHref } from '../i18n/routing.mjs';

const localPath = (locale, path) => localizedHref(path, locale);

const C = { ground: '#0f0d0c', surface: '#161311', line: '#26231f', head: '#ede6da', text: '#f6f1e8', muted: '#a89c8b', faint: '#968b7b', accent: '#f5a73c', button: '#47433e' };
const DISPLAY = "'Space Grotesk','Segoe UI',Helvetica,Arial,sans-serif";
const BODY = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";

export const MAIL_ASSETS = {
  logo: { path: '/media/mail/logo.png', type: 'image/png' },
  line: { path: '/media/mail/verlauf.png', type: 'image/png' },
  chopper: { path: '/media/mail/chopper.gif', type: 'image/gif' },
  headline_de: { path: '/media/mail/headline-de.png', type: 'image/png' },
  headline_en: { path: '/media/mail/headline-en.png', type: 'image/png' },
  headline_nl: { path: '/media/mail/headline-nl.png', type: 'image/png' },
};

export const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const e = escapeHtml;
/** Gegen einzelne Wörter in der letzten Zeile: die letzten beiden Wörter fest verbinden. */
const keepLast = (html) => html.replace(/ (\S+)$/, '&nbsp;$1');

/** Vorname für die Anrede, nur wenn der Name wie ein Name aussieht (Buchstaben, Bindestrich, Apostroph). */
export function firstName(name) {
  const first = String(name ?? '').trim().split(/\s+/)[0] ?? '';
  return /^\p{L}[\p{L}'’-]{0,29}$/u.test(first) ? first : '';
}
/** Budget nur als Betrag zurückgeben (Ziffern, Trennzeichen, Währung), sonst gar nicht. */
export function plainAmount(value) {
  const v = String(value ?? '').trim();
  return /^(ca\.\s*|approx\.\s*|ca\s+)?[\d.,'\s]{1,15}\s*(€|EUR|CHF)?$/i.test(v) && /\d/.test(v) ? v : '';
}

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
const shell = (preheader, rows) => `<body style="margin:0;padding:0;background:${C.ground};">`
  + `<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${C.ground};">${e(preheader)}</div>`
  + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.ground};"><tr><td align="center" style="padding:0;">`
  + `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;">${rows}</table></td></tr></table></body></html>`;
const row = (pad, html, attrs = '') => `<tr><td class="wrap"${attrs} style="padding:${pad};">${html}</td></tr>`;
const label = (text, extra = '') => `<span style="font:500 12px/1 ${DISPLAY};letter-spacing:0.08em;text-transform:uppercase;color:${C.faint};${extra}">${e(text)}</span>`;
const kicker = (text) => `<p style="margin:0 0 10px;font:500 13px/1.4 ${DISPLAY};letter-spacing:0.08em;text-transform:uppercase;color:${C.accent};">${e(text)}</p>`;
const wordmark = (href) => {
  const mark = `<img src="cid:logo" width="28" height="28" alt="" style="display:inline-block;vertical-align:middle;border:0;"><span style="display:inline-block;vertical-align:middle;margin-left:10px;font:500 15px/1 ${DISPLAY};letter-spacing:0.08em;color:${C.head};">FLYINGSTARS</span>`;
  return href ? `<a href="${e(href)}" style="text-decoration:none;">${mark}</a>` : mark;
};
const gradientLine = (opacity = 1) => `<tr><td style="padding:0;"><img src="cid:line" width="600" height="2" alt="" style="display:block;width:100%;height:2px;border:0;${opacity < 1 ? `opacity:${opacity};` : ''}"></td></tr>`;
/** Eckdaten-Karte: Zeilen [Label, Wert-HTML]; leere Werte fallen weg. */
function facts(caption, rows, note = '') {
  const filled = rows.filter(([, v]) => v);
  const cell = (k, v, last) => `<tr><td class="k num" width="120" style="padding:12px 0 ${last ? 22 : 0}px 24px;vertical-align:top;font:400 14px/1.5 ${BODY};color:${C.faint};">${e(k)}</td>`
    + `<td class="v num" style="padding:12px 24px ${last ? 22 : 0}px 0;vertical-align:top;font:400 16px/1.5 ${BODY};color:${C.text};">${v}</td></tr>`;
  return `<table role="presentation" class="facts" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.surface};border:1px solid ${C.line};border-radius:6px;">`
    + `<tr><td class="cap" colspan="2" style="padding:22px 24px 6px;">${label(caption)}</td></tr>`
    + filled.map(([k, v], i) => cell(k, v, !note && i === filled.length - 1)).join('')
    + (note ? `<tr><td class="cap" colspan="2" style="padding:18px 24px 22px;font:400 14px/1.6 ${BODY};color:${C.muted};">${e(note)}</td></tr>` : '')
    + `</table>`;
}
const textBlock = (text) => e(text).replace(/\r\n|\r|\n/g, '<br>');

const LOCALE_NAME = { de: 'Deutsch', en: 'Englisch', nl: 'Niederländisch' };
const dateFormat = (locale) => new Intl.DateTimeFormat({ de: 'de-DE', en: 'en-GB', nl: 'nl-NL' }[locale] ?? 'de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
export const formatDate = (iso, locale) => (iso ? dateFormat(locale).format(new Date(`${iso}T00:00:00Z`)) : '');
const shortDate = (iso) => (iso ? new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`)) : '');

/**
 * Benachrichtigung ans Team. `inquiry`: Angaben aus dem Formular mit deutschen Bezeichnungen.
 * { name, email, phone, company, occasion, date (ISO), dateOpen, place, art, drones, budget, extras: [], message,
 *   attachments: [], locale, page, ref, receivedAt (Date), site }
 */
export function teamMail(q) {
  const who = q.name;
  const when = q.date ? shortDate(q.date) : '';
  const lead = [q.occasion, when && `am ${when}`, q.place && `in ${q.place}`].filter(Boolean).join(' ');
  const subject = ['Neue Anfrage', q.occasion, when].filter(Boolean).join(' · ');
  const reSubject = q.date ? `Eure Drohnenshow am ${when}` : 'Eure Anfrage bei FlyingStars';
  const telHref = q.phone ? `tel:${q.phone.replace(/[^\d+]/g, '')}` : '';
  const received = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' }).format(q.receivedAt ?? new Date());
  const show = [q.art, q.drones && `${q.drones} Drohnen`].filter(Boolean).join(' · ');
  const contactCell = [`<a href="mailto:${e(q.email)}" style="color:${C.text};text-decoration:underline;text-decoration-color:#5a544d;">${e(q.email)}</a>`, q.phone && `<a href="${e(telHref)}" style="color:${C.text};text-decoration:none;">${e(q.phone)}</a>`].filter(Boolean).join('<br>');
  const firstWord = firstName(who) || 'Anfrage';
  const button = (href, text, primary) => primary
    ? `<a href="${e(href)}" style="display:inline-block;padding:15px 22px;border-radius:4px;background:${C.text};color:${C.ground};font:500 15px/1 ${BODY};text-decoration:none;">${e(text)}</a>`
    : `<a href="${e(href)}" class="num" style="display:inline-block;padding:14px 21px;border-radius:4px;border:1px solid ${C.button};color:${C.text};font:500 15px/1 ${BODY};text-decoration:none;">${e(text)}</a>`;
  const buttons = `<table role="presentation" class="btns" cellpadding="0" cellspacing="0" border="0"><tr>`
    + `<td class="btn-cell" style="padding:0 10px 0 0;">${button(`mailto:${q.email}?subject=${encodeURIComponent(reSubject)}`, `${firstWord} antworten`, true)}</td>`
    + (q.phone ? `<td class="btn-cell" style="padding:0;">${button(telHref, `Anrufen: ${q.phone}`, false)}</td>` : '')
    + `</tr></table>`;

  const rows = [
    row('32px 40px 0', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="vertical-align:middle;">${wordmark()}</td>`
      + `<td align="right" style="vertical-align:middle;">${label('Website-Anfrage')}</td></tr></table>`),
    `<tr><td style="padding:20px 0 0;"><img src="cid:line" width="600" height="2" alt="" style="display:block;width:100%;height:2px;border:0;"></td></tr>`,
    row('36px 40px 0', kicker(['Neue Anfrage', q.occasion].filter(Boolean).join(' · '))
      + `<h1 class="h1" style="margin:0;font:500 36px/1.12 ${DISPLAY};letter-spacing:-0.02em;color:${C.head};">${e(who)}</h1>`
      + (lead ? `<p class="num" style="margin:12px 0 0;font:400 17px/1.55 ${BODY};color:${C.muted};">${keepLast(e(lead))}</p>` : '')),
    row('28px 40px 0', buttons),
    row('32px 40px 0', facts('Eckdaten', [
      ['Anlass', q.occasion && e(q.occasion)],
      ['Datum', q.date ? e(formatDate(q.date, 'de')) : q.dateOpen ? 'noch offen' : ''],
      ['Ort', q.place && e(q.place)],
      ['Show', show && e(show)],
      ['Budget', q.budget && e(q.budget)],
      ['Extras', q.extras?.length ? e(q.extras.join(', ')) : ''],
      ['Firma', q.company && e(q.company)],
      ['Kontakt', contactCell],
    ])),
    q.message ? row('32px 40px 0', `<p style="margin:0 0 12px;">${label('Nachricht')}</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>`
      + `<td width="2" style="width:2px;background:${C.accent};"></td><td style="padding:2px 0 2px 18px;font:400 16px/1.6 ${BODY};color:${C.text};">${textBlock(q.message)}</td></tr></table>`) : '',
    q.attachments?.length ? row('28px 40px 0', `<p style="margin:0;font:400 14px/1.6 ${BODY};color:${C.muted};"><span style="color:${C.faint};">Anhang</span><br>${q.attachments.map(e).join('<br>')}</p>`) : '',
    row('40px 40px 36px', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="num" style="border-top:1px solid ${C.line};padding-top:18px;font:400 13px/1.7 ${BODY};color:${C.faint};">`
      + `Eingegangen am ${e(received)}<br>Sprache der Anfrage: ${e(LOCALE_NAME[q.locale] ?? q.locale)}<br>`
      + [q.page && `Formular auf ${e(q.page)}`, q.ref && `Anfrage-Nr.&nbsp;${e(q.ref)}`].filter(Boolean).join(' · ') + (q.page || q.ref ? '<br>' : '')
      + `„Antworten“ geht direkt an ${keepLast(e(who))}.</td></tr></table>`),
  ].join('');

  const text = [
    `Neue Anfrage über ${q.site ?? 'FlyingStars'}`, '', who, lead, '',
    ...[['Anlass', q.occasion], ['Datum', q.date ? formatDate(q.date, 'de') : q.dateOpen ? 'noch offen' : ''], ['Ort', q.place], ['Show', show], ['Budget', q.budget], ['Extras', q.extras?.join(', ')], ['Firma', q.company], ['E-Mail', q.email], ['Telefon', q.phone]]
      .filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`),
    ...(q.message ? ['', 'Nachricht:', q.message] : []),
    ...(q.attachments?.length ? ['', `Anhang: ${q.attachments.join(', ')}`] : []),
    '', `Eingegangen am ${received} · Sprache: ${LOCALE_NAME[q.locale] ?? q.locale}${q.ref ? ` · Anfrage-Nr. ${q.ref}` : ''}`, '',
  ].join('\n');
  const css = '.btn-cell{display:block!important;padding:0 0 10px!important}.btn-cell a{display:block!important;text-align:center}.btns{width:100%!important}';
  return { subject, text, html: head(subject, { css }) + shell([lead, show].filter(Boolean).join(' · ') + ` · Antworten geht direkt an ${who}`, rows), images: ['logo', 'line'] };
}

/**
 * Eingangsbestätigung. `t` = Übersetzer der Anfragesprache. `q`: { locale, name, occasion, date, dateOpen, art, drones,
 * budget, extras: [], hasMessage, hasLogo, origin, contact }
 */
export function confirmationMail(q, t) {
  const L = q.locale;
  const site = new URL(q.origin).host;
  const link = (path) => new URL(path, q.origin).toString();
  const headline = t('mail.confirm.headline');
  const plainHeadline = headline.replace(/\*/g, '');
  const image = HEADLINES[L]?.text === headline ? HEADLINES[L] : null;
  const name = firstName(q.name);
  const greeting = name ? t('mail.confirm.greeting', { name }) : t('mail.confirm.greetingNoName');
  const intro = `${greeting} ${t('mail.confirm.text')}`;
  const show = [q.art, q.drones && t('mail.confirm.drones', { n: q.drones })].filter(Boolean).join(' · ');
  const budget = plainAmount(q.budget);
  const note = q.hasMessage && q.hasLogo ? t('mail.confirm.receivedMessageLogo') : q.hasMessage ? t('mail.confirm.receivedMessage') : q.hasLogo ? t('mail.confirm.receivedLogo') : '';
  const headlineHtml = image
    ? `<img src="cid:headline_${L}" width="${image.width}" height="${image.height}" alt="${e(plainHeadline)}" style="display:block;width:100%;max-width:${image.width}px;height:auto;border:0;font:500 30px/1.15 ${DISPLAY};color:${C.head};">`
    : `<h1 class="h1" style="margin:0;font:500 36px/1.12 ${DISPLAY};letter-spacing:-0.02em;color:${C.head};">${e(headline).replace(/\*([^*]+)\*/, `<span class="grad" style="color:${C.accent};">$1</span>`)}</h1>`;
  const linkRow = (q1, href, text, last) => `<tr><td style="padding:12px 0;${last ? '' : `border-bottom:1px solid ${C.line};`}font:400 16px/1.5 ${BODY};color:${C.text};">${e(q1)}<br><a href="${e(href)}" style="color:${C.accent};text-decoration:none;">${keepLast(e(text))}&nbsp;→</a></td></tr>`;
  const phone = q.contact.phone;
  const post = q.contact.post;

  const rows = [
    row('32px 40px 0', wordmark(link(localPath(L, '/')))),
    `<tr><td align="center" style="padding:24px 0 0;"><img class="hero" src="cid:chopper" width="420" height="312" alt="${e(t('mail.confirm.chopperAlt'))}" style="display:block;width:420px;height:312px;border:0;margin:0 auto;"></td></tr>`,
    row('16px 40px 0', kicker(t('mail.confirm.kicker')) + headlineHtml
      + `<p style="margin:18px 0 0;font:400 17px/1.6 ${BODY};color:${C.muted};">${keepLast(e(intro))}</p>`),
    row('32px 40px 0', facts(t('mail.confirm.summary'), [
      [t('mail.confirm.occasion'), q.occasion && e(q.occasion)],
      [t('mail.confirm.date'), q.date ? e(formatDate(q.date, L)) : q.dateOpen ? e(t('mail.confirm.dateOpen')) : ''],
      [t('mail.confirm.show'), show && e(show)],
      [t('mail.confirm.budget'), budget && e(budget)],
      [t('mail.confirm.extras'), q.extras?.length ? e(q.extras.join(', ')) : ''],
    ], note)),
    row('36px 40px 0', `<p style="margin:0 0 6px;">${label(t('mail.confirm.until'))}</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">`
      + linkRow(t('mail.confirm.callQ'), q.contact.video.href, t('mail.confirm.callLink'))
      + linkRow(t('mail.confirm.refsQ'), link(localPath(L, '/referenzen/')), t('mail.confirm.refsLink'), true)
      + `</table><p class="num" style="margin:24px 0 0;font:400 16px/1.6 ${BODY};color:${C.muted};">${e(t('mail.confirm.questions'))} <a href="${e(phone.href)}" style="color:${C.text};text-decoration:none;white-space:nowrap;">${e(phone.international)}</a></p>`),
    `<tr><td style="padding:40px 0 0;"><img src="cid:line" width="600" height="2" alt="" style="display:block;width:100%;height:2px;border:0;opacity:0.6;"></td></tr>`,
    row('20px 40px 40px', `<span style="font:400 13px/1.7 ${BODY};color:${C.faint};">${e(post[0])}<br>${keepLast(e(post.slice(1).join(', ')))}<br>`
      + `<a href="${e(link(localPath(L, '/impressum/')))}" style="color:${C.faint};">${e(t('mail.confirm.imprint'))}</a> · <a href="${e(link(localPath(L, '/datenschutz/')))}" style="color:${C.faint};">${e(t('mail.confirm.privacy'))}</a><br><br>`
      + `${keepLast(e(t('mail.confirm.why', { site })))}</span>`),
  ].join('');

  const text = [
    plainHeadline, '', intro, '',
    `${t('mail.confirm.summary')}:`,
    ...[[t('mail.confirm.occasion'), q.occasion], [t('mail.confirm.date'), q.date ? formatDate(q.date, L) : q.dateOpen ? t('mail.confirm.dateOpen') : ''], [t('mail.confirm.show'), show], [t('mail.confirm.budget'), budget], [t('mail.confirm.extras'), q.extras?.join(', ')]]
      .filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`),
    ...(note ? [note] : []), '',
    `${t('mail.confirm.callQ')} ${t('mail.confirm.callLink')}: ${q.contact.video.href}`,
    `${t('mail.confirm.refsQ')} ${t('mail.confirm.refsLink')}: ${link(localPath(L, '/referenzen/'))}`,
    `${t('mail.confirm.questions')} ${phone.international}`, '',
    [...post].join(', '), t('mail.confirm.why', { site }), '',
  ].join('\n');
  const subject = t('mail.confirm.subject');
  return { subject, text, html: head(subject) + shell(t('mail.confirm.preheader'), rows), images: ['logo', 'line', 'chopper', ...(image ? [`headline_${L}`] : [])] };
}
