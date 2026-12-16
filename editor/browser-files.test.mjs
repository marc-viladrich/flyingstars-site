// Der Editor-Browser lädt die FlyingStars-Module nur über browserFiles (editor/flyingstars-adapter.mjs). Jede relative
// Abhängigkeit, die von dort erreichbar ist, muss selbst dort stehen, sonst antwortet der Server 404 und der ganze Editor
// bleibt bei „Seite wird geladen …“ stehen (16.12.2026: src/i18n/routing.mjs importiert seit den Launch-Slugs
// url-slugs.mjs). Bare Specifier (astro-frontend-editor/…) löst die Import-Map auf; sie sind hier nicht Sache der Site.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createSite} from './flyingstars-adapter.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const afeWeb = fileURLToPath(new URL('./web/', import.meta.resolve('astro-frontend-editor/package.json')));
const specifiers = (code) => [...code.matchAll(/(?:\bimport\s*(?:[\w*{}\s,$]+\s*from\s*)?|\bexport\s*[\w*{}\s,$]+\s*from\s*|\bimport\s*\(\s*)['"]([^'"]+)['"]/g)].map((m) => m[1]);

test('jede relative Abhängigkeit der Browser-Module steht in browserFiles', async () => {
  const site = await createSite(root);
  const files = site.browserFiles;
  assert.ok(files && files['/browser-site.mjs'], 'browserFiles mit Einstieg /browser-site.mjs');
  const missing = [], seen = new Set(), queue = ['/browser-site.mjs'];
  while (queue.length) {
    const served = queue.shift();
    if (seen.has(served)) continue;
    seen.add(served);
    if (!/\.m?js$/.test(served)) continue;
    const code = await readFile(path.join(root, files[served]), 'utf8');
    for (const spec of specifiers(code)) {
      if (!spec.startsWith('.') && !spec.startsWith('/')) continue;
      const target = new URL(spec, 'http://editor.invalid' + served).pathname;
      // /editor/<datei> liefert AFE selbst aus seinem web/-Verzeichnis
      if (target.startsWith('/editor/') && existsSync(path.join(afeWeb, target.slice('/editor/'.length)))) continue;
      if (!Object.hasOwn(files, target)) missing.push(`${served} → ${target}`);
      else queue.push(target);
    }
  }
  assert.deepEqual(missing, []);
  assert.ok(seen.has('/src/i18n/url-slugs.mjs') && seen.has('/extensions/flyingstars/web/motif-picker.mjs'));
});
