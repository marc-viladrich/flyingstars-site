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

// fetch() bleibt im Dokument und kann dadurch den Preload verwenden. Die komprimierten Daten bleiben
// für den Fallback verfügbar. Der Worker gibt die größeren, entpackten Arrays ohne Kopie zurück.
export function decodeClip(buffer) {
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
