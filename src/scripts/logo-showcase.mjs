// Logo-Schaufenster des Show-Konfigurators (08.12.2026). Ersetzt im Anlass „Logo“ den Live-Konverter (logo-v10): 69 von
// Hand geprüfte Logos als fertige Drohnenformationen aus public/media/logo-modus/showcase-logos.json, die der Himmel der
// Reihe nach zeigt. Ein eigenes Logo wird nicht mehr umgerechnet, sondern mit der Anfrage geschickt (logo-inquiry.mjs).
// Datenformat: { version: 1, coords, logos: [{ id, label, category: 'real'|'city'|'brand', badge?, n, aspect, palette,
// pts: [x·1000, y·1000, Farbindex, …] }] }, x nach rechts, y nach unten, zentriert, lange Seite = 2.
// Reine Funktionen ohne DOM, damit Node sie prüfen kann (logo-showcase.test.mjs).
export { pumaJump, showcaseLogoMotion, PUMA_JUMP_HOLD, PUMA_JUMP_PHASES } from './puma-jump.mjs';

export const SHOWCASE_URL = '/media/logo-modus/showcase-logos.json';
export const DRAFTS_URL = '/media/logo-modus/showcase-entwuerfe.json';
/** Abstand zwischen zwei Logos im automatischen Durchlauf (Sekunden, Anflug eingeschlossen). */
export const SHOWCASE_CYCLE = 4;
export const SHOWCASE_FILTERS = ['all', 'real', 'city'];
/** Stadtmotive aus echten Shows erscheinen unter beiden Filtern. */
const ALSO_CITY = new Set(['eisenhuettenstadt', 'nieheim']);
const byAlpha = (a, b) => a.label.localeCompare(b.label, 'de', { sensitivity: 'base' });

/**
 * Reihenfolge des Durchlaufs: FlyingStars immer als Erstes, danach alle übrigen echten Shows alphabetisch,
 * gefolgt von allen weiteren Beispielen & Städten alphabetisch.
 */
export function orderShowcase(logos) {
  return [...logos].sort((a, b) => {
    if (a.id === 'flyingstars' && b.id !== 'flyingstars') return -1;
    if (b.id === 'flyingstars' && a.id !== 'flyingstars') return 1;
    const ar = a.category === 'real' ? 0 : 1, br = b.category === 'real' ? 0 : 1;
    if (ar !== br) return ar - br;
    return byAlpha(a, b);
  });
}

/** Gehört das Logo zum Filter? all · real (Echte Shows) · city (Städte) · brand (Marken). */
export function inFilter(logo, filter) {
  if (filter === 'real') return logo.category === 'real';
  if (filter === 'city') return logo.category === 'city' || ALSO_CITY.has(logo.id);
  if (filter === 'brand') return logo.category === 'brand';
  return true;
}

/** Gefilterte Liste in der Anzeigereihenfolge: „Alle“/„Echte Shows“ wie orderShowcase, Städte/Marken rein alphabetisch. */
export function filterShowcase(ordered, filter) {
  const list = ordered.filter((l) => inFilter(l, filter));
  if (filter === 'city' || filter === 'brand') return [...list].sort(byAlpha);
  return list;
}

/** Art des Hinweises am Namen: real (Echte Show), catalog (Motiv aus dem FlyingStars-Katalog), city (Stadt), brand (Beispiel). */
export function badgeKind(logo) {
  if (logo.category === 'city') return 'city';
  if (logo.category === 'brand') return 'brand';
  return /katalog/i.test(logo.badge ?? '') ? 'catalog' : 'real';
}

const rgb = (hex) => { const v = parseInt(hex.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };

/** Punkte für den Himmel (show-field.js): [x, y, z, r, g, b] mit y nach OBEN (die Daten zählen y nach unten). */
export function decodeLogo(logo) {
  const colors = logo.palette.map(rgb), pts = [];
  for (let i = 0; i + 2 < logo.pts.length; i += 3) pts.push([logo.pts[i] / 1000, -logo.pts[i + 1] / 1000, 0, ...colors[logo.pts[i + 2]]]);
  return pts;
}

const cache = new Map();
/** Lädt das Schaufenster einmal je Seitenaufruf; optional ?entwurf=alle oder ?entwurf=<id> für nicht veröffentlichte Vorschauen. */
export function loadShowcase(fetcher = (url) => fetch(url), draft = '') {
  const key = String(draft || '').trim().toLowerCase();
  if (cache.has(key)) return cache.get(key);
  const readJson = (url) => Promise.resolve(fetcher(url)).then((r) => { if (!r.ok) throw new Error(`Schaufenster: ${r.status}`); return r.json(); });
  const p = (!key
    ? readJson(SHOWCASE_URL).then((d) => orderShowcase(d.logos))
    : Promise.all([readJson(SHOWCASE_URL), readJson(DRAFTS_URL).catch(() => ({ logos: [] }))]).then(([pub, dr]) => {
        const extra = (key === 'alle' || key === 'all' || key === '1')
          ? dr.logos
          : dr.logos.filter((l) => l.id === key);
        const ids = new Set(pub.logos.map((l) => l.id));
        return orderShowcase([...pub.logos, ...extra.filter((l) => !ids.has(l.id))]);
      })
  ).catch((error) => { cache.delete(key); throw error; });
  cache.set(key, p);
  return p;
}
