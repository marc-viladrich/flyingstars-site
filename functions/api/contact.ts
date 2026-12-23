import { LOGO_BODY_LIMIT, logoAttachments } from '../../src/content/logo-attachments.mjs';
import {INQUIRY_PACKAGES,INQUIRY_ARTS,INQUIRY_LIMITS,FEEDBACK_MAX,dronesValid,suggestedDrones,inquiryEstimate} from '../../src/content/inquiry.mjs';
import {FORM_OCCASION_IDS,occasionLabel} from '../../src/content/occasions.mjs';
import { createTranslator } from '../../src/i18n/ui.mjs';
import { LOCALES, localizedHref, localeFromPath } from '../../src/i18n/routing.mjs';
import { SOURCE_IDS, SOURCE_OTHER, SOURCE_TEXT_MAX, INQUIRY_REF } from '../../src/content/inquiry-source.mjs';
import { contact } from '../../src/content/contact.mjs';

import { deliver, mailConfig } from '../../src/server/contact-mail.ts';
import { teamMail, confirmationMail, sourceMail, teamSubject, SOURCE_LABEL, MAIL_ASSETS, EXTRA_LABEL } from '../../src/server/contact-mails.mjs';
import { dronesForPackage, tierOf, TIER_IDS, type TierId } from '../../src/content/price-model.mjs';
import { money } from '../../src/lib/price-core.mjs';
import { percent } from '../../src/content/offer-core.mjs';
import type { ContactMail, Deliver, MailEnv } from '../../src/server/contact-mail.ts';
import { isMailbox, SmtpRejection } from '../../src/server/smtp.mjs';

// Cloudflare Pages Function. Hosting und Postfach verarbeiten Daten.
// Die Anwendung speichert keine Anfragen und schreibt keine Versandlogs.
//
// Antwortvertrag (docs/DESIGN.md, „Versandzustände“): Mit `Accept: application/json` antwortet der Endpoint immer
// JSON ({ok:true,state:'sent'|'not-configured'} oder {ok:false,detail}). Ohne JavaScript leitet nur ein bestätigter
// Versand der Anfrage weiter (POST/Redirect/GET, kein Doppelversand beim Neuladen), auf die Danke-Seite der Sprache.
// Sie zeigt Dank und Herkunftsfrage immer (Marc, 19.11.2026); der frühere signierte Link, der sie in einen Zustand
// „gesendet“ schaltete, ist damit entfallen. Eine bestätigte Herkunftsantwort beantwortet der Endpoint ohne JavaScript
// selbst mit einer Bestätigungsseite. Fehler und fehlende Versandkonfiguration
// antworten mit einer lesbaren Seite am Formularziel, damit die Zurück-Taste die Eingaben behält.
interface Env extends MailEnv {
  TURNSTILE_SECRET?: string; // Erst mit passendem Widget + Datenschutzinformation aktivieren.
  /** Cloudflare Pages: statische Dateien (Bilder der Mails). Auf anderem Hosting durch einen Dateizugriff ersetzen. */
  ASSETS?: { fetch: (input: Request | string) => Promise<Response> };
  /** Signiert die Anfragedaten, die der Browser mit der Herkunftsantwort zurückschickt (vollständige Ergänzungsmail).
   * Ohne Schlüssel geht die Herkunftsantwort als kurze Mail im Verlauf. */
  CONTACT_SIGNING_KEY?: string;
}
type Kind = 'inquiry' | 'source';
type Translate = ReturnType<typeof createTranslator>;
/** Wer antwortet wem: Sprache, Formular und Wunschformat der anfragenden Seite. */
interface Reply { request: Request; locale: string; t: Translate; kind: Kind }

const MAX_BODY = LOGO_BODY_LIMIT; // Auch ohne oder mit falschem Content-Length durchsetzen.
const MAX = INQUIRY_LIMITS;
// Preismodell 2027 (12.12.2026): das Formular schickt Drohnenzahl und Budget; art und paket bleiben erlaubt (Seiten aus dem
// Cache, alte Formulare) und zählen nur noch, wenn keine Drohnenzahl mitkommt. Runde 3 (13.12.2026): Design-Mitsprache
// (`stufe`, fehlt bei alten Formularen) und die Anzahl der Feedbackschleifen (`feedbackschleifen`, 1–4; ohne das Feld zählt
// das Extra „feedback“ als eine Schleife)
const EXTRA_FIELDS = ['anlass', 'datum', 'datum-offen', 'ort', 'art', 'drohnen', 'drohnen-offen', 'budget', 'paket', 'stufe', 'feedbackschleifen', 'telefon', 'firma', 'ref'];
const CONTROL = /[\u0000-\u001f\u007f]/;

