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
const { builders: weddingBuilders } = await import('../src/scripts/scenes/hochzeit.js');
const { unpackClip, sampleTrack } = await import('../src/scripts/show-data.js');
// Archivausschnitte (Webformat v1 aus den FlyingStars-Showdateien, exportiert mit archiv-export.py im Hub-Ordner
// 38-showarchiv-showfolgen) liegen nicht im Repo: FS_ARCHIV_CLIPS=<Ordner mit <name>.json>
const ARCHIV = process.env.FS_ARCHIV_CLIPS;

const SHOWS = {
  // Setlist laut FlyingStars: Taube, Ringe und Herzen, Initialen des Brautpaars; 150 Drohnen (project-facts.json)
  'hochzeit-recklinghausen': { n: 150, scenes: [
    // Reihenfolge wie im Showfilm (YouTube-Storyboard WRoA4dbs88w, 07.12.2026). Marc, 07.12.: Highlight-Reel mit allen
    // Motiven und echter Bewegung. Bewegte Motive aus den FlyingStars-Showdateien (archiv: Herz mit Pfeil aus Altenburg,
    // Love, ∞ und Blüten aus einem Hochzeitsexport, Taube, Doppelherz, Gläser, Feuerwerk aus weiteren Shows; Quellen und
    // Zeitfenster im Hub 39-hochzeit-recklinghausen/archiv-motive/motive.md). Brautpaar im Herz: Lichtpunkte aus dem Foto
    // dieser Show (39-hochzeit-recklinghausen/foto-punkte.py). Nicht gefunden: Blumenstrauß, Rehe, zwei Tauben mit Herz.
    { id: 'h01', points: 'brautpaar-herz', duration: 6, still: 3 },
    // Namen in Schreibschrift wie im Film; lesbar erst mit 300 Drohnen (bei 150 nur ~10 je Buchstabe)
    { id: 'h02', text: { value: 'Veronika + Felix', style: 'script', occasion: 'hochzeit' }, pkg: 'SPARK', n: 300, duration: 7, still: 5 },
    { id: 'h03', clip: 'herz-mit-pfeil', still: 16 },
    { id: 'h04', clip: 'love', still: 8 },
    { id: 'h05', clip: 'unendlich', still: 10, part: true },
    // Ringe drehen sich: die Ringe des Konfigurators (scenes/hochzeit.js ringsLink), verschlungen, dann Solitär mit Diamant.
    // Runde 09.12. (Marc: Ringe → Ringe mit Diamant → Blüten „sehr schnell“): die Drehung lief nur in den Überblendungen,
    // jetzt in Teilstücken von 2 s im Originaltempo (parts, siehe unten)
    { id: 'h06', builder: 'ringsLink', beat: 0, duration: 6, still: 3, parts: [[0, 2], [2, 4], [4, 6]] },
    { id: 'h07', builder: 'ringsLink', beat: 1, duration: 4, still: 3, part: true, parts: [[0, 2], [2, 4]] },
    // Highlight-Schnitt: cut kürzt lange Archivausschnitte auf den Kern (Blüten drehen sich, Gläser stoßen an, Herz schlägt).
    // Blüten: das Aufblühen steht, die Drehung danach (sonst ×10) in Teilstücken im Originaltempo; Kartenbild weiter aus cut
    { id: 'h08', clip: 'zwei-blueten', cut: [16, 31], still: 30, parts: [[16, 20], [20, 22], [22, 24]] },
    { id: 'h09', key: 'ballons', duration: 6, still: 3 },
    // Zwei Tauben (Marc 09.12.): die Archivtaube schaut nach rechts, die gespiegelte Kopie steht rechts daneben
    { id: 'h10', clip: 'taube', cut: [3, 11], still: 8, mirror: { gap: 0.15 }, parts: [[3, 7, { stand: 3 }], [7, 11, { stand: 3 }]] },
    { id: 'h11', clip: 'doppelherz', cut: [2, 8], still: 6 },
    { id: 'h12', clip: 'sektglaeser', cut: [3, 15], still: 14 },
    { id: 'h13', clip: 'feuerwerk', cut: [1, 10], still: 9, parts: [[1, 6, { stand: 3 }], [6, 10]] },
  ] },
};

