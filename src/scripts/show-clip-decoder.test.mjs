import { test } from 'node:test';
import assert from 'node:assert/strict';

// Ersatz-Worker: zählt Starts und Nachrichten und antwortet mit einem markierten Clip.
const posted = [];
let started = 0;
globalThis.Worker = class {
  constructor() { started++; }
  postMessage(message) {
    posted.push(message);
    queueMicrotask(() => this.onmessage({ data: { id: message.id, clip: { fromWorker: true } } }));
  }
  terminate() {}
};

const { decodeClip, warmClipDecoder } = await import('./show-clip-decoder.js');

test('warmClipDecoder startet den Worker vor dem ersten Clip, nur einmal', () => {
  warmClipDecoder();
  warmClipDecoder();
  assert.equal(started, 1);
  assert.equal(posted.length, 0);
});

test('auch ein kleiner erster Clip entpackt im Worker, nicht auf dem Hauptthread (08.12.2026)', async () => {
  const buffer = new ArrayBuffer(1024);
  const clip = await decodeClip(buffer, { inline: true });
  assert.deepEqual(clip, { fromWorker: true });
  assert.equal(posted.length, 1);
  assert.equal(posted[0].buffer, buffer);
  assert.equal(started, 1);
});
