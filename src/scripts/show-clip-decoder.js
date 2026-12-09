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
// Mit { gaps } (Showfolge) liefert der Worker die Abschnitte des Highlight-Takts gleich mit (clip.pace, 09.12.2026): Die
// Analyse kostete auf dem Hauptthread beim ersten Bild eines Ausschnitts bis 80 ms (E.ON, Chromium 6× CPU). Nur der
// Ausweichweg ohne Worker rechnet sie hier, ebenfalls vor der Übergabe und nie im Frame-Callback; das Modul lädt er erst
// dann, damit es nicht im Startbündel steht.
const onMainThread = async (buffer, gaps) => {
  const clip = unpackClip(await buffer);
  if (gaps) clip.pace = (await import('./show-sequence-pace.mjs')).paceSegments(clip, gaps);
  return clip;
};

export function decodeClip(buffer, { gaps } = {}) {
  warmClipDecoder();
  if (!decoder) return onMainThread(buffer, gaps);

  return new Promise((resolve, reject) => {
    const id = nextId++;
    try {
      decoder.postMessage({ id, buffer, gaps });
      pending.set(id, { resolve, reject, fallback: () => resolve(onMainThread(buffer, gaps)) });
    } catch {
      resolve(onMainThread(buffer, gaps));
    }
  });
}
