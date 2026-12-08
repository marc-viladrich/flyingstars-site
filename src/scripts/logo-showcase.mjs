// Logo-Schaufenster des Show-Konfigurators (08.12.2026). Ersetzt im Anlass „Logo“ den Live-Konverter (logo-v10): 48 von
// Hand geprüfte Logos als fertige Drohnenformationen aus public/media/logo-modus/showcase-logos.json, die der Himmel der
// Reihe nach zeigt. Ein eigenes Logo wird nicht mehr umgerechnet, sondern mit der Anfrage geschickt (logo-inquiry.mjs).
// Datenformat: { version: 1, coords, logos: [{ id, label, category: 'real'|'city'|'brand', badge?, n, aspect, palette,
// pts: [x·1000, y·1000, Farbindex, …] }] }, x nach rechts, y nach unten, zentriert, lange Seite = 2.
// Reine Funktionen ohne DOM, damit Node sie prüfen kann (logo-showcase.test.mjs).

export const SHOWCASE_URL = '/media/logo-modus/showcase-logos.json';
/** Abstand zwischen zwei Logos im automatischen Durchlauf (Sekunden, Anflug eingeschlossen). */
export const SHOWCASE_CYCLE = 4;
/** Reihenfolge des Durchlaufs: die stärksten Referenzen zuerst, danach die übrigen in Dateireihenfolge. */
export const SHOWCASE_ORDER = [
  'flyingstars', 'bmw', 'oslofjord', 'eon', 'puma', 'muenchen', 'duolingo', 'westfalen', 'spotify', 'adidas', 'ikea',
  'koeln', 'amazon', 'wiesbaden', 'nike', 'apple', 'testfuchs', 'hamburg', 'berlin', 'bremen', 'spacex', 'mastercard',
  'adobe', 'mcdonalds', 'stuttgart', 'dkb', 'sixt', 'volkswagen', 'ebay', 'figma', 'shopify', 'nordwest', 'ahk',
  'trinkgut', 'edeka', 'marktkauf', 'nfl', 'colts', 'fckoeln', 'mainz', 'regensburg', 'freiburg', 'erfurt', 'muenster',
  'nieheim', 'duisport', 'haniel', 'hgk', 'rhenus', 'vgh', 'alteoldenburger', 'joynext', 'karls', 'shazam', 'evernote',
  'sparkasse', 'keinherzfuernazis', 'fckafd', 'afdtonne',
];
export const SHOWCASE_FILTERS = ['all', 'real', 'city', 'brand'];
/** Echte Show, die zugleich eine Stadt ist (Bremer Stadtfest): erscheint unter beiden Filtern. */
const ALSO_CITY = new Set(['bremen']);

/** Logos in der Reihenfolge des Durchlaufs (unbekannte Ids der Liste werden übersprungen). */
export function orderShowcase(logos) {
  const rank = new Map(SHOWCASE_ORDER.map((id, i) => [id, i]));
  return logos.map((logo, i) => ({ logo, i })).sort((a, b) => (rank.get(a.logo.id) ?? SHOWCASE_ORDER.length + a.i) - (rank.get(b.logo.id) ?? SHOWCASE_ORDER.length + b.i)).map((x) => x.logo);
}

/** Gehört das Logo zum Filter? all · real (Echte Shows) · city (Städte) · brand (Marken). */
export function inFilter(logo, filter) {
  if (filter === 'real') return logo.category === 'real';
  if (filter === 'city') return logo.category === 'city' || ALSO_CITY.has(logo.id);
  if (filter === 'brand') return logo.category === 'brand';
  return true;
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

let cached = null;
/** Lädt das Schaufenster einmal je Seitenaufruf; ein Fehler darf es später noch einmal versuchen. */
export function loadShowcase(fetcher = (url) => fetch(url)) {
  cached ??= Promise.resolve(fetcher(SHOWCASE_URL))
    .then((r) => { if (!r.ok) throw new Error(`Schaufenster: ${r.status}`); return r.json(); })
    .then((data) => orderShowcase(data.logos))
    .catch((error) => { cached = null; throw error; });
  return cached;
}
