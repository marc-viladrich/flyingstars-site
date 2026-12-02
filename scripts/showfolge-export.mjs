#!/usr/bin/env node
// Showfolge für Fallstudien: aus dem Szenenexport einer FlyingStars-Showdatei (show-lite.json, ausgelesen im Hub-Ordner
// freelance/clients/flyingstars/31-shows-bokkenrijders-fruehling-2026-12-02) ein kleines Standbild je ausgewählter Szene.
// Aufruf: node scripts/showfolge-export.mjs <show-lite.json> <public/media/projekte/<slug>/showfolge.json> <id,id,…>
// Je Szene: Zeit, leuchtende Drohnen, Form (2D/3D) und die Punkte als flache Zahlenliste [Spur, x, y, z, rgb] mit x/y/z in
// ganzen Zahlen (längste Bildseite = 1000, Mitte 0, y nach oben). Die Spur-ID bleibt erhalten: dieselbe Drohne fliegt in der
// Animation von Szene zu Szene, wie in der echten Show. Farbe = RGB plus Weiß-LED, auf 255 begrenzt.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const [src, out, list] = process.argv.slice(2);
if (!src || !out || !list) { console.error('node scripts/showfolge-export.mjs <show-lite.json> <out.json> <id,id,…>'); process.exit(1); }
const show = JSON.parse(readFileSync(src, 'utf8'));
const ids = list.split(',').map((s) => s.trim()).filter(Boolean);
const byId = new Map(show.scenes.map((s) => [s.id, s]));

const scenes = ids.map((id) => {
  const s = byId.get(id);
  if (!s) throw new Error(`Szene ${id} fehlt in ${src}`);
  const pts = s.points.map((p, i) => ({ id: s.track_ids[i], x: p[0], y: p[1], z: p[2], c: [p[3], p[4], p[5]].map((v) => Math.min(255, Math.round(v + p[6]))) }))
    .filter((p) => p.c.some((v) => v > 0));
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = 1000 / Math.max(x1 - x0, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const p = [];
  for (const q of pts) p.push(q.id, Math.round((q.x - cx) * k), Math.round((q.y - cy) * k), Math.max(-1000, Math.min(1000, Math.round(q.z * k))), (q.c[0] << 16) | (q.c[1] << 8) | q.c[2]);
  return { id, t: s.sample_s, n: pts.length, form: s.dominant_plane.startsWith('2D') ? '2d' : '3d', w: Math.round((x1 - x0) * k), h: Math.round((y1 - y0) * k), p };
});

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ source: 'show', tracks: show.drone_tracks, duration: show.duration_s, scenes }));
console.log(`${out}: ${scenes.length} Szenen, ${scenes.reduce((a, s) => a + s.n, 0)} Punkte`);
