import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import messages from '../src/i18n/ui.json' with { type: 'json' };
import { browserDictionaryPart, browserDictionaryScript } from '../src/i18n/browser-dictionary.mjs';
import { LOCALES } from '../src/i18n/routing.mjs';

const dictionaryTag = /<script defer data-fs-ui(?:="")? src="(\/media\/i18n\/[^"]+\.js)"><\/script>/g;
const javascript = /^(?:module|(?:application|text)\/javascript)?$/;
const attr = (tag, key) => new RegExp(`\\s${key}="([^"]*)"`).exec(tag)?.[1];

export function visitScript(code, file, visit) {
  const source = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);
  function walk(node) {
    if (visit(node, source) !== false) ts.forEachChild(node, walk);
  }
  walk(source);
}

/** Kennung eines umgebenden withTexts('ui:…', () => import(…)) (src/i18n/ui-parts.mjs), sonst ''. */
function textMark(node) {
  for (let up = node.parent; up; up = up.parent) {
    const first = ts.isCallExpression(up) && up.arguments[0];
    if (first && first !== node && ts.isStringLiteralLike(first) && first.text.startsWith('ui:')) return first.text.slice(3);
  }
  return '';
}

/** keys: Texte, die das Skript selbst nennt; imports: Ziel → Kennungen der Texte, die davor geladen sind. Worker haben kein
 * document und lesen keine Texte (src/i18n/ui.mjs); sie zählen nicht mit. */
export function scriptDependencies(code, file) {
  const keys = new Set();
  const imports = new Map();
  visitScript(code, file, (node) => {
    let target, mark = '';
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) target = node.moduleSpecifier;
    else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      target = node.arguments[0];
      assert.ok(target && ts.isStringLiteralLike(target), `${file}: dynamischer Import ohne statisches Ziel`);
      mark = textMark(node);
    } else if (ts.isNewExpression(node) && ['Worker', 'SharedWorker'].includes(node.expression.getText())) {
      const url = node.arguments?.[0];
      target = url && ts.isNewExpression(url) && url.expression.getText() === 'URL' && url.arguments?.[0];
      assert.ok(target && ts.isStringLiteralLike(target), `${file}: Worker ohne statisches Ziel`);
      target = undefined;
    }
    if (target) {
      if (!imports.has(target.text)) imports.set(target.text, new Set());
      imports.get(target.text).add(mark);
    }
    // Die serverseitige Vergleichstabelle steckt im selben JSON wie die Paketpreise.
    if (ts.isPropertyAssignment(node) && node.name.text === 'services' && ts.isArrayLiteralExpression(node.initializer)
        && node.parent.properties.some((prop) => ts.isPropertyAssignment(prop) && prop.name.text === 'SPARK')) return false;
    if (!ts.isStringLiteralLike(node) || !Object.hasOwn(messages, node.text)) return;
    // Zugriff auf die Video-Beschriftung erfolgt beim Rendern, der Kontaktcode verwendet nur die E-Mail.
    if (node.text === 'contact.videoCall' && ts.isPropertyAssignment(node.parent) && node.parent.name.text === 'labelKey') return;
    keys.add(node.text);
  });
  return { keys, imports };
}

