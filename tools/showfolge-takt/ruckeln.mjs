// Ruckeln der Showfolge oben (Fallstudien-Kopf) am Build messen: je Seite ab Seitenaufruf `--seconds` Sekunden, Chromium mit
// CPU-Drossel (CDP Emulation.setCPUThrottlingRate) und Long Animation Frames (LoAF), WebKit headed nur rAF-Abstände (WebKit
// kennt weder Drossel noch LoAF). Je Seite der Median aus `--runs` Läufen. rAF-Lücken zählen ab 3 s nach dem Aufruf (davor
// Seitenaufbau und WebGL-Start).
//
//   node tools/showfolge-takt/ruckeln.mjs [--dist <Ordner>] [--cpu 6] [--runs 3] [--seconds 30] [--engine chromium|webkit]
//        [--headed] [--profile] [Pfad …]
//
// --profile: ein Lauf mit Chromium-Trace (Timeline + V8-Proben). Jeder Frame-Callback (FireAnimationFrame) über 40 ms wird
// mit den teuersten Funktionen darin (eigene Zeit und inklusive) ausgegeben, Ort als Datei:Zeile:Spalte plus
// Quelltextausschnitt, weil der Build die Namen kürzt.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, webkit } from '@playwright/test';
import { serveDist } from '../himmel/grenzen.mjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); if (i < 0) return fallback; const v = args[i + 1]; args.splice(i, 2); return v; };
const flag = (name) => { const i = args.indexOf(`--${name}`); if (i < 0) return false; args.splice(i, 1); return true; };
const dist = opt('dist', fileURLToPath(new URL('../../dist/', import.meta.url)));
const cpu = +opt('cpu', 6), runs = +opt('runs', 3), seconds = +opt('seconds', 30), engine = opt('engine', 'chromium');
const headed = flag('headed'), profile = flag('profile'), json = flag('json');
const PAGES = args.length ? args : ['/referenzen/eon-hamburg/', '/referenzen/musikalischer-teaser-bokkenrijders/', '/referenzen/fruehlingsfest-essen/'];

const median = (v) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };
const pct = (v, q) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : 0; };

function observe() {
  window.__loaf = []; window.__gaps = [];
  try {
    new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__loaf.push({
      start: e.startTime, duration: e.duration, blocking: e.blockingDuration,
      scripts: e.scripts.map((s) => ({ invoker: s.invoker, type: s.invokerType, fn: s.sourceFunctionName, url: s.sourceURL, pos: s.sourceCharPosition, duration: s.duration, layout: s.forcedStyleAndLayoutDuration })),
    }))).observe({ type: 'long-animation-frame', buffered: true });
  } catch {}
  let last = 0;
  const tick = (now) => { if (last) window.__gaps.push([now, now - last]); last = now; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}

async function once(browser, base, path, withProfile) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  let cdp;
  if (engine === 'chromium') {
    cdp = await ctx.newCDPSession(page);
    if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    if (withProfile) await browser.startTracing(page, { categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'disabled-by-default-v8.cpu_profiler', 'v8.execute'] });
  }
  await page.addInitScript(observe);
  await page.goto(base + path, { waitUntil: 'commit' });
  await page.waitForTimeout(seconds * 1000);
  const { loaf, gaps } = await page.evaluate(() => ({ loaf: window.__loaf, gaps: window.__gaps }));
  const prof = withProfile ? JSON.parse((await browser.stopTracing()).toString()) : null;
  await ctx.close();
  // Frame-Callbacks (requestAnimationFrame) je LoAF: längstes Skript dieser Art
  const frameCb = loaf.flatMap((f) => f.scripts.filter((s) => /FrameRequestCallback/.test(s.invoker)));
  // rAF-Abstände erst ab 3 s: Davor laufen Seitenaufbau, WebGL-Start und erster Clip (eigene LoAF ohne Skriptzuordnung)
  const steady = gaps.filter(([at]) => at >= 3000).map(([, gap]) => gap);
  return {
    loafMax: Math.max(0, ...loaf.map((f) => f.duration)),
    loaf50: loaf.filter((f) => f.duration > 50).length,
    loafLate: Math.max(0, ...loaf.filter((f) => f.start >= 3000).map((f) => f.duration)),
    cbMax: Math.max(0, ...frameCb.map((s) => s.duration)),
    cb50: frameCb.filter((s) => s.duration > 50).length,
    layoutMax: Math.max(0, ...frameCb.map((s) => s.layout)),
    gapMax: Math.max(0, ...steady), gap34: steady.filter((g) => g > 34).length, gapP95: pct(steady, 0.95), frames: gaps.length,
    worst: loaf.sort((a, b) => b.duration - a.duration).slice(0, 3).map((f) => ({ start: Math.round(f.start), duration: Math.round(f.duration), scripts: f.scripts.map((s) => `${s.invoker} ${s.fn || '?'} ${Math.round(s.duration)} ms`) })),
    prof,
  };
}

