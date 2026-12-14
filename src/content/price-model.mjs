// Preismodell 2027 (Entscheidung von Flo, Moritz und Marc am 12.12.2026). Eine Quelle für Konfigurator, Preisseite,
// Startseiten-Teaser, Anfrageformular, PHP-Endpoint (über scripts/contact-php-data.mjs) und die Mails:
// - Listenpreis: Basis-Paket (7.900 € für 100 Drohnen) plus 79 € je weitere Drohne, ohne Staffel, bis 1.000 Drohnen.
// - Ab-Preis: Listenpreis abzüglich des höchstmöglichen Rabatts (discounts.max, 15 %), abgerundet auf volle 50 €. Flo:
//   „Die Rabatte sind eh auf maximal 15 % limitiert. Man könnte also für den Ab-Preis pauschal 15 % weniger nehmen.“
// - Design-Stufe: Aufschlag nach Aufwand (Freie Hand inklusive, Gemeinsam, Bis ins Detail).
// - Rabatte: Frühbucher, Winter, Mo–Do; zusammen höchstens discounts.max.
// Eine spätere Preisänderung ist eine Zahl in price-model.json; Wächter: src/content/price-model.test.mjs.
import data from './price-model.json' with {type:'json'};

/** @typedef {'freie-hand'|'gemeinsam'|'detail'} TierId */
/** Das JSON mit der Stufen-ID als Vereinigungstyp (geprüft vom Schema src/schemas/price-model.mjs).
 * @type {Omit<typeof data, 'tiers'> & {tiers: (Omit<typeof data.tiers[number], 'id'> & {id: TierId})[]}} */
export const PRICE_MODEL = /** @type {any} */ (data);
/** @type {TierId[]} */
export const TIER_IDS = data.tiers.map((tier) => /** @type {TierId} */ (tier.id));
export const DRONES_MIN = data.drones.min;
export const DRONES_MAX = data.drones.max;
export const DRONES_STEP = data.drones.step;
export const DRONES_START = data.drones.start;
export const MAX_DISCOUNT = data.discounts.max;
export const FROM_ROUNDING = data.fromRounding;

/** @param {TierId} id */
export const tierOf = (id) => data.tiers.find((tier) => tier.id === id) ?? data.tiers[0];
/** Aufpreis der Design-Stufe (Freie Hand 0). @param {TierId} [id] */
export const tierSurcharge = (id = 'freie-hand') => tierOf(id).surcharge;

/** Drohnenzahl mindestens DRONES_MIN, auf ganze Drohnen (ohne Obergrenze, z. B. Großanfragen im Formular). @param {number} n */
export const floorDrones = (n) => Math.max(DRONES_MIN, Math.round(Number(n) || DRONES_START));
/** Drohnenzahl im Regler-Bereich (DRONES_MIN…DRONES_MAX), auf ganze Drohnen. @param {number} n */
export const clampDrones = (n) => Math.min(DRONES_MAX, floorDrones(n));
/** Einstellbare Drohnenzahl (Regler): im Bereich und auf Schritt. @param {number} n */
export const snapDrones = (n) => Math.min(DRONES_MAX, Math.max(DRONES_MIN, Math.round(clampDrones(n) / DRONES_STEP) * DRONES_STEP));

/** Listenpreis netto zzgl. Anfahrt, vor Rabatten (gilt linear ohne Obergrenze ab DRONES_MIN). @param {number} drones @param {TierId} [tier] */
export function listPrice(drones, tier = 'freie-hand') {
  const n = floorDrones(drones);
  return data.base.price + (n - data.base.drones) * data.perDrone + tierSurcharge(tier);
}
/** Rabattierter Betrag für einen Rabatt in Prozent (0…MAX_DISCOUNT): bei 0 % exakt der Betrag, sonst auf volle FROM_ROUNDING € abgerundet. @param {number} amount @param {number} [discountPercent] */
export const discountedAmount = (amount, discountPercent = 0) => {
  const pct = Math.min(MAX_DISCOUNT, Math.max(0, Math.round(Number(discountPercent) || 0)));
  if (pct === 0) return amount;
  return Math.floor((amount * (100 - pct)) / (100 * FROM_ROUNDING)) * FROM_ROUNDING;
};
/** Ab-Preis: Listenpreis abzüglich des höchstmöglichen Rabatts, abgerundet auf volle FROM_ROUNDING €. Ganzzahlig gerechnet,
 * damit PHP (public/api/_lib/data.php, from_price) und JavaScript dasselbe Ergebnis liefern. @param {number} amount */
