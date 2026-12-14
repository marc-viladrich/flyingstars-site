// Messung des Highlight-Takts der Showfolge oben (Fallstudien-Kopf) über die Player-Uhr, nicht nach Augenmaß.
// Bildet step() aus src/scripts/show-sequence.js für die Show oben (paced) nach: geglättetes Tempo, Überblendung XF_PACED
// bei nicht anschließenden Szenen, nahtloser Wechsel bei anschließenden (joined), Start kurz vor dem ersten Motiv.
// Je Motiv mit Standzeit (paceSegments → stand [f, e]): Aufbau (leuchtend, vor f), Steht (f bis e, ohne Überblendung),
// Auflösen (leuchtend, nach e) und Wolke (dunkel oder Überblendung bis zum nächsten Aufbau); dazu die Dauer eines Umlaufs.
//
// Aufruf: node tools/showfolge-takt/messen.mjs [--alt <Pfad zu altem show-sequence-time.mjs>] [--json] slug …
// --alt misst mit dem alten Zeitmodul und den alten Player-Regeln (ohne Standzeit-Schutz), die Motive bleiben dieselben.
import { readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { decodeFsb } from '../../src/scripts/show-data-fsb.js';
import { unpackClip } from '../../src/scripts/show-data.js';
import * as current from '../../src/scripts/show-sequence-time.mjs';
import { teaserDirection } from '../../src/scripts/show-sequence-direction.mjs';
import { paceSegments } from '../../src/scripts/show-sequence-pace.mjs';

const XF_PACED = 1.1, RATE_PACED = 0.12, FPS = 60;
const ROOT = new URL('../../public/media/projekte/', import.meta.url);

export function loadShow(slug) {
  const index = JSON.parse(readFileSync(new URL(`${slug}/showfolge.json`, ROOT), 'utf8'));
  const scenes = index.scenes.filter((s) => !s.storyOnly);
  const clips = scenes.map((s) => unpackClip(decodeFsb(readFileSync(new URL(`${slug}/showfolge/${s.id}.fsb`, ROOT)))));
  return { index, scenes, clips };
}

/** Simuliert die Uhr der Show oben über `loops` Umläufe. Liefert je Bild { cur, tau, xf } (xf: { to, tauB }). */
export function simulate({ index, scenes, clips }, { time = current, legacy = false, userK = 1, loops = 1.3, fps = FPS } = {}) {
  const N = scenes.length, BASE = index.speed ?? 5, GAP = index.gapSpeed ?? 1;
  const direction = teaserDirection(index.teaser);
  const segs = clips.map((c, i) => direction?.sections.get(scenes[i].id) ?? paceSegments(c, scenes[i].gaps ?? []));
  const caps = (i) => ({ ...current.PACE_CAPS, stand: scenes[i].stand ?? index.stand ?? current.PACE_CAPS.stand });
  const inGap = (i, t) => (scenes[i].gaps ?? []).some(([a, b]) => t >= a && t < b);
  const slowAt = (i, t) => (scenes[i].slow ?? []).reduce((k, [a, b, f]) => (t >= a && t < b ? k * f : k), 1);
  const natural = (i, t) => BASE * userK * (scenes[i].speed ?? 1) * (inGap(i, t) ? GAP : 1) * slowAt(i, t);
  // Alte Regeln: ohne Standzeiten (mit dem heutigen Modul gleichwertig zum Stand vor dem 09.12.2026)
  const rateSegs = legacy ? segs.map((list) => list.map(({ stand, ...seg }) => seg)) : segs;
  const rateOf = (i, t) => time.pacedRate(t, natural(i, t), scenes[i].holds ?? [], rateSegs[i], userK, legacy ? undefined : caps(i));
  const joined = (i, n) => (n === i + 1 && Math.abs((scenes[n].from ?? NaN) - (scenes[i].to ?? NaN)) < 0.05) || (index.loopJoined && i === N - 1 && n === 0);
  const dt = 1 / fps;
  let cur = 0, xf = null, wrapped = 0;
  const motif = segs[0].find((x) => x.kind !== 'dark'), at = motif ? motif.a : clips[0].duration;
  let tau = Math.max(0, at - 0.35 * rateOf(0, Math.max(0, at - 0.01))), rate = rateOf(0, tau);
  const frames = [];
  const totalScenes = Math.ceil(N * loops);
  let entered = 0;
  const step = (d) => {
    const c = clips[cur];
    if (xf) {
      tau = Math.min(c.duration, tau + d * rate);
      xf.u += d / XF_PACED;
      xf.tauB = Math.min(clips[xf.to].duration, xf.tauB + d * rateOf(xf.to, xf.tauB));
      if (!legacy) xf.tauB = Math.min(xf.tauB, current.firstStandStart(segs[xf.to]));
      if (xf.u >= 1) { cur = xf.to; tau = xf.tauB; rate = rateOf(cur, tau); xf = null; }
      return;
    }
    const target = rateOf(cur, tau);
    rate = !legacy && target < rate && current.standAt(segs[cur], tau) ? target : rate + (target - rate) * (1 - Math.exp(-d / RATE_PACED));
    tau = legacy ? tau + d * rate : current.stopAtStand(segs[cur], tau, tau + d * rate);
    const n = (cur + 1) % N;
    if (joined(cur, n)) {
      if (tau >= c.duration) {
        let carry = tau - c.duration;
        if (direction) {
          const nextRate = rateOf(n, 0);
          carry *= nextRate / rate;
          rate = nextRate;
        }
        tau = legacy ? carry : current.stopAtStand(segs[n], -1, carry);
        if (n === 0) wrapped++;
        cur = n; entered++;
      }
      return;
    }
    if (tau >= c.duration - XF_PACED * rate && (legacy || tau >= current.lastStandEnd(segs[cur]))) {
      if (n === 0) wrapped++;
      xf = { to: n, tauB: 0, u: 0 }; entered++; step(0); return;
    }
    tau = Math.min(tau, c.duration);
  };
  for (let k = 0; entered < totalScenes && k < fps * 3600; k++) {
    frames.push({ cur, tau, xf: xf ? { to: xf.to, tauB: xf.tauB } : null, loop: wrapped });
    step(dt);
  }
  return { frames, segs, dt };
}

const label = (segs, t) => {
  const s = segs.find((x) => t >= x.a && t < x.b) ?? segs.at(-1);
  if (!s || s.kind === 'dark') return 'dark';
  if (s.stand) return t < s.stand[0] ? 'lit' : t < s.stand[1] ? 'stand' : 'lit';
  return 'lit';
};

/** Je Motiv (Standzeit) Aufbau / Steht / Auflösen / Wolke in Sekunden, erster Umlauf; dazu die Umlaufdauer. */
export function measure(show, opts = {}) {
  const { frames, segs, dt } = simulate(show, opts);
  // Bild → (Szene, Abschnitt, Art); in der Überblendung zählt sie als Wolke
  const tags = frames.map((f) => {
    if (f.xf) return { kind: 'xf' };
    const k = segs[f.cur].findIndex((x) => f.tau >= x.a && f.tau < x.b);
    return { kind: label(segs[f.cur], f.tau), key: `${f.cur}:${k}`, cur: f.cur, seg: segs[f.cur][k], loop: f.loop };
  });
  const motifs = [];
  for (let i = 0; i < tags.length; i++) {
    const t = tags[i];
    if (t.kind !== 'stand' || t.loop > 0) continue;
    let j = i; while (j < tags.length && tags[j].kind === 'stand' && tags[j].key === t.key) j++;
    let b = i; while (b > 0 && tags[b - 1].kind === 'lit') b--;
    let e = j; while (e < tags.length && tags[e].kind === 'lit') e++;
    let w = e; while (w < tags.length && (tags[w].kind === 'dark' || tags[w].kind === 'xf')) w++;
    const prev = motifs.at(-1);
    if (prev && prev.key === t.key) { prev.steht += (j - i) * dt; i = j - 1; continue; }
    motifs.push({ key: t.key, scene: show.scenes[t.cur].id, at: t.seg.stand.map((x) => +x.toFixed(1)).join('–'), aufbau: (i - b) * dt, steht: (j - i) * dt, aufloesen: (e - j) * dt, wolke: (w - e) * dt });
    i = j - 1;
  }
  // Umlauf: vom ersten Steh-Bild bis zum ersten Steh-Bild des zweiten Umlaufs
  const first = tags.findIndex((t) => t.kind === 'stand');
  const again = tags.findIndex((t, i) => i > first && t.kind === 'stand' && t.loop > 0 && t.key === tags[first].key);
  return { motifs, cycle: again > 0 ? (again - first) * dt : NaN };
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const altAt = args.indexOf('--alt');
  const alt = altAt >= 0 ? await import(pathToFileURL(args.splice(altAt, 2)[1]).href) : null;
  const json = args.includes('--json');
  const out = {};
  for (const slug of args.filter((a) => !a.startsWith('--'))) {
    const show = loadShow(slug);
    out[slug] = measure(show, alt ? { time: alt, legacy: true } : {});
    if (json) continue;
    const { motifs, cycle } = out[slug];
    console.log(`\n${slug}: ${motifs.length} Motive, Umlauf ${cycle.toFixed(1)} s`);
    console.log('Szene  Stand(Ausschnitt-s)  Aufbau  Steht  Auflösen  Wolke');
    for (const m of motifs) console.log(`${m.scene.padEnd(6)} ${m.at.padEnd(20)} ${m.aufbau.toFixed(2).padStart(6)} ${m.steht.toFixed(2).padStart(6)} ${m.aufloesen.toFixed(2).padStart(9)} ${m.wolke.toFixed(2).padStart(6)}`);
  }
  if (json) console.log(JSON.stringify(out, null, 1));
}
