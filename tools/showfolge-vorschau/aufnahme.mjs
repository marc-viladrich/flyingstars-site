// Records a highlight cut from a case page's Showfolge canvas: start at card A, jump to B and C, as WebM via captureStream.
// Usage: node rec-seq.mjs <outdir> <route> <cardIdx,cardIdx,cardIdx> [secondsPerMotif]
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const [out, route, idxs, per = '4.5'] = process.argv.slice(2);
const picks = idxs.split(',').map(Number);
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
await p.goto(`${process.env.BASE ?? 'http://localhost:4591'}/referenzen/${route}/`);
await p.waitForSelector('[data-seq-stage]');
// jump to the first pick and let it form before recording starts
await p.waitForTimeout(3000);
for (let tries = 0; tries < 5; tries++) {
  await p.evaluate((i) => document.querySelectorAll('[data-seq-card]')[i].click(), picks[0]);
  const ok = await p.waitForFunction((i) => document.querySelectorAll('[data-seq-card]')[i].getAttribute('aria-current') === 'true', picks[0], { timeout: 3000 }).then(() => true, () => false);
  if (ok) break;
}
await p.waitForTimeout(6000);
const names = await p.evaluate((picks) => picks.map((i) => document.querySelectorAll('[data-seq-card]')[i]?.textContent.trim().slice(0, 40)), picks);
const b64 = await p.evaluate(async ({ picks, per }) => {
  const gl = document.querySelector('[data-seq-stage]');
  // Composite the premultiplied WebGL canvas onto black like the page does. captureStream on the WebGL canvas itself
  // un-premultiplies alpha and turns faint halos into bright opaque blobs.
  const c = document.createElement('canvas'); c.width = gl.width; c.height = gl.height;
  const ctx = c.getContext('2d');
  let live = true;
  const copy = () => { if (!live) return; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(gl, 0, 0); requestAnimationFrame(copy); };
  requestAnimationFrame(copy);
  const stream = c.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 12_000_000 });
  const chunks = [];
  rec.ondataavailable = (e) => chunks.push(e.data);
  rec.start(250);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(per * 1000);
  for (const i of picks.slice(1)) { document.querySelectorAll('[data-seq-card]')[i].click(); await wait(per * 1000 + 1500); }
  rec.stop(); live = false;
  await new Promise((r) => (rec.onstop = r));
  const buf = await new Blob(chunks).arrayBuffer();
  let s = ''; const u = new Uint8Array(buf);
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return { data: btoa(s), w: c.width, h: c.height };
}, { picks, per: Number(per) });
writeFileSync(`${out}/${route}.webm`, Buffer.from(b64.data, 'base64'));
console.log(route, b64.w + 'x' + b64.h, names.join(' / '), errs.join('|') || 'no errors');
await b.close();