SHOWS['heiratsantrag-hugenpoet'] = { n: 220, scenes: [
  // Reihenfolge wie im Showfilm (YouTube JhOLT_DfA8M, Storyboard 07.12.2026): Datum, Schatulle mit Ring, Hand mit Ring,
  // die Frage, Brautpaar im Herz, Herz mit Pfeil. Ausgelassen: die Namen des Paars (privat) und das schlagende Herz am Ende.
  // Schatulle, Ring und Hand: die Antragsszene des Konfigurators (scenes/hochzeit.js ringStory), deren Hand aus FlyingStars'
  // Foto dieser Show stammt; ihre Akte als eigene Szenen. Brautpaar im Herz: dasselbe Motiv, Lichtpunkte aus dem Foto der
  // Hochzeit Recklinghausen. Herz mit Pfeil: Archivausschnitt aus Altenburg (wie Hochzeit Recklinghausen).
  { id: 'a01', text: { value: '10.09.', style: 'print', occasion: 'hochzeit' }, pkg: 'SPARK', duration: 6, still: 4 },
  { id: 'a02', builder: 'ringStory', beat: 0, duration: 5, still: 4.6 },
  { id: 'a03', builder: 'ringStory', beat: 1, duration: 4, still: 2.4, part: true },
  { id: 'a04', builder: 'ringStory', beat: 2, duration: 9, still: 8.6 },
  { id: 'a05', text: { value: 'Do you want to be my Forever?', style: 'print', occasion: 'hochzeit' }, pkg: 'SPARK', duration: 7, still: 5 },
  { id: 'a06', points: 'hochzeit-recklinghausen/brautpaar-herz', duration: 6, still: 3 },
  { id: 'a07', clip: 'herz-mit-pfeil', still: 16 },
] };

const POS_FPS = 5, COL_FPS = 8, Q = 1000, BITS = 6, THUMB = 240, GAP = 4;
const slug = process.argv[2], show = SHOWS[slug];
if (!show) throw new Error(`Show unbekannt: ${slug} (bekannt: ${Object.keys(SHOWS).join(', ')})`);
const dir = new URL(`../public/media/projekte/${slug}/`, import.meta.url);
mkdirSync(new URL('showfolge/', dir), { recursive: true });

// Punkte aus einem Foto der Show ([x, y, r, g, b], längste Seite 2): stehen still, ein feiner Schein läuft quer darüber
// (wie das Profil shimmer der Katalogmotive), übrige Drohnen bleiben dunkel
function photoBeat(name, n) {
  const pts = JSON.parse(readFileSync(new URL(`showfolge-katalog/${name.includes('/') ? name : `${slug}/${name}`}.json`, import.meta.url), 'utf8')).points;
  if (pts.length > n) throw new Error(`${name}: ${pts.length} Punkte, nur ${n} Drohnen`);
  const all = [...pts.map(([x, y, r, g, b]) => [x, y, 0, r, g, b]), ...Array.from({ length: n - pts.length }, () => [0, 0, 0, 0, 0, 0])];
  return { pts: all, live: (p, j, t, o) => { o[3] = j < pts.length ? 0.8 + 0.2 * (0.5 + 0.5 * Math.sin(1.6 * t - 3 * p[0] - 1.5 * p[1])) : 0; } };
}