export function contactPost(send: Deliver) {
  return (context: { request: Request; env: Env }) => postContact(context, send);
}

export const onRequestPost = contactPost(deliver);

async function postContact({ request, env }: { request: Request; env: Env }, send: Deliver): Promise<Response> {
  // Frühe Fehler verwenden die Sprache und das Formular der gleichursprünglichen Seite.
  const reply: Reply = { request, locale: 'de', t: createTranslator('de'), kind: 'inquiry' };
  let pagePath = '';
  try {
    const page = new URL(request.headers.get('referer') ?? request.url);
    if (page.origin === new URL(request.url).origin) {
      pagePath = page.pathname;
      reply.locale = localeFromPath(page.pathname);
      reply.kind = page.pathname === localizedHref('/danke/', reply.locale) ? 'source' : 'inquiry';
    }
  } catch { /* Fehlender/ungültiger Referrer: deutsche Standardsprache. */ }
  reply.t = createTranslator(reply.locale);
  const fail = (status: number, key: string) => problem(reply, status, reply.t(key));
  // Keine fremden Websites als Browser-Mailrelay. Kein Ersatz für ein Rate-Limit.
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(request.url).origin) return fail(403, 'contactAPI.origin');
  const ct = request.headers.get('content-type') ?? '';
  if (!/^(application\/x-www-form-urlencoded|multipart\/form-data)(;|$)/i.test(ct)) return fail(415, 'contactAPI.formData');
  let form: FormData;
  let bodySize = 0;
  try {
    if (Number(request.headers.get('content-length')) > (/^application\/x-www-form-urlencoded/i.test(ct) ? INQUIRY_LIMITS.body : MAX_BODY)) return fail(413, 'contactAPI.bodySize');
    const reader = request.body?.getReader();
    if (!reader) return fail(400, 'contactAPI.empty');
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_BODY) {
          await reader.cancel();
          return fail(413, 'contactAPI.bodySize');
        }
        chunks.push(value);
      }
    } finally { reader.releaseLock(); }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    bodySize = size;
    form = await new Response(bytes, { headers: { 'content-type': ct } }).formData();
  } catch { return fail(400, 'contactAPI.unreadable'); }

  // Only the two named attachments are accepted, each at most once.
  if ([...form].length > INQUIRY_LIMITS.fields || [...form].some(([key, value]) => (typeof value !== 'string' && !['logo-original', 'logo-preview'].includes(key)) || (key !== 'extras' && form.getAll(key).length !== 1))) {
    return fail(400, 'contactAPI.invalidForm');
  }
  if (![...form].some(([,value]) => typeof value !== 'string') && bodySize > INQUIRY_LIMITS.body) return fail(413, 'contactAPI.bodySize');
  reply.locale = LOCALES.find((value) => value === form.get('locale')) ?? 'de';
  reply.t = createTranslator(reply.locale);
  const get = (key: string) => String(form.get(key) ?? '').trim();
  reply.kind = get('kind') === 'quelle' ? 'source' : 'inquiry';
  // Honeypot: bewusst Erfolg vortäuschen, ohne Versand.
  if (get('website')) return confirmed(reply);
  // Zweite kleine Meldung von der Danke-Seite: woher die Anfrage kam. Keine Personendaten, nur Auswahl, optionaler
  // Kurztext und der Zufallswert der Anfrage (src/content/inquiry-source.mjs).
  if (reply.kind === 'source') return source(reply, env, form, send);
  // Ergänzende, umgehbare Zeitfalle. Kein Tracking, keine Sperre für No-JS.
  const duration = get('form-duration');
  if (duration && (!/^\d{1,12}$/.test(duration) || Number(duration) < 2000)) {
    return fail(400, 'contactAPI.wait');
  }

  const name = get('name'), email = get('email'), message = get('message');
  const extra: Record<string, string> = Object.fromEntries(EXTRA_FIELDS.map((key) => [key, get(key)]));
  // Mehrere Extras kommen als wiederholtes Feld (ohne JavaScript) oder kommagetrennt in einem Feld (Formularskript seit
  // 08.12.2026: PHP auf Hetzner sieht bei multipart/form-data nur den letzten Wert eines wiederholten Felds).
  const extras = form.getAll('extras').flatMap((value) => String(value).split(',')).map((value) => value.trim()).filter(Boolean);
  if (extras.length > INQUIRY_LIMITS.extras || extras.some((value) => !/^[a-z]+(-[a-z]+)*$/.test(value) || value.length > INQUIRY_LIMITS.extraId)) return fail(400, 'contactAPI.extras');
  if (!name || !email || (!message && !extra.anlass)) return fail(400, 'contactAPI.required');
  if (Object.values(extra).some((value) => value.length > INQUIRY_LIMITS.extra || CONTROL.test(value))) return fail(400, 'contactAPI.additional');
  if (extra.anlass && !FORM_OCCASION_IDS.includes(extra.anlass)) return fail(400, 'contactAPI.occasion');
  if (extra.paket && !INQUIRY_PACKAGES.includes(extra.paket)) return fail(400, 'contactAPI.package');
  if (extra.art && !INQUIRY_ARTS.includes(extra.art)) return fail(400, 'contactAPI.additional');
  if (extra.stufe && !TIER_IDS.includes(extra.stufe as TierId)) return fail(400, 'contactAPI.additional');
  if (extra.feedbackschleifen && (!/^\d$/.test(extra.feedbackschleifen) || Number(extra.feedbackschleifen) > FEEDBACK_MAX)) return fail(400, 'contactAPI.additional');
  if (extra.ref && !INQUIRY_REF.test(extra.ref)) return fail(400, 'contactAPI.additional');
  if (extra['datum-offen'] && extra['datum-offen'] !== 'ja') return fail(400, 'contactAPI.openDate');
  if (extra['drohnen-offen'] && extra['drohnen-offen'] !== 'ja') return fail(400, 'contactAPI.additional');
  // „Noch nicht festgelegt“ (Runde 7): offen schlägt eine Zahl, die ohne JavaScript im Feld stehen geblieben ist
  if (extra['drohnen-offen']) extra.drohnen = '';
  if (extra.datum && (!/^\d{4}-\d{2}-\d{2}$/.test(extra.datum) || !Number.isFinite(Date.parse(extra.datum)) || new Date(extra.datum).toISOString().slice(0, 10) !== extra.datum)) return fail(400, 'contactAPI.date');
  // Runde 5 (Marc, 15.12.2026): mit Indoor gilt dessen Spanne (show-extras.json indoor.drones), sonst ab dronesMin
  if (!dronesValid(extra.drohnen, extras)) return fail(400, 'contactAPI.drones');
  if (name.length > MAX.name || email.length > MAX.email || message.length > MAX.message) return fail(400, 'contactAPI.length');
  if (!isMailbox(email)) return fail(400, 'contactAPI.email');
  if (CONTROL.test(name) || CONTROL.test(email) || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(message)) return fail(400, 'contactAPI.characters');
  if (extra['datum-offen']) extra.datum = ''; // Nicht zugleich offenes und festes Datum versenden.
  const extraIds = [...new Set(extras)];
  let attachment;
  try { attachment = await logoAttachments(form); }
  catch { return fail(400, 'logoInquiry.invalid'); }

  if (env.TURNSTILE_SECRET) {
    const token = get('cf-turnstile-response');
    if (!token || token.length > 2048) return fail(403, 'contactAPI.spam');
    try {
      const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(10_000),
        // remoteip ist optional. Die Besucher-IP wird hier nicht weitergereicht.
        body: JSON.stringify({ secret: env.TURNSTILE_SECRET, response: token }),
      });
      const result = await response.json() as { success?: boolean; hostname?: string };
      if (!response.ok || result.success !== true || result.hostname !== new URL(request.url).hostname) return fail(403, 'contactAPI.spam');
    } catch { return fail(503, 'contactAPI.spamUnavailable'); }
  }

  const de = createTranslator('de'), t = reply.t;
  // Feedbackschleifen mit Anzahl („3× Zusätzliche Feedbackschleife“); ohne Anzahl (ohne JavaScript) ist es eine
  const feedbackRounds = Number(extra.feedbackschleifen) || 1;
  const extrasFor = (tr: Translate) => extraIds.map((id) => (id === 'feedback' ? tr('mail.confirm.feedbackRounds', { n: feedbackRounds }) : Object.hasOwn(EXTRA_LABEL, id) ? tr(EXTRA_LABEL[id as keyof typeof EXTRA_LABEL]) : id[0].toUpperCase() + id.slice(1)));
  // Design-Mitsprache mit Aufpreis („Gemeinsam (+2.900 €)“); der Ab-Preis rechnet ihn ein wie Formular und Preistabelle
  const tier = extra.stufe as TierId | '';
  const tierFor = (tr: Translate, locale: string) => (tier ? tr(`preise.tier.${tier}.name`) + (tierOf(tier).surcharge ? ` (+${money(tierOf(tier).surcharge, locale)})` : '') : '');
  // Ein leeres Drohnenfeld zeigt das Formular mit dem Platzhalter 200; die Mails nennen denselben Wert als Richtwert, bei
  // alten Formularen die Zahl des früheren Pakets. Dazu der Ab-Preis wie im Formular (price-model.mjs).
  const ART_PACKAGE: Record<string, string> = { '2d': 'SPARK', '3d': 'HORIZON', story: 'ODYSSEY' };
  // Drohnenzahl offen (Runde 7, „Noch nicht festgelegt“): keine Zahl, „Drohnenzahl offen“; der Ab-Preis gilt für die kleinste
  // Zahl der Auswahl wie im Formular (inquiryEstimate mit open).
  const dronesOpen = Boolean(extra['drohnen-offen']);
  const dronesSuggested = !dronesOpen && !extra.drohnen;
  // Indoor ohne Zahl: die kleinste Indoor-Zahl als Richtwert. Indoor (Runde 7): Ab-Preis ist der Einstieg „ab 15.000 €
  // (individuelle Kalkulation)“, unabhängig von Zahl, Paket und Saison; Frühbucher unabhängig von der Drohnenzahl.
  const drones = dronesOpen ? '' : extra.drohnen || String(suggestedDrones(extras, dronesForPackage(extra.paket) ?? dronesForPackage(ART_PACKAGE[extra.art])));
  const quote = inquiryEstimate(Number(drones), extraIds, {
    tier, date: extra.datum, open: dronesOpen,
    feedbackCount: extraIds.includes('feedback') ? feedbackRounds : 0,
  });
  const priceFor = (tr: Translate, locale: string) => {
    const total = money(quote.amount, locale);
    if (!quote.extraTotal) return total;
    const parts = tr('mail.confirm.priceParts', {
      base: money(quote.amount - quote.extraTotal, locale), extras: money(quote.extraTotal, locale),
    });
    return `${total} (${parts})`;
  };
  const individual = quote.individual;
  // Saisonaufpreis und Frühbuchungsrabatt als eigene Zeilen (im Ab-Preis schon eingerechnet), leer, wenn sie nicht gelten
  const season = (locale: string) => (quote.surcharge ? `+${money(quote.surcharge, locale)}` : '');
  const early = (locale: string) => (quote.discount ? `−${percent(quote.discount, locale)}` : '');
  const common = { occasion: '', date: extra.datum, dateOpen: Boolean(extra['datum-offen']), drones, dronesSuggested, dronesOpen };
  const siteOrigin = new URL(request.url).origin;
  const teamInput = {
    ...common, from: priceFor(de, 'de'), individual, season: season('de'), early: early('de'), tier: tierFor(de, 'de'), budget: extra.budget, name, email, message, site: siteName(env), locale: reply.locale, page: pagePath && new URL(request.url).host + pagePath, ref: extra.ref,
    occasion: extra.anlass ? occasionLabel(extra.anlass, 'de') : '', extras: extrasFor(de),
    phone: extra.telefon, company: extra.firma, place: extra.ort,
    attachments: (attachment ?? []).map((file) => file.name), receivedAt: new Date(),
  };
  const team = teamMail(teamInput);
  // Die Bestätigung gibt alles zurück, was geschickt wurde (Marc, 03.12.2026); Dateien nur als Namen.
  const confirmation = confirmationMail({
    ...common, from: priceFor(t, reply.locale), individual, season: season(reply.locale), early: early(reply.locale), tier: tierFor(t, reply.locale), budget: extra.budget, name, email, message, locale: reply.locale, origin: siteOrigin, contact,
    occasion: extra.anlass ? occasionLabel(extra.anlass, reply.locale) : '', extras: extrasFor(t),
    phone: extra.telefon, company: extra.firma, place: extra.ort, attachments: attachment?.length ? uploadedLogoName(form) : [],
  }, t);
  const images = await mailImages(env, siteOrigin, [...new Set([...team.images, ...confirmation.images])]);

  return deliverReply(reply, env, send, {
    ...withImages(team, images),
    replyTo: { email, name },
    attachments: attachment,
    ...(extra.ref ? { thread: { id: extra.ref } } : {}),
  }, {
    // Eingangsbestätigung: Antworten landen beim Team, automatische Abwesenheitsnotizen bleiben aus (RFC 3834).
    ...withImages(confirmation, images),
    to: email,
    headers: ['Auto-Submitted: auto-replied', 'X-Auto-Response-Suppress: All'],
  }, await followUpFor(env, extra.ref, teamInput));
}

