// The public build never loads editor code (audit P0-1, 16.12.2026). The site renders with AFE's marker/schema/content
// exports only; editor/* and astro-frontend-editor/runtime* belong to the editor process. Before this guard,
// src/i18n/content.ts imported editor/flyingstars-adapter.mjs on every production build, so an editor refactor could
// break the public site. This walks the real import graph from every src/** module and astro.config.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync, readdirSync, statSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const CODE = /\.(?:astro|ts|tsx|mts|mjs|js|jsx)$/;
// Static imports, side-effect imports, re-exports and dynamic imports with a literal specifier.
const SPECIFIER = /(?:\bimport\s*(?:[\w*{}\s,$]+\s*from\s*)?|\bexport\s*[\w*{}\s,$]*\s*from\s*|\bimport\s*\(\s*)(['"`])([^'"`\n]+)\1/g;
const ALLOWED_AFE = new Set(['astro-frontend-editor/markers', 'astro-frontend-editor/schema', 'astro-frontend-editor/content']);
const ALLOWED_AFE_CONFIG = new Set([...ALLOWED_AFE, 'astro-frontend-editor/astro/markers']);

export function specifiers(code) {
  // Comments may mention editor paths (history notes); only code counts.
  const stripped = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/[^\n]*/g, '$1');
  return [...stripped.matchAll(SPECIFIER)].map((match) => match[2].split('?')[0]);
}

function resolveLocal(from, specifier) {
  const base = path.resolve(path.dirname(from), specifier);
  for (const candidate of [base, ...['.ts', '.mjs', '.js', '.astro', '.tsx', '.json'].map((ext) => base + ext), path.join(base, 'index.ts'), path.join(base, 'index.mjs'), path.join(base, 'index.js')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

export function editorImports(entries, {allowed = () => ALLOWED_AFE} = {}) {
  const seen = new Set(), violations = [];
  const queue = entries.map((file) => ({file, entry: file}));
  while (queue.length) {
    const {file, entry} = queue.shift();
    if (seen.has(file)) continue;
    seen.add(file);
    const relative = path.relative(root, file);
    if (relative.split(path.sep)[0] === 'editor') { violations.push(`${path.relative(root, entry)} → ${relative}`); continue; }
    if (!CODE.test(file)) continue;
    for (const specifier of specifiers(readFileSync(file, 'utf8'))) {
      if (specifier.startsWith('.') || specifier.startsWith('/')) {
        const target = specifier.startsWith('/') ? null : resolveLocal(file, specifier);
        if (target && !target.includes(`${path.sep}node_modules${path.sep}`)) queue.push({file: target, entry});
      } else if (specifier === 'astro-frontend-editor' || specifier.startsWith('astro-frontend-editor/')) {
        if (!allowed(file).has(specifier)) violations.push(`${relative} imports ${specifier}`);
      }
    }
  }
  return {violations, visited: seen.size};
}

test('No public-site module reaches editor/* or astro-frontend-editor/runtime*', () => {
  const sources = readdirSync(path.join(root, 'src'), {recursive: true})
    .filter((file) => CODE.test(file) && !/\.test\.[cm]?[jt]s$/.test(file))
    .map((file) => path.join(root, 'src', file));
  const config = path.join(root, 'astro.config.mjs');
  const {violations, visited} = editorImports([...sources, config], {allowed: (file) => file === config ? ALLOWED_AFE_CONFIG : ALLOWED_AFE});
  assert.ok(visited > 100, `import graph unexpectedly small (${visited} files)`);
  assert.deepEqual(violations, []);
});

test('The guard detects editor imports (self-check)', () => {
  assert.deepEqual(specifiers(`import {x} from '../../editor/flyingstars-adapter.mjs';\nconst m = await import('astro-frontend-editor/runtime/extensions');\nexport * from "./a.mjs";\n// import 'astro-frontend-editor/runtime'\nimport './side.css?url';`),
    ['../../editor/flyingstars-adapter.mjs', 'astro-frontend-editor/runtime/extensions', './a.mjs', './side.css']);
});
