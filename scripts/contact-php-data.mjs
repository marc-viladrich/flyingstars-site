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
import { INQUIRY_PACKAGES, INQUIRY_ARTS, INQUIRY_ART_MIN, INQUIRY_LIMITS } from '../src/content/inquiry.mjs';
import { FORM_OCCASION_IDS, occasionLabel } from '../src/content/occasions.mjs';
import { SOURCE_IDS, SOURCE_OTHER, SOURCE_TEXT_MAX, INQUIRY_REF } from '../src/content/inquiry-source.mjs';
import { contact } from '../src/content/contact.mjs';
import { LOGO_FILE_LIMIT, LOGO_BODY_LIMIT } from '../src/content/logo-attachments.mjs';
import { MAIL_ASSETS, SOURCE_LABEL, EXTRA_LABEL } from '../src/server/contact-mails.mjs';
import { SPACE_GROTESK_500 } from '../src/server/mail-font.mjs';
import LOGO from '../src/server/mail-logo.json' with { type: 'json' };
import { SHOW_ARTS, artMin, showBudget, DRONES_MIN, DRONES_MAX, DRONE_STEP } from '../src/content/show-packages.ts';

export const OUTPUT = fileURLToPath(new URL('../public/api/_lib/contact-data.json', import.meta.url));

/** Übersetzungen, die Endpoint und Mails brauchen (flach: Schlüssel → {de,en,nl}). */
const KEY_PREFIXES = ['contactAPI.', 'mail.confirm.', 'preise.artName.'];
const KEYS = ['contact.formDeliveryHasNotBeenSetUpYetNothingWas', 'contact.yourEnquiryCouldNotBeSent', 'logoInquiry.invalid',
  'thanks.pleaseChooseAnAnswer', 'thanks.answerReceived', 'thanks.answerThanks', 'thanks.answerNotConfigured', 'thanks.answerNotSent',
  ...Object.values(EXTRA_LABEL)];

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

/** Richtwert showBudget() für jede Art, jede Drohnenstufe und jede Kombination der Extras, die den Preis ändern. Der
 * Endpoint rundet wie snapDrones auf 10 und hebt auf die Mindestzahl der Art. */
const PRICE_EXTRAS = ['film', 'schweiz', 'indoor'];
function budgets() {
  const table = {};
  for (const art of SHOW_ARTS) {
    table[art] = {};
    for (let mask = 0; mask < 1 << PRICE_EXTRAS.length; mask++) {
      const extras = PRICE_EXTRAS.filter((_, i) => mask & (1 << i));
      const row = [];
      for (let n = DRONES_MIN; n <= DRONES_MAX; n += DRONE_STEP) row.push(showBudget(art, Math.max(n, artMin(art)), extras));
      table[art][mask] = row;
    }
  }
  return { min: DRONES_MIN, max: DRONES_MAX, step: DRONE_STEP, extras: PRICE_EXTRAS, artMin: Object.fromEntries(SHOW_ARTS.map((a) => [a, artMin(a)])), table };
}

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
    artMinForm: INQUIRY_ART_MIN,
    showArts: SHOW_ARTS,
    occasions: Object.fromEntries(FORM_OCCASION_IDS.map((id) => [id, Object.fromEntries(LOCALES.map((l) => [l, occasionLabel(id, l)]))])),
    sources: { ids: SOURCE_IDS, other: SOURCE_OTHER, textMax: SOURCE_TEXT_MAX, labels: SOURCE_LABEL, ref: INQUIRY_REF.source },
    extraLabels: EXTRA_LABEL,
    budget: budgets(),
    money: Object.fromEntries(LOCALES.map((l) => [l, { group: formatNumber(1000000, INTL[l]).replace(/\d/g, '')[0], groupFrom: /\D/.test(formatNumber(1000, INTL[l])) ? 1000 : 10000, sample: formatNumber(1015900, INTL[l]), sampleFour: formatNumber(7900, INTL[l]) }])),
    dates: {
      names: Object.fromEntries(LOCALES.map((l) => [l, names(INTL[l])])),
      long: Object.fromEntries(LOCALES.map((l) => [l, pattern(INTL[l], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })])),
      received: pattern('de-DE', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' }),
      day: pattern('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
    },
    contact: { email: contact.email, phone: contact.phone, post: contact.post, video: { href: contact.video.href } },
    mail: { assets: MAIL_ASSETS, logo: LOGO, font: SPACE_GROTESK_500 },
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
