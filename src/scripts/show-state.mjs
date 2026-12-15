// Gemeinsamer Zustand der Show-Auswahl (Runde 3, 13.12.2026): Konfigurator, Designpakete und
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
// Konfigurator eine Großshow (2.500) auf seinen Regler (1.200), bleibt die größere Zahl im Zustand.
import { DRONES_MIN, DRONES_MAX, DRONES_START, TIER_IDS, clampDrones, tierOf } from '../content/price-model.mjs';
import { EXTRA_IDS, FEEDBACK_MAX } from '../content/inquiry.mjs';

export const SHOW_STATE_KEY = 'flyingstars.showState.v1';
export { FEEDBACK_MAX };

/** @typedef {import('../content/price-model.mjs').TierId} TierId */
/**
 * @typedef {{ drones: number | null, tier: TierId | null,
 *   date: string | null, extras: string[], feedbackCount: number, feedbackBasis?: TierId, autoExtras?: string[] }} ShowState
 * `autoExtras`: Extras, die der Anlass im Formular gesetzt hat (Runde 6: Anlass Indoor → Extra Indoor), Teilmenge von
 * `extras`; nur sie gehen wieder, wenn der Anlass wechselt (occasionExtras in inquiry.mjs). Fehlt, wenn leer.
 */

/** @returns {ShowState} */
export const emptyShowState = () => ({ drones: null, tier: null, date: null, extras: [], feedbackCount: 0 });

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
  // Automatische Vorschläge aus der früheren Rabatttabelle sind keine Terminwahl.
  out.date = 'dateAuto' in input && input.dateAuto === true ? null : isoDate(input.date);
  out.extras = Array.isArray(input.extras) ? [...new Set(input.extras.filter((id) => typeof id === 'string' && id !== 'feedback' && EXTRA_IDS.includes(id)))] : [];
  const auto = Array.isArray(input.autoExtras) ? out.extras.filter((id) => /** @type {unknown[]} */ (input.autoExtras).includes(id)) : [];
  if (auto.length) out.autoExtras = auto;
  const count = Math.round(Number(input.feedbackCount));
  out.feedbackCount = Number.isFinite(count) ? Math.min(FEEDBACK_MAX, Math.max(0, count)) : 0;
  if (out.feedbackCount && TIER_IDS.includes(/** @type {TierId} */ (input.feedbackBasis))) {
    out.feedbackBasis = /** @type {TierId} */ (input.feedbackBasis);
  }
  return out;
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
    if (ids.includes('feedback')) patch.feedbackCount = Math.max(1, applyShowPatch(current, patch).feedbackCount);
  }
  return patch;
}

/** @param {TierId | null} tier */
const included = tier => Number.parseInt(tierOf(tier ?? 'freie-hand').feedbackLoops, 10);

/** Nur neue Inklusivrunden abziehen. Beim Zurückwechseln keine Extras bestellen
 * und beim erneuten Vergleichen dieselbe Runde kein zweites Mal abziehen.
 * @param {ShowState} previous @param {Partial<ShowState>} patch */
export function applyShowPatch(previous, patch) {
  const next = normalizeShowState({ ...previous, ...patch });
  if (patch.feedbackCount !== undefined) delete next.feedbackBasis;
  else if (next.tier !== previous.tier && previous.feedbackCount) {
    const basis = previous.feedbackBasis ?? previous.tier;
    const gain = included(next.tier) - included(basis);
    next.feedbackCount = Math.max(0, previous.feedbackCount - Math.max(0, gain));
    if (gain < 0 && basis) next.feedbackBasis = basis;
    else delete next.feedbackBasis;
  }
  return next;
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
  memory = applyShowPatch(stored, fromUrl);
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
  const state = applyShowPatch(prev, patch);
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
