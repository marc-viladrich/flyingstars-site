#!/usr/bin/env node
// Minimaler PR-Gate (Marc, 08.12.2026: „wirklich einfach nur das Minimalste“).
// 1. Jede Route aus der Sitemap des Head-Builds (alle drei Sprachen) liefert über einen lokalen statischen Server 200.
// 2. Der sichtbare Text jeder Route ist zu mindestens 90 % gleich dem Text derselben Route im Build der Basis.
// Neue und entfallene Routen stehen in der Job-Zusammenfassung und sind kein Fehler.
// --grosse-aenderung (PR-Label `grosse-aenderung`) schaltet Punkt 2 ab; Punkt 1 gilt immer.
//
// Aufruf: node scripts/smoke-routes.mjs --head dist [--base ../base/dist] [--threshold 0.9] [--grosse-aenderung]
import {createServer} from 'node:http';
import {once} from 'node:events';
import {existsSync, readFileSync, statSync, appendFileSync} from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const headDir = path.resolve(option('--head') ?? 'dist');
const baseDir = option('--base') ? path.resolve(option('--base')) : undefined;
const threshold = Number(option('--threshold') ?? 0.9);
const override = args.includes('--grosse-aenderung');

/** Pfade aus sitemap-index.xml bzw. sitemap-*.xml, ohne Host. */
export function sitemapRoutes(dir) {
  const index = path.join(dir, 'sitemap-index.xml');
  if (!existsSync(index)) throw new Error(`Keine Sitemap in ${dir}`);
  const files = [...readFileSync(index, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => path.join(dir, new URL(loc).pathname));
  const routes = new Set();
  for (const file of files) for (const [, loc] of readFileSync(file, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)) routes.add(decodeURI(new URL(loc).pathname));
  return [...routes].sort();
}

/** Datei zu einer Route wie ein einfacher statischer Server (Verzeichnis → index.html). */
export function fileFor(dir, route) {
  const clean = path.normalize(decodeURIComponent(route)).replace(/^(\.\.[/\\])+/, '');
  const direct = path.join(dir, clean);
  if (!direct.startsWith(dir)) return undefined;
  for (const candidate of [direct, path.join(direct, 'index.html'), direct + '.html']) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return undefined;
}

const entities = {amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', shy: ''};
/** Sichtbarer Text: ohne head, script, style, svg, template, noscript und Kommentare. */
export function visibleText(html) {
  return html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(head|script|style|svg|template|noscript)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code) => {
      if (code[0] === '#') return String.fromCodePoint(code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1)));
      return entities[code.toLowerCase()] ?? match;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

/** Dice-Koeffizient über Wortpaare (Multimenge): 1 = gleich, reagiert auf geänderte, fehlende und umgestellte Wörter. */
export function similarity(a, b) {
  const pairs = (text) => {
    const words = text.toLowerCase().split(' ').filter(Boolean), counts = new Map();
    for (let i = 0; i < Math.max(1, words.length - 1); i++) {
      const key = words.length > 1 ? words[i] + ' ' + words[i + 1] : (words[0] ?? '');
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts;
  };
  if (a === b) return 1;
  const pa = pairs(a), pb = pairs(b);
  let shared = 0, total = 0;
  for (const [key, n] of pa) { shared += Math.min(n, pb.get(key) ?? 0); total += n; }
  for (const n of pb.values()) total += n;
  return total ? (2 * shared) / total : 1;
}

async function main() {
  const routes = sitemapRoutes(headDir);
  const server = createServer((req, res) => {
    const file = fileFor(headDir, new URL(req.url, 'http://localhost').pathname);
    if (!file) { res.writeHead(404).end('not found'); return; }
    res.writeHead(200, {'content-type': file.endsWith('.html') ? 'text/html; charset=utf-8' : 'application/octet-stream'}).end(readFileSync(file));
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;

  const failed = [], head = new Map();
  for (const route of routes) {
    const res = await fetch(origin + encodeURI(route));
    const body = await res.text();
    if (res.status !== 200) failed.push(`${route} → ${res.status}`);
    else head.set(route, visibleText(body));
  }
  server.close();

  const lines = [`## Smoke-Test: ${routes.length} Routen aus der Sitemap`, ''];
  lines.push(failed.length ? `**${failed.length} Routen ohne 200:**\n\n${failed.map((r) => `- \`${r}\``).join('\n')}` : `Alle ${routes.length} Routen liefern 200.`, '');

  let below = [];
  if (override) {
    lines.push('Label `grosse-aenderung`: Textvergleich mit der Basis übersprungen.');
  } else if (!baseDir) {
    lines.push('Kein Basis-Build: Textvergleich übersprungen.');
  } else {
    const baseRoutes = sitemapRoutes(baseDir), baseSet = new Set(baseRoutes);
    const added = routes.filter((r) => !baseSet.has(r)), removed = baseRoutes.filter((r) => !routes.includes(r));
    const compared = [];
    for (const route of routes) {
      if (!baseSet.has(route) || !head.has(route)) continue;
      const file = fileFor(baseDir, route);
      if (!file) continue;
      compared.push({route, score: similarity(visibleText(readFileSync(file, 'utf8')), head.get(route))});
    }
    below = compared.filter((c) => c.score < threshold).sort((a, b) => a.score - b.score);
    const changed = compared.filter((c) => c.score < 1).length;
    lines.push(`### Textvergleich mit der Basis (Schwelle ${Math.round(threshold * 100)} %)`, '',
      `${compared.length} Routen verglichen, ${changed} mit Textänderungen, ${below.length} unter der Schwelle.`, '');
    if (below.length) lines.push('| Route | Ähnlichkeit |', '| --- | --- |', ...below.map((c) => `| \`${c.route}\` | ${(c.score * 100).toFixed(1)} % |`), '',
      'Gewollt? Label `grosse-aenderung` am PR setzen, der Check läuft dann ohne Textvergleich neu.', '');
    lines.push(`### Neue Routen (${added.length})`, '', added.length ? added.map((r) => `- \`${r}\``).join('\n') : 'keine', '');
    lines.push(`### Entfallene Routen (${removed.length})`, '', removed.length ? removed.map((r) => `- \`${r}\``).join('\n') : 'keine', '');
  }

  const summary = lines.join('\n') + '\n';
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
  console.log(summary);
  if (failed.length || below.length) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
