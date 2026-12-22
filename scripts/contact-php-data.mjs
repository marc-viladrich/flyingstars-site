// Daten für den PHP-Endpoint des Kontaktformulars auf Hetzner (public/api/contact.php, Umzug 08.12.2026).
// Eine Quelle: dieselben Module, die functions/api/contact.ts und die Mailvorlagen nutzen. Das Skript schreibt sie als
// JSON nach public/api/_lib/contact-data.json; PHP liest nur diese Datei. Übersetzungen, Grenzen, Anlässe, Kontaktdaten,
// Richtpreise und Datumsformate werden also nie in PHP nachgepflegt. Die Vorlagenlogik selbst ist in PHP nachgebaut;
// scripts/contact-php.test.mjs vergleicht beide Seiten Feld für Feld.
//
//   node scripts/contact-php-data.mjs          schreibt die Datei
//   node scripts/contact-php-data.mjs --check  bricht ab, wenn die Datei nicht zum Quellstand passt
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import messages from '../src/i18n/ui.json' with { type: 'json' };
import { LOCALES, formatNumber } from '../src/i18n/routing.mjs';
import { PAGE_PATHS } from '../src/i18n/url-slugs.mjs';
import { INQUIRY_PACKAGES, INQUIRY_ARTS, INQUIRY_LIMITS, LARGE_LEAD_DRONES, FEEDBACK_MAX, INDOOR_DRONES } from '../src/content/inquiry.mjs';
import { FORM_OCCASION_IDS, occasionLabel } from '../src/content/occasions.mjs';
import { SOURCE_IDS, SOURCE_OTHER, SOURCE_TEXT_MAX, INQUIRY_REF } from '../src/content/inquiry-source.mjs';
import { contact } from '../src/content/contact.mjs';
import { LOGO_FILE_LIMIT, LOGO_BODY_LIMIT } from '../src/content/logo-attachments.mjs';
import { MAIL_ASSETS, SOURCE_LABEL, EXTRA_LABEL } from '../src/server/contact-mails.mjs';
import { confirmationLinks } from '../src/content/mail-links.mjs';
import { SPACE_GROTESK_500 } from '../src/server/mail-font.mjs';
import LOGO from '../src/server/mail-logo.json' with { type: 'json' };
import { PRICE_MODEL, PACKAGE_DRONES, DRONES_MIN, DRONES_MAX, DRONES_START, INDOOR_FROM } from '../src/content/price-model.mjs';

export const OUTPUT = fileURLToPath(new URL('../public/api/_lib/contact-data.json', import.meta.url));

/** Übersetzungen, die Endpoint und Mails brauchen (flach: Schlüssel → {de,en,nl}). */
const KEY_PREFIXES = ['contactAPI.', 'mail.confirm.'];
const KEYS = ['contactMail.largeLeadBadge', 'contact.formDeliveryHasNotBeenSetUpYetNothingWas', 'contact.yourEnquiryCouldNotBeSent', 'logoInquiry.invalid',
  'thanks.pleaseChooseAnAnswer', 'thanks.answerReceived', 'thanks.answerThanks', 'thanks.answerNotConfigured', 'thanks.answerNotSent',
  ...Object.values(EXTRA_LABEL), ...PRICE_MODEL.tiers.map((tier) => `preise.tier.${tier.id}.name`)];

/** Datumsformat als Teilefolge aus Intl (formatToParts an einem festen Datum): PHP setzt dieselben Teile zusammen und
 * braucht dafür keine intl-Erweiterung. Feldwerte: weekday/month = Index in die Namenslisten, day/year = Zahl,
 * hour/minute = zweistellig. */
const SAMPLE = new Date(Date.UTC(2026, 11, 3, 8, 5)); // Donnerstag, 3. Dezember 2026, 09:05 in Berlin
function pattern(locale, options) {
  return new Intl.DateTimeFormat(locale, options).formatToParts(SAMPLE).map(({ type, value }) => (type === 'literal' ? ['literal', value] : [type]));
}
function names(locale) {
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' });
  const month = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
  return {
    // Index 0 = Sonntag wie PHP date('w')
    weekdays: Array.from({ length: 7 }, (_, i) => weekday.format(new Date(Date.UTC(2026, 10, 1 + i)))), // 01.11.2026 = Sonntag
    months: Array.from({ length: 12 }, (_, i) => month.format(new Date(Date.UTC(2026, i, 15)))),
  };
}
const INTL = { de: 'de-DE', en: 'en-GB', nl: 'nl-NL' };

