import { orbit, galaxyColours } from './galaxy-motion.js';
// Ausschnitte aus echten FlyingStars-Shows als Konfigurator-Motive (Marc, 02.12.2026: Drache, Dinosaurier, Tigeraugen,
// Porträts und LED-Wand aus der Frühlingsshow, Reiter, Flammen und Mond aus Bokkenrijders). Quelle: die Showspuren der
// Kundenvorschau, exportiert mit clips-export.py (Hub-Ordner flyingstars/31-shows-bokkenrijders-fruehling-2026-12-02) nach
// public/media/szenen/showclips/<id>.fsb. Kein Nachbau: jede Drohne spielt ihre eigene Spur aus der Show, Position und
// Farbe zwischen den Abtastpunkten linear (4 bzw. 6 je Sekunde). So bleiben Linien glatt, wie FlyingStars sie entworfen hat.
// LED-Bilder (Porträts, Augen, LED-Wand) stehen als Raster; ihr Bild entsteht aus Licht und Farbe, nicht aus Bewegung.
// Ein Ausschnitt braucht so viele Drohnen, wie die Show Spuren hat (300 bzw. 600). Mit weniger spielt die Fassung, die
// version.fallback nennt (scenes/index.js, clipOr:…), weitere Drohnen warten in Reserve.
import { sway, yaw } from '../show-motion.js';
import { createTrackSampler, rgbOf } from '../show-data.js';
import { decodeClip } from '../show-clip-decoder.js';

