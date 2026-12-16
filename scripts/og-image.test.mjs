// Social-Sharing-Wächter: Zuordnung Quellbild → /og/<name>.jpg (immer) und, wenn vorhanden, das Build-HTML in dist/:
// jede indexierbare Seite hat ein absolutes og:image, die Datei liegt im Build, ist ein 1200 × 630-JPEG unter 150 KB,
// og:image:width/height/alt, og:locale, og:url und twitter:card sind gesetzt.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { OG_HEIGHT, OG_WIDTH, ogFit, ogImageName, ogImagePath, ogSourceFile } from '../src/lib/og-image.mjs';

const root = process.cwd();
const SHA = 'f950eb3d083151b96c9c6781f67f4a754f52ba8b97b4a40b2393ac8128fa1c86';

test('OG-Zuordnung: stabiler Name je Quellbild, Quelle im Repo', () => {
  assert.equal(ogImagePath(`/media/wordpress/${SHA}.jpg`), `/og/${SHA.slice(0, 20)}.jpg`);
  assert.equal(ogImagePath(`/assets/${SHA}.webp`), ogImagePath(`/media/wordpress/${SHA}.jpg`));
  assert.match(ogImageName('/media/blog/wie-funktioniert-eine-drohnenshow/titel-16x9.jpg'), /^[a-f0-9]{20}$/);
  assert.equal(ogSourceFile(`/media/wordpress/${SHA}.jpg`, '/r'), `/r/src/assets/wordpress/${SHA}.jpg`);
  assert.equal(ogSourceFile(`/assets/${SHA}.webp`, '/r'), `/r/public/assets/${SHA}.webp`);
  assert.throws(() => ogSourceFile('https://example.com/a.jpg'));
});

test('OG-Zuschnitt: 3:2 bis 2,4:1 beschneiden, sonst einpassen', () => {
  assert.equal(ogFit('/assets/x.webp', 1600, 900).mode, 'cover');
  assert.equal(ogFit('/assets/x.webp', 1500, 1000).mode, 'cover');
  assert.equal(ogFit('/assets/x.webp', 1200, 1200).mode, 'contain');
  assert.equal(ogFit('/assets/x.webp', 3000, 1000).mode, 'contain');
});

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : entry.name === 'index.html' ? [path] : [];
  });
}
const meta = (html, key) => html.match(new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`))?.[1];

test('Build: og:image je indexierbarer Seite absolut, vorhanden, 1200 × 630', async (t) => {
  const dist = join(root, 'dist');
  if (!existsSync(dist)) return t.skip('kein dist/, erst npm run build');
  const pages = walk(dist).filter((file) => !readFileSync(file, 'utf8').includes('name="robots" content="noindex"'));
  assert.ok(pages.length > 50, `nur ${pages.length} indexierbare Seiten im Build`);
  const checked = new Map();
  for (const file of pages) {
    const html = readFileSync(file, 'utf8');
    const page = file.slice(dist.length);
    const image = meta(html, 'og:image');
    assert.ok(image, `${page}: og:image fehlt`);
    const url = new URL(image);
    assert.equal(url.protocol, 'https:', `${page}: og:image nicht absolut`);
    assert.match(url.pathname, /^\/og\/(?:[a-f0-9]{20}|flyingstars)\.jpg$/, `${page}: og:image nicht aus /og/`);
    assert.equal(meta(html, 'og:image:width'), String(OG_WIDTH), `${page}: og:image:width`);
    assert.equal(meta(html, 'og:image:height'), String(OG_HEIGHT), `${page}: og:image:height`);
    for (const key of ['og:image:alt', 'og:locale', 'og:url', 'twitter:card']) assert.ok(meta(html, key), `${page}: ${key} fehlt`);
    if (checked.has(url.pathname)) continue;
    const path = join(dist, url.pathname);
    assert.ok(existsSync(path), `${page}: ${url.pathname} fehlt im Build`);
    const { width, height, format } = await sharp(path).metadata();
    assert.deepEqual([width, height, format], [OG_WIDTH, OG_HEIGHT, 'jpeg'], `${url.pathname}: Maße/Format`);
    assert.ok(statSync(path).size <= 150 * 1024, `${url.pathname}: größer als 150 KB`);
    checked.set(url.pathname, true);
  }
});

test('Build: Startseite und Blog-Übersicht zeigen das Markenbild, Blogartikel ihr Titelbild', (t) => {
  const dist = join(root, 'dist');
  if (!existsSync(dist)) return t.skip('kein dist/, erst npm run build');
  for (const page of ['index.html', 'en/index.html', 'nl/index.html', 'blog/index.html', 'faq/index.html']) {
    assert.match(meta(readFileSync(join(dist, page), 'utf8'), 'og:image') ?? '', /\/og\/flyingstars\.jpg$/, page);
  }
  assert.ok(statSync(join(dist, 'og/flyingstars.jpg')).size <= 60 * 1024, 'Markenbild größer als 60 KB');
  const post = walk(join(dist, 'blog')).find((file) => file !== join(dist, 'blog/index.html'));
  assert.doesNotMatch(meta(readFileSync(post, 'utf8'), 'og:image') ?? '', /flyingstars\.jpg$/, post);
});
