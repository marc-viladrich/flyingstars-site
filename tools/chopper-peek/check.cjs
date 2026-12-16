// Chopper-Peek im echten Browser (16.12.2026): Desktop 1280/1440/1920 × Chopper-Zeile mittig/unten in Chromium und WebKit,
// je Hover → Einflug/Schweben, zweite Geste mitten auf dem Körper → Aufsetzen/Salto/Hopser/Absprung. Handy 390 mit Touch:
// von oben auf Chopper scrollen, er muss kommen und spätestens draußen sein, wenn die Überschrift der Folgesection
// vollständig sichtbar ist (Marc, 16.12.2026: Überdecken ist dabei erlaubt, sonst sieht man ihn kaum).
// Erwartung je Desktop-Zeile: enter > idle > land > flip > turn > jump; Handy: sichtbar über mehrere Schritte,
// 'shown while item 2 fully visible 0', gone @ > heading full @. Screenshots IMMER ansehen.
const pw = require('playwright');
// Aufruf: node tools/chopper-peek/check.cjs <URL der Über-uns-Seite, z. B. http://127.0.0.1:4321/ueber-uns/> [Ordner für Screenshots]
const URL = process.argv[2]; const OUT = process.argv[3] || 'test-results/chopper-peek'; require('node:fs').mkdirSync(OUT, { recursive: true });
const state = p => p.evaluate(() => { const s = document.querySelector('.peek'), g = s.querySelector('.peek-glass'); return s.hidden ? 'hidden' : (g.dataset.phase || 'none'); });
(async () => {
 for (const eng of ['chromium', 'webkit']) {
  const b = await pw[eng].launch();
  for (const [w, h] of [[1280, 720], [1440, 900], [1920, 1080]]) for (const block of ['center', 'end']) {
    const p = await b.newPage({ viewport: { width: w, height: h } });
    await p.goto(URL, { waitUntil: 'domcontentloaded' });
    await p.evaluate(bl => document.querySelector('[data-chopper-peek]').scrollIntoView({ block: bl }), block); await p.waitForTimeout(1200);
    await p.mouse.move(5, 5); await p.locator('[data-chopper-peek]').hover();
    const seen = new Set(); for (let i = 0; i < 15; i++) { await p.waitForTimeout(100); seen.add(await state(p)); }
    await p.screenshot({ path: `${OUT}/${eng}-${w}-${block}-idle.png` });
    const pt = await p.evaluate(() => { const g = document.querySelector('.peek-glass'), r = g.getBoundingClientRect();
      const hits = []; for (let y = r.top + 5; y < r.bottom; y += 6) for (let x = r.right - 5; x > r.left; x -= 6) if (document.elementFromPoint(x, y) === g) hits.push([x, y]);
      if (!hits.length) return null; const cx = hits.reduce((a, h) => a + h[0], 0) / hits.length, cy = hits.reduce((a, h) => a + h[1], 0) / hits.length;
      return hits.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy))[0]; });
    if (pt) await p.mouse.move(pt[0], pt[1], { steps: 5 }); else seen.add('NO-HIT');
    for (let i = 0; i < 40; i++) { await p.waitForTimeout(100); seen.add(await state(p)); }
    console.log(eng, `${w}x${h}`, block.padEnd(6), [...seen].join(' > ')); if (!seen.has('flip')) process.exitCode = 1;
    await p.close();
  }
  // Handy: Touch, schrittweise nach unten scrollen, Bühne gegen Textzeilen der Folgesection prüfen
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: eng === 'chromium' ? true : undefined });
  const m = await ctx.newPage(); await m.goto(URL, { waitUntil: 'domcontentloaded' });
  await m.evaluate(() => { const li = document.querySelector('[data-chopper-peek]'); scrollTo(0, li.getBoundingClientRect().top + scrollY - innerHeight + 40); }); await m.waitForTimeout(800);
  const log = []; let overlaps = 0, shownWithItem = 0, headStep = -1, goneStep = -1;
  for (let i = 0; i < 60; i++) {
    const r = await m.evaluate(() => {
      const s = document.querySelector('.peek'), next = document.querySelector('#meilensteine');
      const st = s.getBoundingClientRect(), vis = !s.hidden;
      const rg = document.createRange(), tw = document.createTreeWalker(next, NodeFilter.SHOW_TEXT); let hit = false;
      for (let n; (n = tw.nextNode());) { if (!n.data.trim()) continue; rg.selectNodeContents(n); for (const q of rg.getClientRects()) if (q.width && q.right > st.left + 20 && q.left < st.right && q.bottom > st.top + 20 && q.top < st.bottom - 10) hit = true; }
      const full = (el) => { const q = el.getBoundingClientRect(); return q.bottom <= innerHeight && q.top >= 0; };
      const item = next.querySelectorAll('li')[1], title = item.querySelector('h3, h4') ?? item;
      return { vis, phase: s.querySelector('.peek-glass').dataset.phase, hit, headFull: full(next.querySelector('h2')), itemFull: full(title) };
    });
    if (r.vis && r.hit) overlaps++; if (r.vis && r.itemFull) shownWithItem++;
    if (r.headFull && headStep < 0) headStep = i;
    if (!r.vis && log.some(c => c !== '·') && goneStep < 0) goneStep = i;
    log.push(r.vis ? (r.phase || '?')[0] : '·');
    await m.evaluate(() => scrollBy(0, 25)); await m.waitForTimeout(150);
  }
  // Marc, Runde 14: bleibt mindestens, bis die Überschrift ganz da ist, und ist weg, wenn der zweite Meilenstein-Titel ganz da ist
  const early = goneStep >= 0 && headStep >= 0 && goneStep <= headStep;
  if (shownWithItem || early || goneStep < 0 || (log.join('').match(/[ei]/g) || []).length < 4) process.exitCode = 1;
  console.log(eng, 'mobile scroll', log.join(''), 'overlaps', overlaps, 'heading full @', headStep, 'gone @', goneStep, 'shown while item 2 fully visible', shownWithItem);
  await b.close();
 }
})();
