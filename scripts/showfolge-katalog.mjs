#!/usr/bin/env node
// Showfolge aus Katalogmotiven, für Fallstudien ohne Showdatei (Marc 07.12.2026 zur Hochzeit Recklinghausen: „aus dem Katalog
// nachbauen, die Formen sind nicht komplex“). Jedes Motiv ist die Szene des Konfigurators (scenes/catalog.js, Paket HORIZON:
// Katalogpunkte mit der Bewegung aus den FlyingStars-Clips, z. B. Atmen beim Doppelherz), abgetastet in Format 3 wie
// showfolge-qr.mjs. Die Motive folgen nicht aufeinander (from/to mit Lücke): der Player überblendet über die Wolke.
// Kartenbild: Leuchtpunkte auf Schwarz wie showfolge-export.py (thumb), hier mit sharp gerendert.
// Aufruf: node scripts/showfolge-katalog.mjs <slug>; danach node scripts/showdaten-pack.mjs public/media/projekte/<slug>/showfolge/*.json
import './show-node-env.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
const { catalogScene } = await import('../src/scripts/scenes/catalog.js');
const { textScene } = await import('../src/scripts/scenes/text.js');

const SHOWS = {
  // Setlist laut FlyingStars: Taube, Ringe und Herzen, Initialen des Brautpaars; 150 Drohnen (project-facts.json)
  'hochzeit-recklinghausen': { n: 150, scenes: [
    // Reihenfolge wie im Showfilm (YouTube-Storyboard WRoA4dbs88w, 07.12.2026): Brautpaar im Herz, Namen, Unendlich-Zeichen,
    // Ringe mit Diamant, zwei Blüten, Ballons, Gläser. Ausgelassen: Herz mit Pfeil, zwei Tauben, Feuerwerk (kein Katalogmotiv,
    // kein scharfes Bild). Brautpaar und Ringe: Lichtpunkte aus den Fotos der Show (39-hochzeit-recklinghausen/foto-punkte.py)
    { id: 'h01', points: 'brautpaar-herz', duration: 8, still: 3 },
    // Namen ohne Schmuck: Paket SPARK schreibt nur die Schrift, mit allen Drohnen. Im Film Schreibschrift auf drei Zeilen; die
    // Schreibschrift des Konfigurators ist bei 150 Drohnen (~10 je Buchstabe) unlesbar, die Einstrich-Druckschrift nicht
    { id: 'h02', text: { value: 'Veronika + Felix', style: 'print', occasion: 'hochzeit' }, pkg: 'SPARK', duration: 9, still: 7 },
    { id: 'h03', key: 'unendlich', duration: 8, still: 3 },
    { id: 'h04', points: 'ringe-diamant', duration: 8, still: 3 },
    { id: 'h05', key: 'blueten', duration: 9, still: 4 },
    { id: 'h06', key: 'ballons', duration: 8, still: 3 },
    { id: 'h07', key: 'anstossen', duration: 8, still: 4 },
  ] },
};

const POS_FPS = 5, COL_FPS = 8, Q = 1000, BITS = 6, THUMB = 240, GAP = 4;
const slug = process.argv[2], show = SHOWS[slug];
if (!show) throw new Error(`Show unbekannt: ${slug} (bekannt: ${Object.keys(SHOWS).join(', ')})`);
const dir = new URL(`../public/media/projekte/${slug}/`, import.meta.url);
mkdirSync(new URL('showfolge/', dir), { recursive: true });

// Punkte aus einem Foto der Show ([x, y, r, g, b], längste Seite 2): stehen still, ein feiner Schein läuft quer darüber
// (wie das Profil shimmer der Katalogmotive), übrige Drohnen bleiben dunkel
function photoBeat(name, n) {
  const pts = JSON.parse(readFileSync(new URL(`showfolge-katalog/${slug}/${name}.json`, import.meta.url), 'utf8')).points;
  if (pts.length > n) throw new Error(`${name}: ${pts.length} Punkte, nur ${n} Drohnen`);
  const all = [...pts.map(([x, y, r, g, b]) => [x, y, 0, r, g, b]), ...Array.from({ length: n - pts.length }, () => [0, 0, 0, 0, 0, 0])];
  return { pts: all, live: (p, j, t, o) => { o[3] = j < pts.length ? 0.8 + 0.2 * (0.5 + 0.5 * Math.sin(1.6 * t - 3 * p[0] - 1.5 * p[1])) : 0; } };
}

async function sample(s, n, duration) {
  const beat = s.points ? photoBeat(s.points, n) : (s.text ? await textScene(n, '', s.text, s.pkg ?? 'HORIZON') : await catalogScene(s.key, 'HORIZON', n, '')).beats[0];
  const o = [0, 0, 0, 1, NaN, 0, 0];
  const at = (j, t) => {
    const p = beat.pts[j]; o[0] = p[0]; o[1] = p[1]; o[2] = p[2] || 0; o[3] = 1; o[4] = NaN;
    beat.live?.(p, j, t, o);
    const rgb = Number.isFinite(o[4]) ? [o[4], o[5], o[6]] : [p[3], p[4], p[5]], a = Math.max(0, Math.min(1, o[3]));
    return { x: o[0], y: o[1], z: o[2], c: rgb.map((v) => Math.round(Math.min(255, v * a))) };
  };
  const FP = duration * POS_FPS + 1, FC = duration * COL_FPS + 1, K = beat.pts.length;
  const P = [], C = [];
  for (let f = 0; f < FP; f++) P.push(Array.from({ length: K }, (_, j) => at(j, f / POS_FPS)));
  for (let f = 0; f < FC; f++) C.push(Array.from({ length: K }, (_, j) => at(j, f / COL_FPS).c));
  return { P, C, K, FP, FC };
}

