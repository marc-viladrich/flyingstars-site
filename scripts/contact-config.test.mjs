import { fileURLToPath } from 'node:url';
// Konfiguration des PHP-Kontaktformulars je Umgebung (public/api/_lib/endpoint.php, docs/hetzner-kontaktformular.md):
// Previews (preview.flyingstars.art oder ein Release unter _previews/) lesen contact.preview.php statt contact.php und
// laufen immer im Testmodus; ohne eigene Datei bleiben sie unkonfiguriert und lesen nie die Produktionswerte.
// Braucht PHP ≥ 8.4 (PHP_BIN), sonst übersprungen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PHP = process.env.PHP_BIN || 'php';
const php = spawnSync(PHP, ['-r', 'echo PHP_VERSION;'], { encoding: 'utf8' });
const skip = php.status !== 0 || !/^8\.(?:[4-9]|\d\d)/.test(php.stdout) ? `PHP ≥ 8.4 fehlt (${PHP})` : false;
const harness = fileURLToPath(new URL('./contact-php/harness.php', import.meta.url));
const call = (configFile, fn, ...args) => {
  const result = spawnSync(PHP, ['-d', 'display_errors=stderr', harness], { input: JSON.stringify({ op: 'eval', fn, args }), encoding: 'utf8', env: { ...process.env, FS_CONTACT_CONFIG: configFile } });
  if (result.status !== 0) throw Error(`PHP: ${result.stderr}${result.stdout.slice(0, 2000)}`);
  return JSON.parse(result.stdout);
};
const phpArray = (values) => `<?php\nreturn ${JSON.stringify(values).replace(/^\{/, '[').replace(/\}$/, ']').replaceAll('":', '" =>')};\n`;

const PRODUCTION_ROOT = '/usr/www/users/gbg9jya/_site/current.release-abc/';
const PREVIEW_ROOT = '/usr/www/users/gbg9jya/_previews/.r/release-launch-2026-12-20261208-123/';
const LIVE = { SMTP_HOST: 'smtp.example.test', CONTACT_TO: 'anfragen@flyingstars.example', CONTACT_TEST_MODE: 'false' };
const PREVIEW = { SMTP_HOST: 'smtp.example.test', CONTACT_TO: 'marc@example.test', CONTACT_TEST_MODE: 'false' };

const withConfigs = (files, fn) => {
  const dir = mkdtempSync(join(tmpdir(), 'fs-contact-config-'));
  try {
    for (const [name, values] of Object.entries(files)) writeFileSync(join(dir, name), phpArray(values));
    return fn(join(dir, 'contact.php'));
  } finally { rmSync(dir, { recursive: true, force: true }); }
};

test('Produktion liest contact.php unverändert, Previews contact.preview.php', { skip }, () => withConfigs({ 'contact.php': LIVE, 'contact.preview.php': PREVIEW }, (file) => {
  const preview = file.replace(/\.php$/, '.preview.php');
  assert.equal(call(file, 'config_path', { HTTP_HOST: 'flyingstars.art' }, PRODUCTION_ROOT), file);
  assert.equal(call(file, 'config_path', { HTTP_HOST: 'www.flyingstars.art' }, PRODUCTION_ROOT), file);
  assert.deepEqual(call(file, 'load_config', { HTTP_HOST: 'flyingstars.art' }, PRODUCTION_ROOT), LIVE, 'Produktion: Werte unverändert, kein erzwungener Testmodus');
  for (const host of ['preview.flyingstars.art', 'PREVIEW.flyingstars.art:443', 'preview.flyingstars.art.']) {
    assert.equal(call(file, 'config_path', { HTTP_HOST: host }, PRODUCTION_ROOT), preview, host);
  }
  // Ein Release unter _previews/ ist eine Preview, auch wenn der Host etwas anderes behauptet
  assert.equal(call(file, 'config_path', { HTTP_HOST: 'flyingstars.art' }, PREVIEW_ROOT), preview);
  assert.equal(call(file, 'config_path', { HTTP_HOST: 'preview.flyingstars.art.example' }, PRODUCTION_ROOT), file, 'nur die echte Preview-Domain');
}));

test('Previews laufen immer im Testmodus', { skip }, () => withConfigs({ 'contact.php': LIVE, 'contact.preview.php': PREVIEW }, (file) => {
  for (const [server, root] of [[{ HTTP_HOST: 'preview.flyingstars.art' }, PRODUCTION_ROOT], [{ SERVER_NAME: 'flyingstars.art' }, PREVIEW_ROOT]]) {
    const config = call(file, 'load_config', server, root);
    assert.equal(config.CONTACT_TO, PREVIEW.CONTACT_TO, 'Empfänger aus der Preview-Datei');
    assert.equal(config.CONTACT_TEST_MODE, 'true');
  }
}));

test('Preview ohne eigene Datei: unkonfiguriert, nie die Produktionswerte', { skip }, () => withConfigs({ 'contact.php': LIVE }, (file) => {
  assert.deepEqual(call(file, 'load_config', { HTTP_HOST: 'preview.flyingstars.art' }, PRODUCTION_ROOT), []);
  assert.deepEqual(call(file, 'load_config', { HTTP_HOST: 'flyingstars.art' }, PREVIEW_ROOT), []);
  assert.deepEqual(call(file, 'load_config', { HTTP_HOST: 'flyingstars.art' }, PRODUCTION_ROOT), LIVE);
}));