function scriptsIn(html) {
  return [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter(([, tag]) => javascript.test(attr(tag, 'type') ?? '') && !/\sdata-fs-ui\b/.test(tag))
    .map(([, tag, code], index) => ({
      src: attr(tag, 'src'), code, index,
    }));
}

const partsOf = (loaded) => loaded.split('+').filter(Boolean);
/** Welche Teile nach einem weiteren withTexts zusätzlich da sind, in fester Reihenfolge. */
const joinParts = (loaded, mark) => [...new Set([...partsOf(loaded), ...partsOf(mark)])].join('+');

function analyzeRoutes(dist) {
  const chunks = new Map();
  const routes = [];
  // needs: geladene Teile ('' = nur Grundwörterbuch) → Texte, die in diesem Zustand gebraucht werden
  function reach(route, loaded, script, from) {
    // Externe klassische Skripte kennen das lokale UI-Modul nicht.
    if (/^(?:https?:)?\/\//.test(script)) return;
    assert.ok(script.startsWith('/') || script.startsWith('.'), `${from}: unbekannter Import ${script}`);
    const resolved = path.posix.resolve('/', path.posix.dirname(from), script).replace(/^\//, '');
    const visit = `${loaded} ${resolved}`;
    if (route.seen.has(visit)) return;
    route.seen.add(visit);
    if (!chunks.has(resolved)) {
      chunks.set(resolved, scriptDependencies(readFileSync(path.join(dist, resolved), 'utf8'), resolved));
    }
    merge(route, loaded, chunks.get(resolved), `/${resolved}`);
  }
  function merge(route, loaded, deps, from) {
    if (!route.needs.has(loaded)) route.needs.set(loaded, new Set());
    for (const key of deps.keys) route.needs.get(loaded).add(key);
    for (const [script, marks] of deps.imports) for (const mark of marks) reach(route, joinParts(loaded, mark), script, from);
  }

  for (const file of readdirSync(dist, { recursive: true }).filter((name) => name.endsWith('.html')).sort()) {
    const html = readFileSync(path.join(dist, file), 'utf8');
    const route = { needs: new Map(), seen: new Set() };
    const scripts = scriptsIn(html);
    if (!scripts.length && !html.includes('data-fs-ui')) continue;
    for (const { src, code, index } of scripts) {
      if (src) reach(route, '', src, `/${file}`);
      else merge(route, '', scriptDependencies(code, `${file}#${index}.js`), `/${file}`);
    }
    const locale = /<html\b[^>]*\slang="([^"]+)"/i.exec(html)?.[1];
    routes.push({ file, html, locale, needs: route.needs, used: [...route.needs.values()].some((keys) => keys.size) });
  }
  return routes;
}

/** Ein Grundwörterbuch und je Kennung ein Teil, gemeinsam für alle Seiten einer Sprache: Beim Weiterklicken kommt alles aus
 * dem Cache. Ein Text steht im kleinsten Zustand, der ihn braucht; bei „a+b“ im zuletzt genannten Teil. */
function planDictionaries(routes) {
  const plans = new Map();
  for (const locale of new Set(routes.filter((route) => route.used).map((route) => route.locale))) {
    const needs = new Map();
    for (const route of routes) if (route.locale === locale) for (const [loaded, keys] of route.needs) {
      if (!needs.has(loaded)) needs.set(loaded, new Set());
      for (const key of keys) needs.get(loaded).add(key);
    }
    const core = new Set(needs.get('')), parts = new Map();
    const states = [...needs.keys()].filter(Boolean).sort((a, b) => partsOf(a).length - partsOf(b).length || (a < b ? -1 : 1));
    for (const loaded of states) {
      const names = partsOf(loaded);
      for (const key of needs.get(loaded)) {
        if (core.has(key) || names.some((name) => parts.get(name)?.has(key))) continue;
        if (!parts.has(names.at(-1))) parts.set(names.at(-1), new Set());
        parts.get(names.at(-1)).add(key);
      }
    }
    const files = new Map(), addresses = {};
    for (const name of [...parts.keys()].sort()) {
      const code = browserDictionaryPart(locale, parts.get(name));
      addresses[name] = address(`${locale}.${name}`, code);
      files.set(addresses[name], code);
    }
    const code = browserDictionaryScript(locale, core, addresses), href = address(locale, code);
    files.set(href, code);
    plans.set(locale, { href, files, core, parts });
  }
  return plans;
}

function address(name, code) {
  const hash = createHash('sha256').update(code).digest('hex').slice(0, 16);
  return `/media/i18n/${name}.${hash}.js`;
}

export function writeBrowserDictionaries(dist) {
  const directory = path.join(dist, 'media/i18n');
  mkdirSync(directory, { recursive: true });
  const routes = analyzeRoutes(dist);
  const plans = planDictionaries(routes);
  let written = 0;
  for (const { files } of plans.values()) for (const [href, code] of files) {
    writeFileSync(path.join(dist, href), code);
    written += 1;
  }
  for (const { file, html, locale, used } of routes) {
    const tags = [...html.matchAll(dictionaryTag)];
    if (!tags.length && !used) continue;
    assert.equal(tags.length, 1, `${file}: Wörterbuch-Platzhalter fehlt oder ist doppelt`);
    const replacement = used ? tags[0][0].replace(tags[0][1], plans.get(locale).href) : '';
    writeFileSync(path.join(dist, file), html.replace(tags[0][0], replacement));
  }
  return written;
}

export function checkBrowserDictionaries(dist) {
  const routes = analyzeRoutes(dist);
  const plans = planDictionaries(routes);
  const used = new Set();
  const dictionaries = new Set([...plans.values()].flatMap(({ files }) => [...files.keys()]));
  for (const { file, html, locale, needs, used: needed } of routes) {
    const tags = [...html.matchAll(dictionaryTag)];
    assert.equal(tags.length, Number(needed), `${file}: Anzahl Wörterbücher`);
    if (!needed) continue;
    const [tag] = tags;
    const early = html.search(/<script\b[^>]*\btype="module"/i);
    assert.ok(early < 0 || tag.index < early, `${file}: Wörterbuch steht hinter einem Modul`);
    const { href, files, core, parts } = plans.get(locale);
    assert.equal(tag[1], href, `${file}: falsche Wörterbuch-Adresse`);
    for (const [address, code] of files) assert.equal(readFileSync(path.join(dist, address), 'utf8'), code, `${file}: ${address}`);
    for (const [loaded, keys] of needs) for (const key of keys) {
      assert.ok(core.has(key) || partsOf(loaded).some((name) => parts.get(name)?.has(key)), `${file}: ${key} fehlt vor dem Modul (geladen: ${loaded || 'Grundwörterbuch'})`);
      used.add(key);
    }
  }
  const directory = path.join(dist, 'media/i18n');
  const files = existsSync(directory) ? readdirSync(directory) : [];
  assert.deepEqual(files.sort(), [...dictionaries].map((href) => path.basename(href)).sort());
  return { routes: routes.length, dictionaries: dictionaries.size, unused: Object.keys(messages).filter(key => !used.has(key)).sort() };
}

/** Editor-Vorschaubuild: statt der zugeschnittenen Wörterbücher je Route (routeBrowserUi, analysiert jedes Skript jeder
 * Seite) ein vollständiges Wörterbuch je Sprache unter dem Platzhalterpfad, den Base.astro ohnehin ausgibt. */
export function editorBrowserUi() {
  return {
    name: 'flyingstars:editor-browser-ui',
    hooks: {
      'astro:build:done': ({ dir }) => {
        const directory = path.join(fileURLToPath(dir), 'media/i18n');
        mkdirSync(directory, { recursive: true });
        for (const locale of LOCALES) writeFileSync(path.join(directory, `${locale}.js`), browserDictionaryScript(locale, Object.keys(messages)));
      },
    },
  };
}

export function routeBrowserUi() {
  return {
    name: 'flyingstars:route-browser-ui',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        const dist = fileURLToPath(dir);
        const count = writeBrowserDictionaries(dist);
        const { routes } = checkBrowserDictionaries(dist);
        logger.info(`${count} Browser-Wörterbücher für ${routes} HTML-Seiten geprüft`);
      },
    },
  };
}
