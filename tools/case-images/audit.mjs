#!/usr/bin/env node
// Bildschärfe der Fallstudien (Marc, 16.12.2026: „keine klar verpixelten Bilder auf den Referenzseiten“).
// Misst im gebauten dist/ je Fallstudie und Breite die gerenderte Box jedes Bildes (Kopf, Geschichte, Galerie) und
// vergleicht sie mit den tatsächlich ausgelieferten Pixeln der Datei. Bei object-fit: cover braucht die Datei
// max(Boxbreite, Boxhöhe × Seitenverhältnis) × DPR Pixel Breite. Markiert wird, was darunter × 0,75 liegt.
// Aufruf: node tools/case-images/audit.mjs [dist] [--out docs/case-images-audit.md] [--label vorher|nachher]
// Prüft außerdem, ob EN/NL dieselben Bildpfade wie DE verwenden.
import {createServer} from 'node:http';
import {readFileSync, readdirSync, existsSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';
import {chromium} from 'playwright';

const root = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const dist = path.resolve(root, args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--')) ?? 'dist');
const out = opt('--out');
const label = opt('--label', 'Stand');
const VIEWPORTS = [
  {name: '390', width: 390, height: 844, dpr: 3},
  {name: '1440', width: 1440, height: 900, dpr: 2},
  {name: '1920', width: 1920, height: 1080, dpr: 2},
];
const THRESHOLD = 0.75;

const projectsDir = path.join(root, 'src/content/projects');
const front = (file) => JSON.parse(readFileSync(file, 'utf8').split('\n---')[0].replace(/^---\n/, ''));
const imagesOf = (data) => [data.cover?.src, ...(data.showcase?.story ?? []).map((s) => s.image?.src), ...(data.showcase?.gallery ?? []).map((g) => g.src)].filter(Boolean);
const slugs = readdirSync(projectsDir).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)).sort();
const localeMismatch = [];
const routes = [];
for (const slug of slugs) {
  const de = front(path.join(projectsDir, `${slug}.md`));
  if (!de.showcase || de.draft) continue;
  routes.push({slug, route: de.showcase.route});
  for (const locale of ['en', 'nl']) {
    const file = path.join(projectsDir, locale, `${slug}.md`);
    if (!existsSync(file)) continue;
    const other = front(file);
    if (!other.showcase) continue;
    const a = JSON.stringify(imagesOf(de)), b = JSON.stringify(imagesOf({...de, ...other, showcase: {...de.showcase, ...other.showcase}}));
    if (a !== b) localeMismatch.push(`${locale}/${slug}`);
  }
}

// Statischer Server über dist/
const types = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.mp4': 'video/mp4'};
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(dist, p);
  if (!file.startsWith(dist) || !existsSync(file)) { res.writeHead(404); return res.end(); }
  // Videos nicht ausliefern: das Audit braucht nur das Layout
  if (p.endsWith('.mp4')) { res.writeHead(204); return res.end(); }
  res.writeHead(200, {'Content-Type': types[path.extname(file)] ?? 'application/octet-stream'});
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const fileSize = new Map();
async function delivered(src) {
  const p = path.join(dist, decodeURIComponent(new URL(src, base).pathname));
  if (!fileSize.has(p)) fileSize.set(p, existsSync(p) ? sharp(p).metadata().then((m) => ({w: m.width, h: m.height})) : Promise.resolve(null));
  return fileSize.get(p);
}