// Vollständige Ergänzungsmail (Marc, 03.12.2026): Der Server signiert die Daten der Team-Mail und gibt sie dem Browser
// mit; die Danke-Seite schickt sie mit der Herkunftsantwort unverändert zurück. Die Signatur beweist, dass genau diese
// Daten aus einer angenommenen Anfrage stammen (kein Weg an Turnstile vorbei, keine veränderten Angaben). Nichts wird
// auf dem Server gespeichert; Dateien gehen nicht erneut mit.
const FOLLOW_UP_MAX_AGE = 24 * 60 * 60 * 1000;
const utf8 = new TextEncoder();
const hmacKey = (secret: string, use: KeyUsage) => crypto.subtle.importKey('raw', utf8.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [use]);
const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
async function followUpFor(env: Env, ref: string, input: Record<string, unknown> & { receivedAt: Date }) {
  if (!env.CONTACT_SIGNING_KEY || !ref) return undefined;
  const data = JSON.stringify({ ...input, receivedAt: input.receivedAt.toISOString() });
  const at = String(Date.now());
  const sig = b64url(new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(env.CONTACT_SIGNING_KEY, 'sign'), utf8.encode(`${ref}.${at}.${data}`))));
  return { followUp: { data, at, sig } };
}
/** Geprüfte Anfragedaten aus der Herkunftsantwort, oder null (fehlt, verändert, zu alt, anderer Bezug). */
async function verifiedInquiry(env: Env, ref: string, data: string, at: string, sig: string) {
  if (!env.CONTACT_SIGNING_KEY || !ref || !data || !/^\d{10,14}$/.test(at) || !/^[A-Za-z0-9_-]{43}$/.test(sig)) return null;
  const age = Date.now() - Number(at);
  if (age < -60_000 || age > FOLLOW_UP_MAX_AGE) return null;
  try {
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(env.CONTACT_SIGNING_KEY, 'verify'), unb64url(sig), utf8.encode(`${ref}.${at}.${data}`));
    const inquiry = ok ? JSON.parse(data) : null;
    return inquiry && inquiry.ref === ref ? { ...inquiry, receivedAt: new Date(inquiry.receivedAt) } : null;
  } catch { return null; }
}

