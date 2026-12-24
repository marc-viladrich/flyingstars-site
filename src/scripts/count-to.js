// Große Zahl, die weich zum neuen Wert zählt (Logo-Schaufenster im Konfigurator, 08.12.2026; seit 11.12.2026 auch die
// Drohnenzahl im Startseiten-Teaser). Ein Zähler je Element: ein neuer Wert bricht den laufenden Zähllauf ab und zählt
// vom gerade gezeigten Wert weiter. Ohne Bewegung (reduzierte Bewegung, globale Pause) springt die Zahl. Der Zielwert
// steht sofort in data-n, die Zwischenwerte nur im Text.

/** Dauer eines Zähllaufs in ms, Kurve wie im Logo-Schaufenster (ease-out cubic). */
export const COUNT_MS = 450;
export const countEase = (u) => 1 - (1 - u) ** 3;

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("motion-paused");

/** Setzt den Text über den vorhandenen Textknoten: tauscht kein Kind aus und löst so keine Stilprüfung der Umgebung aus. */
const write = (el, text) => {
  const node = el.firstChild;
  if (node?.nodeType === 3 && !node.nextSibling) node.data = text; else el.textContent = text;
};

/** Zähler für el; format(n) wandelt die Zahl in den angezeigten Text. Gibt set(n, instant) zurück; instant springt.
 * fromZero: eine gezeigte 0 ist ein echter Wert, von dem aus gezählt wird (Saison-Aufpreis „+0 €“ im Kalender); sonst
 * springt der erste Wert nach 0 wie der allererste.
 * @param {HTMLElement} el @param {{duration?: number, format?: (n: number) => string, fromZero?: boolean}} [options] */
export function counter(el, { duration = COUNT_MS, format = (n) => String(n), fromZero = false } = {}) {
  /** @type {number | null} */
  let shown = null;
  let raf = 0;
  /** @param {number} n @param {boolean} [instant] */
  return function set(n, instant = false) {
    cancelAnimationFrame(raf);
    el.dataset.n = String(n);
    if (instant || still() || shown === null || !Number.isFinite(shown) || (!shown && !fromZero) || shown === n) { shown = n; write(el, format(n)); return; }
    const from = /** @type {number} */ (shown), t0 = performance.now();
    const step = (now) => {
      const u = Math.min(1, (now - t0) / duration);
      shown = u === 1 ? n : Math.round(from + (n - from) * countEase(u));
      write(el, format(shown));
      if (u < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };
}

/** @type {WeakMap<Element, number>} */
const pulses = new WeakMap();
/** „Neurechnen“-Moment (Marc, 12.12.2026, Runde 6 auch am Saison-Aufpreis im Kalender): startet die Klasse is-recalc neu,
 * das kurze Aufleuchten steht im CSS (InquiryFormStyles, @keyframes price-recalc) und entfällt dort bei reduzierter oder
 * pausierter Bewegung. Zusammen mit counter(): die Zahl zählt, dazu leuchtet sie auf.
 * @param {HTMLElement} el @param {number} [ms] */
export function recalcPulse(el, ms = 700) {
  el.classList.remove('is-recalc');
  void el.offsetWidth; // Animation neu starten
  el.classList.add('is-recalc');
  clearTimeout(pulses.get(el));
  pulses.set(el, window.setTimeout(() => el.classList.remove('is-recalc'), ms));
}
