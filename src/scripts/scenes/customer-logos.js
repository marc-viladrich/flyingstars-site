import { cleanRows } from '../logo-rows.mjs';
import { once } from './load-once.js';
import { packPoints } from './point-buffer.js';

const loadExamples = once(async () => {
  const response = await fetch('/media/logo-modus/kundenlogos.json');
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
});

const cleaned = new WeakMap();
function points(step) {
  if (!cleaned.has(step)) {
    const raw = [];
    for (let i = 0; i < step.p.length; i += 2) raw.push({ x: step.p[i] / 1000, y: step.p[i + 1] / 1000 });
    cleaned.set(step, cleanRows(raw).map((p) => [p.x, p.y]));
  }
  return cleaned.get(step);
}

/** Wählt pro Logo die größte freigegebene Fassung bis zur Drohnenzahl, ggf. ergänzt um die kleinsten darüber. */
export async function customerLogos(n) {
  const data = await loadExamples();
  const out = [];
  const pick = (logo, test) => data.counts.filter((k) => logo.steps[k]?.ok && test(k));
  for (const logo of data.logos) {
    const k = pick(logo, (k) => k <= n && logo.steps[k].n <= n * 1.05).at(-1);
    if (k !== undefined) out.push({ logo, k, fits: true });
  }
  if (out.length < 2) {
    const more = [];
    for (const logo of data.logos) {
      if (out.some((x) => x.logo === logo)) continue;
      const [k] = pick(logo, (k) => k > n);
      if (k !== undefined) more.push({ logo, k, fits: false });
    }
    out.push(...more.sort((x, y) => x.k - y.k).slice(0, 4 - out.length));
  }
  return out.map(({ logo, k, fits }) => {
    const step = logo.steps[k];
    return { id: logo.id, name: logo.name, pts: packPoints(points(step), 2), n: step.n, fits };
  });
}