const browser = await chromium.launch();
const rows = [];
try {
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({viewport: {width: vp.width, height: vp.height}, deviceScaleFactor: 1, reducedMotion: 'reduce'});
    const page = await context.newPage();
    await page.route(/\.(mp4|woff2)$/, (r) => r.abort());
    for (const {slug, route} of routes) {
      await page.goto(`${base}/referenzen/${route}/`, {waitUntil: 'domcontentloaded'});
      const boxes = await page.evaluate(() => {
        const list = [];
        const add = (section, img) => {
          const r = (img.closest('figure, .img, .hero-media') ?? img).getBoundingClientRect();
          if (r.width < 2 || r.height < 2) return;
          list.push({section, src: img.getAttribute('src'), w: r.width, h: r.height});
        };
        document.querySelectorAll('.c-hero .hero-media img').forEach((img) => add('Kopf', img));
        document.querySelectorAll('.c-story .c-media figure img').forEach((img) => add('Geschichte', img));
        document.querySelectorAll('.c-story .c-step figure img').forEach((img) => add('Geschichte', img));
        document.querySelectorAll('.c-track .img img').forEach((img) => add('Galerie', img));
        return list;
      });
      for (const b of boxes) {
        const d = await delivered(b.src);
        if (!d) continue;
        const need = Math.round(Math.max(b.w, b.h * d.w / d.h) * vp.dpr);
        rows.push({slug, vp: vp.name, section: b.section, src: b.src, box: `${Math.round(b.w)}×${Math.round(b.h)}`, have: d.w, haveH: d.h, need, ratio: d.w / need});
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}

// Je Projekt, Abschnitt und Bild den schlechtesten Fall über alle Breiten
const worst = new Map();
for (const r of rows) {
  const key = `${r.slug}|${r.section}|${r.src}`;
  if (!worst.has(key) || worst.get(key).ratio > r.ratio) worst.set(key, r);
}
const all = [...worst.values()].sort((a, b) => a.slug.localeCompare(b.slug) || a.section.localeCompare(b.section) || a.ratio - b.ratio);
const flagged = all.filter((r) => r.ratio < THRESHOLD);
const short = (src) => src.replace(/^\/assets\/([a-f0-9]{10})[a-f0-9]+/, '/assets/$1…').replace(/^\/_astro\/([^.]+)\..*$/, '/_astro/$1…');
const lines = [
  `## ${label} (${new Date().toISOString().slice(0, 10)})`,
  '',
  `Geprüft: ${routes.length} Fallstudien × ${VIEWPORTS.map((v) => `${v.name} px (DPR ${v.dpr})`).join(', ')}. Schwelle: ausgelieferte Breite < ${THRESHOLD} × benötigte Breite. Je Bild der schlechteste Fall über alle Breiten.`,
  '',
  `Markiert: **${flagged.length}** von ${all.length} Bildeinsätzen in ${new Set(flagged.map((r) => r.slug)).size} Fallstudien.`,
  '',
  localeMismatch.length ? `EN/NL mit abweichenden Bildpfaden: ${localeMismatch.join(', ')}` : 'EN/NL verwenden dieselben Bildpfade wie DE.',
  '',
  '| Fallstudie | Abschnitt | Bild | Breite | Box (CSS px) | ausgeliefert | benötigt | Anteil |',
  '|---|---|---|---|---|---|---|---|',
  ...all.map((r) => `| ${r.slug} | ${r.section} | \`${short(r.src)}\` | ${r.vp} | ${r.box} | ${r.have}×${r.haveH} | ${r.need} | ${r.ratio < THRESHOLD ? '**' : ''}${Math.round(r.ratio * 100)} %${r.ratio < THRESHOLD ? '**' : ''} |`),
  '',
];
const text = lines.join('\n');
if (out) {
  const file = path.resolve(root, out);
  const prev = existsSync(file) ? readFileSync(file, 'utf8') : '# Bildschärfe der Fallstudien\n\nErzeugt mit `node tools/case-images/audit.mjs`.\n\n';
  writeFileSync(file, prev.trimEnd() + '\n\n' + text);
}
console.log(`${flagged.length} markiert von ${all.length}`);
for (const r of flagged) console.log(r.slug.padEnd(46), r.section.padEnd(10), short(r.src).padEnd(40), r.vp, `${r.have}/${r.need}`);
