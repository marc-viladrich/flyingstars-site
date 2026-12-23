import { mix, WARM, steadyClock } from "./show-motion.js";
import { transitions, planClouds } from "./scenes/interludes.js";
import { TEMPO, lightRunCandidate } from "./show-tempo.js";
import { compute } from "./scenes/compute.js";
import { prepareScene } from "./scenes/index.js";
import { prepareQuietLight } from "./show-playback-motion.js";

const nearWhite = (r, g, b) => Math.min(r, g, b) > 190 && Math.max(r, g, b) - Math.min(r, g, b) < 45;
/**
 * The show for one occasion and package: the occasion's motifs in order, each in its version for the package, as one
 * scene that starts again after the last motif. Every beat carries its motif (segment) for the controller. Drones that
 * would light warm white take the package's colour (Marc, round 9: SPARK orange, HORIZON pink, ODYSSEY blue); motifs
 * with their own colours keep them.
 * Zwölfte Fassung: the last picture of every motif stands TEMPO.hold (3 s) in every package.
 * Dreizehnte Fassung (Marc, 30.10.2026):
 * - A motif may need a minimum drone count (`minDrones` an der Fassung, seit der sechzehnten Fassung je Paket, see
 *   LADDER in content/show-configurator.js); below it the motif is not part of the show.
 * - The light run only where it fits (runFits() in show-tempo.js: lines and outlines without their own light).
 * - The living cloud every three to four pictures, at most five (planClouds() in scenes/interludes.js); builders may
 *   ask for it inside a story, also for single parts (beat.cloud = ["star"]).
 */
const now = () => (typeof performance === "undefined" ? Date.now() : performance.now());
/** Gibt den Hauptthread für einen Task frei (MessageChannel: ohne die 4-ms-Mindestpause von setTimeout). */
const nextTask = () => new Promise((resolve) => {
  if (typeof MessageChannel === "undefined") { setTimeout(resolve, 0); return; }
  const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); resolve(); }; c.port2.postMessage(0);
});
const playableVersions = (motifs, pkg, n) => motifs.map((m, segment) => [m, segment])
  .filter(([m]) => m.tiers[pkg] && (m.tiers[pkg].minDrones ?? 0) <= n);

/** Vorladen und Szenenbau verwenden dieselbe Auswahl und dieselben Caches. */
export function preloadScenes(motifs, pkg, n) {
  return Promise.all(playableVersions(motifs, pkg, n).map(([m]) => prepareScene(m.tiers[pkg], n)));
}

/** Ein überholter Aufbau (stale) hört an der nächsten Pause auf; der Aufrufer zeigt dafür keinen Fehler. */
export class StaleBuildError extends Error {}

/** Platz eines Segments in der Runde: dieses Motiv, sonst (Paket ohne das Motiv) das nächste, sonst der Anfang. Dieselbe
 * Regel wie render() in show-configurator.js, damit das zuerst gebaute Motiv auch das gezeigte ist. */
function landing(shown, at) {
  const exact = shown.findIndex(([, segment]) => segment === at);
  return Math.max(0, exact >= 0 || at === null ? exact : shown.findIndex(([, segment]) => segment > at));
}

/**
 * Baut die Runde Motiv für Motiv (23.12.2026: vorher lief jeder Schritt über alle 11 bis 51 Motive, bevor das erste stand).
 * - onFirst(beats, segment): bekommt das Motiv `first` (Segment, null = Anfang), sobald es steht; der Rest folgt danach.
 * - stale(): true, sobald eine neuere Auswahl gilt; der Aufbau endet mit StaleBuildError.
 * - segments: Map fertiger Motive für dieselbe Drohnenzahl. Ein geänderter Text baut so nur den Text neu. Mit Map bekommt
 *   die Szene Kopien der Bilder, weil planClouds() die Wolken je Runde setzt.
 * - lead: Segmente, die die Runde eröffnen (frisch freigeschaltete Motive), danach die übliche Reihenfolge.
 * - onMotif(beats, segment): jedes Motiv, sobald es fertig ist (Minis der neuen Motive, show-unlocks.js).
 */
