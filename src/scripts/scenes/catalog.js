import { SPARK_AB } from '../../content/catalog-spark.js';
import catalog from '../../content/catalog-motifs.json' with { type: 'json' };
import { bodyBuilder, LIT_MAX } from './catalog-3d/load.js';
import { lang } from './catalog-beat.js';
import { memoize, once } from './load-once.js';
import { compute } from './compute.js';

export const CATALOG = catalog.motifs;
const LINE_SOURCE = { stern: 0 };
/** Variante, die ein Motiv bei n Drohnen zeichnet (flache Motive mit LINE_SOURCE immer aus derselben). */
export function flatVariant(key, n, tier) {
  const m = CATALOG[key];
  // Eine spätere Katalogvariante kann Striche und Farben austauschen. In 2D bleibt die Einstiegszeichnung.
  if (tier === 'SPARK' && m.dimension !== '3D' && n >= 100) return m.variants[0];
  if (LINE_SOURCE[key] != null && m.dimension !== '3D' && n >= m.variants[LINE_SOURCE[key]].points) return m.variants[LINE_SOURCE[key]];
  // Runde 10 (Marc: „einige von den 110er/120er Motiven auf die 100-Drohnen-Kategorie runterbringen“): flache Motive zeichnen
  // ihre Linien mit jeder Drohnenzahl, auch unter der Punktzahl der kleinsten Variante (Freigabe je Motiv: SPARK_AB in content/show-configurator.js)
  return variantFor(key, n) ?? (m.dimension !== '3D' ? m.variants[0] : null);
}
/** Größte Variante mit höchstens `budget` Punkten (null, wenn keine passt). */
export function variantFor(key, budget) {
  const list = CATALOG[key]?.variants ?? [];
  return list.filter((v) => v.points <= budget).at(-1) ?? null;
}
/** Kleinste Drohnenzahl (Zehnerschritt), mit der das Motiv in diesem Paket spielt. */
export function catalogMinDrones(key) {
  const m = CATALOG[key];
  if (!m) throw new Error(`Katalogmotiv ${key} fehlt`);
  // eine Ebene reicht immer (die zweite Ebene kommt nur dazu, wenn die Drohnen dafür reichen)
  return Math.ceil(m.variants[0].points / 10) * 10;
}

const loadBody = once(() => import('./catalog-body.js'));
const loadPoints = once(() => import('./catalog-points.js'));
const loadActions = once(() => import('./catalog-actions.js'));
const bodyData = memoize(async (key, n, tier) => {
  const [geometry, { unpackBody }] = await Promise.all([compute('bodyGeometry', key, n, tier), loadBody()]);
  return unpackBody(geometry);
}, 40);
const pointData = memoize((options) => compute('pointGeometry', options), 80);
const flatActions = new Set(['strandliege', 'palme', 'hubschrauber', 'elefant', 'taube', 'fledermaeuse', 'smiley', 'handschlag', 'zahnraeder', 'anstossen', 'konfetti', 'batterie']);
const noAction = () => null;
// Runde 6 (Marc 03.12.2026: der Handschlag von früher war besser): er trägt in 2D wieder alle Drohnen wie am 20.11.; die
// Lesbarkeitsgrenze für 2D-Motive (SPARK_AB als Bezugszahl, Runde 3) machte seine Hände dünn und den Griff unruhig
const FULL_SPARK = new Set(['handschlag']);

/** Lädt Geometrie und Renderer parallel. Die Szene entsteht erst beim Aufruf. */
export async function prepareCatalogScene(key, tier, n) {
  const m = CATALOG[key];
  if (!m) throw new Error(`Katalogmotiv ${key} fehlt`);
  const name = m.name[lang()] ?? m.name.de;
  const body = tier !== 'SPARK' && bodyBuilder(key);
  if (body) {
    const count = Math.min(n, LIT_MAX), stufe = n >= 200 ? '3D+' : '3D';
    const [{ bodyScene }, builder, geometry] = await Promise.all([
      loadBody(), body(), bodyData(`${key}|${count}|${stufe}`, key, count, stufe),
    ]);
    return () => bodyScene(builder, geometry, tier, n, name);
  }
  const flat = m.dimension !== '3D';
  const spark = tier === 'SPARK' && flat && n >= 100;
  const v = flatVariant(key, n, tier);
  if (!v) throw new Error(`Katalogmotiv ${key}: keine Variante für ${n} Drohnen`);
  const sparkLimit = FULL_SPARK.has(key) ? Infinity : SPARK_AB.get(key);
  const options = { id: v.id, n, flat, motion: m.motion, spark, sparkLimit };
  const [{ pointScene }, geometry, actions] = await Promise.all([
    loadPoints(), pointData(`${v.id}|${n}|${flat}|${m.motion}|${spark}|${sparkLimit}`, options),
    flat && flatActions.has(key) ? loadActions() : null,
  ]);
  return (caption) => pointScene({ key, tier, n, caption, m, name, geometry, spark, catalogAction: actions?.catalogAction ?? noAction });
}

export async function catalogScene(key, tier, n, caption) {
  return (await prepareCatalogScene(key, tier, n))(caption);
}