type MailImages = Awaited<ReturnType<typeof mailImages>>;
/** HTML-Fassung mit ihren Bildern, oder nur Text, wenn ein Bild fehlt (kein Bild mit kaputtem Verweis). */
function withImages(mail: { subject: string; text: string; html: string; images: string[] }, images: MailImages) {
  return images
    ? { subject: mail.subject, text: mail.text, html: mail.html, inline: mail.images.map((cid) => images[cid]) }
    : { subject: mail.subject, text: mail.text };
}

/** Bildteile der Mails. Fehlt eines, gehen die Mails als Text (kein Bild mit kaputtem Verweis). */
async function mailImages(env: Env, origin: string, ids: string[]) {
  if (!env.ASSETS) return null;
  try {
    const entries = await Promise.all(ids.map(async (cid) => {
      const asset = MAIL_ASSETS[cid as keyof typeof MAIL_ASSETS];
      const response = await env.ASSETS!.fetch(new Request(new URL(asset.path, origin)));
      if (!response.ok) throw Error(asset.path);
      return [cid, { cid, name: asset.path.split('/').pop()!, type: asset.type, bytes: new Uint8Array(await response.arrayBuffer()) }] as const;
    }));
    return Object.fromEntries(entries);
  } catch { return null; }
}

/** Name der Logodatei, wie die Person sie hochgeladen hat (die Anhänge selbst heißen intern logo-original/-preview). */
function uploadedLogoName(form: FormData): string[] {
  const file = form.get('logo-original');
  const name = file && typeof file !== 'string' ? file.name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 120) : '';
  return name ? [name] : [];
}


