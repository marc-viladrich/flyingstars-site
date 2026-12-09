import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decodeFsb } from './show-data-fsb.js';
import { unpackClip } from './show-data.js';
import { paceSegments } from './show-sequence-pace.mjs';

// Ersatz-Worker: zählt Starts und Nachrichten und antwortet mit einem markierten Clip (silent: antwortet nicht).
const posted = [], workers = [];
let started = 0, silent = false;
globalThis.Worker = class {
  constructor() { started++; workers.push(this); }
  postMessage(message) {
    posted.push(message);
    if (!silent) queueMicrotask(() => this.onmessage({ data: { id: message.id, clip: { fromWorker: true } } }));
  }
  terminate() {}
};

const { decodeClip, warmClipDecoder } = await import('./show-clip-decoder.js');

// Echter Ausschnitt mit Standzeiten und Dunkel (Bokkenrijders b14: Schwingung, b02: Abblenden am Anfang)
const fsb = (id) => { const b = readFileSync(new URL(`../../public/media/projekte/bokkenrijders/showfolge/${id}.fsb`, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const GAPS = [[25, 35.8]];

test('warmClipDecoder startet den Worker vor dem ersten Clip, nur einmal', () => {
  warmClipDecoder();
  warmClipDecoder();
  assert.equal(started, 1);
  assert.equal(posted.length, 0);
});

test('auch ein kleiner erster Clip entpackt im Worker, nicht auf dem Hauptthread (08.12.2026)', async () => {
  const buffer = new ArrayBuffer(1024);
  const clip = await decodeClip(buffer);
  assert.deepEqual(clip, { fromWorker: true });
  assert.equal(posted.length, 1);
  assert.equal(posted[0].buffer, buffer);
  assert.equal(posted[0].gaps, undefined);
  assert.equal(started, 1);
});

test('die Showfolge gibt scene.gaps mit, damit der Worker die Abschnitte berechnet (09.12.2026)', async () => {
  await decodeClip(new ArrayBuffer(8), { gaps: GAPS });
  assert.deepEqual(posted.at(-1).gaps, GAPS);
});

test('Worker-Absturz: offene und neue Clips entpacken auf dem Hauptthread, mit denselben Abschnitten', async () => {
  silent = true;
  const waiting = decodeClip(fsb('b14'), { gaps: GAPS });
  workers.at(-1).onerror();
  const clip = await waiting, plain = unpackClip(decodeFsb(fsb('b14')));
  assert.deepEqual(clip.pace, paceSegments(plain, GAPS));
  assert.ok(clip.pace.some((s) => s.kind === 'dark') && clip.pace.length > 1);
  const next = await decodeClip(fsb('b02'), { gaps: [] });
  assert.deepEqual(next.pace, paceSegments(unpackClip(decodeFsb(fsb('b02'))), []));
  assert.ok(next.pace.some((s) => s.stand));
  // Ohne gaps (Konfigurator-Szenen, scenes/showclip.js) keine Abschnitte
  assert.equal((await decodeClip(fsb('b02'))).pace, undefined);
});