/** Parameter des Ab-Preises (price-model.mjs) samt Aufpreis je Design-Stufe: PHP rechnet showQuote() nach. */
const price = () => ({
  base: PRICE_MODEL.base.price, baseDrones: PRICE_MODEL.base.drones, perDrone: PRICE_MODEL.perDrone,
  tiers: Object.fromEntries(PRICE_MODEL.tiers.map((tier) => [tier.id, tier.surcharge])), feedbackMax: FEEDBACK_MAX,
  min: DRONES_MIN, max: DRONES_MAX, start: DRONES_START, dates: PRICE_MODEL.dates, early: PRICE_MODEL.discounts.early, packageDrones: PACKAGE_DRONES,
  // Indoor: eigene Drohnenspanne (Runde 5, dronesValid/suggestedDrones in inquiry.mjs) und Einstieg (Runde 7, INDOOR_FROM in
  // price-model.mjs: „ab 15.000 €“, individuell kalkuliert; early.indoorAlways)
  indoor: { min: INDOOR_DRONES.min, max: INDOOR_DRONES.max, price: INDOOR_FROM },
});

export function contactData() {
  const pick = (key) => {
    const entry = messages[key];
    if (!entry || LOCALES.some((l) => typeof entry[l] !== 'string')) throw Error(`Übersetzung fehlt: ${key}`);
    return Object.fromEntries(LOCALES.map((l) => [l, entry[l]]));
  };
  const keys = [...new Set([...Object.keys(messages).filter((k) => KEY_PREFIXES.some((p) => k.startsWith(p))), ...KEYS])].sort();
  return {
    generatedBy: 'scripts/contact-php-data.mjs (nicht von Hand ändern)',
    locales: LOCALES,
    messages: Object.fromEntries(keys.map((k) => [k, pick(k)])),
    limits: { ...INQUIRY_LIMITS, logoFile: LOGO_FILE_LIMIT, logoBody: LOGO_BODY_LIMIT },
    packages: INQUIRY_PACKAGES,
    arts: INQUIRY_ARTS,
    occasions: Object.fromEntries(FORM_OCCASION_IDS.map((id) => [id, Object.fromEntries(LOCALES.map((l) => [l, occasionLabel(id, l)]))])),
    sources: { ids: SOURCE_IDS, other: SOURCE_OTHER, textMax: SOURCE_TEXT_MAX, labels: SOURCE_LABEL, ref: INQUIRY_REF.source },
    extraLabels: EXTRA_LABEL,
    price: price(),
    largeLead: LARGE_LEAD_DRONES,
    // Öffentliche Seitenpfade je Sprache (src/i18n/url-slugs.mjs): Danke-Weiterleitung, Herkunft, Links in Mails.
    paths: PAGE_PATHS,
    money: Object.fromEntries(LOCALES.map((l) => [l, { group: formatNumber(1000000, INTL[l]).replace(/\d/g, '')[0], groupFrom: /\D/.test(formatNumber(1000, INTL[l])) ? 1000 : 10000, sample: formatNumber(1015900, INTL[l]), sampleFour: formatNumber(7900, INTL[l]) }])),
    dates: {
      names: Object.fromEntries(LOCALES.map((l) => [l, names(INTL[l])])),
      long: Object.fromEntries(LOCALES.map((l) => [l, pattern(INTL[l], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })])),
      received: pattern('de-DE', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' }),
      day: pattern('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
    },
    contact: { email: contact.email, phone: contact.phone, post: contact.post, video: { href: contact.video.href } },
    mail: { assets: MAIL_ASSETS, logo: LOGO, font: SPACE_GROTESK_500 },
    // Links der Eingangsbestätigung je Sprache, mit Kampagnenparametern (src/content/mail-links.mjs)
    mailLinks: Object.fromEntries(LOCALES.map((l) => [l, confirmationLinks(l)])),
  };
}

export const serialize = (data) => JSON.stringify(data, null, 1) + '\n';

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const next = serialize(contactData());
  if (process.argv.includes('--check')) {
    let current = '';
    try { current = readFileSync(OUTPUT, 'utf8'); } catch { /* fehlt */ }
    if (current !== next) { console.error(`${OUTPUT} ist veraltet: node scripts/contact-php-data.mjs`); process.exit(1); }
  } else {
    writeFileSync(OUTPUT, next);
    console.log(`geschrieben: ${OUTPUT}`);
  }
}
