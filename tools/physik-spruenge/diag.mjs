// Diagnose: wo eine Show des Konfigurators die Grenzen der Physikmessung reißt (tests/helpers/physics.ts),
// je Bild, mit Licht (alpha) der springenden Drohnen. node tools/physik-spruenge/diag.mjs <anlass> <PAKET> <n> [Sekunden]
// Licht (alpha) nur, wenn der Test-Hook in show-field.js es mitschreibt (window.__showTraceAlpha, für die Diagnose am
// 09.12. lokal ergänzt, nicht eingecheckt); sonst steht dort -1. HIST=1: Überschreitungen je Viertelsekunde im Bild.
import '../../scripts/show-node-env.mjs';
const [occ, pkg, nStr, secStr, capFilter] = process.argv.slice(2);
const n = Number(nStr), seconds = Number(secStr ?? 400), fps = 60;
const noop = () => {};
const ctx2d = { setTransform: noop, clearRect: noop, drawImage: noop, beginPath: noop, arc: noop, fill: noop, fillRect: noop, createRadialGradient: () => ({ addColorStop: noop }), set globalCompositeOperation(v) {}, set globalAlpha(v) {}, set fillStyle(v) {} };
const fakeCanvas = () => ({ width: 0, height: 0, dataset: {}, getContext: () => ctx2d, getBoundingClientRect: () => ({ width: 960, height: 640 }) });
let queue = [];
Object.assign(globalThis, { window: globalThis, devicePixelRatio: 1, matchMedia: () => ({ matches: false, addEventListener: noop }),
  requestAnimationFrame: (cb) => { queue.push(cb); return queue.length; }, cancelAnimationFrame: () => { queue = []; },
  IntersectionObserver: class { constructor(cb) { this.cb = cb; } observe() { this.cb([{ isIntersecting: true }]); } } });
globalThis.document = { hidden: false, documentElement: { classList: { contains: () => false } }, addEventListener: noop, createElement: fakeCanvas };
const { createField } = await import('../../src/scripts/show-field.js');
const { buildSequence } = await import('../../src/scripts/show-scenes.js');
const { SHOW_PACKAGES } = await import('../../src/content/show-packages.ts');
const { OCCASIONS } = await import('../../src/content/show-configurator.js');
const o = OCCASIONS.find((x) => x.id === occ);
const scene = await buildSequence(o.motifs, pkg, n, undefined, occ);
const canvas = { ...fakeCanvas(), ownerDocument: { ...globalThis.document } };
const field = createField(canvas, {});
const frames = [];
let last = null, laps = 0;
window.__showTraceAlpha = true;
window.__showTrace = { push: (f) => { frames.push(f); if (last !== null && f[2] < last) laps++; last = f[2]; } };
field.show(scene, n, Math.min(1, Math.sqrt(n / SHOW_PACKAGES.ODYSSEY.base)), {});
let ms = 1000, count = 0;
while (queue.length && laps < 1 && count < seconds * fps) { const cbs = queue; queue = []; ms += 1000 / fps; count++; for (const cb of cbs) cb(ms); }
console.log(`${occ} ${pkg} ${n}: ${frames.length} Bilder, ${scene.beats.length} Beats`);
const L = { speed: Number(process.env.LIM_V ?? 2.6), accel: Number(process.env.LIM_A ?? 5.5) };
const byBeat = new Map(), hist = new Map(), beatStart = new Map();
for (const f of frames) if (!beatStart.has(f[2])) beatStart.set(f[2], f[0]);
for (let f = 2; f < frames.length; f++) {
  const [t0, p0] = frames[f - 2], [t1, p1] = frames[f - 1], [t2, p2, beat, active, leaveEnd, al] = frames[f];
  const d1 = t1 - t0, d2 = t2 - t1; if (d1 < 0.012 || d2 < 0.012 || Math.abs(d1 - d2) > 0.002) continue;
  const c = Math.floor(Math.min(p0.length, p1.length, p2.length) / 3);
  for (let i = 0; i < c; i++) {
    const k = i * 3;
    const a = [(p1[k] - p0[k]) / d1, (p1[k + 1] - p0[k + 1]) / d1, (p1[k + 2] - p0[k + 2]) / d1];
    const b = [(p2[k] - p1[k]) / d2, (p2[k + 1] - p1[k + 1]) / d2, (p2[k + 2] - p1[k + 2]) / d2];
    const sp = Math.hypot(...b), ac = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / ((d1 + d2) / 2);
    if (sp > L.speed || ac > L.accel) {
      const bt = scene.beats[beat], key = `${beat} ${bt.caption ?? bt.motif}`;
      if (capFilter && !key.includes(capFilter)) continue;
      const e = byBeat.get(key) ?? { t0: t2, t1: t2, drones: new Set(), lit: new Set(), maxSp: 0, maxAc: 0, maxAlpha: 0, worst: null, frames: new Set() };
      e.t1 = t2; e.drones.add(i); e.frames.add(f); if (al && al[i] >= 0.01) e.lit.add(i);
      e.maxAlpha = Math.max(e.maxAlpha, al ? al[i] : -1);
      if (sp > e.maxSp) { e.maxSp = sp; e.worst = { f, i, t: t2, alpha: al?.[i], active, leaveEnd, inLeave: i >= active }; }
      e.maxAc = Math.max(e.maxAc, ac); byBeat.set(key, e);
      const hk = `${beat}@${(Math.floor((t2 - beatStart.get(beat)) * 4) / 4).toFixed(2)}`; hist.set(hk, (hist.get(hk) ?? 0) + 1);
    }
  }
}
for (const [k, e] of byBeat) console.log(`Beat ${k}: t ${e.t0.toFixed(2)}–${e.t1.toFixed(2)}, ${e.drones.size} Drohnen (${e.lit.size} mit Licht), ${e.frames.size} Bilder, v ${e.maxSp.toFixed(2)} a ${e.maxAc.toFixed(1)}, max alpha ${e.maxAlpha.toFixed(2)}, schlimmste ${JSON.stringify(e.worst)}`);
if (process.env.HIST) console.log([...hist].map(([k, v]) => `${k}:${v}`).join('  '));
if (process.env.DUMP) { const fs = await import('node:fs'); fs.writeFileSync(process.env.DUMP, JSON.stringify({ beats: scene.beats.map((b) => b.caption ?? b.motif), frames })); }