export async function buildSequence(motifs, pkg, n, tint, occasion = "", { continuousPlayback = false, first = null, onFirst = null, stale = () => false, segments = null, lead = [], onMotif = null } = {}) {
  const playing = playableVersions(motifs, pkg, n);
  // Runde 25b: ab HORIZON laufen die 3D- und eigenen Motive zuerst, die flachen Katalog- und Showformationen füllen danach auf
  const usual = pkg === "SPARK" ? playing : [...playing.filter(([m]) => !m.flat), ...playing.filter(([m]) => m.flat)];
  const shown = lead.length ? [...lead.map((s) => usual.find(([, q]) => q === s)).filter(Boolean), ...usual.filter(([, q]) => !lead.includes(q))] : usual;
  const plan = transitions(occasion, shown.length, pkg);
  const tinted = (pts) => (tint ? pts.map((p) => (nearWhite(p[3], p[4], p[5]) ? [p[0], p[1], p[2], ...mix(WARM, tint, 0.7)] : p)) : pts);
  const check = () => { if (stale()) throw new StaleBuildError(); };
  // 18.11.2026 (Ruckeln beim Start der Preisseite und am Teaser): der Aufbau gibt den Hauptthread frei, sobald er 8 ms am
  // Stück gerechnet hat (eigener Task je Motiv statt eines langen Tasks über alle Motive)
  let slice = now();
  const pause = async () => { if (now() - slice > 8) { await nextTask(); slice = now(); check(); } };

  const loads = new Map();
  const keyOf = ([m, segment]) => { const v = m.tiers[pkg]; return `${segment}|${m.id}|${v.value ?? ""}|${v.style ?? ""}`; };
  const prepare = (item) => {
    const [m, segment] = item;
    if (segments?.has(keyOf(item))) return null;
    if (!loads.has(segment)) { const load = prepareScene(m.tiers[pkg], n); load.catch(() => {}); loads.set(segment, load); }
    return loads.get(segment);
  };
  const finish = async (beats) => {
    await steady(beats, pause);
    const undecided = [];
    for (const b of beats) {
      await pause();
      b.run = lightRunCandidate(b);
      if (b.run === undefined) undecided.push(b);
    }
    if (undecided.length) {
      const runs = await compute('lightRuns', undecided.map((b) => b.pts));
      undecided.forEach((b, i) => { b.run = runs[i]; });
    }
    if (continuousPlayback) for (const b of beats) {
      await pause();
      const quiet = prepareQuietLight(b);
      if (quiet) b.quietLight = quiet;
    }
    return beats;
  };
  const motif = async (item) => {
    const [m, segment] = item, key = keyOf(item), known = segments?.get(key);
    if (known) { onMotif?.(known, segment); return known; }
    const build = await prepare(item);
    check();
    await pause();
    const { beats } = await build();
    beats.forEach((b, i, all) => {
      b.segment = segment; b.motif = m.label;
      // Den einzelnen Kolibri in allen Größen etwas links und tiefer zeigen.
      // Nur den Kamerarahmen bewegen, damit Standbild und Flug dieselbe Spur behalten.
      if (m.id === "kolibri" && all.length === 1) {
        b.fitPts = (b.fitPts ?? b.pts).map(([x, y, z]) => [x + 0.06, y + 0.05, z]);
      }
      if (i === all.length - 1) b.hold ??= TEMPO.hold;
      if (!b.realLogo) b.pts = tinted(b.pts); // echte Logos behalten ihre Farben (scenes/show-logos.js)
    });
    await finish(beats);
    segments?.set(key, beats);
    onMotif?.(beats, segment);
    return beats;
  };
  // a transition belongs to the next motif, so a package switch never lands on a figure
  const through = (tr, [m, segment]) => { const b = tr.figure(n); return finish([{ ...b, pts: tinted(b.pts), segment, motif: m.label, cloud: true }]); };
  const own = (beats) => (segments ? beats.map((b) => ({ ...b })) : beats);

  // Ohne onFirst alle Dateien sofort anfragen. Mit onFirst zuerst nur das gezeigte Motiv und danach wenige im Voraus,
  // damit eine neue Auswahl nicht hinter Dutzenden schon verteilter Aufträge im Worker wartet.
  const ahead = onFirst ? 4 : shown.length;
  if (onFirst && shown.length) {
    const item = shown[landing(shown, first)];
    const beats = own(await motif(item));
    check();
    onFirst(beats, item[1]);
    await nextTask(); slice = now(); check();
  }
  const beats = [];
  for (const [s, item] of shown.entries()) {
    for (const next of shown.slice(s, s + ahead)) prepare(next);
    const tr = s > 0 && plan.find((q) => q.before === s);
    if (tr?.figure) beats.push(...await through(tr, item));
    beats.push(...own(await motif(item)));
  }
  const loop = shown.length && plan.find((q) => q.before === shown.length); // before the round starts again
  if (loop?.figure) beats.push(...await through(loop, shown[0]));
  planClouds(beats);
  return { beats, loopTo: 0 };
}
/** Prüfe jeden Punkt: bei großen Reserven überspringt eine Stichprobe sonst kleine bewegte Teile wie Räder.
 * Zeit außen, Drohnen innen: Motive mit einer Pose je Zeitpunkt (frame(t)) rechnen sie so einmal je Zeitpunkt statt je
 * Drohne neu (lightRunCandidate() in show-tempo.js). Das Ergebnis hängt nicht von der Reihenfolge ab. */
