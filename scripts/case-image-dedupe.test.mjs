// Wächter: dasselbe Quellbild wird auf einer Seite nur in EINER Auslieferungsdatei geladen (keine DUPs in Fallstudien
// und auf /kontakt/).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { resolveCaseImages } from '../src/lib/case-images.mjs';

test('Fallstudie: wenn das Titelbild auch in Geschichte, Galerie oder „nächstes Projekt“ steht, entsteht nur eine Datei', async () => {
  const cover = '/assets/c6306ddb1368778df4394dc1723e7d1781a3311984d53d7fdfdfb387b21b2404.webp';
  const other = '/assets/34c93188fc7a49a789671785c4f67d4324efdf86a549620d19f167aaf8602bb5.webp';
  const next = '/assets/8683a99a155da0a5a215d5c5f119d6ff31bd7efff674d76c983931ce2e450282.webp';
  const bodyCalls = [];

  const { still, images, nextImage } = await resolveCaseImages(
    { coverSrc: cover, bodySrcs: [cover, other, other, cover], nextSrc: next },
    {
      resolveHero: async (src) => ({ src: `${src}#hero-1440`, width: 1440, height: 810 }),
      resolveBody: async (src) => {
        bodyCalls.push(src);
        return { src: `${src}#body-960`, width: 960, height: 540, attributes: { srcset: `${src}#body-960 960w` } };
      },
    },
  );

  assert.equal(still.src, `${cover}#hero-1440`);
  assert.equal(images.get(cover).src, still.src, 'Geschichte/Galerie übernehmen exakt die Datei des Kopfbilds');
  assert.deepEqual(images.get(cover).attributes, {}, 'kein abweichendes srcset, das eine zweite Datei nachlädt');
  assert.deepEqual(bodyCalls, [other, next], 'jedes übrige Quellbild wird genau einmal aufgelöst');
  assert.equal(nextImage.src, `${next}#body-960`);

  // Auch wenn nextSrc mit dem Titelbild identisch ist, wird dieselbe Datei wiederverwendet
  const sameNext = await resolveCaseImages(
    { coverSrc: cover, bodySrcs: [], nextSrc: cover },
    {
      resolveHero: async (src) => ({ src: `${src}#hero-1440`, width: 1440, height: 810 }),
      resolveBody: async () => { throw new Error('resolveBody darf für das Titelbild nicht aufgerufen werden'); },
    },
  );
  assert.equal(sameNext.nextImage.src, sameNext.still.src);
});

test('/kontakt/: Faces.astro und ContactDetails.astro verwenden dieselbe Porträtbreite', () => {
  const faces = readFileSync(new URL('../src/components/Faces.astro', import.meta.url), 'utf8');
  const details = readFileSync(new URL('../src/components/sections/ContactDetails.astro', import.meta.url), 'utf8');
  assert.match(faces, /FOUNDER_PORTRAIT_WIDTH/);
  assert.match(details, /FOUNDER_PORTRAIT_WIDTH/);
  assert.doesNotMatch(faces, /optimizedImage\([^)]*,\s*160\)/);
  assert.doesNotMatch(details, /optimizedImage\([^)]*,\s*480\)/);
});
