// Anfangs-Datenmenge je Seite (Marc, 16.12.2026: „Initial Data Load um mindestens 50 % reduzieren“): alles, was bis load + 2,5 s
// ohne Scrollen geladen wird, Chromium, CDP encodedDataLength; Desktop 1440×900 @1x und Mobil 390×844 @3x.
// node tools/perf/measure.cjs <origin> <out.json> <pfad1,pfad2,…>   (Seitenliste aller DE-Seiten: tools/perf/pages-de.csv)
// Auswertung mit gzip-Schätzung für Text und Doppel-Ladungen: python3 tools/perf/compare.py <vorher.json> <vorher-dist> <nachher.json> <nachher-dist>
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:18793';
const out = process.argv[3];
const pages = (process.argv[4] || '').split(',').filter(Boolean);
(async () => {
  const b = await chromium.launch();
  const rows = [];
  for (const [label, vp] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844, deviceScaleFactor: 3 }]]) {
    for (const path of pages) {
      const ctx = await b.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.deviceScaleFactor || 1 });
      const p = await ctx.newPage();
      const cdp = await ctx.newCDPSession(p);
      await cdp.send('Network.enable');
      const req = new Map(); const res = [];
      cdp.on('Network.responseReceived', (e) => req.set(e.requestId, { url: e.response.url, type: e.type, mime: e.response.mimeType }));
      cdp.on('Network.loadingFinished', (e) => { const r = req.get(e.requestId); if (r) res.push({ ...r, bytes: e.encodedDataLength }); });
      await p.goto(base + path, { waitUntil: 'load' });
      await p.waitForTimeout(2500);
      const imgs = await p.evaluate(() => [...document.images].filter((i) => i.currentSrc && i.complete && i.naturalWidth).map((i) => { const r = i.getBoundingClientRect(); return { src: i.currentSrc.replace(location.origin, ''), nat: i.naturalWidth, shown: Math.round(r.width) }; }));
      const sum = (f) => res.filter(f).reduce((s, r) => s + r.bytes, 0);
      const img = sum((r) => r.type === 'Image' || /^image\//.test(r.mime));
      const media = sum((r) => r.type === 'Media' || /^video\//.test(r.mime));
      const total = sum(() => true);
      const big = res.filter((r) => r.bytes > 60000).sort((a, b) => b.bytes - a.bytes).slice(0, 6).map((r) => `${Math.round(r.bytes / 1024)}K ${r.url.replace(base, '').slice(0, 90)}`);
      const over = imgs.filter((i) => i.shown > 0 && i.nat > i.shown * (vp.deviceScaleFactor || 1) * 1.6).map((i) => `${i.nat}px→${i.shown}css ${i.src.slice(0, 70)}`);
      rows.push({ label, path, res: res.map((r) => ({ u: r.url.replace(base, ""), t: r.type, b: r.bytes })), imgs, totalK: Math.round(total / 1024), imgK: Math.round(img / 1024), mediaK: Math.round(media / 1024), big, over });
      await ctx.close();
    }
  }
  await b.close();
  require('fs').writeFileSync(out, JSON.stringify(rows, null, 1));
  for (const r of rows) console.log(r.label.padEnd(8), String(r.totalK).padStart(6) + 'K', 'img', String(r.imgK).padStart(5), 'vid', String(r.mediaK).padStart(5), r.path);
})();