function moves(b) {
  if (!b.live) return false;
  const n = b.pts.length, o = [0, 0, 0, 1];
  for (const t of [0, 0.35, 0.9, 1.7, 2.6, 4.1, 6.3]) {
    for (let j = 0; j < n; j++) {
      const p = b.pts[j];
      o[0] = p[0]; o[1] = p[1]; o[2] = p[2] || 0; o[3] = 1; b.live(p, j, t, o);
      if (Math.abs(o[0] - p[0]) + Math.abs(o[1] - p[1]) + Math.abs(o[2] - (p[2] || 0)) > 1e-6) return true;
    }
  }
  return false;
}
/**
 * Vierzehnte Fassung (Marc, 30.10.2026: keine Finten): Jedes Bild, das sich selbst bewegt, läuft nach steadyClock() in
 * show-motion.js: Es steht im Anflug, läuft sanft an und kommt vor dem nächsten Bild zum Stehen. Ein Bild mit
 * `clock: "continue"` setzt die Uhr des vorigen Bildes fort (dieselbe Drehung, derselbe Flügelschlag), statt sie
 * zurückzudrehen.
 */
async function steady(beats, pause = async () => {}) {
  let prev = null;
  for (const b of beats) {
    await pause(); // je Bild ein Stück: moves() prüft jede Drohne zu sieben Zeitpunkten
    if (b.clock === "authored" || !moves(b)) { prev = null; continue; }
    const own = b.live, from = b.clock === "continue" && prev && prev.segment === b.segment ? prev.clockEnd : 0;
    // Bereits im Anflug gezeichnete Konturen laufen ohne zweite Anfahrrampe weiter.
    const lead = b.drawLead ?? 0;
    const clock = steadyClock(b.hold ?? 2.2, { from, ramp: lead ? 0 : undefined });
    b.live = (p, j, t, o) => own(p, j, lead && t < 0 ? Math.max(-lead, t) : clock(t), o);
    b.hold = clock.hold;
    b.clockEnd = clock.end;
    b.steady = { raw: own, from, end: clock.end }; // für den Finten-Wächter (scripts/show-finte.test.mjs)
    prev = b;
  }
}
