import test from 'node:test';
import assert from 'node:assert/strict';
import { slug, snake, depthBucket, deepestSection, SECTION_MARK } from './track-core.mjs';

test('slug: feste, kurze ASCII-Namen', () => {
  assert.equal(slug('konzerte-festivals'), 'konzerte_festivals');
  assert.equal(slug('Größe Über'), 'groesse_ueber');
  assert.equal(slug('  --x--  '), 'x');
  assert.equal(slug(''), 'leer');
  assert.equal(slug(undefined), 'leer');
  assert.equal(slug('a'.repeat(80)).length, 40);
});

test('depthBucket: Klassen nach gesehenem Anteil', () => {
  assert.equal(depthBucket(100, 1000), '0');
  assert.equal(depthBucket(250, 1000), '25');
  assert.equal(depthBucket(740, 1000), '50');
  assert.equal(depthBucket(750, 1000), '75');
  assert.equal(depthBucket(990, 1000), '100');
  assert.equal(depthBucket(500, 0), '100');
});

test('deepestSection: oberes Drittel, höchstens 200 px', () => {
  const boxes = [{ type: 'landingHero', top: 0, height: 800 }, { type: 'logoBar', top: 800, height: 120 }, { type: 'faq', top: 920, height: 2000 }];
  assert.equal(deepestSection(boxes, 100), '');
  assert.equal(deepestSection(boxes, 240), 'landingHero');
  assert.equal(deepestSection(boxes, 836), 'logoBar');
  assert.equal(deepestSection(boxes, 1119), 'logoBar');
  assert.equal(deepestSection(boxes, 1120), 'faq');
});

test('SECTION_MARK erkennt nur die Marke des SectionRenderers', () => {
  assert.equal(SECTION_MARK.exec('fs-section:contactForm')[1], 'contactForm');
  assert.equal(SECTION_MARK.exec(' fs-section:faq ')[1], 'faq');
  assert.equal(SECTION_MARK.exec('fs-section:'), null);
  assert.equal(SECTION_MARK.exec('anderer Kommentar'), null);
});

test('snake: Sectiontypen als Eventteil', () => {
  assert.equal(snake('landingHero'), 'landing_hero');
  assert.equal(snake('configuratorTeaser'), 'configurator_teaser');
  assert.equal(snake('faq'), 'faq');
});
