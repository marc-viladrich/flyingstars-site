import test from 'node:test';
import assert from 'node:assert/strict';
import {SITEMAP_STYLESHEET,styleSitemapXml} from './sitemap-style.mjs';

test('CSS-Anweisung steht direkt nach der XML-Deklaration, genau einmal', () => {
  const xml='<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>';
  const styled=styleSitemapXml(xml);
  assert.ok(styled.startsWith('<?xml version="1.0" encoding="UTF-8"?>'+SITEMAP_STYLESHEET+'<urlset'));
  assert.equal(styleSitemapXml(styled),styled);
});
