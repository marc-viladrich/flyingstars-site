// Ausschnitte aus echten FlyingStars-Shows als Konfigurator-Motive (Marc, 02.12.2026: Drache, Dinosaurier, Tigeraugen,
// Porträts und LED-Wand aus der Frühlingsshow, Reiter, Flammen und Mond aus Bokkenrijders). Quelle: die Showspuren der
// Kundenvorschau, exportiert mit clips-export.py (Hub-Ordner flyingstars/31-shows-bokkenrijders-fruehling-2026-12-02) nach
// public/media/szenen/showclips/<id>.json. Kein Nachbau: jede Drohne spielt ihre eigene Spur aus der Show, Position und
// Farbe zwischen den Abtastpunkten linear (4 bzw. 6 je Sekunde). So bleiben Linien glatt, wie FlyingStars sie entworfen hat.
// LED-Bilder (Porträts, Augen, LED-Wand) stehen als Raster; ihr Bild entsteht aus Licht und Farbe, nicht aus Bewegung.
// Ein Ausschnitt braucht so viele Drohnen, wie die Show Spuren hat (300 bzw. 600). Mit weniger spielt die Fassung, die
// version.fallback nennt (scenes/index.js, clipOr:…), weitere Drohnen warten in Reserve.
import { sway } from '../show-motion.js';
import { unpackClip as unpack, rgbOf, sampleTrack } from '../show-data.js';

const cache = new Map();
/** Spuren je Show (Präfix der Ausschnitt-ID): so viele Drohnen braucht ein Ausschnitt, bevor er geladen ist. */
export const clipTracks = (id) => ({ fs: 300, bk: 600 })[id.split('-')[0]] ?? Infinity;
/** Lädt und entpackt einen Ausschnitt: Positionen [Bild][Spur][xyz] und Farben [Bild][Spur] als 0xRGB (4 Bit je Kanal). */
export function loadClip(id) {
  if (!cache.has(id)) cache.set(id, fetch(`/media/szenen/showclips/${id}.json`).then((r) => { if (!r.ok) throw new Error(`Showclip ${id}: HTTP ${r.status}`); return r.json(); }).then(unpack).catch((e) => { cache.delete(id); throw e; }));
  return cache.get(id);
}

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
  const { K, FC, duration, pos, col } = clip;
  // Ruheplatz jeder Drohne: ihr erster Platz im Ausschnitt; Grundfarbe: ihre erste leuchtende Farbe (dunkle Drohnen grau)
  const pts = Array.from({ length: K }, (_, j) => {
    let c = 0;
    for (let f = 0; f < FC && !c; f++) c = col[f * K + j];
    return [pos[3 * j], pos[3 * j + 1], pos[3 * j + 2], ...(c ? rgbOf(c) : [70, 70, 70])];
  });
  const [lo, hi] = clip.box;
  // Bildausschnitt: alles, was im Ausschnitt leuchtet (die Box aus dem Export), nicht die dunklen Wartepositionen
  const fitPts = [[lo[0], lo[1], lo[2]], [hi[0], hi[1], hi[2]], [lo[0], hi[1], 0], [hi[0], lo[1], 0]];
  // Position weich durch die Abtastpunkte, Farbe angehoben (show-data.js, wie die Fallstudien; Marc 02.12.: „viel zu dunkel“)
  const tmp = new Float32Array(7);
  const live = (b, j, t, o) => {
    if (!sampleTrack(clip, j, t, tmp) && tmp[6] <= 0) { o[3] = 0; return; }
    o[0] = tmp[0]; o[1] = tmp[1]; o[2] = tmp[2];
    const m = Math.max(tmp[3], tmp[4], tmp[5], 1);
    o[4] = (tmp[3] / m) * 255; o[5] = (tmp[4] / m) * 255; o[6] = (tmp[5] / m) * 255;
    o[3] = unlift((m / 255) * tmp[6]);
    if (swing) sway(o, t, swing);
  };
  return { pts, fitPts, live, original: true, hold: duration, ...(n > K ? { offstageDrones: n - K } : {}), ...(caption ? { caption } : {}), ...extra };
}

/** Builder für „showclip:<id>[+<id>…]“: ein oder mehrere Ausschnitte nacheinander als Bilder eines Motivs. */
export async function clipScene(ids, n, caption, { swing = 0 } = {}) {
  const clips = await Promise.all(ids.map(loadClip));
  return { beats: clips.map((clip, i) => clipBeat(clip, n, { caption, swing, ...(i ? { seamless: false } : {}) })) };
}
