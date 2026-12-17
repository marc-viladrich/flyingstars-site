#!/usr/bin/env node
// Vorschaubilder der Drohnenmotive für den Editor (public/media/motive-previews/<id>.svg), eins je Eintrag der
// Motiv-Registry (src/content/motifs-registry.json). Nachthimmel wie die Referenz-Standbilder (src/lib/reference-poster.mjs),
// gezeichnet aus den echten Punkten:
// - Katalogmotive: Punktwolke der Katalogvariante (public/media/katalog/<variante>.json), echte Farben;
// - echte Logos: Punkte und Palette aus public/media/logo-modus/showcase-logos.json;
// - eigene Motive und Showclips: letztes Bild der Szene aus den Buildern (scenes/, wie im Konfigurator), bei der
//   Mindestzahl der ersten Art, in der das Motiv spielt.
// Deterministisch (feste Auswahl, gerundete Koordinaten): zweimal laufen = gleiche Dateien.
//
//   node scripts/generate-motif-previews.mjs            schreibt alle Vorschauen
//   node scripts/generate-motif-previews.mjs --check    prüft nur, ob jede Registry-ID eine Vorschau hat (Exit 1 sonst)
import './show-node-env.mjs';
import {readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, rmSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public/media/motive-previews');
const W = 320, H = 200, PAD = 18, MAX_POINTS = 200;
const PKGS = ['SPARK', 'HORIZON', 'ODYSSEY'];
const readJson = (file) => JSON.parse(readFileSync(path.join(ROOT, file), 'utf8'));

/** Jeden k-ten Punkt nehmen, bis höchstens `max` übrig sind (gleichmäßig über die Formation, deterministisch). */
export function thin(points, max = MAX_POINTS) {
  if (points.length <= max) return points;
  const step = points.length / max;
  return Array.from({length: max}, (_, i) => points[Math.floor(i * step)]);
}

/**
 * Punkte [x, y, z, r, g, b] (y nach oben) als Nachthimmel-SVG. Tiefe dunkelt leicht ab, damit 3D-Körper lesbar bleiben.
 * @param {number[][]} points
 * @param {{ sky?: string, yDown?: boolean }} [options]
 */
export function skySvg(points, {sky = '#174476', yDown = false} = {}) {
  const pts = thin(points.filter((p) => p.slice(0, 3).every(Number.isFinite)));
  if (!pts.length) throw Error('Keine Punkte');
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => (yDown ? -p[1] : p[1])), zs = pts.map((p) => p[2] ?? 0);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
  const scale = Math.min((W - 2 * PAD) / Math.max(x1 - x0, 1e-6), (H - 2 * PAD) / Math.max(y1 - y0, 1e-6));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const paths = new Map();
  pts.forEach((p, i) => {
    const depth = z1 > z0 ? (zs[i] - z0) / (z1 - z0) : 0.5;
    const rgb = [p[3] ?? 255, p[4] ?? 255, p[5] ?? 255];
    const peak = Math.max(...rgb, 1), light = 0.72 + 0.28 * (1 - depth);
    // 12-Bit-Farbe wie im Referenz-Standbild: kurze, gruppierbare Pfade
    const color = rgb.map((c) => Math.round(Math.min(1, (0.14 + 0.86 * Math.pow(c / peak, 0.68)) * light) * 15).toString(16)).join('');
    const x = Math.round(W / 2 + (xs[i] - cx) * scale), y = Math.round(H / 2 - (ys[i] - cy) * scale);
    paths.set(color, (paths.get(color) ?? '') + `M${x} ${y}h0`);
  });
  const d = [...paths].sort(([a], [b]) => (a < b ? -1 : 1)).map(([color, p]) => `<path stroke="#${color}" d="${p}"/>`).join('');
  const width = Math.max(2.2, Math.min(5.2, 52 / Math.sqrt(pts.length)));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">`
    + `<defs><radialGradient id="s" cx="50%" cy="46%" r="70%"><stop stop-color="${sky}" stop-opacity=".34"/><stop offset="1" stop-color="${sky}" stop-opacity="0"/></radialGradient>`
    + `<g id="d" stroke-linecap="round" fill="none">${d}</g></defs>`
    + `<path fill="#06080f" d="M0 0H${W}V${H}H0Z"/><path fill="url(#s)" d="M0 0H${W}V${H}H0Z"/>`
    + `<use href="#d" stroke-width="${(width * 2.1).toFixed(1)}" opacity=".22"/><use href="#d" stroke-width="${width.toFixed(1)}"/></svg>\n`;
}

