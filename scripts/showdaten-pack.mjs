#!/usr/bin/env node
// Nach dem Export: node scripts/showdaten-pack.mjs [Ausschnitt.json …]
// Ohne Pfade werden alle Ausschnitte unter public/media/{projekte/*/showfolge,szenen/showclips} gepackt.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { globSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeFsb, encodeFsb } from '../src/scripts/show-data-fsb.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const paths = args.length ? args : globSync([
  'public/media/projekte/*/showfolge/*.json',
  'public/media/szenen/showclips/*.json',
], { cwd: root }).map((path) => join(root, path));

for (const path of paths) {
  if (!path.endsWith('.json')) throw new Error(`JSON-Ausschnitt erwartet: ${path}`);
  const { p, c, ...header } = JSON.parse(readFileSync(path, 'utf8'));
  if (!Array.isArray(p) || !Array.isArray(c)) throw new Error(`Positions- oder Farbstream fehlt: ${path}`);
  const packed = encodeFsb({ ...header, p, c });
  const { p: decodedP, c: decodedC, ...decodedHeader } = decodeFsb(packed);
  assert.deepEqual(decodedHeader, header, path);
  assert.deepEqual(Array.from(decodedP), p, path);
  assert.deepEqual(Array.from(decodedC), c, path);

  const dest = path.replace(/\.json$/, '.fsb');
  const temp = `${dest}.${randomUUID()}.tmp`;
  writeFileSync(temp, packed, { flag: 'wx' });
  try {
    renameSync(temp, dest);
  } catch (error) {
    unlinkSync(temp);
    throw error;
  }
  unlinkSync(path);
  console.log(dest, packed.length, 'Bytes');
}
