// Decoder-Worker (show-clip-worker.js) im Node-Prozess: self wird nachgebildet. Aufruf: node --test src/scripts/show-clip-worker.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { decodeFsb } from './show-data-fsb.js';
import { unpackClip } from './show-data.js';
import { paceSegments } from './show-sequence-pace.mjs';

const replies = [];
globalThis.self = { postMessage: (message, transfer) => replies.push({ message, transfer }) };
await import('./show-clip-worker.js');

const ROOT = new URL('../../public/media/projekte/', import.meta.url);
const fsb = (slug, id) => { const b = readFileSync(new URL(`${slug}/showfolge/${id}.fsb`, ROOT)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };

// Die Abschnitte aus dem Worker müssen dieselben sein wie früher auf dem Hauptthread: sonst ändert sich der Takt.
test('der Worker liefert mit gaps dieselben Abschnitte wie paceSegments, für alle Szenen aller Showfolgen', () => {
  let n = 0;
  for (const slug of readdirSync(ROOT).filter((s) => existsSync(new URL(`${s}/showfolge.json`, ROOT)))) {
    const index = JSON.parse(readFileSync(new URL(`${slug}/showfolge.json`, ROOT), 'utf8'));
    for (const scene of index.scenes) {
      replies.length = 0;
      self.onmessage({ data: { id: n, buffer: fsb(slug, scene.id), gaps: scene.gaps ?? [] } });
      const { message, transfer } = replies[0];
      assert.equal(message.id, n++);
      assert.deepEqual(message.clip.pace, paceSegments(unpackClip(decodeFsb(fsb(slug, scene.id))), scene.gaps ?? []), `${slug}/${scene.id}`);
      assert.deepEqual(transfer, [message.clip.pos.buffer, message.clip.col.buffer]);
    }
  }
  assert.ok(n >= 150, `nur ${n} Szenen`);
});

test('ohne gaps keine Abschnitte (Konfigurator-Szenen)', () => {
  replies.length = 0;
  self.onmessage({ data: { id: 'x', buffer: fsb('bokkenrijders', 'b02') } });
  assert.equal(replies[0].message.clip.pace, undefined);
});