async function source(reply: Reply, env: Env, form: FormData, send: Deliver): Promise<Response> {
  const fail = (status: number, key: string) => problem(reply, status, reply.t(key));
  const get = (key: string) => String(form.get(key) ?? '').trim();
  if ([...form.keys()].some((key) => !['kind', 'locale', 'ref', 'quelle', 'quelle-text', 'website', 'anlass', 'datum', 'anfrage', 'anfrage-zeit', 'anfrage-sig'].includes(key))) return fail(400, 'contactAPI.invalidForm');
  const value = get('quelle'), ref = get('ref');
  // Ohne Auswahl gibt es nichts zu senden: dieselbe Meldung wie im Formular selbst.
  if (!SOURCE_IDS.includes(value)) return fail(400, 'thanks.pleaseChooseAnAnswer');
  // Freitext gehört nur zu „Andere“. Ein Rest aus einer vorherigen Wahl (ohne JavaScript bleibt das Feld im Formular)
  // wird verworfen, nicht abgelehnt: die Auswahl allein ist eine gültige Antwort.
  const text = value === SOURCE_OTHER ? get('quelle-text') : '';
  if (text.length > SOURCE_TEXT_MAX || CONTROL.test(text)) return fail(400, 'contactAPI.additional');
  if (ref && !INQUIRY_REF.test(ref)) return fail(400, 'contactAPI.additional');
  // Mit Bezug, Anlass und Datum der Anfrage (die Danke-Seite hat sie aus der Sitzung) geht die Antwort in den Gmail-Verlauf
  // der Team-Mail: gleicher Betreff mit „Re: “, In-Reply-To auf deren Message-ID. Ungültige Werte: eigener Betreff.
  // Signierte Anfragedaten dabei: die vollständige Team-Mail noch einmal, um die Herkunft ergänzt, im selben Verlauf
  const inquiry = await verifiedInquiry(env, ref, get('anfrage'), get('anfrage-zeit'), get('anfrage-sig'));
  if (inquiry) {
    const full = teamMail({ ...inquiry, source: { answer: SOURCE_LABEL[value as keyof typeof SOURCE_LABEL] ?? value, text } });
    return deliverReply(reply, env, send, { ...withImages(full, await mailImages(env, new URL(reply.request.url).origin, full.images)), replyTo: { email: inquiry.email, name: inquiry.name }, thread: { id: ref, reply: true } });
  }
  const anlass = get('anlass'), datum = get('datum');
  const threaded = Boolean(ref) && (!anlass || FORM_OCCASION_IDS.includes(anlass)) && (!datum || /^\d{4}-\d{2}-\d{2}$/.test(datum));
  const mail = sourceMail({ value, text, ref, locale: reply.locale, receivedAt: new Date(), site: siteName(env),
    replyTo: threaded ? teamSubject(anlass ? occasionLabel(anlass, 'de') : '', datum) : undefined });
  return deliverReply(reply, env, send, { ...withImages(mail, await mailImages(env, new URL(reply.request.url).origin, mail.images)), ...(threaded ? { thread: { id: ref, reply: true } } : {}) });
}

