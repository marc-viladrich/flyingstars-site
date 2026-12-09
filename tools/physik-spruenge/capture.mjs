// Standbilder einer Konfigurator-Stelle aus der gebauten Seite (astro preview), WebGL-Bühne je Bild auf Schwarz in einen
// 2D-Canvas kopiert (kein captureStream, Rule 48). Simulierte Uhr, 60 Hz.
// node tools/physik-spruenge/capture.mjs <port> <anlass> <art> <drohnen> <beat> <ab s> <bis s> <schritt ms> <ausgabeordner>
import { chromium } from '@playwright/test';
import fs from 'node:fs';
const [port, occ, art, drones, beatStr, fromS, toS, stepMs, out] = process.argv.slice(2);
const beat = Number(beatStr);
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'de-DE' });
await page.addInitScript(() => {
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, options) {
    if (type === 'webgl2' || type === 'webgl') options = { ...(options ?? {}), preserveDrawingBuffer: true };
    return original.call(this, type, options);
  };
  window.__beats = [];
  window.__showTrace = { push: (f) => { const last = window.__beats.at(-1); if (!last || last[1] !== f[2]) window.__beats.push([f[0], f[2]]); window.__t = f[0]; } };
});
await page.clock.install();
await page.goto(`http://127.0.0.1:${port}/drohnenshow-preise/?anlass=${occ}&art=${art}&drohnen=${drones}#konfigurator`);
await page.clock.runFor(1000);
await page.locator('#cfg-field').scrollIntoViewIfNeeded();
const beatStart = async () => page.evaluate((b) => { const e = window.__beats.find(([, x]) => x === b); return e ? e[0] : null; }, beat);
let start = null;
for (let i = 0; i < 4000 && start === null; i++) { await page.clock.runFor(250); start = await beatStart(); }
if (start === null) throw new Error('Bild nicht erreicht');
const now = () => page.evaluate(() => window.__t);
while ((await now()) < start + Number(fromS)) await page.clock.runFor(16);
let k = 0;
const meta = [];
while ((await now()) < start + Number(toS)) {
  const { url, t, cap } = await page.evaluate(() => {
    const cv = document.querySelector('#cfg-field');
    const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height;
    const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.drawImage(cv, 0, 0);
    return { url: c.toDataURL('image/png'), t: window.__t, cap: document.querySelector('#cfg-scene')?.textContent?.trim() ?? '' };
  });
  const file = `${out}/f${String(k).padStart(3, '0')}.png`;
  fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  meta.push({ file, t: +(t - start).toFixed(3), cap });
  k++;
  await page.clock.runFor(Number(stepMs));
}
fs.writeFileSync(`${out}/meta.json`, JSON.stringify(meta, null, 1));
console.log(`${k} Bilder, Bild ${beat} ab ${start.toFixed(2)} s`);
await browser.close();
