import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const build = resolve(root, process.env.FLYINGSTARS_AUDIT_DIST ?? 'dist');
const built = existsSync(join(build, 'index.html'));
const domain = Buffer.from('vercel.app');

function vercelReferences(directory) {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => join(entry.parentPath, entry.name))
    .filter(file => readFileSync(file).includes(domain))
    .map(file => relative(root, file))
    .sort();
}

test('Quellcode und öffentliche Dateien enthalten keine Vercel-Referenzen', () => {
  for (const directory of ['src', 'public']) {
    assert.deepEqual(vercelReferences(join(root, directory)), []);
  }
});

test('Der gebaute Auslieferungsordner enthält keine Vercel-Referenzen', {
  skip: !built && !process.env.FLYINGSTARS_AUDIT_DIST ? 'npm run build zuerst ausführen' : false,
}, () => {
  assert.ok(built, `Astro-Build fehlt in ${build}`);
  assert.deepEqual(vercelReferences(build), []);
});