async function deliverReply(reply: Reply, env: Env, send: Deliver, mail: ContactMail, confirmation?: ContactMail, answer?: object): Promise<Response> {
  const config = mailConfig(env);
  if (!config) return notConfigured(reply);
  try {
    await send(config, siteName(env), mail);
  } catch (error) {
    // Keine SMTP-Antworten ausgeben. Nach einem Timeout kann die Mail bereits angenommen sein.
    if (error instanceof SmtpRejection) return problem(reply, 502, reply.t('contactAPI.delivery'));
    return problem(reply, 503, reply.t('contactAPI.unconfirmed'));
  }
  // Die Anfrage ist beim Team. Eine gescheiterte Bestätigung (Tippfehler in der Adresse, Postfach voll) ändert daran nichts.
  if (confirmation) {
    try { await send(config, siteName(env), confirmation); } catch { /* bewusst still: kein Versandlog */ }
  }
  return confirmed(reply, reply.kind === 'inquiry' ? crypto.randomUUID() : undefined, answer);
}

/** Der Endpoint nimmt nur POST an. */
export const onRequestGet = async (): Promise<Response> => json({ ok: false, detail: createTranslator('de')('contactAPI.post') }, 405);

const siteName = (env: Env) => (env.SITE_NAME ?? 'FlyingStars').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 120);
const wantsJson = (request: Request) => (request.headers.get('accept') ?? '').includes('application/json');

