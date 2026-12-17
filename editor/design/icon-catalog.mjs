// Lokaler, netzwerkfreier Icon-Katalog für den Editor: liest alle ~2.015 installierten Lucide-Icons einmalig aus
// node_modules/@lucide/astro/src/icons/*.ts (im Arbeitsspeicher gecacht) und stellt die eigenen FlyingStars-Icons
// (eu, e-car, swiss sowie BRAND_ICONS aus src/components/brand-icons.ts) in der obersten Gruppe „FlyingStars“ voran.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const ICON_DATA_RE = /const iconData:\s*LucideIconData\s*=\s*(\{[\s\S]*?\});/;
const BRAND_LABELS = Object.freeze({
  instagram: 'Instagram',
  youtube: 'YouTube',
  tiktok: 'TikTok',
  facebook: 'Facebook',
  whatsapp: 'WhatsApp',
});

const escAttr = (value) => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/**
 * Erzeugt kompaktes Inline-SVG aus Lucide-/FlyingStars-Node-Tupeln `[tag, attrs]`.
 * @param {Array<[string, Record<string, string | number>]>} nodes
 * @param {{ viewBox?: string, filled?: boolean }} [options]
 */
export function renderIconSvg(nodes, { viewBox = '0 0 24 24', filled = false } = {}) {
  const inner = nodes
    .map(([tag, attrs]) => {
      const serialized = Object.entries(attrs || {})
        .filter(([, v]) => v !== undefined && v !== null)
        .map(([k, v]) => ` ${k}="${escAttr(v)}"`)
        .join('');
      return `<${tag}${serialized}/>`;
    })
    .join('');
  const style = filled
    ? 'fill="currentColor" stroke="none"'
    : 'fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${escAttr(viewBox)}" width="24" height="24" ${style} aria-hidden="true">${inner}</svg>`;
}

/** Exakte Geometrie der drei eigenen FlyingStars-Motive aus src/components/Icon.astro. */
function customFlyingStarsIcons() {
  const stars = Array.from({ length: 12 }, (_, k) => {
    const a = (k / 12) * Math.PI * 2 - Math.PI / 2;
    return ['circle', { cx: (12 + 8 * Math.cos(a)).toFixed(2), cy: (12 + 8 * Math.sin(a)).toFixed(2), r: '1.25', fill: 'currentColor', stroke: 'none' }];
  });
  const eCar = [
    ['path', { d: 'M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2' }],
    ['circle', { cx: '7', cy: '17', r: '2' }],
    ['path', { d: 'M9 17h6' }],
    ['circle', { cx: '17', cy: '17', r: '2' }],
    ['path', { d: 'm19 1.5-2 3h3l-2 3' }],
  ];
  const swiss = [
    ['path', { d: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z' }],
    ['path', { d: 'M10.75 7.5h2.5v3h3v2.5h-3v3h-2.5v-3h-3v-2.5h3z', fill: 'currentColor', stroke: 'none' }],
  ];
  return [
    { name: 'eu', label: 'EU-Sterne', group: 'FlyingStars', viewBox: '0 0 24 24', nodes: stars, svg: renderIconSvg(stars) },
    { name: 'e-car', label: 'Elektroauto', group: 'FlyingStars', viewBox: '0 0 24 24', nodes: eCar, svg: renderIconSvg(eCar) },
    { name: 'swiss', label: 'Schweiz', group: 'FlyingStars', viewBox: '0 0 24 24', nodes: swiss, svg: renderIconSvg(swiss) },
  ];
}

/** Liest BRAND_ICONS aus src/components/brand-icons.ts ohne TypeScript-Transpilierung. */
function loadBrandIcons(root) {
  const file = path.join(root, 'src/components/brand-icons.ts');
  if (!existsSync(file)) return [];
  const source = readFileSync(file, 'utf8');
  const eq = source.indexOf('= {');
  if (eq < 0) return [];
  const end = source.lastIndexOf('}');
  if (end <= eq) return [];
  const parsed = JSON.parse(source.slice(eq + 2, end + 1));
  return Object.entries(parsed).map(([name, entry]) => {
    const viewBox = entry.viewBox || '0 0 16 16';
    const nodes = (entry.paths || []).map((d) => [
      'path',
      { d, fill: 'currentColor', stroke: 'none', ...(entry.evenodd ? { 'fill-rule': 'evenodd' } : {}) },
    ]);
    return {
      name,
      label: BRAND_LABELS[name] ?? name,
      group: 'FlyingStars',
      viewBox,
      nodes,
      svg: renderIconSvg(nodes, { viewBox, filled: true }),
    };
  });
}

function resolveLucideIconsDir(root) {
  const local = path.join(root, 'node_modules/@lucide/astro/src/icons');
  if (existsSync(local)) return local;
  const fallback = path.join(DEFAULT_ROOT, 'node_modules/@lucide/astro/src/icons');
  if (existsSync(fallback)) return fallback;
  return null;
}

const cache = new Map();

/**
 * Lädt den gesamten Icon-Katalog (FlyingStars-Sondericons + alle installierten Lucide-Icons) einmalig und cacht ihn.
 * @param {string} [root]
 */
export function loadIconCatalog(root = DEFAULT_ROOT) {
  const key = path.resolve(root);
  if (cache.has(key)) return cache.get(key);

  const custom = [...customFlyingStarsIcons(), ...loadBrandIcons(key)];
  const customNames = new Set(custom.map((icon) => icon.name));
  const lucide = [];
  const iconsDir = resolveLucideIconsDir(key);
  if (iconsDir) {
    const files = readdirSync(iconsDir).filter((file) => file.endsWith('.ts') && file !== 'index.ts').sort();
    for (const file of files) {
      const source = readFileSync(path.join(iconsDir, file), 'utf8');
      const match = ICON_DATA_RE.exec(source);
      if (!match) continue;
      const data = JSON.parse(match[1]);
      if (!data?.name || !Array.isArray(data.node) || customNames.has(data.name)) continue;
      lucide.push({
        name: data.name,
        group: 'Lucide',
        viewBox: '0 0 24 24',
        nodes: data.node,
        svg: renderIconSvg(data.node),
      });
    }
  }

  const catalog = Object.freeze({
    groups: Object.freeze(['FlyingStars', 'Lucide']),
    icons: Object.freeze([...custom, ...lucide]),
  });
  cache.set(key, catalog);
  return catalog;
}

export function clearIconCatalogCache() {
  cache.clear();
}
