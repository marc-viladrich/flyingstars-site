// Kontaktbogen aus capture.mjs-Ordnern (sharp): node sheet.mjs <aus.png> <x0,y0,x1,y1> <skala> <spalten> <ordner>=<Titel> ...
import sharp from 'sharp';
import fs from 'node:fs';
const [out, boxS, scaleS, colsS, ...specs] = process.argv.slice(2);
const [x0, y0, x1, y1] = boxS.split(',').map(Number), scale = Number(scaleS), cols = Number(colsS);
const w = Math.round((x1 - x0) * scale), h = Math.round((y1 - y0) * scale), PAD = 6, LAB = 20, HEAD = 26;
const blocks = specs.map((s) => { const [dir, title = dir] = s.split('='); return { title, meta: JSON.parse(fs.readFileSync(`${dir}/meta.json`)) }; });
const W = cols * (w + PAD) + PAD;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const layers = []; let y = PAD;
for (const { title, meta } of blocks) {
  layers.push({ input: Buffer.from(`<svg width="${W}" height="${HEAD}"><text x="8" y="18" font-family="Helvetica" font-size="15" fill="#ffdc78">${esc(title)}</text></svg>`), left: 0, top: y });
  y += HEAD;
  for (let i = 0; i < meta.length; i++) {
    const m = meta[i], cx = PAD + (i % cols) * (w + PAD), cy = y + Math.floor(i / cols) * (h + LAB);
    layers.push({ input: await sharp(m.file).extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }).resize(w, h).png().toBuffer(), left: cx, top: cy });
    layers.push({ input: Buffer.from(`<svg width="${w}" height="${LAB}"><text x="4" y="14" font-family="Helvetica" font-size="12" fill="#ccc">${esc(m.label ?? `t = ${m.t.toFixed(3)} s`)}</text></svg>`), left: cx, top: cy + h });
  }
  y += Math.ceil(meta.length / cols) * (h + LAB);
}
await sharp({ create: { width: W, height: y + PAD, channels: 3, background: '#181818' } }).composite(layers).png().toFile(out);
console.log(out, W, y + PAD);
