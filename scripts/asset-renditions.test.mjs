import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  GALLERY_SMALL_WIDTH,
  LADDER,
  QUALITY,
  SHOWFOLGE_SMALL_WIDTH,
  YOUTUBE_POSTER_MAX_WIDTH,
  YOUTUBE_POSTER_SIZES,
  allRenditions,
  gallerySmallSrc,
  isAsset,
  isYoutubePoster,
  renditionSrc,
  showfolgeRendition,
  stepFor,
  youtubePosterRendition,
} from '../src/lib/asset-renditions.mjs';
import { bundledImages } from '../src/lib/bundled-media.mjs';

const sha = 'a'.repeat(64);

test('a requested width rounds up to the next step and never enlarges the original', () => {
  assert.equal(stepFor(2400, 650), 720);
  assert.equal(stepFor(2400, 960), 960);
  assert.equal(stepFor(2400, 3000), 1920);
  assert.equal(stepFor(900, 960), undefined, 'Original ist kleiner als die Stufe: Original ausliefern');
  assert.equal(stepFor(960, 960), undefined, 'gleich breit: kein Umrechnen');
});

test('renditions live under /assets/r/ with source hash and width', () => {
  assert.ok(isAsset(`/assets/${sha}.webp`));
  assert.ok(!isAsset('/media/wordpress/x.jpg'));
  assert.equal(renditionSrc(`/assets/${sha}.webp`, 720), `/assets/r/${sha}-720.webp`);
  assert.throws(() => renditionSrc('/media/x.webp', 720));
});

test('steps cover cards, columns and full-width heroes; quality stays in the agreed range', () => {
  assert.deepEqual(LADDER, [...LADDER].sort((a, b) => a - b));
  assert.ok(LADDER[0] <= 320 && LADDER.at(-1) >= 1920);
  assert.ok(QUALITY >= 60 && QUALITY <= 75);
});

test('YouTube blog posters get responsive srcset steps capped at column max width', () => {
  const src = '/media/blog/youtube/Pi6LmCtSj54.webp';
  assert.ok(isYoutubePoster(src));
  assert.ok(isYoutubePoster('/media/blog/youtube/-UwEbkCbgi8.webp'));
  assert.ok(!isYoutubePoster('/media/blog/other.webp'));

  const poster = youtubePosterRendition(src, 1280, 720);
  assert.equal(poster.src, '/assets/r/yt-Pi6LmCtSj54-720.webp');
  assert.equal(poster.width, 1280);
  assert.equal(poster.height, 720);
  assert.equal(poster.attributes.sizes, YOUTUBE_POSTER_SIZES);
  assert.equal(
    poster.attributes.srcset,
    [320, 480, 720, 960].map((w) => `/assets/r/yt-Pi6LmCtSj54-${w}.webp ${w}w`).join(', '),
  );
  assert.ok(!poster.attributes.srcset.includes('1280w'));
  assert.equal(YOUTUBE_POSTER_MAX_WIDTH, 960);

  // Kleineres Original (640 px): wird nicht hochgerechnet, Original bleibt als oberste Stufe im srcset
  const small = youtubePosterRendition('/media/blog/youtube/d8DzW5xIMkc.webp', 640, 360);
  assert.equal(small.src, '/media/blog/youtube/d8DzW5xIMkc.webp');
  assert.equal(
    small.attributes.srcset,
    '/assets/r/yt-d8DzW5xIMkc-320.webp 320w, /assets/r/yt-d8DzW5xIMkc-480.webp 480w, /media/blog/youtube/d8DzW5xIMkc.webp 640w',
  );
});

test('gallery and showfolge helpers emit deterministic /assets/r/ URLs and ignore foreign paths', () => {
  assert.equal(gallerySmallSrc('willkommen', 'open-flair-1', 'avif'), `/assets/r/gal-willkommen-open-flair-1-${GALLERY_SMALL_WIDTH}.avif`);
  assert.equal(gallerySmallSrc('logos', 'vw-1', 'webp'), `/assets/r/gal-logos-vw-1-${GALLERY_SMALL_WIDTH}.webp`);
  const seq = showfolgeRendition('/media/projekte/eon-hamburg/showfolge/e04.webp');
  assert.equal(seq.srcset, `/assets/r/seq-eon-hamburg-e04-${SHOWFOLGE_SMALL_WIDTH}.webp ${SHOWFOLGE_SMALL_WIDTH}w, /media/projekte/eon-hamburg/showfolge/e04.webp 240w`);
  assert.ok(seq.sizes);
  assert.deepEqual(showfolgeRendition('data:image/svg+xml;base64,abc'), {});
});

test('allRenditions memoizes by asset mtimes and every rendition/wordpress image matches an extension-specific endpoint', async () => {
  const first = await allRenditions();
  const second = await allRenditions();
  assert.strictEqual(first, second, 'unmodified asset dirs must return the memoized list');
  assert.ok(first.length > 0);
  const formats = [...new Set(first.map((r) => r.format))];
  assert.equal(existsSync(path.resolve('src/pages/assets/r/[name].ts')), false, 'extensionless [name].ts breaks trailingSlash: always');
  for (const format of formats) {
    assert.equal(existsSync(path.resolve(`src/pages/assets/r/[name].${format}.ts`)), true, `missing [name].${format}.ts endpoint`);
  }
  const wpFiles = await bundledImages();
  assert.ok(wpFiles.length > 0);
  assert.equal(existsSync(path.resolve('src/pages/media/wordpress/[name].ts')), false, 'extensionless [name].ts breaks trailingSlash: always');
  for (const ext of new Set(wpFiles.map((f) => path.extname(f).slice(1)))) {
    assert.equal(existsSync(path.resolve(`src/pages/media/wordpress/[name].${ext}.ts`)), true, `missing wordpress [name].${ext}.ts endpoint`);
  }
});
