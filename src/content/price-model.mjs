// Preismodell 2027 für Konfigurator, Angebotsformular, Preisangaben und Mails.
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
export const fromPrice = listPrice;

// Der Kalendertag am Firmensitz ist für die Buchungsfrist maßgeblich, auch auf UTC-Servern.
const calendar = new Intl.DateTimeFormat('sv-SE', { timeZone:'Europe/Berlin', year:'numeric', month:'2-digit', day:'2-digit' });
export function bookingDay(now = new Date()) {
  const [year,month,day] = calendar.format(now).split('-').map(Number);
  return new Date(year,month-1,day);
}

/** Termine ändern nur das Basis-Paket. Weitere Drohnen und Design haben feste Aufpreise.
 * Ohne Datum gilt der günstigste Termin vor dem Frühbucherrabatt.
 * @param {string | null | undefined} iso @param {Date} [today] */
export function dateTerms(iso, today = bookingDay()) {
  const unknown = { dated: false, surcharge: 0, discount: 0 };
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return unknown;
  const show = new Date(iso+'T00:00:00Z');
  if (!Number.isFinite(show.getTime()) || show.toISOString().slice(0,10) !== iso) return unknown;
  const year = today.getFullYear(), month = today.getMonth(), day = today.getDate();
  if (show.getTime() < Date.UTC(year,month,day)) return unknown;
  const early = data.discounts.early;
  const target = month + early.months;
  const last = new Date(Date.UTC(year,target+1,0)).getUTCDate();
  const cutoff = Date.UTC(year,target,Math.min(day,last));
  const summer = show.getUTCMonth() >= 3 && show.getUTCMonth() <= 9;
  const weekday = show.getUTCDay() >= 1 && show.getUTCDay() <= 4;
  const surcharge = iso.endsWith('-12-31') ? data.dates.peak
    : !summer ? 0 : weekday ? data.dates.weekday : data.dates.peak;
  return {dated:true, surcharge, discount:show.getTime() >= cutoff ? early.percent : 0};
}

/** @param {number} drones @param {TierId} [tier] @param {string|null} [date] @param {Date} [today] */
export function showQuote(drones, tier = 'freie-hand', date = null, today = bookingDay()) {
  const terms = dateTerms(date,today);
  const list = listPrice(drones,tier) + terms.surcharge;
  return {...terms, list, amount: list*(100-terms.discount)/100};
}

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
