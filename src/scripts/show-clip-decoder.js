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

/** Startet den Worker, bevor der erste Clip geladen ist: Sein Kaltstart läuft parallel zum Download, nicht danach. */
export function warmClipDecoder() {
  if (decoder === undefined) decoder = startDecoder();
}

// Jeder Clip entpackt im Worker, auch der erste einer Bühne (08.12.2026). Vorher entpackte der erste Clip bis 256 KB
// direkt auf dem Hauptthread, um den Kaltstart des Workers zu sparen; das war der längste Frame der Fallstudien
// (Chromium-LoAF „Response.arrayBuffer.then“, je Aufruf der Bokkenrijders-Fallstudie rund 77 ms bei 4× und
// 105–115 ms bei 6× CPU-Drossel). Den Kaltstart
// fängt warmClipDecoder() ab. Der Puffer wird kopiert, nicht übertragen: Die Kopie kostet unter 0,1 ms (400 KB), und nur
// so kann der Ausweichweg nach einem Worker-Absturz den Clip noch auf dem Hauptthread entpacken.
export function decodeClip(buffer) {
  warmClipDecoder();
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