export const fromAmount = (amount) => discountedAmount(amount, MAX_DISCOUNT);
/** Rabattierter Preis für Drohnenzahl, Design-Stufe und Rabatt in Prozent. @param {number} drones @param {TierId} [tier] @param {number} [discountPercent] */
export const discountedPrice = (drones, tier = 'freie-hand', discountPercent = 0) => discountedAmount(listPrice(drones, tier), discountPercent);
/** Ab-Preis für Drohnenzahl und Design-Stufe. @param {number} drones @param {TierId} [tier] */
export const fromPrice = (drones, tier = 'freie-hand') => fromAmount(listPrice(drones, tier));

/** Alte Paket-Links (?paket=SPARK|HORIZON|ODYSSEY) zeigen auf eine Drohnenzahl: die Einstiegszahl der früheren Pakete, die
 * zugleich die Vorschaufassung der Motive wählt (preview-policy.json). Unbekannt → Startwert. */
export const PACKAGE_DRONES = { SPARK: 100, HORIZON: 200, ODYSSEY: 300 };
/** @param {string | null | undefined} name */
export const dronesForPackage = (name) => PACKAGE_DRONES[/** @type {keyof typeof PACKAGE_DRONES} */ (String(name ?? '').toUpperCase())];

// Kommerzielle Skala. Die Vorschau verwendet sliderScale mit den Grenzen aus preview-slider.mjs.
export const SLIDER_KNEE = { drones: 300, share: 2 / 3 };
/** @param {number} max @param {{ drones:number, share:number }} knee */
export function sliderScale(max, knee) {
  /** @param {number} drones */
  function dronesToSlider(drones) {
    const n = Math.min(max, Math.max(DRONES_MIN, drones)), { drones: k, share } = knee;
    return n <= k ? ((n - DRONES_MIN) / (k - DRONES_MIN)) * share : share + ((n - k) / (max - k)) * (1 - share);
  }
  /** Drohnenzahl für eine Position 0…1, auf Schritt gerundet. @param {number} u */
  function sliderToDrones(u) {
    const x = Math.min(1, Math.max(0, u)), { drones: k, share } = knee;
    const n = x <= share ? DRONES_MIN + (x / share) * (k - DRONES_MIN) : k + ((x - share) / (1 - share)) * (max - k);
    return Math.min(max, snapDrones(n));
  }
  return { dronesToSlider, sliderToDrones };
}
export const { dronesToSlider, sliderToDrones } = sliderScale(DRONES_MAX, SLIDER_KNEE);

// ---------- Rabatte nach Datum (Moritz, 12.12.2026: „Für euer gewähltes Datum erhaltet ihr …“) ----------
/** @typedef {{id:'early'|'winter'|'weekday', percent:number}} Discount */
/**
 * Rabatte, die für ein Showdatum gelten (ISO YYYY-MM-DD, Kalendertag), gebucht am Tag `today`:
 * - Frühbucher: Show mindestens discounts.early.months Monate nach heute.
 * - Winter: November bis März, ohne Silvester (31.12.).
 * - Montag bis Donnerstag: nur April bis Oktober (in Flos Entwurf ist der Winter eine eigene Stufe).
 * Zusammen höchstens MAX_DISCOUNT.
 * @param {string} iso @param {Date} [today]
 * @returns {{discounts: Discount[], total: number}}
 */
export function discountsFor(iso, today = new Date()) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  if (!m) return { discounts: [], total: 0 };
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const show = new Date(Date.UTC(y, mo - 1, d)), out = /** @type {Discount[]} */ ([]);
  const t = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  const early = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() + data.discounts.early.months, t.getUTCDate()));
  if (show >= early) out.push({ id: 'early', percent: data.discounts.early.percent });
  const winter = (mo >= 11 || mo <= 3) && !(mo === 12 && d === 31);
  const weekday = show.getUTCDay() >= 1 && show.getUTCDay() <= 4;
  if (winter) out.push({ id: 'winter', percent: data.discounts.winter.percent });
  else if (weekday && mo >= 4 && mo <= 10) out.push({ id: 'weekday', percent: data.discounts.weekday.percent });
  return { discounts: out, total: Math.min(MAX_DISCOUNT, out.reduce((sum, x) => sum + x.percent, 0)) };
}
