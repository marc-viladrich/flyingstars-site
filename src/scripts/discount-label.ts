import { PRICE_MODEL, type Season } from '../content/price-model.mjs';
import { percent } from '../content/offer-core.mjs';
import { money } from '../lib/price.mjs';
import { formatNumber, localeFormat } from '../i18n/routing.mjs';
import { t } from '../i18n/ui.mjs';

// Preismodell FlyingStars 14.12.2026: ein Rabatt (Frühbucher ab discounts.early.minDrones Drohnen), Saisonaufpreise in der
// Hochsaison. Der Kalender zeigt die Saison ohne Preis.
const { early } = PRICE_MODEL.discounts;
const value = (locale: string) => ({ percent: percent(early.percent, locale).replace(' ', '\u00a0') });
const minDrones = (locale: string) => formatNumber(early.minDrones, localeFormat(locale));

/** Gleiche Bezeichnung am Betrag, am Kalendertag und in der Legende („−10 % Frühbucher“). */
export const discountBadge = (locale: string) => t('contactform.priceBadge', value(locale));

/** Kurzer Hinweis „Frühbucherrabatt ab 150 Drohnen“ (Kalender und Datumszeile, solange weniger Drohnen gewählt sind). */
export const earlyMinHint = (locale: string) => t('contactform.earlyMin', { drones: minDrones(locale) });

/** Kalender-Stufe eines Termins (Marc, 14.12.2026): Nebensaison ohne Bezeichnung, „Hochsaison“ (Mo–Do),
 * „Hochsaison & Wochenende“ (Fr–So) und „Silvester“. */
export const seasonLabel = (season: Season | null, nye = false) => nye ? t('contactform.season.nye')
  : season === 'peak' ? t('contactform.season.highWeekend') : season === 'weekday' ? t('contactform.season.high') : '';

/** Ein Stück der Zeile unter dem Datumsfeld; accent = dezent hervorgehoben (nur der eingerechnete Rabatt, Textfarbe). */
export type HintPart = { text: string; accent?: boolean };

/** Zeile unter dem Datumsfeld als EIN ruhiger Satz (14.12.2026, Moritz: die Saison nicht groß als Preisthema): ohne Termin
 * die Bedingung für den Frühbuchungsrabatt; mit Termin nur, was für ihn zutrifft: „Hochsaison: +800 €“ in der normalen
 * Hinweisfarbe, dazu „10 % Frühbucherrabatt eingerechnet“ (dezent hervorgehoben) oder, bei sechs Monaten Vorlauf unter
 * minDrones Drohnen, „Frühbucherrabatt ab 150 Drohnen“. Die Teile trennt contact.ts mit „ · “. */
export function dateHint(terms: { dated: boolean; early: boolean; surcharge: number; discount: number }, locale: string): HintPart[] {
  // 14.12.2026 (Marc): nichts in Orange, das sähe aus wie ein Fehler; Bedingung und Grenze in Hinweisfarbe
  if (!terms.dated) return [{ text: t('contactform.earlyHint', { ...value(locale), drones: minDrones(locale) }) }];
  const parts: HintPart[] = terms.surcharge ? [{ text: t('contactform.seasonHint', { amount: money(terms.surcharge, locale).replace(' ', '\u00a0') }) }] : [];
  if (terms.discount) parts.push({ text: t('contactform.dateDiscount', value(locale)), accent: true });
  else if (terms.early) parts.push({ text: earlyMinHint(locale) });
  return parts;
}