// Archivausschnitt (Format 3) auf [von, bis] Sekunden kürzen: ganzzahlige Spuren entpacken, Fenster schneiden, neu packen.
// Verstärkung, Rahmen und lit des ganzen Ausschnitts bleiben, damit Helligkeit, Kamera und Punktgröße gleich bleiben.
// Grund (07.12.2026): Archivausschnitte tragen mehrere Momente (Blüten 56 s, Doppelherz sechs Schläge); im Highlight-Schnitt
// zählt nur der Kern des Motivs.
function decode3(d) {
  const K = d.tracks, S = 3 * K, FP = d.p.length / S, FC = d.c.length / K;
  const pos = new Float64Array(d.p.length), v = new Float64Array(S), col = new Int32Array(d.c.length);
  for (let i = 0; i < d.p.length; i++) {
    if (i < S) pos[i] = d.p[i];
    else if (i < 2 * S) { v[i - S] = d.p[i]; pos[i] = pos[i - S] + v[i - S]; }
    else { const k = i % S; v[k] += d.p[i]; pos[i] = pos[i - S] + v[k]; }
  }
  for (let i = 0; i < d.c.length; i++) col[i] = i < K ? d.c[i] : col[i - K] + d.c[i];
  return { K, S, FP, FC, pos, col };
}

// Absolute Positionen (Bild × 3K) und Farben (Bild × K) wieder als Format-3-Differenzen
function encode3(pos, col, S, K, f0, f1, c0, c1) {
  const p = Array.from(pos.subarray(f0 * S, (f0 + 1) * S));
  for (let i = 0; i < S && f1 > f0; i++) p.push(pos[(f0 + 1) * S + i] - pos[f0 * S + i]);
  for (let f = f0 + 2; f <= f1; f++) for (let i = 0; i < S; i++) p.push(pos[f * S + i] - 2 * pos[(f - 1) * S + i] + pos[(f - 2) * S + i]);
  const c = Array.from(col.subarray(c0 * K, (c0 + 1) * K));
  for (let f = c0 + 1; f <= c1; f++) for (let j = 0; j < K; j++) c.push(col[f * K + j] - col[(f - 1) * K + j]);
  return { p, c };
}

function cutClip(d, [from, to]) {
  const { S, K, FP, FC, pos, col } = decode3(d);
  const f0 = Math.round(from * d.posFps), f1 = Math.min(FP - 1, Math.round(to * d.posFps)), duration = (f1 - f0) / d.posFps;
  const c0 = Math.round(from * d.colFps), c1 = Math.min(FC - 1, c0 + Math.round(duration * d.colFps));
  return { ...d, duration, gain: d.gain ?? unpackClip(d).gain, ...encode3(pos, col, S, K, f0, f1, c0, c1) };
}

// Gespiegelte Kopie (Marc 09.12.2026 zur Taube: „das müssten eigentlich zwei Tauben sein, die dann halt gespiegelt sind und
// die beide leicht ihre Flügel schlagen“; im Archiv gibt es nur eine). Die Kopie bekommt eigene Spuren, gespiegelt an einer
// senkrechten Achse rechts neben dem Motiv (gap = Abstand der Schnäbel in Motivbreiten), mit denselben Lichtern im selben
// Takt. Danach neu eingepasst (längste Seite 2) mit neuem Rahmen; Verstärkung bleibt.
function mirrorClip(d, { gap = 0.15 } = {}) {
  const { S, K, FP, FC, pos, col } = decode3(d);
  const [[x0, y0], [x1, y1]] = d.box, axis = x1 + (gap * (x1 - x0)) / 2, cy = (y0 + y1) / 2;
  const k = (2 * d.q) / Math.max(2 * (axis - x0), y1 - y0);
  const K2 = 2 * K, S2 = 3 * K2, pos2 = new Float64Array(FP * S2), col2 = new Int32Array(FC * K2);
  for (let f = 0; f < FP; f++) for (let j = 0; j < K; j++) {
    const x = pos[f * S + 3 * j], y = pos[f * S + 3 * j + 1], z = pos[f * S + 3 * j + 2];
    for (const [jj, xx] of [[j, x - axis], [K + j, axis - x]]) {
      pos2[f * S2 + 3 * jj] = Math.round(xx * k); pos2[f * S2 + 3 * jj + 1] = Math.round((y - cy) * k); pos2[f * S2 + 3 * jj + 2] = Math.round(z * k);
    }
  }
  for (let f = 0; f < FC; f++) for (let j = 0; j < K; j++) col2[f * K2 + j] = col2[f * K2 + K + j] = col[f * K + j];
  const box = [[Math.round((x0 - axis) * k), Math.round((y0 - cy) * k), 0], [Math.round((axis - x0) * k), Math.round((y1 - cy) * k), 0]];
  return { ...d, tracks: K2, box, lit: 2 * d.lit, gain: d.gain ?? unpackClip(d).gain, ...encode3(pos2, col2, S2, K2, 0, FP - 1, 0, FC - 1) };
}

