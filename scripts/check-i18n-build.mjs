import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkBrowserDictionaries } from './browser-ui-graph.mjs';
import { LOCALES, localizedHref, sourcePath } from '../src/i18n/routing.mjs';

/** Checks the output that is actually deployed, including redirects; no hand-maintained route list. */
export function checkI18nBuild(dist = new URL('../dist/', import.meta.url)) {
  const files = readdirSync(dist, { recursive: true }).filter((file) => file.endsWith('.html'));
  const german = files.filter((file) => !/^(?:en|nl)\//.test(file));
  const routeOf = (file) => file === '404.html' ? '/404/' : `/${file}`.replace(/index\.html$/, '');
  // Übersetzte Pfade (src/i18n/url-slugs.mjs): die Sprachfassung liegt unter ihrer eigenen URL, nicht unter /<locale>/<de-Pfad>.
  const fileOf = (route) => route === '/404.html' ? '404.html' : `${route.slice(1)}index.html`;
  let content = 0, redirects = 0;
  for (const file of german) for (const locale of LOCALES.filter((l) => l !== 'de')) {
    const key = sourcePath(routeOf(file));
    const localizedFile = fileOf(localizedHref(key, locale));
    const target = new URL(localizedFile, dist);
    const germanHtml = readFileSync(new URL(file, dist), 'utf8');
    const available = existsSync(target);
    if (!available && germanHtml.includes('data-legacy-blog')) {
      assert.ok(!germanHtml.includes(`hreflang="${locale}" href="`), file);
      continue;
    }
    assert.ok(available, `Missing deployed ${locale} route for ${file}`);
    const html = readFileSync(target, 'utf8');
    if (/<meta http-equiv="refresh"/i.test(html)) { redirects++; continue; }
    content++;
    assert.match(html, new RegExp(`<html\\s[^>]*lang="${locale}"`), localizedFile);
    const canonical = /<link[^>]*rel="canonical"[^>]*href="([^"]+)"/.exec(html)?.[1];
    assert.equal(new URL(canonical).pathname, localizedHref(key, locale), localizedFile);
    if (!/<meta[^>]*name="robots"[^>]*content="noindex"/.test(html)) {
      for (const alternate of LOCALES) {
        const alternateFile = fileOf(localizedHref(key, alternate));
        if (germanHtml.includes('data-legacy-blog') && !existsSync(new URL(alternateFile, dist))) continue;
        const href = new RegExp(`<link[^>]*hreflang="${alternate}"[^>]*href="([^"]+)"`).exec(html)?.[1];
        assert.ok(href, `${localizedFile}: missing ${alternate} alternate`);
        assert.equal(new URL(href).pathname, localizedHref(key, alternate), localizedFile);
      }
      const fallback = /<link[^>]*hreflang="x-default"[^>]*href="([^"]+)"/.exec(html)?.[1];
      assert.equal(new URL(fallback).pathname, routeOf(file), localizedFile);
    }
  }
  const browser = checkBrowserDictionaries(fileURLToPath(dist));
  return { browserRoutes: browser.routes, browserDictionaries: browser.dictionaries, germanRoutes: german.length, localizedContentRoutes: content, localizedRedirects: redirects };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(checkI18nBuild(), null, 2));
