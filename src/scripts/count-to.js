// Große Zahl, die weich zum neuen Wert zählt (Logo-Schaufenster im Konfigurator, 08.12.2026; seit 11.12.2026 auch die
// Drohnenzahl im Startseiten-Teaser). Ein Zähler je Element: ein neuer Wert bricht den laufenden Zähllauf ab und zählt
// vom gerade gezeigten Wert weiter. Ohne Bewegung (reduzierte Bewegung, globale Pause) springt die Zahl. Der Zielwert
// steht sofort in data-n, die Zwischenwerte nur im Text.

/** Dauer eines Zähllaufs in ms, Kurve wie im Logo-Schaufenster (ease-out cubic). */
export const COUNT_MS = 450;
export const countEase = (u) => 1 - (1 - u) ** 3;

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("motion-paused");

/** Zähler für el; format(n) wandelt die Zahl in den angezeigten Text. Gibt set(n) zurück.
 * @param {HTMLElement} el @param {{duration?: number, format?: (n: number) => string}} [options] */
export function counter(el, { duration = COUNT_MS, format = (n) => String(n) } = {}) {
  let shown = null, raf = 0;
  return function set(n) {
    cancelAnimationFrame(raf);
    el.dataset.n = String(n);
    if (still() || !Number.isFinite(shown) || !shown || shown === n) { shown = n; el.textContent = format(n); return; }
    const from = shown, t0 = performance.now();
    const step = (now) => {
      const u = Math.min(1, (now - t0) / duration);
      shown = u === 1 ? n : Math.round(from + (n - from) * countEase(u));
      el.textContent = format(shown);
      if (u < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  };
}
