import {spawn} from 'node:child_process';
import {once} from 'node:events';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {UNIT_ARGS,EDITOR_ARGS,PIPELINE_ARGS} from '../../scripts/unit-contract.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const astro = path.join(root, 'node_modules/astro/bin/astro.mjs');
const env = {
  ...process.env,
  ASTRO_TELEMETRY_DISABLED: '1',
  FLYINGSTARS_OFFLINE_MEDIA: '1',
  PATH: path.dirname(process.execPath) + path.delimiter + process.env.PATH,
};

// Drei Suites (scripts/unit-contract.mjs). Die Offline-Pipeline (editor/test/pipeline-e2e.test.mjs) ruft genau diese
// Prüfung in einer Testkopie auf (FLYINGSTARS_PIPELINE_CHILD=1). Dort laufen nur Astro check und Build: die Tests derselben
// Quellen hat der äußere Lauf schon ausgeführt, eine Wiederholung darin kostete bis zu 25 min und rekursive Astro-Builds.
const child = env.FLYINGSTARS_PIPELINE_CHILD === '1';
const steps = [
  ['Astro check', [astro, 'check'], 5],
  ['Site- und Editor-Unit-Tests', UNIT_ARGS, 20],
  ['Editor-Integration (Record-Proofs mit Astro-Build)', EDITOR_ARGS, 45],
  ['Offline-Pipeline', PIPELINE_ARGS, 45],
  ['Offline-Astro-Build', [astro, 'build'], 5],
].filter(([name]) => !child || ['Astro check', 'Offline-Astro-Build'].includes(name));
if (child) console.log('Tests im Pipeline-Kind übersprungen (FLYINGSTARS_PIPELINE_CHILD=1): der äußere Lauf prüft dieselben Quellen.');
for (const [name, args, minutes] of steps) {
  console.log(name);
  try {
    const subprocess = spawn(process.execPath, args, {cwd: root, env, stdio: 'inherit', timeout: minutes * 60_000});
    const [code, signal] = await once(subprocess, 'exit');
    if (code === 0) continue;
    console.error(`${name}: ${signal ?? `Exitcode ${code}`} (Zeitlimit ${minutes} min)`);
  } catch (error) {
    console.error(error);
  }
  process.exitCode = 1;
  break;
}
