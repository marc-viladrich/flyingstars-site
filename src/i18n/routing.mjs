/** Locale and URL identities. Content IDs/slugs, anchors, query values and assets stay stable. */
export const LOCALES = ['de', 'en', 'nl'];
export const LOCALE_CHOICE_KEY = 'flyingstars:language';
export const LOCALE_SWITCHED_COOKIE = 'fs-language-switched';
export const LOCALE_NAMES = { de: 'Deutsch', en: 'English', nl: 'Nederlands' };
export const localeFromPath = (path) => /^\/(en|nl)(?:\/|$)/.exec(path)?.[1] ?? 'de';
export const localeOfId = (id) => /^(en|nl)\//.exec(id)?.[1] ?? 'de';
export const sourceId = (id) => id.replace(/^(en|nl)\//, '');
export const sourcePath = (path) => path.replace(/^\/(en|nl)(?=\/|[?#]|$)/, '') || '/';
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
  const path = sourcePath(href);
  // Astro emits the root error page as 404.html even with trailingSlash: always.
  // Resolve it before the asset extension guard, preserving query and fragment.
  const errorPage = /^\/404(?:\/|\.html)?([?#].*)?$/.exec(path);
  if (errorPage) return (locale === 'de' ? '/404.html' : `/${locale}/404/`) + (errorPage[1] ?? '');
  // API requests and media never receive a language prefix.
  if (/^\/(?:api|_astro|brand|fonts|media)(?:\/|[?#]|$)|\.[a-z0-9]+(?:[?#]|$)/i.test(path)) return Object.hasOwn(LOCALIZED_ASSETS, href) ? LOCALIZED_ASSETS[href][locale] ?? href : href;
  return locale === 'de' ? path : `/${locale}${path.startsWith('/') ? path : `/${path}`}`;
}
export const entryPath = (id) => localizedHref(sourceId(id) === 'index' ? '/' : `/${sourceId(id)}/`, localeOfId(id));
