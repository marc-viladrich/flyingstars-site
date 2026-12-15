import { PRICE_MODEL, type Season } from '../content/price-model.mjs';
import { percent } from '../content/offer-core.mjs';
import { money } from '../lib/price.mjs';
import { formatNumber, localeFormat } from '../i18n/routing.mjs';
import { t } from '../i18n/ui.mjs';
import { dateHintKind, type Stage } from './calendar-model.ts';

// Preismodell FlyingStars 14.12.2026: ein Rabatt (Frühbucher ab discounts.early.minDrones Drohnen), Saisonaufpreise in der
// Hochsaison. Der Kalender zeigt die Saison und für den gewählten Termin den Saison-Aufpreis (Runde 5).
const { early } = PRICE_MODEL.discounts;
const value = (locale: string) => ({ percent: percent(early.percent, locale).replace(' ', '\u00a0') });
const minDrones = (locale: string) => formatNumber(early.minDrones, localeFormat(locale));

/** Kurzes Abzeichen am Betrag im Formular („−10 % Frühbucher“). Kalender und Legende nutzen earlyLegend. */
export const discountBadge = (locale: string) => t('contactform.priceBadge', value(locale));

/** Frühbucher-Eintrag der Kalenderlegende und am Kalendertag (Runde 5, Marc 15.12.2026: „Frühbucher-Rabatt“ ausgeschrieben):
 * ab discounts.early.minDrones „−10 % Frühbucher-Rabatt“, darunter mit der Grenze „… ab 150 Drohnen“. */
export const earlyLegend = (locale: string, eligible: boolean) => eligible ? t('contactform.earlyLegend', value(locale))
  : t('contactform.earlyLegendMin', { ...value(locale), drones: minDrones(locale) });

/** Name einer Saison-Stufe in Legende und Tages-Label: „Nebensaison“, „Hochsaison“ (Mo–Do), „Hochsaison & Wochenende“ (Fr–So),
 * „Silvester“. */
export const stageLabel = (stage: Stage) => stage === 'nye' ? t('contactform.season.nye') : stage === 'peak' ? t('contactform.season.highWeekend')
  : stage === 'weekday' ? t('contactform.season.high') : t('contactform.season.off');

/** Kalender-Stufe eines Termins für das Tages-Label (Nebensaison ohne Bezeichnung, die Legende nennt sie). */
export const seasonLabel = (season: Season | null, nye = false) => nye ? stageLabel('nye')
  : season === 'peak' ? stageLabel('peak') : season === 'weekday' ? stageLabel('weekday') : '';

/** Saison-Aufpreis des gewählten Termins im Kalender (Runde 5): leises Label „Saison-Aufpreis“ und der Betrag „+400 €“ als
 * dieselbe Pill wie der aufsteigende Kassen-Betrag (.price-delta); in der Nebensaison dieselbe Pill mit „+0 €“.
 * Vorgelesen als ein Satz („Saison-Aufpreis +400 €“). */
// Nebensaison zeigt „+0 €“ in derselben Pill (Marc 15.12.2026: gleicher Stil statt eines eigenen Satzes)
export const seasonFee = (surcharge: number, locale: string): { label: string; pill: string } =>
  ({ label: t('contactform.seasonFeeLabel'), pill: '+' + money(surcharge, locale).replace(' ', '\u00a0') });

/** Frühbucher-Rabatt des gewählten Termins im Kalender-Fuß (Runde 7, Marc 15.12.2026): Label „Frühbucher-Rabatt“ und der
 * Wert „−10 %“ als dieselbe Pill wie der aufsteigende Rabatt-Betrag (.price-delta is-down), in der Zeile unter dem
 * Saison-Aufpreis. Nur wenn der Rabatt für den Termin gilt (calendarFoot in calendar-model.ts). */
export const earlyFee = (discount: number, locale: string): { label: string; pill: string } =>
  ({ label: t('contactform.earlyFeeLabel'), pill: '−' + percent(discount, locale).replace(' ', '\u00a0') });

/** Ein Stück der Zeile unter dem Datumsfeld. */
export type HintPart = { text: string };

/** Zeile unter dem Datumsfeld (Runde 5, Marc 15.12.2026): kein Dauersatz, die Frühbucher-Bedingung steht in der
 * Kalenderlegende. Runde 7 (Marc, 15.12.2026): der angewandte Rabatt („−10 % Frühbucher-Rabatt für diesen Termin“) war doppelt
 * zum Chip am Preis und steht jetzt nur dort und im Kalender-Fuß; die Zeile zeigt nur noch den Satz zur Grenze, wenn der
 * Termin die Frist bei zu wenigen Drohnen erfüllt. Sonst leer. Hinweisfarbe mit Info-Icon, nie Orange (Runde 4). */
export function dateHint(terms: { dated: boolean; early: boolean; discount?: number }, locale: string): HintPart[] {
  return dateHintKind(terms) === 'upsell' ? [{ text: t('contactform.earlyMin', { ...value(locale), drones: minDrones(locale) }) }] : [];
}
