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

/** Zeile unter dem Datumsfeld: Saisonaufpreis (falls eingerechnet), dann der eingerechnete Frühbuchungsrabatt oder die
 * Bedingung dafür (sechs Monate Vorlauf, ab minDrones Drohnen). */
export function dateHint(terms: { surcharge: number; discount: number }, locale: string) {
  const parts = terms.surcharge ? [t('contactform.seasonHint', { amount: money(terms.surcharge, locale).replace(' ', '\u00a0') })] : [];
  parts.push(terms.discount ? t('contactform.dateDiscount', value(locale)) : t('contactform.earlyHint', { ...value(locale), drones: minDrones(locale) }));
  return parts.join(' ');
}
