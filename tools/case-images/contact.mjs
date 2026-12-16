// Kontaktbogen zum Ansehen: node tools/case-images/contact.mjs <out.jpg> <bild1> <bild2> ...
// Kacheln 360 px breit, 4 Spalten, darunter Nummer + Pixelmaß der Quelle.
import sharp from 'sharp';
const [out, ...files] = process.argv.slice(2);
const W = 360, H = 240, COLS = 4, LABEL = 28;
const tiles = await Promise.all(files.map(async (f, i) => {
  const m = await sharp(f).metadata();
  const img = await sharp(f).rotate().resize(W, H, { fit: 'contain', background: '#111' }).toBuffer();
  const label = Buffer.from(`<svg width="${W}" height="${LABEL}"><rect width="100%" height="100%" fill="#000"/><text x="6" y="19" font-family="sans-serif" font-size="15" fill="#fff">${i + 1}  ${m.width}×${m.height}  ${f.split('/').pop().slice(0, 28)}</text></svg>`);
  return { img, label, i };
}));
const rows = Math.ceil(files.length / COLS);
const comp = tiles.flatMap(({ img, label, i }) => {
  const x = (i % COLS) * W, y = Math.floor(i / COLS) * (H + LABEL);
  return [{ input: img, left: x, top: y }, { input: label, left: x, top: y + H }];
});
await sharp({ create: { width: COLS * W, height: rows * (H + LABEL), channels: 3, background: '#222' } }).composite(comp).jpeg({ quality: 80 }).toFile(out);
console.log(out);
