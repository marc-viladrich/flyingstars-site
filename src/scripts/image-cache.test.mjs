import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { renderRendition } from '../lib/asset-renditions.mjs';
import { cachedImage } from '../lib/image-cache.mjs';
import { renderOgImage } from '../lib/og-image.mjs';

function fixture(t) {
  const cwd = process.cwd();
  const previous = process.env.FLYINGSTARS_IMAGE_CACHE_DIR;
  const root = mkdtempSync(path.join(tmpdir(), 'fs-image-cache-'));
  const cache = path.join(root, 'shared');
  process.env.FLYINGSTARS_IMAGE_CACHE_DIR = cache;
  t.after(() => {
    process.chdir(cwd);
    if (previous === undefined) delete process.env.FLYINGSTARS_IMAGE_CACHE_DIR;
    else process.env.FLYINGSTARS_IMAGE_CACHE_DIR = previous;
    rmSync(root, { recursive: true, force: true });
  });
  return { root, entries: path.join(cache, 'asset-renditions') };
}

test('Zwei getrennte Builds verwenden dieselben Verkleinerungen und OG-Bilder', async t => {
  const { root, entries } = fixture(t);
  const source = await sharp({ create: { width: 160, height: 100, channels: 3, background: 'red' } }).png().toBuffer();
  let first;
  for (const build of ['one', 'two']) {
    const dir = path.join(root, build);
    mkdirSync(path.join(dir, 'public/assets'), { recursive: true });
    process.chdir(dir);
    writeFileSync('public/assets/photo.png', source);
    await renderRendition('photo.png', 80);
    await renderRendition('photo.png', 80, 'avif');
    await renderOgImage('/assets/photo.png');
    process.chdir(root);
    rmSync(dir, { recursive: true });
    const files = readdirSync(entries).sort().map(name => {
      const { ino, mtimeNs } = statSync(path.join(entries, name), { bigint: true });
      return { name, ino, mtimeNs };
    });
    assert.deepEqual(files.map(f => path.extname(f.name)).sort(), ['.avif', '.jpg', '.webp']);
    if (first) assert.deepEqual(files, first);
    first = files;
  }
});

test('Geänderte Quelle, Breite und OG-Zuschnitt erhalten eigene Cache-Einträge', async t => {
  const { root, entries } = fixture(t);
  process.chdir(root);
  mkdirSync('public/assets', { recursive: true });
  // Das Berlin-Motiv ist auf den oberen Rand ausgerichtet, das Standardmotiv auf die Mitte.
  const berlin = '42dc93f429cac3c76427' + '0'.repeat(44) + '.png';
  const pixels = Buffer.alloc(150 * 100 * 3);
  pixels.fill(255, 0, 150 * 10 * 3);
  const original = await sharp(pixels, { raw: { width: 150, height: 100, channels: 3 } }).png().toBuffer();
  writeFileSync('public/assets/photo.png', original);
  writeFileSync('public/assets/' + berlin, original);
  const og = await renderOgImage('/assets/photo.png');
  assert.ok(!og.equals(await renderOgImage('/assets/' + berlin)));
  const small = await renderRendition('photo.png', 50);
  assert.equal((await sharp(await renderRendition('photo.png', 75)).metadata()).width, 75);
  writeFileSync('public/assets/photo.png', await sharp(original).negate().png().toBuffer());
  assert.ok(!small.equals(await renderRendition('photo.png', 50)));
  assert.ok(!og.equals(await renderOgImage('/assets/photo.png')));
  assert.equal(readdirSync(entries).length, 6);
});

test('Relative und voreingestellte Cache-Pfade bleiben im Build, fehlgeschlagene Läufe hinterlassen kein Bild', async t => {
  const { root } = fixture(t);
  process.chdir(root);
  for (const dir of ['relative', undefined]) {
    if (dir) process.env.FLYINGSTARS_IMAGE_CACHE_DIR = dir;
    else delete process.env.FLYINGSTARS_IMAGE_CACHE_DIR;
    const load = encode => cachedImage(Buffer.from('source'), 'webp', { quality: 68 }, encode);
    await assert.rejects(load(async () => { throw Error('encode failed'); }), /encode failed/);
    const expected = Buffer.from('encoded');
    const outputs = await Promise.all([load(async () => expected), load(async () => expected)]);
    assert.deepEqual(outputs, [expected, expected]);
    assert.deepEqual(await load(assert.fail), expected);
    assert.equal(readdirSync(path.join(dir ?? '.astro/cache', 'asset-renditions')).length, 1);
  }
});