/** Bestätigter Versand (oder Honeypot): JSON-Erfolg, ohne JavaScript Weiterleitung auf die Danke-Seite (Anfrage) bzw.
 * eine Bestätigungsseite (Herkunftsantwort; ein erneutes Senden beim Neuladen schickt nur dieselbe Auswahl). */
function confirmed(reply: Reply, requestId?: string, answer?: object): Response {
  if (wantsJson(reply.request)) return json({ ok: true, state: 'sent', ...(requestId ? { requestId } : {}), ...answer });
  const { t, locale } = reply;
  if (reply.kind === 'source') return page(reply, 200, t('thanks.answerReceived'), t('thanks.answerThanks'), [link(localizedHref('/', locale), t('contactAPI.toHome'))]);
  const location = new URL(localizedHref('/danke/', locale), reply.request.url).toString();
  return new Response(null, { status: 303, headers: { location, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
}
/** Versand nicht eingerichtet: JSON-Zustand für das Skript, ohne JavaScript eine ehrliche Seite statt „Danke“. */
function notConfigured(reply: Reply): Response {
  if (wantsJson(reply.request)) return json({ ok: true, state: 'not-configured' });
  const message = reply.kind === 'source' ? reply.t('thanks.answerNotConfigured') : reply.t('contact.formDeliveryHasNotBeenSetUpYetNothingWas', { email: contact.email });
  return notSent(reply, 503, message);
}
function problem(reply: Reply, status: number, detail: string): Response {
  return wantsJson(reply.request) ? json({ ok: false, detail }, status) : notSent(reply, status, detail);
}
function json(body: object, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', ...(status === 405 ? { allow: 'POST' } : {}) } });
}

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
/** Zurück zum Formular, von dem die Meldung kam (nur gleicher Ursprung, ohne Query mit privatem Entwurfstext). */
function formHref(reply: Reply): string {
  let page: URL | undefined;
  try { page = new URL(reply.request.headers.get('referer') ?? ''); if (page.origin !== new URL(reply.request.url).origin) page = undefined; }
  catch { /* Kein verwertbarer Referrer */ }
  // Herkunftsfrage: zurück auf die Danke-Seite, dort steht die Frage
  if (reply.kind === 'source') return localizedHref('/danke/', reply.locale) + '#danke';
  if (page) return page.pathname + '#anfrage';
  return localizedHref('/kontakt/', reply.locale) + '#anfrage';
}
const link = (href: string, label: string) => `<a href="${escape(href)}">${escape(label)}</a>`;
/** Nichts wurde gesendet: Meldung, Weg zurück zum Formular (Eingaben bleiben) und die direkten Kontaktwege. */
function notSent(reply: Reply, status: number, message: string): Response {
  const { t } = reply;
  const headline = reply.kind === 'source' ? t('thanks.answerNotSent') : t('contact.yourEnquiryCouldNotBeSent');
  return page(reply, status, headline, message, [
    `${escape(t('contactAPI.keepEntries'))} ${link(formHref(reply), t('contactAPI.backToForm'))}`,
    `${escape(t('contactAPI.otherWays'))} <a href="mailto:${escape(contact.email)}">${escape(contact.email)}</a> · ${link(contact.phone.href, contact.phone.label)}`,
  ]);
}
/** Lesbare Antwort ohne JavaScript. Systemschrift und -farben, kein Skript, keine externen Ressourcen. `lines` sind
 * bereits maskierte HTML-Absätze. */
function page(reply: Reply, status: number, headline: string, message: string, lines: string[]): Response {
  const body = `<!doctype html><html lang="${reply.locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${escape(headline)}</title>`
    + '<style>:root{color-scheme:light dark;font:1.0625rem/1.6 system-ui,sans-serif}body{margin:0;min-height:100vh;display:grid;place-items:center;padding:1.5rem;box-sizing:border-box}main{max-width:36rem}h1{font-size:1.75rem;line-height:1.2;margin:0 0 1rem;text-wrap:balance}p{margin:0 0 1rem}a{color:inherit;text-underline-offset:.2em}</style></head>'
    + `<body><main><h1>${escape(headline)}</h1><p data-status="${status}">${escape(message)}</p>${lines.map((line) => `<p>${line}</p>`).join('')}</main></body></html>`;
  return new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" } });
}
