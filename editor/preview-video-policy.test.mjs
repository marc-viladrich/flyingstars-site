import test from 'node:test';
import assert from 'node:assert/strict';
import { attributePolicy, isRuntime } from './extensions/flyingstars/web/preview.mjs';
import { configuratorPlaylistsSchema } from '../src/schemas/configurator-playlists.mjs';
import { priceModelSchema } from '../src/schemas/price-model.mjs';
import { showPackagesSchema } from '../src/schemas/show-packages.mjs';
import { policyTree } from '../src/i18n/field-policy.mjs';

const node = (tagName, attrs = {}) => ({
  tagName,
  dataset: {},
  hasAttribute: (name) => Object.hasOwn(attrs, name),
  matches: () => false,
  querySelector: () => null,
});

test('preview attributePolicy protects runtime video attrs and gates source attrs on data-reel-live', () => {
  const liveVideo = node('VIDEO', { 'data-reel-live': 'true' });
  const deadVideo = node('VIDEO', {});

  for (const attr of ['src', 'preload', 'data-reel-live']) {
    assert.equal(attributePolicy(liveVideo, attr), 'skip', `live video ${attr}`);
    assert.equal(attributePolicy(deadVideo, attr), 'skip', `dead video ${attr}`);
  }
  for (const attr of ['data-src', 'data-src-small', 'data-reel-sources', 'data-case-reel-sources', 'data-av1', 'data-av1-small']) {
    assert.equal(attributePolicy(liveVideo, attr), undefined, `live video allows in-place patch for ${attr}`);
    assert.equal(attributePolicy(deadVideo, attr), 'unsafe', `dead video marks ${attr} unsafe`);
  }
  assert.equal(attributePolicy(liveVideo, 'poster'), undefined);
  assert.equal(attributePolicy(deadVideo, 'class'), undefined);

  // Canvas policy unchanged
  const liveCanvas = node('CANVAS', { 'data-canvas-live': 'true' });
  const deadCanvas = node('CANVAS', {});
  assert.equal(attributePolicy(liveCanvas, 'width'), 'skip');
  assert.equal(attributePolicy(liveCanvas, 'data-orb'), undefined);
  assert.equal(attributePolicy(liveCanvas, 'data-canvas-live'), 'unsafe');
  assert.equal(attributePolicy(deadCanvas, 'data-orb'), 'unsafe');
  assert.equal(isRuntime({ dataset: { editorBlockType: 'showreelHero' } }), true);
});

test('configuratorPlaylistsSchema uses Konfigurator-Motivlisten label and occasion reference help text', () => {
  const rootAfe = configuratorPlaylistsSchema.meta()?.['x-afe'];
  assert.equal(rootAfe?.collection?.label, 'Konfigurator-Motivlisten');
  assert.match(rootAfe?.help ?? '', /Website-Daten › Anlässe/);
  const listAfe = configuratorPlaylistsSchema.shape.playlists.meta()?.['x-afe'];
  assert.match(listAfe?.help ?? '', /Website-Daten › Anlässe/);
});

test('priceModelSchema and showPackagesSchema carry rgb-tuple color and icon formats without altering i18n policy', () => {
  const tierColor = priceModelSchema.shape.tiers.element.shape.color;
  assert.equal(tierColor.meta()?.['x-afe']?.format ?? tierColor.meta()?.format, 'color');
  assert.equal(tierColor.meta()?.['x-afe']?.colorEncoding, 'rgb-tuple');
  assert.equal(tierColor.description, 'Farbe RGB');

  const sparkColor = showPackagesSchema.shape.SPARK.shape.color;
  assert.equal(sparkColor.meta()?.['x-afe']?.format ?? sparkColor.meta()?.format, 'color');
  assert.equal(sparkColor.meta()?.['x-afe']?.colorEncoding, 'rgb-tuple');
  assert.equal(sparkColor.description, 'Paketfarbe RGB');

  const includedIcon = showPackagesSchema.shape.services.element.shape.included.unwrap().shape.icon;
  assert.equal(includedIcon.meta()?.['x-afe']?.format ?? includedIcon.meta()?.format, 'icon');
  assert.equal(includedIcon.meta()?.['x-afe']?.translatable, false);
  assert.equal(includedIcon.description, 'Symbol');

  // Policy trees remain valid and unchanged in structure
  assert.equal(policyTree(priceModelSchema).kind, 'object');
  assert.equal(policyTree(showPackagesSchema).kind, 'object');
});