const SKY = {catalog: '#174476', showlogo: '#3a2a6e', showclip: '#206e5d', procedural: '#5a2f6e'};

/** Katalogvariante für die Vorschau: die größte bis MAX_POINTS, sonst die kleinste. */
function catalogPoints(catalog, key) {
  const variants = catalog.motifs[key]?.variants ?? [];
  const fit = variants.filter((v) => v.points <= MAX_POINTS).at(-1) ?? variants[0];
  const file = path.join(ROOT, 'public/media/katalog', `${fit.id}.json`);
  return JSON.parse(readFileSync(file, 'utf8')).points;
}
function logoPoints(logos, id) {
  const logo = logos.logos.find((l) => l.id === id);
  if (!logo) return null;
  const pts = [];
  for (let i = 0; i < logo.pts.length; i += 3) {
    const hex = logo.palette[logo.pts[i + 2]] ?? '#ffffff';
    pts.push([logo.pts[i] / 1000, logo.pts[i + 1] / 1000, 0, ...[1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16))]);
  }
  return pts;
}
/** Letztes Bild der Szene in der ersten Art, in der das Motiv spielt (bei dessen Mindestzahl). */
async function scenePoints(m, occasion) {
  const {buildSequence} = await import('../src/scripts/show-scenes.js');
  const pkg = PKGS.find((p) => m.tiers[p]);
  const n = m.tiers[pkg].minDrones ?? 100;
  const {beats} = await buildSequence([m], pkg, n, undefined, occasion);
  const last = [...beats].reverse().find((b) => !b.cloud && b.pts?.length) ?? beats.at(-1);
  return last.pts;
}

export async function previewFor(entry, {catalog, logos, motifOf}) {
  const {kind} = entry.technical;
  const {motif, occasion} = motifOf(entry.id);
  let points = null;
  if (kind === 'catalog') points = catalogPoints(catalog, motif.catalog ?? entry.id);
  else if (kind === 'showlogo') points = logoPoints(logos, entry.id.replace(/^logo-/, ''));
  if (points) return skySvg(points, {sky: SKY[kind], yDown: kind === 'showlogo'});
  return skySvg(await scenePoints(motif, occasion), {sky: SKY[kind]});
}

async function main() {
  const check = process.argv.includes('--check');
  const registry = readJson('src/content/motifs-registry.json');
  if (check) {
    const missing = registry.motifs.filter((m) => !existsSync(path.join(OUT, `${m.id}.svg`))).map((m) => m.id);
    if (missing.length) { console.error(`Vorschau fehlt: ${missing.join(', ')}`); process.exitCode = 1; }
    else console.log(`${registry.motifs.length} Vorschauen vorhanden`);
    return;
  }
  const catalog = readJson('src/content/catalog-motifs.json');
  const logos = readJson('public/media/logo-modus/showcase-logos.json');
  const playlists = readJson('src/content/configurator-playlists.json');
  const {projectOccasions} = await import('../src/content/show-configurator.js');
  // Jedes Motiv technisch, ohne redaktionelle Angaben, im ersten Anlass, der es führt.
  const motifOf = (id) => {
    const home = playlists.playlists.find((p) => p.items.some((i) => i.motifId === id)) ?? playlists.playlists[0];
    const [o] = projectOccasions('de', {
      registry: {motifs: [{id, enabled: true, minDrones: null, referenceSlug: null}]},
      playlists: {playlists: [{id: home.id, formOccasion: home.formOccasion, items: [{motifId: id, enabled: true}]}]},
    });
    return {motif: o.motifs[0], occasion: home.id};
  };
  mkdirSync(OUT, {recursive: true});
  const keep = new Set(registry.motifs.map((m) => `${m.id}.svg`));
  for (const file of readdirSync(OUT)) if (file.endsWith('.svg') && !keep.has(file)) rmSync(path.join(OUT, file));
  let bytes = 0;
  for (const entry of registry.motifs) {
    const svg = await previewFor(entry, {catalog, logos, motifOf});
    writeFileSync(path.join(OUT, `${entry.id}.svg`), svg);
    bytes += Buffer.byteLength(svg);
  }
  console.log(`${registry.motifs.length} Vorschauen, ${(bytes / 1024).toFixed(1)} KB`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) await main();