// Archivausschnitt: unverändert übernehmen (oder mit cut auf den Kern gekürzt); Kartenbild aus den entpackten Spuren.
// still und cut in Sekunden des Archivausschnitts.
function archiveClip(s, cut = s.cut) {
  if (!ARCHIV) throw new Error(`${s.id}: FS_ARCHIV_CLIPS fehlt (Ordner der Archivausschnitte ${s.clip}.json)`);
  const full = JSON.parse(readFileSync(`${ARCHIV}/${s.clip}.json`, 'utf8'));
  const cutOnly = cut ? cutClip(full, cut) : full, d = s.mirror ? mirrorClip(cutOnly, s.mirror) : cutOnly;
  return stillData(s, d, s.still - (cut?.[0] ?? 0));
}

// Kartenbild-Daten zum Standbild (Sekunden im Ausschnitt) aus den entpackten Spuren
function stillData(s, d, still) {
  still = Math.min(Math.max(still, 0), d.duration);
  const c = unpackClip(d), o = new Float32Array(7), at = Math.round(still * POS_FPS), atC = Math.round(still * COL_FPS);
  const P = [], C = [];
  P[at] = []; C[atC] = [];
  for (let j = 0; j < c.K; j++) {
    const on = sampleTrack(c, j, still, o, c.gain);
    P[at].push({ x: o[0], y: o[1], z: o[2] }); C[atC].push(on ? [o[3], o[4], o[5]].map((v) => Math.round(Math.min(255, v * o[6]))) : [0, 0, 0]);
  }
  return { clip: { ...d, id: s.id }, data: { P, C, fit: c.K }, K: c.K, still };
}

async function sample(s, n, duration) {
  const scene = s.points ? null : s.builder ? await weddingBuilders[s.builder](n, '') : s.text ? await textScene(n, '', s.text, s.pkg ?? 'HORIZON') : await catalogScene(s.key, 'HORIZON', n, '');
  const beat = s.points ? photoBeat(s.points, n) : scene.beats[s.beat ?? 0];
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
  // Ferne Sterne einer Szene (Teile mit offstage, im Konfigurator am Ende der Punktliste) rahmt die Kamera nicht mit
  return { P, C, K, FP, FC, fit: beat.fitPts ? beat.fitPts.length : K };
}

