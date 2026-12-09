// CSS je Route (Audit P3, 18.11.2026): Astro bündelt Komponenten-Stile je Routendatei. Alle Inhaltsseiten teilen sich
// [...slug].astro und damit die Stile JEDER Section, auch derer, die auf der Seite nicht vorkommt. Nach dem Build behält
// jede Seite aus ihren Komponenten-Bündeln nur die Regeln, die auf ihr greifen können: Eine Regel mit
// [data-astro-cid-X] (Astros Scoping) passt nur auf Elemente mit diesem Attribut. Fehlt das Attribut im HTML der Seite,
// kann sie dort nie greifen, und sie fällt weg. Regeln ohne Scoping (global.css, :global) bleiben unberührt; ebenso die
// Reihenfolge, also die Kaskade, einschließlich der Reihenfolge benannter @layer. Seiten mit derselben Komponentenmenge
// teilen sich eine Datei (Name aus dem Inhalt).
// Referenzen (Audit 2, N3): Jeder <link>, der auf ein Bündel zeigt (Stylesheet und Preload), wird an seinem eigenen Tag
// umgeschrieben. Ein Bündel wird erst gelöscht, wenn kein HTML und kein Skript mehr darauf verweist, und am Ende muss
// jede CSS-Referenz jeder Seite auf eine vorhandene Datei zeigen, sonst bricht der Build ab.
import { createHash } from 'node:crypto';
import { access, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';

const CID = /data-astro-cid-([a-z0-9]+)/g;
const LINK_TAG = /<link\b[^>]*>/gi;
const HEAD_TAG = /(<head\b[^>]*>)([\s\S]*?)(<\/head>)/i;
const HEAD_ITEM = /<link\b[^>]*>|<style\b[^>]*>[\s\S]*?<\/style\s*>/gi;
const STYLE_TAG = /^<style\b([^>]*)>([\s\S]*?)<\/style\s*>$/i;
const INLINE_STYLE_ATTR = /\sstyle=(?:"([^"]*)"|'([^']*)')/gi;
const ANIM_PROP = /^(?:-(?:webkit|moz|o)-)?animation(?:-name)?$/i;
const KEYFRAMES_RULE = /^(?:-(?:webkit|moz|o)-)?keyframes$/i;
const BUNDLE = /^\/_astro\/[^"?#]+\.css$/;
/** global.css definiert die Kopfrollen in :root; daran ist das Basis-Stylesheet im Build zu erkennen. */
export const BASE_MARKER = /--head-gap-text:/;
/** Bis zu dieser Rohgröße wird das zugeschnittene Seiten-CSS nach Base inline in <head> eingebettet (spart 1–3 Roundtrips). */
export const INLINE_ROUTE_CSS_MAX = 16 * 1024;
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}=(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))?.slice(1).find((v) => v !== undefined);
const rels = (tag) => (attr(tag, 'rel') ?? '').toLowerCase().split(/\s+/);
const escapeStyle = (css) => css.replace(/<\/style/gi, '<\\/style');
const stripCharset = (css) => css.replace(/^@charset\s+["'][^"']+["'];?/i, '');

/** CSS-Bündel, auf die ein <link> zeigt: angewendete Stylesheets und Preloads (as="style"). */
export function cssLinks(html) {
  const out = [];
  for (const m of html.matchAll(LINK_TAG)) {
    const href = attr(m[0], 'href');
    if (!href || !BUNDLE.test(href)) continue;
    const rel = rels(m[0]);
    if (rel.includes('stylesheet')) out.push({ href, kind: 'stylesheet' });
    else if (rel.includes('preload') && (attr(m[0], 'as') ?? '').toLowerCase() === 'style') out.push({ href, kind: 'preload' });
  }
  return out;
}

