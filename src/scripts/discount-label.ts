import { PRICE_MODEL } from '../content/price-model.mjs';
import { percent } from '../content/offer-core.mjs';
import { t } from '../i18n/ui.mjs';

const { early, weekday } = PRICE_MODEL.discounts;
const value = (n: number, locale: string) => ({ percent: percent(n, locale).replace(' ', '\u00a0') });

/** Gleiche Bezeichnung am Betrag, am Kalendertag und in der Legende. */
export function discountBadge(n: number, locale: string) {
  return t(n === early.percent ? 'contactform.priceBadge'
    : n === weekday.percent ? 'contactform.priceBadgeWeekday' : 'contactform.priceBadgeBoth', value(n, locale));
}

export function discountHint(n: number, locale: string) {
  if (n === early.percent + weekday.percent) return t('contactform.dateDiscountBoth', {
    early: value(early.percent, locale).percent, weekday: value(weekday.percent, locale).percent,
  });
  return t(!n ? 'contactform.earlyHint' : n === early.percent ? 'contactform.dateDiscount'
    : 'contactform.dateDiscountWeekday', value(n || early.percent, locale));
}
