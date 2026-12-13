// Gemeinsamer Zustand der Show-Auswahl (Runde 3, 13.12.2026): Konfigurator, Preistabelle („Was kostet eure Show?“) und
// Anfrageformular lesen und schreiben dieselben Angaben. Wer etwas ändert, meldet es hier; alle anderen hören auf
// `flyingstars:state-change` und folgen. Die Auswahl bleibt in sessionStorage, bis die Anfrage verschickt ist (dann leer).
// Ist der Speicher gesperrt (privates Fenster, Einstellungen), gilt der Zustand nur für diese Seite.
// Runde 5 (Marc, 13.12.2026: „im Formular waren teilweise Express und Foto-Video automatisch vorausgewählt“): bis dahin
// localStorage ohne Ablauf, also kamen Extras aus einem Test vor Tagen bei jedem neuen Besuch wieder. sessionStorage hält
// die Auswahl über Neuladen und Seitenwechsel im selben Tab; ein neuer Tab oder Besuch beginnt leer. Der alte Eintrag in
// localStorage wird beim ersten Laden einmal gelöscht.
//
// Ältere Teile der Seite sprechen noch `flyingstars:drones-change` {drones, source}: jede Änderung der Drohnenzahl hier
// sendet es weiter, und eine Drohnenzahl, die nur dieses Ereignis sendet (Konfigurator), landet im Zustand. Kappt der
// Konfigurator eine Großshow (2.500) auf seinen Regler (1.500), bleibt die größere Zahl im Zustand.
import { DRONES_MIN, DRONES_MAX, DRONES_START, MAX_DISCOUNT, PRICE_MODEL, TIER_IDS, clampDrones, discountsFor } from '../content/price-model.mjs';
import { EXTRA_IDS, FEEDBACK_MAX } from '../content/inquiry.mjs';

export const SHOW_STATE_KEY = 'flyingstars.showState.v1';
export { FEEDBACK_MAX };

/** @typedef {import('../content/price-model.mjs').TierId} TierId */
/**
 * @typedef {{ drones: number | null, tier: TierId | null, early: boolean, winter: boolean, weekday: boolean,
 *   date: string | null, dateAuto: boolean, extras: string[], feedbackCount: number }} ShowState
 */

/** @returns {ShowState} */
export const emptyShowState = () => ({ drones: null, tier: null, early: false, winter: false, weekday: false, date: null, dateAuto: false, extras: [], feedbackCount: 0 });

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
/** Gültiger Kalendertag YYYY-MM-DD oder null. @param {unknown} value */
function isoDate(value) {
  const m = typeof value === 'string' ? ISO_DAY.exec(value) : null;
  if (!m) return null;
  const day = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return day.toISOString().slice(0, 10) === value ? value : null;
}

/**
 * Bereinigt einen Zustand (aus dem Speicher, einer Adresse oder einem Patch): unbekannte Werte fallen auf den Leerwert.
 * Drohnen ganzzahlig ab DRONES_MIN, ohne Obergrenze (Großanfragen); der Konfigurator kappt nur für sich.
 * @param {Partial<Record<keyof ShowState, unknown>>} input @returns {ShowState}
 */
export function normalizeShowState(input = {}) {
  const out = emptyShowState();
  const n = Math.round(Number(input.drones));
  if (input.drones !== null && input.drones !== undefined && Number.isFinite(n)) out.drones = Math.max(DRONES_MIN, n);
  if (TIER_IDS.includes(/** @type {TierId} */ (input.tier))) out.tier = /** @type {TierId} */ (input.tier);
  out.early = input.early === true;
  out.winter = input.winter === true;
  out.weekday = input.weekday === true && !out.winter; // Winter (Nov–März) und Mo–Do (April–Oktober) schließen sich aus
  out.date = isoDate(input.date);
  out.dateAuto = out.date !== null && input.dateAuto === true;
  out.extras = Array.isArray(input.extras) ? [...new Set(input.extras.filter((id) => typeof id === 'string' && id !== 'feedback' && EXTRA_IDS.includes(id)))] : [];
  const count = Math.round(Number(input.feedbackCount));
  out.feedbackCount = Number.isFinite(count) ? Math.min(FEEDBACK_MAX, Math.max(0, count)) : 0;
  return out;
}

/** Rabatt in Prozent wie in der Preistabelle: Jahreszeit (Winter oder Mo–Do) plus Frühbucher, zusammen höchstens MAX_DISCOUNT.
 * @param {Pick<ShowState, 'early' | 'winter' | 'weekday'>} state */