function source(url, line, col) {
  try {
    const path = new URL(url).pathname, text = readFileSync(dist.replace(/\/?$/, '/') + path.replace(/^\//, ''), 'utf8').split('\n')[line] ?? '';
    return text.slice(Math.max(0, col - 20), col + 70).replace(/\s+/g, ' ');
  } catch { return ''; }
}

/** Lange Frame-Callbacks aus einem Chromium-Trace: je FireAnimationFrame über 40 ms die V8-Proben darin. */
function longFrames(trace) {
  const events = trace.traceEvents ?? trace;
  const fires = events.filter((e) => e.name === 'FireAnimationFrame' && e.ph === 'X' && e.dur > 40_000);
  const nodes = new Map(), parent = new Map(), samples = [];
  const clocks = new Map();
  for (const e of events) {
    if (e.name === 'Profile') clocks.set(`${e.pid}:${e.id}`, e.args.data.startTime);
    if (e.name !== 'ProfileChunk') continue;
    const k = `${e.pid}:${e.id}`, cp = e.args.data.cpuProfile ?? {};
    for (const n of cp.nodes ?? []) { nodes.set(`${k}:${n.id}`, n); if (n.parent !== undefined) parent.set(`${k}:${n.id}`, `${k}:${n.parent}`); }
    let t = clocks.get(k) ?? 0;
    (cp.samples ?? []).forEach((id, i) => { t += e.args.data.timeDeltas[i]; samples.push({ t, node: `${k}:${id}` }); });
    clocks.set(k, t);
  }
  samples.sort((x, y) => x.t - y.t);
  const t0 = Math.min(...events.filter((e) => e.name === 'navigationStart' || e.name === 'TracingStartedInBrowser').map((e) => e.ts));
  const key = (n) => `${n.callFrame.functionName || '(anon)'} ${(n.callFrame.url ?? "").replace(/^.*\//, "")}:${n.callFrame.lineNumber ?? -1}:${n.callFrame.columnNumber ?? -1}`;
  return fires.map((f) => {
    const own = samples.filter((s) => s.t >= f.ts && s.t <= f.ts + f.dur);
    const total = new Map(), self = new Map(), where = new Map();
    own.forEach((s, i) => {
      const dt = ((own[i + 1]?.t ?? f.ts + f.dur) - s.t) / 1000;
      const n = nodes.get(s.node); if (!n) return;
      self.set(key(n), (self.get(key(n)) ?? 0) + dt);
      const seen = new Set();
      for (let x = s.node; x !== undefined; x = parent.get(x)) {
        const m = nodes.get(x); if (!m || m.callFrame.functionName === '(root)') continue;
        const k = key(m); if (seen.has(k)) continue; seen.add(k);
        total.set(k, (total.get(k) ?? 0) + dt); where.set(k, m.callFrame);
      }
    });
    return {
      at: Math.round((f.ts - t0) / 1000), ms: Math.round(f.dur / 1000),
      self: [...self].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${Math.round(v)} ms ${k}`),
      total: [...total].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => { const c = where.get(k); return `${Math.round(v)} ms ${k}  «${c.url ? source(c.url, c.lineNumber, c.columnNumber) : ""}»`; }),
    };
  });
}

const server = await serveDist(dist);
const browser = await (engine === 'webkit' ? webkit : chromium).launch({ headless: !headed });
const out = [];
try {
  for (const path of PAGES) {
    if (profile) {
      const r = await once(browser, server.base, path, true);
      console.log(`\n# ${path} CPU ${cpu}×: LoAF max ${Math.round(r.loafMax)} ms, Frame-Callback max ${Math.round(r.cbMax)} ms`);
      for (const p of longFrames(r.prof)) console.log(`\n@ ${p.at} ms, ${p.ms} ms\n  eigene Zeit: ${p.self.join(' | ')}\n  inklusive:\n    ${p.total.join('\n    ')}`);
      continue;
    }
    const rs = [];
    for (let k = 0; k < runs; k++) rs.push(await once(browser, server.base, path, false));
    const m = (f) => median(rs.map((r) => r[f]));
    const row = { path, engine, cpu: engine === 'chromium' ? cpu : 1, loafMax: m('loafMax'), loaf50: m('loaf50'), loafLate: m('loafLate'), cbMax: m('cbMax'), cb50: m('cb50'), layoutMax: m('layoutMax'), gapMax: m('gapMax'), gap34: m('gap34'), gapP95: m('gapP95'), frames: m('frames'), runs: rs.map(({ prof, ...r }) => r) };
    out.push(row);
    if (!json) console.log(`${path.padEnd(48)} ${engine} ${row.cpu}×  LoAF max ${row.loafMax.toFixed(0)} ms (>50: ${row.loaf50}, ab 3 s max ${row.loafLate.toFixed(0)})  rAF-Callback max ${row.cbMax.toFixed(0)} ms (>50: ${row.cb50}, Layout ${row.layoutMax.toFixed(1)})  rAF-Lücke max ${row.gapMax.toFixed(0)} ms, >34 ms: ${row.gap34}, p95 ${row.gapP95.toFixed(1)}  [${rs.map((r) => Math.round(r.cbMax)).join('/')}]`);
  }
} finally {
  await browser.close();
  server.close();
}
if (json) console.log(JSON.stringify(out, null, 1));
