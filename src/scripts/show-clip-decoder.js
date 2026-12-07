import { unpackClip } from './show-data.js';

let decoder;
let nextId = 0;
const pending = new Map();

function stopDecoder() {
  decoder?.terminate();
  decoder = null;
  for (const { fallback } of pending.values()) fallback();
  pending.clear();
}

function startDecoder() {
  try {
    const worker = new Worker(new URL('./show-clip-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { id, clip, error } }) => {
      const job = pending.get(id);
      if (!job) return;
      pending.delete(id);
      if (error !== undefined) job.reject(new Error(error));
      else job.resolve(clip);
    };
    worker.onerror = stopDecoder;
    worker.onmessageerror = stopDecoder;
    return worker;
  } catch {
    return null;
  }
}

// Beim ersten Bild vor Start der Render-Schleife darf ein kleiner FSB-v2-Clip direkt entpacken (kein Worker-Kaltstart).
// Alle nachgeladenen Clips während der Wiedergabe laufen immer im Worker, damit kein Frame ruckelt.
const INLINE_DECODE_MAX_BYTES = 256 * 1024;

export function decodeClip(buffer, { inline = false } = {}) {
  if (inline && buffer && buffer.byteLength <= INLINE_DECODE_MAX_BYTES) {
    return Promise.resolve(unpackClip(buffer));
  }
  if (decoder === undefined) decoder = startDecoder();
  if (!decoder) return unpackClip(buffer);

  return new Promise((resolve, reject) => {
    const id = nextId++;
    try {
      decoder.postMessage({ id, buffer });
      pending.set(id, {
        resolve,
        reject,
        fallback: () => resolve(Promise.resolve(buffer).then(unpackClip)),
      });
    } catch {
      resolve(Promise.resolve(buffer).then(unpackClip));
    }
  });
}