export function discountPercent({ early, winter, weekday }) {
  const { discounts } = PRICE_MODEL;
  const season = Math.max(winter ? discounts.winter.percent : 0, weekday ? discounts.weekday.percent : 0);
  return Math.min(MAX_DISCOUNT, season + (early ? discounts.early.percent : 0));
}

/**
 * Rabatte für ein Showdatum (YYYY-MM-DD), gebucht am Tag `now` (Ortszeit): dieselbe Regel wie discountsFor in
 * price-model.mjs (Frühbucher ab discounts.early.months Monaten, Winter Nov–März ohne Silvester, Mo–Do nur April–Oktober).
 * @param {string | null | undefined} iso @param {Date} [now]
 */
export function computeDateDiscounts(iso, now = new Date()) {
  const day = isoDate(iso); // ungültige Tage (2027-02-30) rollen sonst in den März
  const ids = day ? discountsFor(day, now).discounts.map((d) => d.id) : [];
  return { early: ids.includes('early'), winter: ids.includes('winter'), weekday: ids.includes('weekday') };
}

const pad = (n) => String(n).padStart(2, '0');
/** @param {Date} d */
const localIso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const isWinter = (d) => (d.getMonth() >= 10 || d.getMonth() <= 2) && !(d.getMonth() === 11 && d.getDate() === 31);
const isWeekday = (d) => d.getMonth() >= 3 && d.getMonth() <= 9 && d.getDay() >= 1 && d.getDay() <= 4;

/**
 * Vorschlag fürs Datumsfeld, wenn „Über 6 Monate Vorlauf“ angetippt ist: frühestens discounts.early.months Monate plus
 * eine Woche nach `now`, nie Silvester. Ist Winter oder Mo–Do angetippt, der erste passende Tag (innerhalb eines Jahres),
 * sonst der erste Samstag (der übliche Showtag).
 * @param {Date} [now] @param {{ winter?: boolean, weekday?: boolean }} [season]
 */
export function suggestedEarlyDate(now = new Date(), { winter = false, weekday = false } = {}) {
  const start = new Date(now.getFullYear(), now.getMonth() + PRICE_MODEL.discounts.early.months, now.getDate() + 7);
  const fits = winter ? isWinter : weekday ? isWeekday : (/** @type {Date} */ d) => d.getDay() === 6 && !(d.getMonth() === 11 && d.getDate() === 31);
  for (let i = 0; i < 366; i++) {
    const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    if (fits(day)) return localIso(day);
  }
  const fallback = new Date(start);
  if (fallback.getMonth() === 11 && fallback.getDate() === 31) fallback.setDate(fallback.getDate() + 1);
  return localIso(fallback);
}

/**
 * Angaben aus der Adresse (?drohnen=, ?stufe=, ?extras=): ausdrückliche Absicht, sie gehen gespeicherten Werten vor.
 * `feedback` in den Extras heißt mindestens eine Feedbackschleife.
 * @param {string | URLSearchParams} search @param {ShowState} [current] @returns {Partial<ShowState>}
 */
export function patchFromParams(search, current = emptyShowState()) {
  const params = search instanceof URLSearchParams ? search : new URLSearchParams(search);
  /** @type {Partial<ShowState>} */
  const patch = {};
  const drones = Number(params.get('drohnen'));
  if (params.has('drohnen') && Number.isInteger(drones) && drones >= DRONES_MIN) patch.drones = drones;
  const tier = params.get('stufe');
  if (TIER_IDS.includes(/** @type {TierId} */ (tier))) patch.tier = /** @type {TierId} */ (tier);
  if (params.has('extras')) {
    const ids = (params.get('extras') ?? '').split(',').filter((id) => EXTRA_IDS.includes(id));
    patch.extras = ids.filter((id) => id !== 'feedback');
    if (ids.includes('feedback')) patch.feedbackCount = Math.max(1, current.feedbackCount);
  }
  return patch;
}

// ---------- Laufzeit (nur im Browser) ----------
/** @type {ShowState | null} */
let memory = null;
let emittingDrones = false;
const browser = typeof window !== 'undefined' && typeof document !== 'undefined';

function storage() {
  try { return window.sessionStorage; } catch { return null; }
}
/** Altlast bis Runde 4: derselbe Schlüssel in localStorage (ohne Ablauf). Einmal je Seite entfernen. */
let legacyCleared = false;
function clearLegacy() {
  if (legacyCleared) return;
  legacyCleared = true;
  try { window.localStorage.removeItem(SHOW_STATE_KEY); } catch { /* gesperrt */ }
}
/** @param {ShowState} state */
function save(state) {
  try { storage()?.setItem(SHOW_STATE_KEY, JSON.stringify(state)); } catch { /* gesperrt oder voll: nur im Speicher */ }
}
function read() {
  try {
    const raw = storage()?.getItem(SHOW_STATE_KEY);
    return raw ? normalizeShowState(JSON.parse(raw)) : emptyShowState();
  } catch { return emptyShowState(); }
}
/** @param {ShowState} state */
const copy = (state) => ({ ...state, extras: [...state.extras] });

