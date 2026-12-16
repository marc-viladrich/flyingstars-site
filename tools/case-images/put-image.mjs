// Bild für die Referenzen ablegen: skaliert auf höchstens <maxEdge> px lange Kante,
// WebP q82, Dateiname = SHA-256 der Bytes (Konvention von public/assets/).
// node tools/case-images/put-image.mjs <quelle.jpg> [maxEdge=1800]  → {"src","width","height","bytes"}
// Faustregel: cover/Hero 2400, Story- und Galeriebilder 1800. Nie hochskalieren.
import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { writeFile, access } from 'node:fs/promises';
const [input, edgeArg] = process.argv.slice(2);
const maxEdge = Number(edgeArg ?? 1800);
const buf = await sharp(input).rotate().resize({ width: maxEdge, height: maxEdge, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82, effort: 5 }).toBuffer();
const meta = await sharp(buf).metadata();
const name = createHash('sha256').update(buf).digest('hex') + '.webp';
const out = new URL(`../../public/assets/${name}`, import.meta.url);
try { await access(out); } catch { await writeFile(out, buf); }
console.log(JSON.stringify({ src: `/assets/${name}`, width: meta.width, height: meta.height, bytes: buf.length }));
