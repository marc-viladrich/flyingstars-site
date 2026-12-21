// Klicks aus der Eingangsbestätigung messbar machen (Marc, 21.12.2026, docs/kontaktmails.md „Klicks aus der
// Bestätigung“). Beide Links unter „Bis wir uns melden“ tragen feste Kampagnenparameter, die Fathom auf der eigenen Seite
// ohne weiteres Zutun auswertet. Keine Anfrage-Nr., kein Name, keine Adresse in der URL: Alle Empfänger*innen bekommen
// dieselben Links, ein Klick lässt sich keiner Anfrage zuordnen.
//
// Werte englisch, klein, mit Unterstrich wie die Fathom-Ereignisse (track.ts): `video_call` wie `contact_video_call`,
// `references` wie `nav_references`. Nach dem ersten Eingang nicht mehr ändern, sonst zerfallen die Zahlen in Fathom.
//
// Der Videogespräch-Link führt über die eigene Zwischenseite /termin/ (src/components/BookingRedirect.astro), weil
// Fathom auf Calendly nichts sieht. Die Seite zählt den Aufruf und leitet sofort an die feste Buchungsadresse aus
// contact.json weiter; ein Ziel aus der URL nimmt sie nie an (kein offener Redirect).
import { localizedHref } from '../i18n/routing.mjs';
import { contact } from './contact.mjs';

export const MAIL_UTM = { source: 'inquiry_confirmation', medium: 'email' };
export const MAIL_UTM_CONTENT = { booking: 'video_call', references: 'references' };
/** Zwischenseite vor der Buchung, je Sprache /termin/, /en/termin/, /nl/termin/ (noindex, nicht in der Sitemap). */
export const BOOKING_PATH = '/termin/';

/** Hängt die Kampagnenparameter an, vor einem etwaigen Fragment. */
export function withMailUtm(href, content) {
  const [base, hash = ''] = href.split(/(?=#)/);
  return `${base}${base.includes('?') ? '&' : '?'}utm_source=${MAIL_UTM.source}&utm_medium=${MAIL_UTM.medium}&utm_content=${content}${hash}`;
}

/** Pfade der beiden Links in der Bestätigung einer Sprache (relativ zum Origin der Anfrage). PHP liest dieselben Werte
 * aus contact-data.json (`mailLinks`, scripts/contact-php-data.mjs). */
export function confirmationLinks(locale) {
  return {
    booking: withMailUtm(localizedHref(BOOKING_PATH, locale), MAIL_UTM_CONTENT.booking),
    references: withMailUtm(localizedHref('/referenzen/', locale), MAIL_UTM_CONTENT.references),
  };
}

/** Ziel der Zwischenseite: die Buchungsseite aus contact.json, mit denselben Parametern (Calendly speichert sie zur
 * Buchung, dort sieht man also auch, welche Termine aus der Mail kamen). */
export const bookingTarget = (source = contact) => withMailUtm(source.video.href, MAIL_UTM_CONTENT.booking);
