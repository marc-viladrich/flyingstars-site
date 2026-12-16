/** Locale and URL identities. Content IDs/slugs, anchors, query values and assets stay stable. */
export const LOCALES = ['de', 'en', 'nl'];
export const LOCALE_CHOICE_KEY = 'flyingstars:language';
export const LOCALE_SWITCHED_COOKIE = 'fs-language-switched';
export const LOCALE_NAMES = { de: 'Deutsch', en: 'English', nl: 'Nederlands' };
import {SECTION_SLUGS,PAGE_PATHS,POST_SLUGS,PROJECT_SLUGS} from './url-slugs.mjs';
export const localeFromPath = (path) => /^\/(en|nl)(?:\/|$)/.exec(path)?.[1] ?? 'de';
export const localeOfId = (id) => /^(en|nl)\//.exec(id)?.[1] ?? 'de';
export const sourceId = (id) => id.replace(/^(en|nl)\//, '');
const prefixOf = (locale) => (locale === 'de' ? '' : `/${locale}`);
const withoutPrefix = (path) => path.replace(/^\/(en|nl)(?=\/|$)/, '') || '/';
const splitSuffix = (href) => /^([^?#]*)(.*)$/s.exec(href).slice(1);
/** Quellschlüssel (bisheriger deutscher Pfad) → öffentlicher Pfad je Sprache, und jeder bekannte Pfad → Quellschlüssel.
 * Lazy, damit Bundles ohne localizedHref die Tabelle weglassen können (url-slugs.mjs ist reine Daten). */
let routeMap, pathIndex;
function routes() {
  if (routeMap) return routeMap;
  const map = new Map(Object.entries(PAGE_PATHS));
  const under = (section, slugs) => Object.fromEntries(LOCALES.map((l) => [l, `${prefixOf(l)}/${SECTION_SLUGS[section][l]}/${slugs[l]}/`]));
  for (const [id, slugs] of Object.entries(POST_SLUGS)) map.set(`/blog/${id}/`, under('blog', slugs));
  for (const [route, slugs] of Object.entries(PROJECT_SLUGS)) map.set(`/referenzen/${route}/`, under('referenzen', slugs));
  const index = new Map();
  const claim = (path, key) => { if (index.has(path) && index.get(path) !== key) throw Error(`URL-Struktur: ${path} gehört zu ${index.get(path)} und ${key}`); index.set(path, key); };
  for (const [key, paths] of map) { for (const l of LOCALES) claim(paths[l], key); }
  for (const key of map.keys()) if (!index.has(key)) index.set(key, key);
  routeMap = map; pathIndex = index;
  return map;
}
/** Alle Routen der Slug-Tabelle: Quellschlüssel → {de,en,nl}. */
export const routeTable = () => routes();
const sectionOf = (path) => {
  const match = /^\/([^/]+)\/(.+)$/.exec(path);
  if (!match) return undefined;
  const name = Object.keys(SECTION_SLUGS).find((section) => LOCALES.some((l) => SECTION_SLUGS[section][l] === match[1]));
  return name && { name, rest: match[2] };
};
/** Quellschlüssel eines öffentlichen oder internen Pfads (ohne Query/Fragment); unbekannte Pfade ohne Sprachpräfix. */
function keyOf(path) {
  routes();
  const direct = pathIndex.get(path) ?? pathIndex.get(withoutPrefix(path));
  if (direct) return { key: direct, known: true };
  const bare = withoutPrefix(path), section = sectionOf(bare);
  if (!section) return { key: bare, known: false };
  const key = `/${SECTION_SLUGS[section.name].de}/${section.rest}`;
  return pathIndex.has(key) ? { key: pathIndex.get(key), known: true } : { key, known: false, section };
}
/** Quellpfad (bisheriger deutscher Pfad) einer öffentlichen URL beliebiger Sprache; Query und Fragment bleiben. */
export const sourcePath = (path) => { const [raw, suffix] = splitSuffix(path); return keyOf(raw).key + suffix; };
export const localeFormat = (locale) => ({ de: 'de-DE', en: 'en-GB', nl: 'nl-NL' })[locale] ?? 'de-DE';
/** Zahl im Format einer Sprache (BCP-47-Tag wie aus localeFormat), die eine Quelle für Seite, Preislogik und PHP-Mail.
 * Deutsch mit Tausenderpunkt auch bei vier Stellen: 7.900 € (Feedback-Dokument, K21: Moritz und Flo, 11./12.12.2026
 * „Dann machen wir 7.900 €“; die Duden-Variante 7900 € ist damit verworfen). */
export const formatNumber = (n, tag = 'de-DE') => Number(n).toLocaleString(tag);
/** Dateien mit eigener Fassung je Sprache (Hetzner-Umzug 08.12.2026: Technik-Datenblatt EN/NL). Inhalte verlinken die
 * deutsche Datei in einem gemeinsamen Feld (`siteDownloadSchema.href`, FAQ-Link), das EN/NL von DE erben; beim Ausgeben
 * ersetzt localizedHref sie durch die Fassung der Seitensprache. Kein Eintrag für eine Sprache: die deutsche Datei. */
export const LOCALIZED_ASSETS = {
  '/media/downloads/FlyingStars-Technik-Datenblatt.pdf': {
    en: '/media/downloads/FlyingStars-Technical-Data-Sheet.pdf',
    nl: '/media/downloads/FlyingStars-Technisch-Informatieblad.pdf',
  },
};
export function localizedHref(href, locale = 'de') {
  if (!href || !href.startsWith('/') || href.startsWith('//')) return href;
  const [raw, suffix] = splitSuffix(href), bare = withoutPrefix(raw);
  // Astro emits the root error page as 404.html even with trailingSlash: always.
  // Resolve it before the asset extension guard, preserving query and fragment.
  if (/^\/404(?:\/|\.html)?$/.test(bare)) return (locale === 'de' ? '/404.html' : `/${locale}/404/`) + suffix;
  // API requests and media never receive a language prefix.
  if (/^\/(?:api|_astro|brand|fonts|media)(?:\/|$)|\.[a-z0-9]+$/i.test(bare)) return Object.hasOwn(LOCALIZED_ASSETS, href) ? LOCALIZED_ASSETS[href][locale] ?? href : href;
  const {key, known, section} = keyOf(raw);
  if (known) return routes().get(key)[locale] + suffix;
  if (section) return `${prefixOf(locale)}/${SECTION_SLUGS[section.name][locale]}/${section.rest}${suffix}`;
  return prefixOf(locale) + key + suffix;
}
export const entryPath = (id) => localizedHref(sourceId(id) === 'index' ? '/' : `/${sourceId(id)}/`, localeOfId(id));
