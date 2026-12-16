// Ein Testvertrag für npm, CI und den Editor-Kandidatenbuild, in drei Suites (Audit 16.12.2026):
// - unit:     reine Unit-Tests und Fixture-Tests ohne Astro-Build. Schnell, Parallelität = Node-Standard
//             (FLYINGSTARS_UNIT_CONCURRENCY begrenzt sie, auf Marcs MacBook 1).
// - editor:   Editor-Integration und Record-Proofs; jeder Test baut eine Kopie der Site mit Astro (Minuten).
// - pipeline: die Offline-Pipeline (CI-Lauf in einer Testkopie, Deploy, Rebase, Konflikt), ~30 Minuten.
// Jeder *.test.mjs unter UNIT_ROOTS gehört zu genau einer Suite (scripts/unit-contract.test.mjs).
import {globSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const UNIT_ROOTS = ['editor', 'scripts', 'src/scripts'];
/** Volle Astro-Builds einer Site-Kopie (NativeBuilder, proof.build, runEditor, startNativeServers mit Erstaufbau). */
export const EDITOR_INTEGRATION = Object.freeze([
  'editor/contact-record.test.mjs',
  'editor/design-schema.test.mjs',
  'editor/duration-record.test.mjs',
  'editor/extras-record.test.mjs',
  'editor/facts-records.test.mjs',
  'editor/i18n-e2e.test.mjs',
  'editor/media-pipeline.test.mjs',
  'editor/native-builder.test.mjs',
  'editor/package-policy-record.test.mjs',
  'editor/runtime-options.test.mjs', // startet den echten Editor-Server samt Erstaufbau (~1–4 min)
  'editor/shared-blocks-record.test.mjs',
]);
export const PIPELINE = Object.freeze(['editor/test/pipeline-e2e.test.mjs']);

export const discoverTests = (root = ROOT) => globSync(UNIT_ROOTS.map((dir) => `${dir}/**/*.test.mjs`), {cwd: root}).map((file) => file.split(path.sep).join('/')).sort();

function concurrencyArgs(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined) return [];
  if (!/^[1-9]\d*$/.test(value)) throw Error(`${name} muss eine positive Ganzzahl sein.`);
  return [`--test-concurrency=${value}`];
}

const heavy = new Set([...EDITOR_INTEGRATION, ...PIPELINE]);
export const UNIT_FILES = discoverTests().filter((file) => !heavy.has(file));
export const UNIT_ARGS = ['--test', ...concurrencyArgs('FLYINGSTARS_UNIT_CONCURRENCY'), ...UNIT_FILES];
// Jeder Editor-Test startet eigene Astro-Builds (je ~1,6 GB RSS): standardmäßig nacheinander.
export const EDITOR_ARGS = ['--test', ...concurrencyArgs('FLYINGSTARS_INTEGRATION_CONCURRENCY', '1'), ...EDITOR_INTEGRATION];
export const PIPELINE_ARGS = ['--test', '--test-concurrency=1', ...PIPELINE];
export const SUITES = Object.freeze({unit: UNIT_ARGS, editor: EDITOR_ARGS, pipeline: PIPELINE_ARGS});
