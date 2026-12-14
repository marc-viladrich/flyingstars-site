// Logo-Schaufenster des Show-Konfigurators (08.12.2026). Ersetzt im Anlass „Logo“ den Live-Konverter (logo-v10): von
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
/** Stadtmotive aus echten Shows erscheinen zusätzlich unter „Städte & Länder“, dort aber in der Gruppe „Aus unseren Shows“. */
const ALSO_CITY = new Set(['eisenhuettenstadt', 'nieheim']);
const byAlpha = (a, b) => a.label.localeCompare(b.label, 'de', { sensitivity: 'base' });

/**
 * Herkunft entscheidet über Gruppe, Reihenfolge und Trennlinie, nie der Filter: real = aus echten FlyingStars-Shows
 * (category 'real'), city = Beispiel Stadt/Land, brand = jedes andere Beispiel (auch Entwürfe ohne bekannte Kategorie).
 */
export const SHOWCASE_GROUPS = ['real', 'city', 'brand'];
export function showcaseGroup(logo) {
  return logo.category === 'real' ? 'real' : logo.category === 'city' ? 'city' : 'brand';
}
const byGroup = (a, b) => SHOWCASE_GROUPS.indexOf(showcaseGroup(a)) - SHOWCASE_GROUPS.indexOf(showcaseGroup(b));
const byGroupAlpha = (a, b) => byGroup(a, b) || byAlpha(a, b);

/** Erst die Logos aus unseren Shows, dann die Beispiele; innerhalb jeder Gruppe alphabetisch. */
export function orderShowcase(logos) {
  return [...logos].sort(byGroupAlpha);
}

/** Gehört das Logo zum Filter? all · real (Unsere Shows) · city (Städte) · brand (Marken). */
export function inFilter(logo, filter) {
  if (filter === 'real') return logo.category === 'real';
  if (filter === 'city') return logo.category === 'city' || ALSO_CITY.has(logo.id);
  if (filter === 'brand') return logo.category === 'brand';
  return true;
}

/** Gefilterte Liste in der Anzeigereihenfolge, in jedem Filter nach Herkunftsgruppe, dann alphabetisch. */
export function filterShowcase(ordered, filter) {
  return ordered.filter((l) => inFilter(l, filter)).sort(byGroupAlpha);
}

/** Abschnitte einer angezeigten Liste: [{ group, logos }]. Trennlinien gibt es nur, wenn mehr als ein Abschnitt besteht. */
export function showcaseSections(list) {
  const sections = [];
  for (const logo of list) {
    const group = showcaseGroup(logo);
    if (sections.at(-1)?.group !== group) sections.push({ group, logos: [] });
    sections.at(-1).logos.push(logo);
  }
  return sections;
}

/** Art des Hinweises am Namen: real (Aus unseren Shows), catalog (FlyingStars-Katalog), city (Beispiel Stadt), brand (Beispiel). */
export function badgeKind(logo) {
  const group = showcaseGroup(logo);
  if (group !== 'real') return group;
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
