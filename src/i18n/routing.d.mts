export type Locale = 'de' | 'en' | 'nl';
export const LOCALES: readonly Locale[];
export const LOCALE_CHOICE_KEY: string;
export const LOCALE_SWITCHED_COOKIE: string;
export const LOCALE_NAMES: Record<Locale, string>;
export function localeFromPath(path: string): Locale;
export function localeOfId(id: string): Locale;
export function sourceId(id: string): string;
export function sourcePath(path: string): string;
export function localeFormat(locale: string): string;
/** Zahl in der Schreibweise der Sprache; Deutsch nach Duden erst ab fünf Stellen gruppiert (7900, 15.000). */
export function formatNumber(n: number, tag?: string): string;
export function localizedHref(href: string, locale?: string): string;
export function entryPath(id: string): string;
/** Slug-Tabelle (src/i18n/url-slugs.mjs): Quellschlüssel → öffentlicher Pfad je Sprache. */
export function routeTable(): Map<string, Record<Locale, string>>;
