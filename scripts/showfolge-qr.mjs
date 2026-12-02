#!/usr/bin/env node
// QR-Code-Szene für die Bokkenrijders-Geschichte (Teaser 2025, „Ein QR-Code als Finale“; Marc 02.12.2026: „den stellen wir
// gar nicht dar … dann macht das ja keinen Sinn“). Der Teaser hat keine Showdatei; die Szene kommt aus dem QR-Motiv des
// Konfigurators (scenes/launch.js, qrStory: Code mit Scanlinie und SCAN ME), abgetastet in Format 3 (show-data.js). Sie steht
// nur in der Geschichte (storyOnly), nicht in der Kartenleiste der Show.
// Aufruf nach showfolge-export.py: node scripts/showfolge-qr.mjs
// Nach jedem Export im Site-Repo: node scripts/showdaten-pack.mjs
import './show-node-env.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const { builders } = await import('../src/scripts/scenes/launch.js');

const SLUG = 'bokkenrijders', N = 600, POS_FPS = 5, COL_FPS = 8, Q = 1000, BITS = 6, DURATION = 8;
const beat = (await builders.qrStory(N, '')).beats[2];
const o = [0, 0, 0, 1, NaN, 0, 0];
const at = (j, t) => {
  const p = beat.pts[j]; o[0] = p[0]; o[1] = p[1]; o[2] = p[2] || 0; o[3] = 1; o[4] = NaN;
  beat.live?.(p, j, t, o);
  const rgb = Number.isFinite(o[4]) ? [o[4], o[5], o[6]] : [p[3], p[4], p[5]], a = Math.max(0, Math.min(1, o[3]));
  return { x: o[0], y: o[1], z: o[2], c: rgb.map((v) => Math.round(Math.min(255, v * a))) };
};
const FP = DURATION * POS_FPS + 1, FC = DURATION * COL_FPS + 1, K = beat.pts.length;
const P = [], C = [];
for (let f = 0; f < FP; f++) P.push(Array.from({ length: K }, (_, j) => at(j, f / POS_FPS)));
for (let f = 0; f < FC; f++) C.push(Array.from({ length: K }, (_, j) => at(j, f / COL_FPS).c));
// Einpassen: leuchtende Punkte, längste Seite 2, Mitte 0
const lit = P.flat().filter((_, i) => true);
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
const litMax = Math.max(...packed.map((fr) => fr.filter(Boolean).length));
const dir = new URL(`../public/media/projekte/${SLUG}/`, import.meta.url);
writeFileSync(new URL('showfolge/qr.json', dir), JSON.stringify({ id: 'qr', fmt: 3, tracks: K, q: Q, bits: BITS, posFps: POS_FPS, colFps: COL_FPS, duration: DURATION, box, lit: litMax, p, c }));
const indexUrl = new URL('showfolge.json', dir), index = JSON.parse(readFileSync(indexUrl, 'utf8'));
index.scenes = index.scenes.filter((s) => s.id !== 'qr');
index.scenes.push({ id: 'qr', duration: DURATION, from: -1, to: -1, storyOnly: true, ownFrame: true, speed: 1 / index.speed });
writeFileSync(indexUrl, JSON.stringify(index));
console.log('qr', K, 'Spuren', litMax, 'leuchtend');
void lit;