const cache = new Map();
/** Spuren je Show (Präfix der Ausschnitt-ID): so viele Drohnen braucht ein Ausschnitt, bevor er geladen ist. */
// fe: Frühlingsfest Essen (Nachbau, nur die 198 leuchtenden Spuren, scripts/showclip-compact.mjs)
const counts = { 'fe-auge': 220, 'ahk-handschlag': 120, 'ahk-handschlag-100': 100 };
const showCounts = { fs: 300, bk: 600, fe: 198, wh: 80, st: 702 };
/** Referenz-Ausschnitte, die direkt aus einer Fallstudien-Showfolge geladen werden (ohne doppelte Binärdatei). */
const clipUrls = {
  'fe-auge': '/media/projekte/fruehlingsfest-essen/showfolge/f08.fsb',
  'st-wal': '/media/projekte/statia-oranjestad/showfolge/s05.fsb',
  'st-delfin-qualle': '/media/projekte/statia-oranjestad/showfolge/s04.fsb',
  'st-vogelflug': '/media/projekte/statia-oranjestad/showfolge/s08.fsb',
};
/** Standard-Ausschnittsfenster für Referenzen, die aus längeren Showfolgen stammen. */
const clipDefaults = {
  'bk-totenkopf': { speed: 2.2, brightness: 1.15 },
  'st-wal': { offset: 17, speed: 2.2, hold: 13.5, brightness: 1.15 },
  'st-delfin-qualle': { offset: 18, speed: 2.2, hold: 14, brightness: 1.15 },
  'st-vogelflug': { offset: 8, speed: 2.2, hold: 14, brightness: 1.15 },
};
export const clipTracks = (id) => counts[id] ?? showCounts[id.split('-')[0]] ?? Infinity;
/** Lädt und entpackt einen Ausschnitt: Positionen [Bild][Spur][xyz] und Farben [Bild][Spur] als 0xRGB (4 Bit je Kanal). */
export function loadClip(id) {
  const url = clipUrls[id] ?? `/media/szenen/showclips/${id}.fsb`;
  if (!cache.has(id)) cache.set(id, fetch(url).then((r) => { if (!r.ok) throw new Error(`Showclip ${id}: HTTP ${r.status}`); return r.arrayBuffer(); }).then((buf) => decodeClip(buf)).catch((e) => { cache.delete(id); throw e; }));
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
 * Ein Bild aus dem Ausschnitt. n ≥ clip.K. Optionen: caption, hold (Standard: Länge des Ausschnitts), speed (gleichmäßiges Wiedergabetempo), swing (Schwenk der
 * Bühne in rad), hover (der gerade Flug der Show wird zu ruhigem Schweben wie unser Kolibri; Marc, Runde 4: „viel zu
 * geradlinig … nicht lebendig“, Runde 5: „viel smoother and more tasteful“), sweep (ein Lichtlauf zieht schräg über ein LED-Bild; Marc, Runde 4: bei
 * den Porträts „mehr von der Helligkeit“).
 */
export function clipBeat(clip, n, { caption, swing = 0, hover = false, sweep = false, hold, offset = 0, speed = 1, brightness = 1, ...extra } = {}) {
  const { K, FP, FC, duration, pos, col, posFps, colFps } = clip;
  const f0Pos = Math.min(FP - 1, Math.max(0, Math.round(offset * posFps)));
  const f0Col = Math.min(FC - 1, Math.max(0, Math.round(offset * colFps)));
  // Ruheplatz jeder Drohne: ihr erster Platz ab offset; Grundfarbe: ihre erste leuchtende Farbe ab offset
  const pts = Array.from({ length: K }, (_, j) => {
    let c = 0;
    for (let f = f0Col; f < FC && !c; f++) c = col[f * K + j];
    if (!c) for (let f = 0; f < FC && !c; f++) c = col[f * K + j];
    const idx = 3 * (f0Pos * K + j);
    return [pos[idx], pos[idx + 1], pos[idx + 2], ...(c ? rgbOf(c) : [70, 70, 70])];
  });
  let [lo, hi] = clip.box;
  const activeHold = hold ?? Math.max(1, (duration - offset) / speed);
  // Bei einem Teilfenster (offset > 0) die echte Bounding-Box der leuchtenden Drohnen im Fenster messen, damit das Motiv mittig sitzt
  if (offset > 0) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (let s = 0; s <= 6; s++) {
      const ts = Math.min(duration, offset + (activeHold * speed * s) / 6);
      const fp = Math.min(FP - 1, Math.max(0, Math.round(ts * posFps)));
      const fc = Math.min(FC - 1, Math.max(0, Math.round(ts * colFps)));
      for (let j = 0; j < K; j++) {
        if (!col[fc * K + j]) continue;
        const idx = 3 * (fp * K + j);
        const x = pos[idx], y = pos[idx + 1], z = pos[idx + 2];
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
    }
    if (Number.isFinite(x0)) { lo = [x0, y0, z0]; hi = [x1, y1, z1]; }
  }
  // Bildausschnitt: alles, was im Ausschnitt leuchtet (die Box aus dem Export), nicht die dunklen Wartepositionen
  const fitPts = [[lo[0], lo[1], lo[2]], [hi[0], hi[1], hi[2]], [lo[0], hi[1], 0], [hi[0], lo[1], 0]];
  // Schweben: Mittelpunkt der leuchtenden Drohnen je Bild; sein Weg wird abgezogen und durch ein Schweben ersetzt
  let drift = null;
  if (hover) {
    drift = new Float32Array(FP * 2);
    for (let f = 0; f < FP; f++) {
      const fc = Math.min(FC - 1, Math.round((f / posFps) * colFps));
      let x = 0, y = 0, m = 0;
      for (let j = 0; j < K; j++) if (col[fc * K + j]) { x += pos[3 * (f * K + j)]; y += pos[3 * (f * K + j) + 1]; m++; }
      drift[2 * f] = m ? x / m : 0; drift[2 * f + 1] = m ? y / m : 0;
    }
    const mid = Math.floor(FP / 2), mx = drift[2 * mid], my = drift[2 * mid + 1];
    for (let f = 0; f < FP; f++) { drift[2 * f] -= mx; drift[2 * f + 1] -= my; }
  }
  // Position weich durch die Abtastpunkte, Farbe angehoben (show-data.js, wie die Fallstudien; Marc 02.12.: „viel zu dunkel“)
  const tmp = new Float32Array(7), sample = createTrackSampler(clip);
  // The original galaxy alternately blanks and reassigns tracks. Anchor
  // each star to the fully illuminated first frame for one continuous orbit.
  const galaxy = clip.id === 'fs-galaxie' ? galaxyColours(clip) : null;
  const live = (b, j, t, o) => {
    if (galaxy) {
      orbit(o, t, 0, 0, 1, -1);
      galaxy(offset + t * speed, j, o);
      return;
    }
    const sourceTime = offset + t * speed;
    // Auch dunkel fliegt jede Drohne ihre Spur weiter (Position immer aus der Show): Ohne das stand sie dunkel an ihrem
    // Ruheplatz und sprang beim Aufleuchten in einem Bild an ihren Platz in der Spur (Galaxie, LED-Raster: bis 28 Einheiten/s).
    const lit = sample(sourceTime, j, tmp) || tmp[6] > 0;
    o[0] = tmp[0]; o[1] = tmp[1]; o[2] = tmp[2];
    if (!lit) { o[3] = 0; placeAt(o, sourceTime, t); return; }
    const m = Math.max(tmp[3], tmp[4], tmp[5], 1);
    o[4] = (tmp[3] / m) * 255; o[5] = (tmp[4] / m) * 255; o[6] = (tmp[5] / m) * 255;
    let L = (m / 255) * tmp[6];
    if (sweep) {
      // schräger Lichtlauf alle 3,2 s, dazwischen ruht das Bild etwas gedämpft
      const ph = ((t % 3.2) / 3.2) * 3.4 - 1.7, d = (o[0] * 0.8 + o[1] * 0.6) - ph;
      L = Math.min(1, L * (0.82 + 0.45 * Math.exp(-((d / 0.22) ** 2))));
    }
    o[3] = unlift(Math.min(1, L * brightness));
    placeAt(o, sourceTime, t);
  };
  // Schweben und Schwenk gelten für jede Drohne, ob hell oder dunkel, sonst springt sie beim Aufleuchten um den Versatz
  const placeAt = (o, sourceTime, t) => {
    if (drift) {
      const f = Math.min(FP - 1, Math.max(0, sourceTime * posFps)), a = Math.min(FP - 2, Math.floor(f)), u = f - a;
      o[0] -= drift[2 * a] + (drift[2 * a + 2] - drift[2 * a]) * u; o[1] -= drift[2 * a + 1] + (drift[2 * a + 3] - drift[2 * a + 1]) * u;
      // ruhiges Schweben wie hummingbird3d (scenes/natur.js): langsam auf und ab, sanftes Drehen. Runde 5 (Marc: die erste
      // Fassung mit Ausfallschritten war „mega hektisch … viel smoother and more tasteful“)
      o[1] += 0.03 * Math.sin((t * Math.PI * 2) / 3.4);
      yaw(o, 0.14 * Math.sin((t * Math.PI * 2) / 12), 0, 0);
    }
    // Publikumsperspektiven wie Statia Day enthalten bereits den Blickwinkel. Ein Schwenk
    // dreht dort nur die Bildebene um den Weltursprung und zieht das Motiv zur Seite.
    if (swing && !clip.is2d) sway(o, t, swing);
  };
  return { pts, fitPts, live, original: true, hold: activeHold, ...(n > K ? { offstageDrones: n - K } : {}), ...(caption ? { caption } : {}), ...extra };
}

/** Builder für „showclip:<id>[+<id>…]“: ein oder mehrere Ausschnitte nacheinander als Bilder eines Motivs. */
export async function clipScene(ids, n, caption, opts = {}) {
  const clips = await Promise.all(ids.map(loadClip));
  return { beats: clips.map((clip, i) => clipBeat(clip, n, { caption, ...(clipDefaults[ids[i]] ?? {}), ...opts, ...(i ? { seamless: false } : {}) })) };
}

/** Optionen hinter „showclip:<ids>:“, durch Komma getrennt: swing, turn, hover, sweep, hold=6, speed=2.5, brightness=1.18. */
export function clipOptions(text = '') {
  const o = {};
  for (const part of text.split(',').filter(Boolean)) {
    if (part === 'swing') o.swing = 0.22;
    else if (part === 'turn') o.swing = 0.34;
    else if (part === 'hover') o.hover = true;
    else if (part === 'sweep') o.sweep = true;
    else if (part.startsWith('hold=')) o.hold = Number(part.slice(5));
    else if (part.startsWith('offset=')) {
      const value = Number(part.slice(7));
      if (!Number.isFinite(value) || value < 0) throw new Error(`Showclip: ungültiger Wert ${part}`);
      o.offset = value;
    }
    else if (part.startsWith('speed=') || part.startsWith('brightness=')) {
      const [key, raw] = part.split('=');
      const value = Number(raw);
      if (!Number.isFinite(value) || value <= 0 || part !== key + '=' + raw) throw new Error(`Showclip: ungültiger Wert ${part}`);
      o[key] = value;
    }
    else throw new Error(`Showclip: unbekannte Option ${part}`);
  }
  return o;
}
