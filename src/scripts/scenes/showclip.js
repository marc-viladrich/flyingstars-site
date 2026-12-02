// Ausschnitte aus echten FlyingStars-Shows als Konfigurator-Motive (Marc, 02.12.2026: Drache, Dinosaurier, Tigeraugen,
// Porträts und LED-Wand aus der Frühlingsshow, Reiter, Flammen und Mond aus Bokkenrijders). Quelle: die Showspuren der
// Kundenvorschau, exportiert mit clips-export.py (Hub-Ordner flyingstars/31-shows-bokkenrijders-fruehling-2026-12-02) nach
// public/media/szenen/showclips/<id>.json. Kein Nachbau: jede Drohne spielt ihre eigene Spur aus der Show, Position und
// Farbe zwischen den Abtastpunkten linear (4 bzw. 6 je Sekunde). So bleiben Linien glatt, wie FlyingStars sie entworfen hat.
// LED-Bilder (Porträts, Augen, LED-Wand) stehen als Raster; ihr Bild entsteht aus Licht und Farbe, nicht aus Bewegung.
// Ein Ausschnitt braucht so viele Drohnen, wie die Show Spuren hat (300 bzw. 600). Mit weniger spielt die Fassung, die
// version.fallback nennt (scenes/index.js, clipOr:…), weitere Drohnen warten in Reserve.
import { sway } from '../show-motion.js';

const cache = new Map();
/** Spuren je Show (Präfix der Ausschnitt-ID): so viele Drohnen braucht ein Ausschnitt, bevor er geladen ist. */
export const clipTracks = (id) => ({ fs: 300, bk: 600 })[id.split('-')[0]] ?? Infinity;
/** Lädt und entpackt einen Ausschnitt: Positionen [Bild][Spur][xyz] und Farben [Bild][Spur] als 0xRGB (4 Bit je Kanal). */
export function loadClip(id) {
  if (!cache.has(id)) cache.set(id, fetch(`/media/szenen/showclips/${id}.json`).then((r) => { if (!r.ok) throw new Error(`Showclip ${id}: HTTP ${r.status}`); return r.json(); }).then(unpack).catch((e) => { cache.delete(id); throw e; }));
  return cache.get(id);
}

function unpack(d) {
  const K = d.tracks, FP = d.p.length / (3 * K), FC = d.c.length / K;
  const pos = new Float32Array(d.p.length), col = new Int32Array(d.c.length);
  // Ab dem zweiten Bild stehen nur Änderungen (clips-export.py)
  for (let i = 0; i < d.p.length; i++) pos[i] = i < 3 * K ? d.p[i] : pos[i - 3 * K] + d.p[i];
  for (let i = 0; i < d.c.length; i++) col[i] = i < K ? d.c[i] : col[i - K] + d.c[i];
  for (let i = 0; i < pos.length; i++) pos[i] /= d.q;
  return { id: d.id, K, FP, FC, posFps: d.posFps, colFps: d.colFps, duration: d.duration, box: d.box.map((p) => p.map((v) => v / d.q)), pos, col };
}

const rgbOf = (c) => [((c >> 8) & 15) * 17, ((c >> 4) & 15) * 17, (c & 15) * 17];
/**
 * LED-Bilder leben von Helligkeitsstufen. Der Konfigurator zeichnet Farbe voll und Helligkeit über live[3], und lift()
 * (show-tempo.js) hebt 0,2–0,6 an. Darum: Farbe auf volle Sättigung bringen, Helligkeit getrennt, und so vorverzerren, dass
 * nach lift() die Helligkeit der Show herauskommt.
 */
function unlift(L) {
  if (L <= 0.2 || L >= 1) return L;
  const y = (L - 0.2) / 0.8, u = 0.5 - Math.sin(Math.asin(1 - 2 * y) / 3);
  return 0.2 + 0.4 * u;
}

/**
 * Ein Bild aus dem Ausschnitt. n ≥ clip.K. Optionen: caption, hold (Standard: Länge des Ausschnitts), swing (Schwenk der
 * Bühne in rad, nur bei räumlichen Bildern sinnvoll; LED-Raster stehen still).
 */
export function clipBeat(clip, n, { caption, swing = 0, ...extra } = {}) {
  const { K, FP, FC, posFps, colFps, duration, pos, col } = clip;
  // Ruheplatz jeder Drohne: ihr erster Platz im Ausschnitt; Grundfarbe: ihre erste leuchtende Farbe (dunkle Drohnen grau)
  const pts = Array.from({ length: K }, (_, j) => {
    let c = 0;
    for (let f = 0; f < FC && !c; f++) c = col[f * K + j];
    return [pos[3 * j], pos[3 * j + 1], pos[3 * j + 2], ...(c ? rgbOf(c) : [70, 70, 70])];
  });
  const [lo, hi] = clip.box;
  // Bildausschnitt: alles, was im Ausschnitt leuchtet (die Box aus dem Export), nicht die dunklen Wartepositionen
  const fitPts = [[lo[0], lo[1], lo[2]], [hi[0], hi[1], hi[2]], [lo[0], hi[1], 0], [hi[0], lo[1], 0]];
  const live = (b, j, t, o) => {
    const tt = Math.max(0, Math.min(duration, t));
    const fp = Math.min(FP - 1.001, tt * posFps), a = Math.floor(fp), u = fp - a, i0 = 3 * (a * K + j), i1 = i0 + 3 * K;
    o[0] = pos[i0] + (pos[i1] - pos[i0]) * u; o[1] = pos[i0 + 1] + (pos[i1 + 1] - pos[i0 + 1]) * u; o[2] = pos[i0 + 2] + (pos[i1 + 2] - pos[i0 + 2]) * u;
    const fc = Math.min(FC - 1.001, tt * colFps), c = Math.floor(fc), w = fc - c, c0 = col[c * K + j], c1 = col[(c + 1) * K + j];
    if (!c0 && !c1) { o[3] = 0; return; }
    // An- und Ausgehen weich über die Zwischenzeit; sonst Farbe überblenden
    const p0 = c0 ? rgbOf(c0) : rgbOf(c1), p1 = c1 ? rgbOf(c1) : p0;
    const r = p0[0] + (p1[0] - p0[0]) * w, g = p0[1] + (p1[1] - p0[1]) * w, bl = p0[2] + (p1[2] - p0[2]) * w, m = Math.max(r, g, bl, 1);
    o[4] = (r / m) * 255; o[5] = (g / m) * 255; o[6] = (bl / m) * 255;
    o[3] = unlift((m / 255) * (!c0 ? w : !c1 ? 1 - w : 1));
    if (swing) sway(o, t, swing);
  };
  return { pts, fitPts, live, hold: duration, ...(n > K ? { offstageDrones: n - K } : {}), ...(caption ? { caption } : {}), ...extra };
}

/** Builder für „showclip:<id>[+<id>…]“: ein oder mehrere Ausschnitte nacheinander als Bilder eines Motivs. */
export async function clipScene(ids, n, caption, { swing = 0 } = {}) {
  const clips = await Promise.all(ids.map(loadClip));
  return { beats: clips.map((clip, i) => clipBeat(clip, n, { caption, swing, ...(i ? { seamless: false } : {}) })) };
}