/** Schreibt href an jedem <link>-Tag um, dessen Ziel in `map` steht; anderer Text der Seite bleibt unberührt. */
export function rewriteLinks(html, map) {
  return html.replace(LINK_TAG, (tag) => {
    const href = attr(tag, 'href');
    return href && map.has(href) ? tag.replace(/(\shref=)(["']?)[^"'\s>]+\2/i, `$1$2${map.get(href)}$2`) : tag;
  });
}

/** Klammerinhalte entfernen: :not(), :is(), :where(), :has() machen ein Scoping-Attribut nicht zur Bedingung. */
function topLevel(selector) {
  let out = '', depth = 0;
  for (const ch of selector) {
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (!depth) out += ch;
  }
  return out;
}

/** Scoping-Attribute, die ein Zweig der Selektorliste zwingend voraussetzt (je Zweig eine Menge). */
export function requiredCids(selector) {
  return postcss.list.comma(selector).map((branch) => new Set([...topLevel(branch).matchAll(CID)].map((m) => m[1])));
}

const canMatch = (rule, present) => requiredCids(rule.selector).some((cids) => [...cids].every((cid) => present.has(cid)));

const removeEmptyAtRules = (root) => {
  let emptied = true;
  while (emptied) {
    emptied = false;
    root.walkAtRules((at) => {
      if (!at.nodes || at.nodes.length || KEYFRAMES_RULE.test(at.name)) return;
      if (/^layer$/i.test(at.name) && at.params.trim()) {
        const parent = at.parent;
        at.replaceWith(postcss.atRule({ name: at.name, params: at.params }));
        if (parent.type !== 'root') parent.raws.semicolon = true; // Anweisung auch als letztes Kind mit ;
      }
      else { at.remove(); emptied = true; }
    });
  }
};

/** Regeln entfernen, die auf einer Seite mit den Scoping-Attributen `present` nie greifen; leere Gruppen fallen mit weg.
 *  Ein benannter @layer-Block legt beim ersten Auftreten die Rangfolge der Ebene fest. Wird er leer, bleibt er deshalb als
 *  Anweisung (@layer name;) an seiner Stelle stehen, statt zu verschwinden. */
export function pruneCss(css, present) {
  const root = postcss.parse(css);
  root.walkRules((rule) => {
    if (rule.parent?.type === 'atrule' && KEYFRAMES_RULE.test(rule.parent.name)) return;
    if (!canMatch(rule, present)) rule.remove();
  });
  removeEmptyAtRules(root);
  return root.toString();
}

/** Sammelt mögliche Keyframe-Namen aus Animations-Deklarationen (inkl. Custom Properties und Inline-style-Attributen). */
export function usedKeyframes(css, html = '') {
  const names = new Set();
  const collect = (value) => {
    for (const m of value.matchAll(/["']([^"']+)["']|([a-zA-Z_-][\w-]*)/g)) names.add(m[1] ?? m[2]);
  };
  if (css) {
    postcss.parse(css).walkDecls((decl) => {
      if (ANIM_PROP.test(decl.prop) || decl.prop.startsWith('--')) collect(decl.value);
    });
  }
  if (html) {
    for (const m of html.matchAll(INLINE_STYLE_ATTR)) {
      const styleVal = m[1] ?? m[2] ?? '';
      for (const a of styleVal.matchAll(/\banimation(?:-name)?\s*:([^;]*)/gi)) collect(a[1]);
    }
  }
  return names;
}

/** Entfernt @keyframes, deren Name in keiner verbleibenden Regel der Seite vorkommt. */
export function pruneKeyframes(css, referenced) {
  if (!/@(?:-(?:webkit|moz|o)-)?keyframes\b/i.test(css)) return css;
  const root = postcss.parse(css);
  let changed = false;
  root.walkAtRules(KEYFRAMES_RULE, (at) => {
    const name = at.params.trim().replace(/^["']|["']$/g, '');
    if (!referenced.has(name)) {
      at.remove();
      changed = true;
    }
  });
  if (!changed) return css;
  removeEmptyAtRules(root);
  return root.toString();
}

const hash = (text) => createHash('sha256').update(text).digest('base64url').slice(0, 8);

async function htmlFiles(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await htmlFiles(full)));
    else if (entry.name.endsWith('.html')) out.push(full);
  }
  return out;
}

function scanCssItems(region, allowStyle) {
  const items = [];
  for (const m of region.matchAll(HEAD_ITEM)) {
    const tag = m[0], start = m.index, end = start + tag.length;
    if (/^<style\b/i.test(tag)) {
      if (!allowStyle) continue;
      const sm = tag.match(STYLE_TAG);
      if (!sm) continue;
      const attrs = sm[1].trim();
      const plain = !attrs || /^type=(?:"text\/css"|'text\/css'|text\/css)$/i.test(attrs);
      items.push({ kind: plain ? 'style' : 'attr-style', attrs: sm[1], css: sm[2], start, end, tag });
      continue;
    }
    const rel = rels(tag), href = attr(tag, 'href');
    if (rel.includes('stylesheet')) {
      const media = (attr(tag, 'media') ?? '').trim().toLowerCase();
      if (href && BUNDLE.test(href) && (!media || media === 'all')) items.push({ kind: 'bundle-sheet', href, start, end, tag });
      else items.push({ kind: 'other-sheet', href, start, end, tag });
    } else if (rel.includes('preload') && (attr(tag, 'as') ?? '').toLowerCase() === 'style' && href && BUNDLE.test(href)) {
      items.push({ kind: 'preload', href, start, end, tag });
    }
  }
  return items;
}

function applyReplacements(text, replacements) {
  if (!replacements.length) return text;
  let out = text;
  for (const { start, end, value } of [...replacements].sort((a, b) => b.start - a.start)) {
    out = out.slice(0, start) + value + out.slice(end);
  }
  return out;
}

const rewriteHrefAttr = (tag, target) => tag.replace(/(\shref=)(["']?)[^"'\s>]+\2/i, `$1$2${target}$2`);

/** Wendet die Regel auf ein fertiges dist/ an. Gibt je Ausgangsdatei die erzeugten Varianten zurück. */
export async function splitRouteCss(dist) {
  const sources = new Map(); // href -> { css, cids, isBase }
  const prunedCache = new Map(); // `${href}\0${key}` -> pruned css
  const variants = new Map(); // href -> Map(key -> target)
  const replacedSources = new Set();
  const pages = [];

  const readSource = async (href) => {
    if (!sources.has(href)) {
      const css = await readFile(path.join(dist, href), 'utf8');
      sources.set(href, {
        css,
        cids: new Set([...css.matchAll(CID)].map((m) => m[1])),
        isBase: BASE_MARKER.test(css),
      });
    }
    return sources.get(href);
  };

  const pruneSource = (href, source, present) => {
    const missing = [...source.cids].filter((cid) => !present.has(cid)).sort();
    if (!missing.length) return source.css;
    const cacheKey = `${href}\0${missing.join(',')}`;
    if (!prunedCache.has(cacheKey)) prunedCache.set(cacheKey, pruneCss(source.css, present));
    return prunedCache.get(cacheKey);
  };

  const writeVariant = async (sourceKey, css, templateHref) => {
    const h = hash(css);
    const byKey = variants.get(sourceKey) ?? new Map();
    variants.set(sourceKey, byKey);
    if (!byKey.has(h)) {
      const target = templateHref.replace(/\.css$/, `.${h}.css`);
      await writeFile(path.join(dist, target), css);
      byKey.set(h, target);
    }
    return byKey.get(h);
  };

  for (const file of await htmlFiles(dist)) {
    const html = await readFile(file, 'utf8');
    const headMatch = html.match(HEAD_TAG);
    const regionStart = headMatch ? headMatch.index + headMatch[1].length : 0;
    const region = headMatch ? headMatch[2] : html;
    const items = scanCssItems(region, Boolean(headMatch));
    const sheetItems = items.filter((i) => i.kind === 'bundle-sheet' || i.kind === 'other-sheet');
    const styleItems = items.filter((i) => i.kind === 'style' || i.kind === 'attr-style');
    if (!sheetItems.length && !styleItems.length) { pages.push({ file, html }); continue; }

    // Scoping-Attribute nur aus dem DOM-Markup lesen, nicht aus Selektoren in <style>-Tags
    const markupOnly = html.replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '');
    const present = new Set([...markupOnly.matchAll(CID)].map((m) => m[1]));
    for (const s of sheetItems) if (s.kind === 'bundle-sheet') await readSource(s.href);

    const replacements = [];

    // Nur Inline-<style> im <head> (keine verlinkten Stylesheets)
    if (!sheetItems.length) {
      const prunedStyles = styleItems.map((item) => ({ item, css: pruneCss(item.css, present) }));
      const referenced = usedKeyframes(prunedStyles.map((x) => x.css).join('\n'), html);
      for (const entry of prunedStyles) {
        const finalCss = pruneKeyframes(entry.css, referenced);
        if (!finalCss.trim()) replacements.push({ start: entry.item.start, end: entry.item.end, value: '' });
        else if (finalCss !== entry.item.css) replacements.push({ start: entry.item.start, end: entry.item.end, value: `<style${entry.item.attrs}>${escapeStyle(finalCss)}</style>` });
      }
      const nextRegion = applyReplacements(region, replacements);
      const next = nextRegion === region ? html : html.slice(0, regionStart) + nextRegion + html.slice(regionStart + region.length);
      if (next !== html) await writeFile(file, next);
      pages.push({ file, html: next });
      continue;
    }

    const baseAt = sheetItems.findIndex((s) => s.kind === 'bundle-sheet' && sources.get(s.href).isBase);
    // Wenn das Basis-Stylesheet nicht an erster Stelle steht, nicht konsolidieren — der Kaskaden-Wächter unten meldet den Fehler.
    if (baseAt !== 0) {
      pages.push({ file, html });
      continue;
    }

    const baseItem = sheetItems[0];
    const baseSource = sources.get(baseItem.href);
    const baseCss = pruneSource(baseItem.href, baseSource, present);
    if (baseCss !== baseSource.css) {
      const target = await writeVariant(baseItem.href, baseCss, baseItem.href);
      replacedSources.add(baseItem.href);
      replacements.push({ start: baseItem.start, end: baseItem.end, value: rewriteHrefAttr(baseItem.tag, target) });
      for (const p of items) if (p.kind === 'preload' && p.href === baseItem.href) {
        replacements.push({ start: p.start, end: p.end, value: rewriteHrefAttr(p.tag, target) });
      }
    }

    const baseIdx = items.indexOf(baseItem);
    const preStyles = items.slice(0, baseIdx).filter((i) => i.kind === 'style' || i.kind === 'attr-style');
    const afterBase = items.slice(baseIdx + 1);
    const hasPostBlocker = afterBase.some((i) => i.kind === 'other-sheet' || i.kind === 'attr-style');
    const postItems = hasPostBlocker
      ? afterBase.filter((i) => i.kind === 'bundle-sheet' || i.kind === 'style' || i.kind === 'attr-style')
      : afterBase.filter((i) => i.kind === 'bundle-sheet' || i.kind === 'style');

    const prePruned = preStyles.map((item) => ({ item, css: pruneCss(item.css, present) }));
    const seenPostHrefs = new Set();
    const postPruned = postItems.map((item) => {
      if (item.kind === 'bundle-sheet') {
        if (seenPostHrefs.has(item.href)) return { item, css: '', duplicate: true };
        seenPostHrefs.add(item.href);
        return { item, css: pruneSource(item.href, sources.get(item.href), present), duplicate: false };
      }
      return { item, css: pruneCss(item.css, present), duplicate: false };
    });

    const referenced = usedKeyframes(
      [baseCss, ...prePruned.map((x) => x.css), ...postPruned.map((x) => x.css)].join('\n'),
      html,
    );

    for (const entry of prePruned) {
      const finalCss = pruneKeyframes(entry.css, referenced);
      if (!finalCss.trim()) replacements.push({ start: entry.item.start, end: entry.item.end, value: '' });
      else if (finalCss !== entry.item.css) replacements.push({ start: entry.item.start, end: entry.item.end, value: `<style${entry.item.attrs}>${escapeStyle(finalCss)}</style>` });
    }

    for (const entry of postPruned) entry.finalCss = entry.css ? pruneKeyframes(entry.css, referenced) : '';

    const postBundleHrefs = new Set(postPruned.filter((e) => e.item.kind === 'bundle-sheet').map((e) => e.item.href));
    const canConsolidate = !hasPostBlocker && (postPruned.length >= 2 || (postPruned.length === 1 && postPruned[0].item.kind === 'style'));

    if (!canConsolidate) {
      // Einzelnes Komponenten-Stylesheet (oder nicht faltbare Mischung): je Tag umschreiben bzw. leeres entfernen
      const rewritten = new Map();
      const dropped = new Set();
      for (const entry of postPruned) {
        const { item, finalCss } = entry;
        if (item.kind === 'bundle-sheet') {
          const orig = sources.get(item.href).css;
          if (!finalCss.trim()) {
            replacements.push({ start: item.start, end: item.end, value: '' });
            dropped.add(item.href);
            replacedSources.add(item.href);
          } else if (finalCss !== orig) {
            const target = await writeVariant(item.href, finalCss, item.href);
            replacements.push({ start: item.start, end: item.end, value: rewriteHrefAttr(item.tag, target) });
            rewritten.set(item.href, target);
            replacedSources.add(item.href);
          }
        } else {
          if (!finalCss.trim()) replacements.push({ start: item.start, end: item.end, value: '' });
          else if (finalCss !== item.css) replacements.push({ start: item.start, end: item.end, value: `<style${item.attrs}>${escapeStyle(finalCss)}</style>` });
        }
      }
      for (const p of items) if (p.kind === 'preload') {
        if (dropped.has(p.href)) replacements.push({ start: p.start, end: p.end, value: '' });
        else if (rewritten.has(p.href)) replacements.push({ start: p.start, end: p.end, value: rewriteHrefAttr(p.tag, rewritten.get(p.href)) });
      }
    } else {
      // Mehrere Komponenten-Bündel / Inline-<style> nach Base in exakter Kaskadenfolge zusammenführen
      const nonEmpty = postPruned.filter((e) => e.finalCss.trim().length > 0);
      for (const href of postBundleHrefs) replacedSources.add(href);
      for (const p of items) if (p.kind === 'preload' && postBundleHrefs.has(p.href)) {
        replacements.push({ start: p.start, end: p.end, value: '' });
      }
      if (!nonEmpty.length) {
        for (const entry of postPruned) replacements.push({ start: entry.item.start, end: entry.item.end, value: '' });
      } else {
        const combined = nonEmpty.map((e, i) => (i === 0 ? e.finalCss : stripCharset(e.finalCss))).join('');
        const first = postPruned[0].item;
        let replacement;
        if (postBundleHrefs.size === 0 || Buffer.byteLength(combined, 'utf8') <= INLINE_ROUTE_CSS_MAX) {
          replacement = `<style>${escapeStyle(combined)}</style>`;
        } else {
          const target = await writeVariant('/_astro/route.css', combined, '/_astro/route.css');
          replacement = `<link rel="stylesheet" href="${target}">`;
        }
        replacements.push({ start: first.start, end: first.end, value: replacement });
        for (const entry of postPruned.slice(1)) replacements.push({ start: entry.item.start, end: entry.item.end, value: '' });
      }
    }

    const nextRegion = applyReplacements(region, replacements);
    const next = nextRegion === region ? html : html.slice(0, regionStart) + nextRegion + html.slice(regionStart + region.length);
    if (next !== html) await writeFile(file, next);
    pages.push({ file, html: next });
  }

  // Ausgangsdateien nur löschen, wenn weder eine Seite (in welchem Tag auch immer) noch ein Skript sie noch nennt
  const scripts = (await readdir(path.join(dist, '_astro')).catch(() => []))
    .filter((name) => name.endsWith('.js'));
  const scriptText = (await Promise.all(scripts.map((name) => readFile(path.join(dist, '_astro', name), 'utf8')))).join('\n');
  for (const href of replacedSources) {
    if (pages.some((p) => p.html.includes(href)) || scriptText.includes(path.basename(href))) continue;
    await rm(path.join(dist, href), { force: true });
  }
  // Wächter am gebauten Ergebnis: jede CSS-Referenz jeder Seite zeigt auf eine vorhandene Datei
  const broken = [];
  for (const { file, html } of pages) for (const { href, kind } of cssLinks(html)) {
    if (!(await access(path.join(dist, href)).then(() => true, () => false))) broken.push(`${path.relative(dist, file)}: ${kind} ${href}`);
  }
  if (broken.length) throw new Error(`CSS-Zuschnitt: Verweise auf fehlende Stylesheets\n${broken.join('\n')}`);
  // Kaskade: Das Basis-Stylesheet (global.css, erkannt an seiner Token-Definition) steht auf jeder Seite vor allen
  // Komponentenbündeln. Vite legt die Reihenfolge der Bündel selbst fest; ein zusätzlicher CSS-Import kann sie verschieben
  // (Audit 2, N3: ein normaler Import von inquiry-form.css stellte IconFeature vor global.css).
  const isBase = new Map();
  const misordered = [];
  for (const { file, html } of pages) {
    const sheets = cssLinks(html).filter((l) => l.kind === 'stylesheet').map((l) => l.href);
    if (!sheets.length) continue;
    for (const href of sheets) if (!isBase.has(href)) isBase.set(href, BASE_MARKER.test(await readFile(path.join(dist, href), 'utf8')));
    const at = sheets.findIndex((href) => isBase.get(href));
    if (at !== 0) misordered.push(`${path.relative(dist, file)}: ${at < 0 ? 'kein Basis-Stylesheet' : `Basis an Stelle ${at + 1} nach ${sheets.slice(0, at).join(', ')}`}`);
  }
  if (misordered.length) throw new Error(`CSS-Zuschnitt: Basis-Stylesheet nicht zuerst\n${misordered.join('\n')}`);
  return variants;
}

/** Astro-Integration: läuft nach jedem statischen Build (Website, Vorschau, Editor-Build). */
export function routeCss() {
  return {
    name: 'flyingstars:route-css',
    hooks: {
      'astro:build:done': async ({ dir, logger }) => {
        const variants = await splitRouteCss(fileURLToPath(dir));
        const count = [...variants.values()].reduce((n, byKey) => n + byKey.size, 0);
        logger.info(`${count} Komponenten-Stylesheets je Komponentenmenge zugeschnitten`);
      },
    },
  };
}
