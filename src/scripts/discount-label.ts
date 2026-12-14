import { PRICE_MODEL, type Season } from '../content/price-model.mjs';
import { percent } from '../content/offer-core.mjs';
import { money } from '../lib/price.mjs';
import { formatNumber, localeFormat } from '../i18n/routing.mjs';
import { t } from '../i18n/ui.mjs';

// Preismodell FlyingStars 14.12.2026: ein Rabatt (Frühbucher ab discounts.early.minDrones Drohnen), Saisonaufpreise in der
// Hauptsaison. Der Kalender zeigt die Saison als Nachfrage, nicht als Preis.
const { early } = PRICE_MODEL.discounts;
const value = (locale: string) => ({ percent: percent(early.percent, locale).replace(' ', '\u00a0') });
const minDrones = (locale: string) => formatNumber(early.minDrones, localeFormat(locale));

/** Gleiche Bezeichnung am Betrag, am Kalendertag und in der Legende („−10 % Frühbucher“). */
export const discountBadge = (locale: string) => t('contactform.priceBadge', value(locale));

/** Kurzer Hinweis „Frühbucherrabatt ab 150 Drohnen“ (Kalender und Datumszeile, solange weniger Drohnen gewählt sind). */
export const earlyMinHint = (locale: string) => t('contactform.earlyMin', { drones: minDrones(locale) });

/** Nachfrage-Stufe eines Termins („ruhige Zeit“, „gefragt“, „sehr gefragt“). */
export const demandLabel = (season: Season) => t(season === 'peak' ? 'contactform.demand.peak'
  : season === 'weekday' ? 'contactform.demand.weekday' : 'contactform.demand.off');

/** Ein Stück der Zeile unter dem Datumsfeld; accent = in der Akzentfarbe (nur der Frühbucher-Teil). */
export type HintPart = { text: string; accent?: boolean };

/** Zeile unter dem Datumsfeld als EIN ruhiger Satz (14.12.2026, Moritz: die Saison nicht groß als Preisthema): ohne Termin
 * die Bedingung für den Frühbuchungsrabatt; mit Termin nur, was für ihn zutrifft: „Hauptsaison: +800 €“ in der normalen
 * Hinweisfarbe, dazu „10 % Frühbucherrabatt eingerechnet“ oder, bei sechs Monaten Vorlauf unter minDrones Drohnen,
 * „Frühbucherrabatt ab 150 Drohnen“ in der Akzentfarbe. Die Teile trennt contact.ts mit „ · “. */
export function dateHint(terms: { dated: boolean; early: boolean; surcharge: number; discount: number }, locale: string): HintPart[] {
  if (!terms.dated) return [{ text: t('contactform.earlyHint', { ...value(locale), drones: minDrones(locale) }), accent: true }];
  const parts: HintPart[] = terms.surcharge ? [{ text: t('contactform.seasonHint', { amount: money(terms.surcharge, locale).replace(' ', '\u00a0') }) }] : [];
  if (terms.discount) parts.push({ text: t('contactform.dateDiscount', value(locale)), accent: true });
  else if (terms.early) parts.push({ text: earlyMinHint(locale), accent: true });
  return parts;
}