function encode(id, { P, C, K, FP, FC }, duration) {
  // Einpassen: leuchtende Punkte, längste Seite 2, Mitte 0
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  P.forEach((fr, f) => fr.forEach((q, j) => { if (Math.max(...C[Math.min(FC - 1, Math.round((f / POS_FPS) * COL_FPS))][j]) > 6) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); } }));
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, k = 2 / Math.max(x1 - x0, y1 - y0);
  const q = P.map((fr) => fr.flatMap((p) => [Math.round((p.x - cx) * k * Q), Math.round((p.y - cy) * k * Q), Math.round(p.z * k * Q)]));
  const p = [...q[0], ...q[1].map((v, i) => v - q[0][i])];
  for (let f = 2; f < FP; f++) for (let i = 0; i < q[f].length; i++) p.push(q[f][i] - 2 * q[f - 1][i] + q[f - 2][i]);
  const packed = C.map((fr) => fr.map(([r, g, b]) => (Math.max(r, g, b) <= 6 ? 0 : ((r >> (8 - BITS)) << (2 * BITS)) | ((g >> (8 - BITS)) << BITS) | (b >> (8 - BITS)))));
  const c = [...packed[0]];
  for (let f = 1; f < FC; f++) for (let j = 0; j < K; j++) c.push(packed[f][j] - packed[f - 1][j]);
  const box = [[Math.round((x0 - cx) * k * Q), Math.round((y0 - cy) * k * Q), 0], [Math.round((x1 - cx) * k * Q), Math.round((y1 - cy) * k * Q), 0]];
  const lit = Math.max(...packed.map((fr) => fr.filter(Boolean).length));
  return { id, fmt: 3, tracks: K, q: Q, bits: BITS, posFps: POS_FPS, colFps: COL_FPS, duration, box, lit, p, c };
}

// Kartenbild beim Standbild t: Punkte mit Schein auf Schwarz, wie thumb() in showfolge-export.py
async function thumb({ P, C }, t, file) {
  const fp = P[Math.round(t * POS_FPS)], fc = C[Math.round(t * COL_FPS)];
  const pts = fp.map((q, j) => [q.x, q.y, fc[j]]).filter(([, , c]) => Math.max(...c) > 8);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const lo = [Math.min(...xs), Math.min(...ys)], hi = [Math.max(...xs), Math.max(...ys)];
  const k = (THUMB * 0.84) / Math.max(hi[0] - lo[0], hi[1] - lo[1]);
  const cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2, S = 2;
  const spacing = Math.sqrt((Math.max(hi[0] - lo[0], 1e-3) * Math.max(hi[1] - lo[1], 1e-3)) / pts.length) * k;
  const r = Math.max(1.1, Math.min(3.2, spacing * 0.2)) * S;
  const dot = (rad, f) => pts.map(([x, y, c]) => `<circle cx="${((THUMB / 2 + (x - cx) * k) * S).toFixed(1)}" cy="${((THUMB / 2 - (y - cy) * k) * S).toFixed(1)}" r="${rad.toFixed(2)}" fill="rgb(${c.map(f).join(',')})"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${THUMB * S}" height="${THUMB * S}"><defs><filter id="g"><feGaussianBlur stdDeviation="${3 * S}"/></filter></defs><rect width="100%" height="100%" fill="rgb(8,7,6)"/><g filter="url(#g)" style="mix-blend-mode:screen">${dot(r * 2.6, (v) => Math.round(v * 0.35))}</g>${dot(r, (v) => Math.min(255, v + 20))}</svg>`;
  await sharp(Buffer.from(svg)).resize(THUMB, THUMB, { kernel: 'lanczos3' }).webp({ quality: 78, effort: 6 }).toFile(file.pathname);
}

const index = { source: 'reconstruction', tracks: show.n, speed: 1, scenes: [] };
let t0 = 0;
for (const s of show.scenes) {
  const data = await sample(s, show.n, s.duration);
  const clip = encode(s.id, data, s.duration);
  writeFileSync(new URL(`showfolge/${s.id}.json`, dir), JSON.stringify(clip));
  await thumb(data, s.still, new URL(`showfolge/${s.id}.webp`, dir));
  // Lücke zwischen to und dem nächsten from: der Player fliegt über die Wolke zum nächsten Motiv
  index.scenes.push({ id: s.id, from: t0, to: t0 + s.duration, duration: s.duration, still: s.still });
  t0 += s.duration + GAP;
  console.log(s.id, s.key ?? s.points ?? s.text.value, data.K, 'Spuren', clip.lit, 'leuchtend');
}
writeFileSync(new URL('showfolge.json', dir), JSON.stringify(index));