function encode(id, { P, C, K, FP, FC, fit }, duration) {
  // Einpassen: leuchtende Punkte, längste Seite 2, Mitte 0
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  P.forEach((fr, f) => fr.forEach((q, j) => { if (j < fit && Math.max(...C[Math.min(FC - 1, Math.round((f / POS_FPS) * COL_FPS))][j]) > 6) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); } }));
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
async function thumb({ P, C, fit }, t, file) {
  const fp = P[Math.round(t * POS_FPS)], fc = C[Math.round(t * COL_FPS)];
  const pts = fp.map((q, j) => [q.x, q.y, fc[j], j]).filter(([, , c, j]) => j < fit && Math.max(...c) > 8);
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

// Alle Ausschnitte einer Showfolge haben dieselbe Spurzahl (Player und FSB-Wächter): kleinere Shows bekommen dunkle Spuren
function pad(clip, T) {
  const K = clip.tracks;
  if (K === T) return clip;
  const FP = clip.p.length / (3 * K), FC = clip.c.length / K, p = [], c = [];
  for (let f = 0; f < FP; f++) p.push(...clip.p.slice(f * 3 * K, (f + 1) * 3 * K), ...new Array(3 * (T - K)).fill(0));
  for (let f = 0; f < FC; f++) c.push(...clip.c.slice(f * K, (f + 1) * K), ...new Array(T - K).fill(0));
  return { ...clip, tracks: T, p, c };
}

const index = { source: 'reconstruction', tracks: show.n, speed: 1, scenes: [] };
const built = [];
let t0 = 0;
for (const s of show.scenes) {
  if (s.clip && !s.parts && s.still - (s.cut?.[0] ?? 0) < 0) throw new Error(`${s.id}: still ${s.still} liegt außerhalb von cut ${s.cut}`);
  const archived = s.clip && !s.parts ? archiveClip(s) : null;
  if (archived) s.duration = archived.clip.duration;
  const data = archived ? archived.data : s.clip ? null : await sample(s, s.n ?? show.n, s.duration), still = archived ? archived.still : s.still;
  const clip = archived ? archived.clip : s.clip ? null : encode(s.id, data, s.duration);
  if (s.parts) {
    // Teilstücke (neu, 09.12.2026): ein bewegtes Motiv als direkt anschließende Ausschnitte (to = nächstes from, eine Karte).
    // Der Player begrenzt jede Bewegung eines Ausschnitts auf 2,2 s; die Ringe (7 s Drehung) waren dadurch nur in den
    // Überblendungen zu sehen, die Blüten drehten sich ×10 (Marc: „sehr schnell“). In Stücken bis 2,2 s läuft die Bewegung
    // im Originaltempo weiter, ohne Naht: Rahmen, Verstärkung und Spuren kommen aus einem gemeinsamen Ausschnitt.
    // parts: [[von, bis, {Indexfelder}?], …] in Sekunden des Archivausschnitts bzw. der erzeugten Szene
    const whole = s.clip ? null : clip;
    for (const [k, [from, to, extra]] of s.parts.entries()) {
      const id = k ? `${s.id}-${k + 1}` : s.id;
      const piece = s.clip ? archiveClip({ ...s, id, still: Math.min(Math.max(s.still, from), to) }, [from, to]) : null;
      const pc = piece ? piece.clip : { ...cutClip(whole, [from, to]), id };
      index.tracks = Math.max(index.tracks, pc.tracks);
      built.push(pc);
      if (!k) {
        const card = s.clip ? archiveClip(s) : null;
        await thumb(card ? card.data : data, card ? card.still : s.still, new URL(`showfolge/${s.id}.webp`, dir));
      }
      const pStill = piece ? piece.still : Math.min(Math.max(s.still - from, 0), pc.duration);
      index.scenes.push({ id, from: t0, to: t0 + pc.duration, duration: pc.duration, still: pStill, ...(s.part || k ? { part: true } : {}), ...extra });
      t0 += pc.duration;
      console.log(id, s.clip ?? s.key ?? s.builder, pc.tracks, 'Spuren', pc.lit, 'leuchtend', `${from}–${to}`);
    }
    t0 += GAP;
    continue;
  }
  index.tracks = Math.max(index.tracks, clip.tracks);
  built.push(clip);
  await thumb(data, still, new URL(`showfolge/${s.id}.webp`, dir));
  // Lücke zwischen to und dem nächsten from: der Player fliegt über die Wolke zum nächsten Motiv
  index.scenes.push({ id: s.id, from: t0, to: t0 + s.duration, duration: s.duration, still, ...(s.part ? { part: true } : {}), ...s.index });
  t0 += s.duration + GAP;
  console.log(s.id, s.clip ?? s.key ?? s.points ?? s.builder ?? s.text.value, clip.tracks, 'Spuren', clip.lit, 'leuchtend');
}
for (const clip of built) writeFileSync(new URL(`showfolge/${clip.id}.json`, dir), JSON.stringify(pad(clip, index.tracks)));
writeFileSync(new URL('showfolge.json', dir), JSON.stringify(index));