/** Aktueller Zustand (beim ersten Aufruf: Speicher, darüber die Angaben der Adresse, zurückgeschrieben). @returns {ShowState} */
export function loadShowState() {
  if (memory) return copy(memory);
  if (!browser) return emptyShowState();
  clearLegacy();
  const stored = read();
  const fromUrl = patchFromParams(location.search, stored);
  memory = normalizeShowState({ ...stored, ...fromUrl });
  save(memory);
  return copy(memory);
}

/**
 * Ändert den Zustand, speichert ihn und meldet die Änderung (`flyingstars:state-change`, bei Drohnen zusätzlich
 * `flyingstars:drones-change`). `source` nennt den Absender, damit niemand sein eigenes Echo verarbeitet.
 * @param {Partial<ShowState>} patch @param {string} [source] @param {{ emitDrones?: boolean }} [options]
 * @returns {ShowState}
 */
export function updateShowState(patch, source = 'unknown', { emitDrones = true } = {}) {
  const prev = loadShowState();
  const merged = { ...prev, ...patch };
  // wer Winter oder Mo–Do einschaltet, schaltet das andere aus (das zuletzt angetippte gewinnt)
  if (patch.winter === true) merged.weekday = false;
  else if (patch.weekday === true) merged.winter = false;
  if ('date' in patch && !('dateAuto' in patch)) merged.dateAuto = false;
  const state = normalizeShowState(merged);
  memory = state;
  save(state);
  if (browser) {
    window.dispatchEvent(new CustomEvent('flyingstars:state-change', { detail: { state: copy(state), patch, source } }));
    if (emitDrones && 'drones' in patch && Number.isFinite(patch.drones) && state.drones !== null) {
      emittingDrones = true;
      try { window.dispatchEvent(new CustomEvent('flyingstars:drones-change', { detail: { drones: state.drones, source } })); }
      finally { emittingDrones = false; }
    }
  }
  return copy(state);
}

/** Leert den Zustand (nach dem bestätigten Versand der Anfrage) und meldet das allen. @param {string} [source] */
export function clearShowState(source = 'unknown') {
  memory = emptyShowState();
  try { storage()?.removeItem(SHOW_STATE_KEY); } catch { /* gesperrt */ }
  if (browser) window.dispatchEvent(new CustomEvent('flyingstars:state-change', { detail: { state: copy(memory), patch: emptyShowState(), source, reset: true } }));
  return copy(memory);
}

// Brücke für Teile, die nur `flyingstars:drones-change` senden (Konfigurator): ihre Zahl kommt in den Zustand. Die erste
// Meldung des Konfigurators beim Laden ist sein Startwert; steht im Zustand schon eine andere Zahl (und keine in der
// Adresse), folgt stattdessen der Konfigurator dem Zustand.
if (browser) clearLegacy();
if (browser && !(/** @type {any} */ (window).__fsShowStateBridge)) {
  /** @type {any} */ (window).__fsShowStateBridge = true;
  let configuratorSeen = false;
  window.addEventListener('flyingstars:drones-change', (event) => {
    if (emittingDrones) return;
    const detail = /** @type {CustomEvent<{ drones?: number, source?: string }>} */ (event).detail ?? {};
    const n = Math.round(Number(detail.drones));
    if (!Number.isFinite(n) || n < DRONES_MIN) return;
    const state = loadShowState();
    const firstFromConfigurator = detail.source === 'configurator' && !configuratorSeen;
    if (detail.source === 'configurator') configuratorSeen = true;
    if (state.drones !== null && clampDrones(state.drones) === n) return; // gekappte Großshow oder dieselbe Zahl
    if (firstFromConfigurator && state.drones !== null && !new URLSearchParams(location.search).has('drohnen')) {
      const drones = state.drones;
      setTimeout(() => window.dispatchEvent(new CustomEvent('flyingstars:drones-change', { detail: { drones: Math.min(DRONES_MAX, drones), source: 'show-state' } })), 0);
      return;
    }
    if (firstFromConfigurator && state.drones === null && n === DRONES_START) return; // Startwert ist kein Wunsch
    updateShowState({ drones: n }, detail.source ?? 'unknown', { emitDrones: false });
  });
}
