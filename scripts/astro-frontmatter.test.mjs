// Runde 11 (16.12.2026): ChopperPeek.astro hatte keinen Frontmatter-Block. Der Editor-Build (astro-frontend-editor,
// instrument.mjs) setzt seine Marker-Importe in den Frontmatter; ohne ihn landete der Import als Text im Template und
// „tagView is not defined“ brach den Aufbau von /ueber-uns/ ab (nur im Editor, der normale Build blieb grün).
// Wächter: jede Astro-Datei beginnt mit einem Frontmatter-Block.
// Aufruf: node --test scripts/astro-frontmatter.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

test('jede .astro-Datei hat einen Frontmatter-Block (Editor-Instrumentierung braucht ihn)', () => {
  const files = execFileSync('git', ['ls-files', 'src/**/*.astro'], { encoding: 'utf8' }).split('\n').filter(Boolean);
  assert.ok(files.length > 50);
  const missing = files.filter((f) => !readFileSync(f, 'utf8').startsWith('---'));
  assert.deepEqual(missing, []);
});
