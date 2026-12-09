// Aufnahme der Showfolge oben ab Seitenaufruf, zum Prüfen des Takts (Standzeit je Motiv).
// Aufruf: node tools/showfolge-takt/aufnahme.mjs <ausgabe.webm> <route> [sekunden] [basis-url] [karte]
// karte: Szenen-ID einer Karte (data-seq-card); die Aufnahme beginnt mit dem Klick darauf statt beim Seitenaufruf.
// Der WebGL-Canvas wird jedes Bild auf Schwarz in einen 2D-Canvas komponiert und dieser aufgenommen. captureStream direkt
// auf dem WebGL-Canvas hebt die Vormultiplikation der Transparenz auf (Halos deckend, „plastic fantastic“, 07.12.2026).
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const [out, route, seconds = '24', base = 'http://localhost:4602', card] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/referenzen/${route}/`);
await page.waitForSelector('[data-seq-stage]');
const result = await page.evaluate(async ([seconds, card]) => {
  const gl = document.querySelector('[data-seq-stage]');
  await new Promise((r) => { const t = () => (gl.closest('.seq-ready') || document.querySelector('.seq-ready') ? r() : setTimeout(t, 50)); t(); });
  const c = document.createElement('canvas'); c.width = gl.width; c.height = gl.height;
  const ctx = c.getContext('2d');
  let live = true, frames = 0;
  const copy = () => {
    if (!live) return;
    if (c.width !== gl.width || c.height !== gl.height) { c.width = gl.width; c.height = gl.height; }
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(gl, 0, 0); frames++;
    requestAnimationFrame(copy);
  };
  requestAnimationFrame(copy);
  const rec = new MediaRecorder(c.captureStream(30), { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 10_000_000 });
  const chunks = [];
  rec.ondataavailable = (e) => chunks.push(e.data);
  const t0 = performance.now(), cards = [];
  const probe = setInterval(() => {
    const card = document.querySelector('[data-seq-card].on');
    cards.push([(performance.now() - t0) / 1000, card?.dataset.seqCard, +getComputedStyle(card ?? document.body).getPropertyValue('--p') || 0]);
  }, 250);
  if (card) document.querySelector(`[data-seq-card="${card}"]`).click();
  rec.start(250);
  await new Promise((r) => setTimeout(r, seconds * 1000));
  rec.stop(); live = false; clearInterval(probe);
  await new Promise((r) => (rec.onstop = r));
  const fps = frames / ((performance.now() - t0) / 1000);
  const u = new Uint8Array(await new Blob(chunks).arrayBuffer());
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return { data: btoa(s), w: c.width, h: c.height, fps, cards };
}, [Number(seconds), card]);
writeFileSync(out, Buffer.from(result.data, 'base64'));
// Kartenwechsel mit Zeitstempel (Fortschritt --p der Karte), zum Abgleich mit tools/showfolge-takt/messen.mjs
writeFileSync(out.replace(/\.webm$/, '.karten.json'), JSON.stringify(result.cards));
console.log(route, `${result.w}x${result.h}`, `${result.fps.toFixed(1)} fps`, errors.join(' | ') || 'keine Fehler');
await browser.close();
