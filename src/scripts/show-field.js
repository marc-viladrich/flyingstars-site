// Drone field of the show configurator: one dot per drone, flown like a real show (see show-flight.js; the physics
// test in tests/show-physics.spec.ts checks every scene).
//
// A scene is { beats: [beat, …], loopTo? }. A beat is { pts, groups?, live?, hold?, caption?, lift?, swirl?,
// shimmer? }: pts are resting places [x, y, z, r, g, b] in the scene's own units; groups name consecutive parts of
// pts ({ name, count, rigid? }). Object permanence: a drone keeps its group from beat to beat (the rocket stays the
// rocket, the arrow stays the arrow); a rigid group flies as one piece, keeping every drone's place within it. Only
// drones whose part ends or begins are reassigned, by optimal assignment. live(base, index, t, out) moves a drone
// around its resting place and sets its light; out = [x, y, z, alpha]. Transitions follow the client's Vercel
// prototype: staggered starts, drones joining fly in from outside like shooting stars, drones leaving fly out.
// A beat may name fitPts (the points that must stay in view; parts that leave the picture are left out).
// A sequence of motifs is one scene: beats carry their motif as segment (one scale per motif, optionally split by a
// named frame). The render loop stops when nothing moves; paused or reduced motion shows the motif at rest.
//
// Zwölfte Fassung (30.10.2026):
// - Virtuelle Show-Uhr: alle Zeiten laufen über `vt`, das nur die Render-Schleife vorrückt (mal Tempofaktor). Pause
//   friert das exakte Bild ein, statt ein fertiges Motiv zu zeigen; setRate() ändert das Tempo.
// - Lebendige Wolke (beat.cloud, nur beim automatischen Weiterlaufen): gestaffelter Start je Drohne nach ihrer Stelle
//   im Lichtlauf, gekrümmte quadratische Bézier-Bahn über einen zufälligen Mittelpunkt (auch in der Tiefe), im Flug
//   gedimmt mit deterministischem Funkeln; die Form schaltet sich erst beim Ankommen ein.
// - Grundhelligkeit und Lichtlauf: siehe lift() und runLight() in show-tempo.js.
//
// Dreizehnte Fassung (Marc, 30.10.2026):
// - Teil-Umbau als lebendige Wolke: beat.cloud darf eine Liste von Teilnamen sein. Dann fliegen nur die Drohnen dieser
//   Teile durch die Wolke, der stehende Rest (Buchdeckel, Vorhang, Hand) fliegt normal und bleibt ruhig.
// - Der Lichtlauf kommt nur noch dort, wo buildSequence() beat.run gesetzt hat (Linien und Konturen ohne eigenes Licht).
// - show(…, { cloud: true }) erreicht ein Bild auch auf Klick durch die Wolke (Freischalten eines Motivs am Regler).
//
// Vierzehnte Fassung (Marc, 30.10.2026 abends):
// - Der Rücksprung vom letzten zum ersten Bild läuft immer durch die lebendige Wolke (step()); den Wechsel des Anlasses
//   schickt der Konfigurator mit show(…, { cloud: true }) ebenfalls hindurch.
// - Lichtlauf und Staffelung der Wolke folgen den Linien der Form (rankOf() → lightOrder(), show-tempo.js).
import { assign, flightTime, along, ease, LIMITS } from "./show-flight.js";
import { TEMPO, lift, runLight, rankOf, hilbertOrder } from "./show-tempo.js";
import { quietLightBoost, quietLightStrength } from "./show-playback-motion.js";
import { createFieldRenderer, SPRITE_RAD } from "./show-field-renderer.js";
import { showFrameScheduler } from "./show-frame.js";

// Vorschauen mischen gezeichnete Konturen mit LED-Farben aus den Showdaten. Der
// Sprite-Kern hellt jeden Kanal um 70 auf. Fehlende Helligkeit nur im
// mittleren Bereich und am Kern ergänzen, ohne schwarze Reserven, Lichtläufe
// oder die Punktgröße zu verändern. Keine Belichtungsregelung pro Bild.
export function previewLight(a, r, g, b, original = false) {
  if (a <= 0.06) return a;
  const core = (0.213 * Math.min(255, r + 70) + 0.715 * Math.min(255, g + 70) + 0.072 * Math.min(255, b + 70)) / 255;
  if (original) {
    // Die LED-Spuren tragen die Dimmung der realen Show bereits in sich.
    // Farbiges Licht bekommt einen hellen Kern. Das Loch im Auge und
    // abgeschaltete Pixel bleiben dunkel, Farbton und Punktgröße bleiben erhalten.
    const u = Math.min(1, (a - 0.06) / 0.94);
    const exposed = 1 - (1 - u) ** 4;
    return 0.06 + exposed * (0.94 + 1.08 * Math.max(0, 0.94 - core)) + Math.max(0, a - 1);
  }
  const mid = Math.max(0, 1 - a);
  const fill = Math.max(0, 0.86 - core);
  return a + (Math.min(1, a) - 0.06) * (0.94 * mid + 0.78 * fill);
}

const INITIAL_CAPACITY = 1500;
// Runde 6 (18.11.2026, Marc: „very bad performance problems for the configurator“): die optimale Zuordnung kostet kubisch;
// mit 1000 Drohnen hielt ein Bildwechsel den Hauptthread bei 4× Drossel 2,2 s an (Blöcke von 150: noch 210 ms, von 64: 83 ms; exakt bis 200 kostete der Einflug von 200 Drohnen im Teaser noch 30 ms). Bis OPTIMAL_MAX Drohnen bleibt sie optimal.
// Darüber werden Drohnen und Plätze in Hilbert-Reihenfolge in gleich viele Blöcke von höchstens BLOCK geteilt und je Block
// optimal zugeordnet: benachbarte Drohnen fliegen zu benachbarten Plätzen, innerhalb des Blocks ohne Kreuzungen. Jeder Block
// bekommt mindestens so viele Plätze wie Drohnen. (Vorher galt ab 1000 eine reine Hilbert-Zuordnung ohne Optimierung.)
const OPTIMAL_MAX = 128, BLOCK = 48;
const spriteKey = (r, g, b, halo) => (((r >> 4) * 256 + (g >> 4) * 16 + (b >> 4)) * 2) * 10_000 + Math.round(halo * 2);
export function assignScalable(from, to) {
  const n = from.length / 3, m = to.length / 3;
  if (Math.max(n, m) <= OPTIMAL_MAX) return assign(from, to);
  const rows = hilbertOrder(n, (i) => from[i * 3], (i) => from[i * 3 + 1]);
  const cols = hilbertOrder(m, (i) => to[i * 3], (i) => to[i * 3 + 1]);
  const result = new Int32Array(n), blocks = Math.ceil(n / BLOCK);
  for (let b = 0; b < blocks; b++) {
    const r0 = Math.floor((b * n) / blocks), r1 = Math.floor(((b + 1) * n) / blocks);
    const c0 = r0 + Math.floor((b * (m - n)) / blocks), c1 = r1 + Math.floor(((b + 1) * (m - n)) / blocks);
    const f = new Float64Array((r1 - r0) * 3), t = new Float64Array((c1 - c0) * 3);
    for (let k = r0; k < r1; k++) f.set(from.subarray(rows[k] * 3, rows[k] * 3 + 3), (k - r0) * 3);
    for (let k = c0; k < c1; k++) t.set(to.subarray(cols[k] * 3, cols[k] * 3 + 3), (k - c0) * 3);
    const a = assign(f, t);
    for (let k = r0; k < r1; k++) result[rows[k]] = cols[c0 + a[k - r0]];
  }
  return result;
}
const TILT = 0.14, TILT_C = Math.cos(TILT), TILT_S = Math.sin(TILT); // Kippung der Bühne (render), auch für die Wolkenbahnen
const hash = (x) => { const s = Math.sin(x * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
const smooth = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));
/** Outside place of drone i (display units): where drones join from and leave to, dark when idle. */
const outside = (i, out) => {
  const a = hash(i) * Math.PI * 2, r = 1.2 + 0.2 * hash(i + 0.5);
  out[0] = Math.cos(a) * r * 1.1; out[1] = Math.sin(a) * r * 0.75; out[2] = (hash(i + 0.25) - 0.5) * 0.8; return out;
};

// Sechzehnte Fassung, Startseiten-Showreel (additiv, der Konfigurator setzt nichts davon): cloudTime und cloudSpread
// verkürzen bzw. beruhigen die lebendige Wolke (Mindestdauer bzw. Versatz der Bahn-Mittelpunkte, 1 = wie bisher); ein
// Bild darf mit `drones` eine eigene Drohnenzahl für die Größe der Lichter nennen (Schärfe-Effekt beim Logo), die
// Lichtgröße folgt dann in kleinen Stufen über etwa eine halbe Sekunde, ohne zu springen.
// Himmel (15.11.2026, additiv, Konfigurator und Teaser setzen nichts davon): outside(i, out) legt fest, woher hinzukommende
// Drohnen kommen und wohin überzählige fliegen (Anzeigeeinheiten; die Show-Folge bei #warum-drohnen lässt sie von unten
// aufsteigen statt seitlich einzufliegen). drones(n) liefert Lage, Licht und Farbe der ersten n Drohnen in Canvas-Pixeln,
// radius() die aktuelle Lichtgröße in Gerätepixeln: Damit übernimmt der Himmel-Schwarm die Drohnen ohne Sprung.
// Himmel, Runde 3 (17.11.2026, additiv, Konfigurator und Teaser setzen nichts davon): flightRate = Tempo der Show-Uhr,
// solange ein Bild angeflogen wird (Wolke oder Flug), unabhängig vom Tempo des Bildes selbst (setRate); null = wie bisher.
// joinLate: Drohnen, die dunkel dazukommen, bleiben im Flug dunkel und leuchten erst kurz vor ihrem Platz auf, überzählige
// gehen gleich zu Beginn ihres Rückflugs aus (sonst stehen sie beim Wechsel 2D → 3D als lose Punktwolke neben dem Bild).
// Himmel, Runde 4 (18.11.2026, additiv): lightScale vergrößert die Lichter (Indoor-Reihe mit 50 Drohnen: Indoor-Drohnen
// stehen nah und leuchten groß; 1 = wie bisher). flightMax: längste Dauer eines Anflugs in echten Sekunden; ein längerer
// Anflug läuft entsprechend schneller als flightRate (0 = keine Grenze, wie bisher).
// Runde 10 (Marc 20.11.2026: „die Motive sind zu weit nach unten gerückt … können an den oberen Rand“, additiv, der Himmel
// setzt nichts davon): view() nennt den Teil der Leinwand, den nichts verdeckt, als Abstände oben/unten in CSS-Pixeln (der
// Konfigurator: über seiner Steuerleiste); die Motive stehen in dessen Mitte statt in der Mitte der ganzen Leinwand, die
// Leiste zählt nicht mehr mit. fitProjected: die Einpassung misst das Motiv so, wie es gezeichnet wird (mit Kippung und
// Perspektive), statt nur die Punkte; 3D-Motive mit Tiefe rutschten sonst nach unten bzw. stießen oben an.
export function createField(canvas, { onBeat, onTick, cloudTime = 1, cloudSpread = 1, outside: away = outside, flightRate = null, joinLate = false, lightScale = 1, flightMax = 0, view = null, fitProjected = false, fitWhenUsed = false, balanceLights = false, playFromStart = false } = {}) {
  const frames = showFrameScheduler(canvas.ownerDocument ?? document);
  const reduceQuery = matchMedia("(prefers-reduced-motion: reduce)");
  let capacity = INITIAL_CAPACITY;
  let pos = new Float64Array(capacity * 3), col = new Float32Array(capacity * 3), alpha = new Float32Array(capacity), vel = new Float64Array(capacity * 3);
  let from = new Float64Array(capacity * 3), fromCol = new Float32Array(capacity * 3), fromAlpha = new Float32Array(capacity), fromVel = new Float64Array(capacity * 3);
  let delay = new Float32Array(capacity), prev = new Float64Array(capacity * 3), flowOf = new Float32Array(capacity);
  let groupOf = new Array(capacity).fill(""), localOf = new Int32Array(capacity);
  let mid = new Float64Array(capacity * 3), rankNow = new Float32Array(capacity); // Wolke: Mittelpunkt der Bahn, Stelle im Lichtlauf
  let inCloud = new Uint8Array(capacity); // diese Drohne fliegt im laufenden Übergang durch die lebendige Wolke
  // live: [x, y, z, Licht, r, g, b]; Runde 17: ein Bild darf die Farbe einer Drohne in live setzen (live[4] ≠ NaN), z. B.
  // der Umbau, der unterwegs von der alten zur neuen Farbe wechselt; sonst gilt die Farbe des Punkts. rest gibt sie weiter.
  const spot = [0, 0, 0], out = [0, 0, 0], live = [0, 0, 0, 1, NaN, 0, 0], rest = [0, 0, 0, 1, 0, 0, 0];
  for (let i = 0; i < capacity; i++) { away(i, spot); pos.set(spot, i * 3); col.set([246, 241, 232], i * 3); }
  function ensureCapacity(required) {
    if (required <= capacity) return;
    const old = capacity, next = Math.max(required, capacity * 2);
    const grow = (array, width = 1) => { const expanded = new array.constructor(next * width); expanded.set(array); return expanded; };
    pos = grow(pos, 3); col = grow(col, 3); alpha = grow(alpha); vel = grow(vel, 3);
    from = grow(from, 3); fromCol = grow(fromCol, 3); fromAlpha = grow(fromAlpha); fromVel = grow(fromVel, 3);
    delay = grow(delay); prev = grow(prev, 3); flowOf = grow(flowOf); localOf = grow(localOf);
    mid = grow(mid, 3); rankNow = grow(rankNow); inCloud = grow(inCloud);
    groupOf.length = next; groupOf.fill("", old);
    for (let i = old; i < next; i++) { away(i, spot); pos.set(spot, i * 3); col.set([246, 241, 232], i * 3); }
    capacity = next;
  }
  let W = 0, H = 0, DPR = 1, frame = 0, again = false, visible = true, lastT = 0, inset = { top: 0, bottom: 0 };
  let scene = null, beat = 0, beatAt = 0, flight = 0, spread = 0, order = null, active = 0, leaveEnd = 0, size = 1, fitK = 1, fitX = 0, fitY = 0;
  let renderer, lastLit = -1;
  let motionIndependent = false;
  const held = () => reduceQuery.matches || (!motionIndependent && document.documentElement.classList.contains("motion-paused")) || document.hidden;
  // Show-Uhr: vt rückt nur in der Render-Schleife vor, um die echte Zeit seit dem letzten Bild mal rate (höchstens
  // 0,1 s je Bild, damit ein ruckelndes Gerät die Show verlangsamt statt springen lässt)
  let droneCount = 300, radNow = 0, radAt = 0; // Drohnenzahl der Show (Größe der Lichter), aktuelle Lichtgröße
  let vt = 0, lastReal = 0, rate = 1, userPaused = false, cloud = false, settled = 0, flightN = 0, flightC = 0;
  const now = () => vt;
  // Erstes Bild der Seite (Runde 5, Marc: „wie bei den Referenzen … aus dem Schwarz … in so einer Punktewelle angeschaltet,
  // vom Zentrum aus“): das Motiv steht fertig, seine Lichter gehen als Welle von der Mitte nach außen an
  const REVEAL = 1.7;
  let revealAt = -1, revealR = new Float32Array(0);
  const still = () => held() || userPaused;

  function resize() {
    const dpr = Math.min(1.5, devicePixelRatio || 1), { width, height } = canvas.getBoundingClientRect();
    const nextInset = view?.() ?? { top: 0, bottom: 0 };
    if (width === W && height === H && dpr === DPR && nextInset.top === inset.top && nextInset.bottom === inset.bottom) return;
    W = width; H = height; DPR = dpr; inset = nextInset;
    const pixelWidth = Math.round(W * DPR), pixelHeight = Math.round(H * DPR);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    // mit view hängt die Einpassung von der Bühne ab: neu einpassen, das stehende Bild folgt sofort (Flüge ab dem nächsten)
    if (view && fitProjected && scene) {
      if (!fitWhenUsed) fit(scene.beats);
      useFit(scene.beats[beat]);
    }
    render();
  }
  /** Radius eines Lichts in Gerätepixeln: wie in der Probe 2,1 px bis 300 Drohnen (bis dahin wächst das Bild mit der
   * Drohnenzahl, der Abstand bleibt gleich), darüber kleiner, weil das Bild dichter wird (bei 600 etwa 1,6 px wie in
   * Studie 1). Kleine Bilder (Handy) bekommen kleinere Lichter, sonst laufen die Höfe dichter Formationen zu Flecken
   * zusammen: gemessen am Bildmaßstab S (CSS-Pixel), voll ab S = 250 (Desktop-Bühnen liegen bei 300–500). */
  // Sechzehnte Fassung (Marc, 31.10.2026: „ein Stückchen größer … dann erkennt man die Motive besser und sie wirken
  // eindrucksvoller“): Grundgröße 2,5 statt 2,1 px, und auf großen Bühnen wachsen die Lichter wieder mit, gedämpft mit
  // der Wurzel des Bildmaßstabs. Gemessen an einer 1440er Bühne (S ≈ 330): Fassung 14 ≈ 2,8 px (S × 0,0085), Fassung 15
  // 2,1 px, jetzt ≈ 2,6 px; bei 2560 px (S ≈ 690) 5,8 / 2,1 / 3,8 px. Kern und weicher Hof bleiben wie in Fassung 15.
  function dotRadius(n, S) {
    const dense = Math.min(1, Math.max(0.76, Math.sqrt(300 / Math.max(1, n)))), fitStage = Math.min(1, Math.max(0.45, S / 250));
    const base = 2.5 * Math.sqrt(Math.max(1, S / 300));
    return Math.max(1, Math.round(base * dense * fitStage * DPR * 4) / 4);
  }
  /** Reichweite des Hofs in Kernradien: 3,4 wie in der Probe; auf kleinen Bildern kürzer (bis 2), weil die Lichter dort
   * so dicht stehen, dass sich die Höfe sonst zu einer Fläche addieren. */
  const haloOf = (S) => Math.round(Math.min(3.4, Math.max(2, 3.4 * (S / 250))) * 5) / 5;

  /** Maßstab S und Mitte (ox, oy) des Bildes in CSS-Pixeln, eine Stelle für render(), screenOf() und drones(). Ohne view wie
   * bisher (schmale Leinwand: kleiner und etwas tiefer, weil oben Meldungen und unten Bedienung liegen); mit view in der
   * Mitte des freien Teils, auf schmalen Bühnen etwas breiter (Runde 10: „teilweise auch zu klein“). */
  function frameOf() {
    if (!view) { const narrow = W < 600; return { S: Math.min(W * 0.36, H * (narrow ? 0.38 : 0.6)), ox: W * 0.5, oy: H * (narrow ? 0.52 : 0.5) }; }
    const h = Math.max(1, H - inset.top - inset.bottom);
    return { S: Math.min(W * (W < 600 ? 0.4 : 0.36), h * 0.6), ox: W * 0.5, oy: inset.top + h * 0.5 };
  }
  /** Projected extent of point lists around centre (cx, cy) at scale k: the same tilt and perspective as render(). */
  function projectedBox(sets, cx, cy, k) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const set of sets) for (const p of set) {
      const ux = (p[0] - cx) * k * size, uy = (p[1] - cy) * k * size, uz = (p[2] || 0) * k * size;
      const Y = uy * TILT_C - uz * TILT_S, Z = uy * TILT_S + uz * TILT_C, pr = 3.4 / (3.4 - Z), X = ux * pr, V = Y * pr;
      x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, V); y1 = Math.max(y1, V);
    }
    return { x0, x1, y0, y1 };
  }
  /** Runde 10: wohin die Eigenbewegung (live) eines Bildes seine sichtbaren Punkte trägt (Korken-Fontäne, sich wendende
   * Seite, aufklappender Deckel): Stichproben über die Standzeit, höchstens 160 Punkte × 8 Zeitpunkte je Bild. Nur für
   * Bilder ohne fitPts; wer fitPts setzt, hat selbst entschieden, was im Bild bleiben muss (Teile, die abfliegen). */
  function motionPts(b) {
    if (!b.live || b.fitPts) return [];
    const out = [], o = [0, 0, 0, 1], span = Math.min(8, Number.isFinite(b.hold) ? b.hold : 2.2), every = Math.max(1, Math.floor(b.pts.length / 160));
    for (let s = 0; s <= 7; s++) for (let j = 0; j < b.pts.length; j += every) {
      const p = b.pts[j]; o[0] = p[0]; o[1] = p[1]; o[2] = p[2] || 0; o[3] = 1;
      try { b.live(p, j, (span * s) / 9, o); } catch { return out; }
      if (o[3] > 0.3 && Number.isFinite(o[0]) && Number.isFinite(o[1])) out.push([o[0], o[1], o[2] || 0]);
    }
    return out;
  }
  /** Nur die Punkte, die eine Kante des gezeichneten Bildes bilden können: am Rand einer der Richtungen x, Bildhöhe
   * (y·cos − z·sin, die Kippung) und deren Mischungen mit der Tiefe z (Perspektive). Die Einpassung rechnet dann je Schritt
   * mit einigen Dutzend statt mehreren tausend Punkten (gemessen, 50 Bilder × 1000 Punkte je show(): ohne Einpassung aufs gezeichnete Bild 2,6 ms, mit 5,8 ms; tragen alle Bilder
   * Eigenbewegung 4,2 → 12,2 ms; ohne diese Auswahl waren es 17–36 ms). */
  const EDGE_DIRS = [1, 0, 0, 0, TILT_C, -TILT_S, 0, 0, 1, 1, 0, 0.5, 1, 0, -0.5, 0, TILT_C, 0.5 - TILT_S, 0, TILT_C, -0.5 - TILT_S], ED = EDGE_DIRS.length / 3;
  function edgePts(sets) {
    const lo = new Float64Array(ED).fill(Infinity), hi = new Float64Array(ED).fill(-Infinity);
    for (const set of sets) for (const p of set) {
      const x = p[0], y = p[1], z = p[2] || 0;
      for (let i = 0, k = 0; i < ED; i++, k += 3) { const v = x * EDGE_DIRS[k] + y * EDGE_DIRS[k + 1] + z * EDGE_DIRS[k + 2]; if (v < lo[i]) lo[i] = v; if (v > hi[i]) hi[i] = v; }
    }
    for (let i = 0; i < ED; i++) { const m = (hi[i] - lo[i]) * 0.04; lo[i] += m; hi[i] -= m; }
    const out = [];
    for (const set of sets) for (const p of set) {
      const x = p[0], y = p[1], z = p[2] || 0;
      for (let i = 0, k = 0; i < ED; i++, k += 3) { const v = x * EDGE_DIRS[k] + y * EDGE_DIRS[k + 1] + z * EDGE_DIRS[k + 2]; if (v <= lo[i] || v >= hi[i]) { out.push(p); break; } }
    }
    return out;
  }
  /** Runde 10b (Marc: „die meisten Logos sind sehr nah am oberen Rand, zu viel White Space nach unten“): ein Bild mit
   * area { top, bottom, width, maxZoom, avoid } (Anteile der Bühne) steht exakt mittig im Band top…bottom, so groß, wie
   * Band und Breite erlauben, höchstens maxZoom × die normale Einpassung. avoid: Flächen über dem unteren Rand
   * ({ top, left, right }), die das Band nur kürzen, wenn das Bild waagrecht über ihnen liegt (Minimap rechts unten
   * nicht, die breite Hinweiskarte schon). Gerechnet in der echten Projektion, kein Hilfspunkt (logo-stage.mjs). */
  function placeInArea(f, sets, a) {
    const { S, oy } = frameOf(), cap = f.k * (a.maxZoom ?? 1), k0 = f.k, x0 = f.x, y0 = f.y;
    const place = (top, bottom, maxW = (a.width ?? 0.88) * W, kMax = cap) => {
      f.k = k0; f.x = x0; f.y = y0;
      for (let pass = 0; pass < 5; pass++) {
        let q = projectedBox(sets, f.x, f.y, f.k);
        const hS = (q.y1 - q.y0) * S, wS = (q.x1 - q.x0) * S;
        if (!(hS > 0) || !(wS > 0)) return null;
        f.k = Math.min(kMax, f.k * Math.min((bottom - top) / hS, maxW / wS));
        q = projectedBox(sets, f.x, f.y, f.k);
        const want = (oy - (top + bottom) / 2) / S; // Bildschirm-y = oy − V · S
        f.x += (q.x0 + q.x1) / 2 / (f.k * size); f.y += ((q.y0 + q.y1) / 2 - want) / (f.k * size * TILT_C);
      }
      const q = projectedBox(sets, f.x, f.y, f.k);
      return { left: W / 2 + q.x0 * S, right: W / 2 + q.x1 * S, bottom: oy - q.y0 * S, k: f.k, x: f.x, y: f.y };
    };
    // erst im ganzen Band; überschneidet das fertige Logo dann eine Abdeckung, zwei Auswege, der größere gewinnt: im Band
    // darüber (die breite Hinweiskarte) oder im ganzen Band, aber schmaler, seitlich an ihr vorbei (die Minimap in der Ecke)
    const top = a.top * H, bottom = a.bottom * H, hits = (p) => (a.avoid ?? []).filter((c) => c.left * W < p.right && c.right * W > p.left && p.bottom > c.top * H);
    const full = place(top, bottom);
    if (!full) return;
    const under = hits(full);
    if (!under.length) return;
    // Auswege, der größere gewinnt; bei fast gleicher Größe (5 %) der mittige im ganzen Band (Marc: „optisch mittig“)
    const above = place(top, Math.min(bottom, ...under.map((c) => c.top * H))), options = [];
    if (above) {
      options.push({ ...above, centred: false });
      // so klein, wie es über der Abdeckung sein muss, passt es vielleicht schon mittig an ihr vorbei
      const again = place(top, bottom, (a.width ?? 0.88) * W, above.k);
      if (again && !hits(again).length) options.push({ ...again, centred: true });
    }
    const side = Math.min(...under.map((c) => (c.left * W > W / 2 ? c.left * W - W / 2 : c.right * W < W / 2 ? W / 2 - c.right * W : 0)));
    if (side > 0) { const p = place(top, bottom, 2 * side - 0.06 * W); if (p && !hits(p).length) options.push({ ...p, centred: true }); } // 3 % Luft zur Abdeckung
    const best = options.sort((p, q) => q.k * (q.centred ? 1.05 : 1) - p.k * (p.centred ? 1.05 : 1))[0];
    if (best) { f.k = best.k; f.x = best.x; f.y = best.y; }
  }
  /** Pro Motiv und Bildausschnitt ein gemeinsamer Maßstab. */
  function fitGroups(beats) {
    const groups = new Map();
    for (const b of beats) {
      const key = `${b.segment ?? 0}|${b.frame ?? ""}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(b);
    }
    return groups.values();
  }
  /** Was die Einpassung einer Gruppe von der Bühne unabhängig braucht: Rahmen der Punkte und Randpunkte samt Eigenbewegung.
   * Mit cache (die Gruppe in useFit) einmal je Gruppe: nach einem Resize rechnet die Bühne nur noch die Projektion neu,
   * statt live() jedes Bildes erneut abzutasten (09.12.2026, Neueinpassung nach Resize bis 98 ms bei 6× Drossel). */
  function fitBasis(list, cache) {
    if (cache?.basis) return cache.basis;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const b of list) for (const p of b.fitPts ?? b.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    const basis = { x0, x1, y0, y1, sets: fitProjected ? [edgePts([...list.map((b) => b.fitPts ?? b.pts), ...list.map(motionPts)])] : [] };
    if (cache) cache.basis = basis;
    return basis;
  }
  function fitGroup(list, cache = null) {
    const { x0, x1, y0, y1, sets } = fitBasis(list, cache);
    // zoom: a picture may ask to fill more of the stage than its drone count would give it (the wide glitter band)
    const z = (list.some((b) => b.live) ? 0.9 : 1) * (list[0].zoom ?? 1), f = { x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: z / Math.max((x1 - x0) / 2 / 1.15, (y1 - y0) / 2 / 0.75, 1e-6) };
    // Runde 10: auf das gezeichnete Bild nachführen (vier Schritte reichen, die Perspektive ist schwach): Mitte des
    // projizierten Rahmens auf die Bildmitte, größte Ausdehnung auf dieselben Grenzen wie oben. Mit view darf ein hohes
    // Motiv die freie Höhe nutzen, wenn die Bühne höher ist, als die Breite erlaubt (Handy hochkant: „zu klein“)
    const ay = view ? Math.max(0.75, (0.45 * Math.max(1, H - inset.top - inset.bottom)) / (frameOf().S || 1)) : 0.75;
    if (fitProjected) for (let pass = 0; pass < 4; pass++) {
      const q = projectedBox(sets, f.x, f.y, f.k), hx = (q.x1 - q.x0) / 2 / size, hy = (q.y1 - q.y0) / 2 / size, worst = Math.max(hx / 1.15, hy / ay);
      if (!(worst > 0)) break;
      f.x += (q.x0 + q.x1) / 2 / (f.k * size); f.y += (q.y0 + q.y1) / 2 / (f.k * size * TILT_C);
      f.k *= z / worst;
    }
    if (fitProjected && list[0].area && W && H) placeInArea(f, sets, list[0].area);
    for (const b of list) b.fit = f;
  }
  function fit(beats) {
    for (const list of fitGroups(beats)) fitGroup(list);
  }
  const fittedScenes = new WeakMap();
  function useFit(b) {
    if (fitWhenUsed) {
      let indexed = fittedScenes.get(scene);
      if (indexed?.length !== scene.beats.length) {
        const byBeat = new Map();
        for (const list of fitGroups(scene.beats)) {
          const group = { list, layout: null };
          for (const item of list) byBeat.set(item, group);
        }
        indexed = { length: scene.beats.length, byBeat };
        fittedScenes.set(scene, indexed);
      }
      const group = indexed.byBeat.get(b);
      const layout = `${W}|${H}|${inset.top}|${inset.bottom}|${size}`;
      if (layout !== group.layout) {
        fitGroup(group.list, group);
        group.fit = b.fit;
        group.layout = layout;
      } else {
        for (const item of group.list) item.fit = group.fit;
      }
    }
    fitK = b.fit.k; fitX = b.fit.x; fitY = b.fit.y;
  }
  /** The last beat of the motif that beat k belongs to: where a paused view rests. */
  const motifEnd = (k) => { let e = k; while (e + 1 < scene.beats.length && (scene.beats[e + 1].segment ?? 0) === (scene.beats[k].segment ?? 0)) e++; return e; };
  const groupsOf = (b) => b.groups ?? [{ name: "*", count: b.pts.length }];

  /** Where drone i of the current beat rests at time t (live motion and shimmer included), display units → rest. */
  function restAt(i, t, quiet = 0) {
    const b = scene.beats[beat], j = order[i], p = b.pts[j];
    const time = t - beatAt - flight - spread;
    let x = p[0], y = p[1], z = p[2] || 0, a = 1;
    rest[4] = p[3]; rest[5] = p[4]; rest[6] = p[5];
    if (b.live) {
      live[0] = x; live[1] = y; live[2] = z; live[3] = 1; live[4] = NaN; b.live(p, j, time, live); x = live[0]; y = live[1]; z = live[2]; a = live[3];
      if (live[4] === live[4]) { rest[4] = live[4]; rest[5] = live[5]; rest[6] = live[6]; }
    }
    rest[0] = (x - fitX) * fitK * size; rest[1] = (y - fitY) * fitK * size; rest[2] = z * fitK * size;
    // volle Grundhelligkeit, Effekte nur obendrauf; der Lichtlauf läuft entlang der Form (ersetzt den diagonalen Schimmer)
    a = lift(a);
    if (balanceLights) {
      const base = previewLight(a, rest[4], rest[5], rest[6], b.original);
      a = b.originalMix ? base + (previewLight(a, rest[4], rest[5], rest[6], true) - base) * b.originalMix(j, time) : base;
    }
    if (b.run === true && a >= 1) a += runLight(rankOf(b)[j], time, b.runLight); // b.runLight: eigener Lauf (Logo)
    rest[3] = a + quietLightBoost(b.quietLight, j, time, quiet, a);
    return rest;
  }

  /** Assigns the drones of the new beat to its places, keeping every drone in its group where the group continues.
   * loose: true = the whole picture is reached through the living cloud; a Set of part names = only these parts are
   * (their drones are matched in Hilbert order, the parts that stay keep their drones as before). */
  function assignPlaces(b, n, target, loose = false) {
    // Bei direkter Übergabe entspricht jeder Platz der Endpose seines
    // Vorgängers. 1.200 bereits passende Drohnen nicht erneut sortieren.
    const aligned = b.seamless && b.umbau && !loose && order?.length === n &&
      order.every((j, i) => Math.abs(pos[3*i] - target[3*j]) < 1e-4 &&
        Math.abs(pos[3*i+1] - target[3*j+1]) < 1e-4 &&
        Math.abs(pos[3*i+2] - target[3*j+2]) < 1e-4);
    if (!aligned) order = new Int32Array(n).fill(-1);
    const taken = new Uint8Array(n);
    if (aligned) taken.fill(1);
    const partial = loose instanceof Set ? loose : null;
    let start = 0;
    if (loose === true) {
      // lebendige Wolke: die Bahnen sind ohnehin gekrümmt und gestaffelt, Kreuzungen fallen nicht auf. Statt der optimalen
      // Zuordnung (O(n³), bei 600 Drohnen ein spürbarer Hänger) verbindet die Hilbert-Reihenfolge der jetzigen Positionen
      // die Plätze in Lichtlauf-Reihenfolge (O(n log n)); benachbarte Drohnen landen weiterhin benachbart.
      const drones = hilbertOrder(n, (i) => pos[i * 3], (i) => pos[i * 3 + 1]), slots = hilbertOrder(n, (j) => target[j * 3], (j) => target[j * 3 + 1]);
      drones.forEach((i, r) => { order[i] = slots[r]; taken[slots[r]] = 1; });
    }
    if (!aligned && loose !== true) for (const g of groupsOf(b)) {
      if (partial?.has(g.name)) { start += g.count; continue; } // rebuilt through the cloud: its drones are free
      const drones = [];
      for (let i = 0; i < n; i++) if (groupOf[i] === g.name && order[i] < 0) drones.push(i);
      const sameShape = g.rigid && drones.length === g.count && drones.every((i) => localOf[i] < g.count) && new Set(drones.map((i) => localOf[i])).size === g.count;
      if (sameShape) for (const i of drones) { order[i] = start + localOf[i]; taken[start + localOf[i]] = 1; }
      else if (drones.length && g.count) {
        const slots = Array.from({ length: g.count }, (_, k) => start + k);
        const pick = (list, src) => Float64Array.from(list.flatMap((k) => [src[k * 3], src[k * 3 + 1], src[k * 3 + 2]]));
        if (drones.length <= slots.length) { const m = assignScalable(pick(drones, pos), pick(slots, target)); drones.forEach((i, r) => { order[i] = slots[m[r]]; taken[slots[m[r]]] = 1; }); }
        else { const m = assignScalable(pick(slots, target), pick(drones, pos)); slots.forEach((s, r) => { order[drones[m[r]]] = s; taken[s] = 1; }); }
      }
      start += g.count;
    }
    // everything else: drones whose part ended, drones joining, places of parts that begin
    let freeDrones = [], freeSlots = [];
    for (let i = 0; i < n; i++) { if (order[i] < 0) freeDrones.push(i); if (!taken[i]) freeSlots.push(i); }
    const pick = (list, src) => Float64Array.from(list.flatMap((k) => [src[k * 3], src[k * 3 + 1], src[k * 3 + 2]]));
    if (partial && freeDrones.length) {
      // places of the parts that stay first (optimal, few), the rest of the free drones flies to the rebuilt parts
      const owner = [];
      for (const g of groupsOf(b)) for (let k = 0; k < g.count; k++) owner.push(g.name);
      const cloudSlots = freeSlots.filter((j) => partial.has(owner[j])), otherSlots = freeSlots.filter((j) => !partial.has(owner[j]));
      let rest = freeDrones;
      if (otherSlots.length) {
        const m = assignScalable(pick(otherSlots, target), pick(freeDrones, pos)), used = new Set();
        otherSlots.forEach((s, r) => { order[freeDrones[m[r]]] = s; used.add(freeDrones[m[r]]); });
        rest = freeDrones.filter((i) => !used.has(i));
      }
      const drones = hilbertOrder(rest.length, (r) => pos[rest[r] * 3], (r) => pos[rest[r] * 3 + 1]), slots = hilbertOrder(cloudSlots.length, (r) => target[cloudSlots[r] * 3], (r) => target[cloudSlots[r] * 3 + 1]);
      drones.forEach((r, q) => { order[rest[r]] = cloudSlots[slots[q]]; });
      freeDrones = [];
    }
    if (freeDrones.length) {
      const m = assignScalable(pick(freeDrones, pos), pick(freeSlots, target));
      freeDrones.forEach((i, r) => { order[i] = freeSlots[m[r]]; });
    }
    // remember each drone's part for the next beat
    start = 0;
    const owner = new Array(n), local = new Int32Array(n);
    for (const g of groupsOf(b)) { for (let k = 0; k < g.count; k++) { owner[start + k] = g; local[start + k] = k; } start += g.count; }
    for (let i = 0; i < n; i++) { const g = owner[order[i]]; groupOf[i] = g.name; localOf[i] = local[order[i]]; flowOf[i] = g.rigid ? 0 : 1; }
  }

  /** auto: the show moves on by itself (slower flights, the living cloud where the beat asks for it); otherwise a
   * visitor's click, which answers quickly. viaCloud: reach this beat through the living cloud also on a click.
   * joined (Runde 17, Schleife): this beat begins exactly where the last one ended (scene.loopJoined: the last beat
   * rebuilds the first one), so it starts like a seamless beat and never through the cloud. */
  function startBeat(k, t, auto = false, viaCloud = false, joined = false) {
    ensureCapacity(Math.max(scene.beats[k].pts.length, active, leaveEnd));
    // bring every drone to where it is now: time may have passed since the last frame (slow device, async build)
    if (lastT && t > lastT) { for (let q = 0; q < Math.max(active, leaveEnd) * 3; q++) pos[q] += vel[q] * (t - lastT); lastT = t; }
    beat = k; beatAt = t; settled = 0;
    const b = scene.beats[k], n = b.pts.length, target = new Float64Array(n * 3);
    useFit(b);
    for (let j = 0; j < n; j++) { const p = b.pts[j]; target[j * 3] = (p[0] - fitX) * fitK * size; target[j * 3 + 1] = (p[1] - fitY) * fitK * size; target[j * 3 + 2] = (p[2] || 0) * fitK * size; }
    // drones joining come from outside (dark there); every drone beyond this beat that is still lit flies out
    for (let i = active; i < n; i++) if (alpha[i] < 0.02) { away(i, spot); pos.set(spot, i * 3); vel.fill(0, i * 3, i * 3 + 3); groupOf[i] = ""; }
    const previousEnd = Math.max(active, leaveEnd);
    // Runde 17 (Schleife): ein nahtloses Bild mit weniger Drohnen als das vorige übernimmt die leuchtenden. Die Engine
    // zeigt Drohne 0 … n−1; eine leuchtende mit höherer Nummer tauscht darum die Nummer mit einer dunklen darunter (die
    // Drohnen sind gleich, sichtbar ändert sich nichts). Sonst flöge sie hinaus und eine dunkle an ihren Platz.
    const seamless = Boolean(b.seamless) || joined;
    if (seamless && n < previousEnd) {
      const swap3 = (a, x, y) => { for (let d = 0; d < 3; d++) { const v = a[x * 3 + d]; a[x * 3 + d] = a[y * 3 + d]; a[y * 3 + d] = v; } };
      const swap1 = (a, x, y) => { const v = a[x]; a[x] = a[y]; a[y] = v; };
      let dark = 0;
      for (let i = n; i < previousEnd; i++) {
        if (alpha[i] <= 0.01) continue;
        while (dark < n && alpha[dark] > 0.01) dark++;
        if (dark >= n) break;
        swap3(pos, i, dark); swap3(vel, i, dark); swap3(col, i, dark); swap1(alpha, i, dark); swap1(groupOf, i, dark); swap1(localOf, i, dark); swap1(flowOf, i, dark);
        dark++;
      }
    }
    leaveEnd = n;
    for (let i = n; i < previousEnd; i++) if (alpha[i] > 0.01) leaveEnd = i + 1;
    active = n;
    // lebendige Wolke: das ganze Bild (cloud: true) oder nur die genannten Teile (cloud: ["star"], Teil-Umbau)
    const want = !joined && !held() && !userPaused && (viaCloud ? true : auto ? b.cloud : null);
    const parts = Array.isArray(want) ? new Set(want) : null;
    cloud = Boolean(want);
    assignPlaces(b, n, target, parts ?? cloud);
    inCloud.fill(0);
    if (cloud) for (let i = 0; i < n; i++) inCloud[i] = parts ? (parts.has(groupOf[i]) ? 1 : 0) : 1;
    from.set(pos); fromCol.set(col); fromAlpha.set(alpha); fromVel.set(vel);
    // flight time from the longest path of the drones that fly normally, the starts staggered for drones that do not
    // belong to a rigid part
    const ordered = new Float64Array(n * 3), plain = [];
    for (let i = 0; i < n; i++) { const j = order[i]; ordered[i * 3] = target[j * 3]; ordered[i * 3 + 1] = target[j * 3 + 1]; ordered[i * 3 + 2] = target[j * 3 + 2]; if (!inCloud[i]) plain.push(i); }
    let longest = plain.length ? flightTime(Float64Array.from(plain.flatMap((i) => [from[i * 3], from[i * 3 + 1], from[i * 3 + 2]])), Float64Array.from(plain.flatMap((i) => [ordered[i * 3], ordered[i * 3 + 1], ordered[i * 3 + 2]])), Int32Array.from(plain, (_, r) => r), ...(auto ? [TEMPO.flight.min, TEMPO.flight.max] : [])) : 0;
    let back = 0;
    for (let i = n; i < leaveEnd; i++) { away(i, spot); back = Math.max(back, Math.hypot(from[i * 3] - spot[0], from[i * 3 + 1] - spot[1], from[i * 3 + 2] - spot[2])); }
    if (back) longest = Math.max(longest, flightTime(Float64Array.of(0, 0, 0), Float64Array.of(back, 0, 0), [0]));
    // drones that still move fast from the last picture's own motion (a leaping dolphin, a beating wing) carry that
    // velocity into the flight and shed it over the flight (Hermite term in step: peak deceleration 4·v/flight), so
    // the flight lasts long enough to shed it gently
    let carried = 0;
    for (let i = 0; i < leaveEnd; i++) carried = Math.max(carried, Math.hypot(vel[i * 3], vel[i * 3 + 1], vel[i * 3 + 2]));
    // Runde 17: ein Bild, das genau dort beginnt, wo das vorige endet (seamless, z. B. ein Umbau und das Bild danach), wartet
    // nicht die Mindestflugzeit ab, wenn wirklich jede Drohne schon an ihrem Platz steht und keine hinausfliegt
    let inPlace = seamless && leaveEnd <= n && !cloud;
    for (let i = 0; inPlace && i < n * 3; i++) if (Math.abs(from[i] - ordered[i]) > 1e-4) inPlace = false;
    flightN = still() || inPlace ? 0 : Math.max(longest, b.minFlight || 0, plain.length || leaveEnd > n ? 1.1 * carried : 0);
    const spreadN = still() ? 0 : Math.min(0.5, flightN * 0.25);
    flight = flightN; spread = spreadN; flightC = 0;
    if (cloud) {
      // lebendige Wolke: jede Drohne fliegt über einen eigenen, zufälligen Mittelpunkt; ihr Flugfenster ist so lang,
      // dass die Bézier-Bahn die Geschwindigkeits- und Beschleunigungsgrenzen einhält (Spitze 1,875·D/W bzw. 5,77·D/W²
      // mit D = doppelter längerer Schenkel), mindestens aber 60 % der Wolkendauer
      const rank = b.arrivalRank ?? rankOf(b), m = [0, 0, 0];
      let need = 0;
      for (let i = 0; i < n; i++) {
        if (!inCloud[i]) continue;
        const q = i * 3, j = order[i] * 3;
        let ox = (hash(i * 3.17 + k * 1.3) - 0.5) * 0.9 * size * cloudSpread, oy = (hash(i * 5.71 + k * 2.9) - 0.5) * 0.7 * size * cloudSpread;
        const oz = (hash(i * 7.33 + k * 0.7) - 0.5) * 0.6 * size * cloudSpread;
        // keine Finte (vierzehnte Fassung, Marc: „überall raus“): Der Versatz des Bahn-Mittelpunkts entlang der
        // Flugrichtung, so wie man sie auf der Bühne sieht (x, gekipptes y), bleibt innerhalb der Strecke. Eine quadratische
        // Bézier-Bahn läuft dann in Flugrichtung stetig vorwärts; quer bleibt der Versatz frei, die Bahn bleibt gekrümmt.
        const sx = target[j] - from[q], sy = (target[j + 1] - from[q + 1]) * TILT_C - (target[j + 2] - from[q + 2]) * TILT_S, L = Math.hypot(sx, sy);
        if (L > 1e-6) {
          const ux = sx / L, uy = sy / L, a = ox * ux + (oy * TILT_C - oz * TILT_S) * uy, lim = L * 0.45;
          const d = Math.max(-lim, Math.min(lim, a)) - a;
          ox += d * ux; oy += (d * uy) / TILT_C;
        }
        m[0] = (from[q] + target[j]) / 2 + ox;
        m[1] = (from[q + 1] + target[j + 1]) / 2 + oy;
        m[2] = (from[q + 2] + target[j + 2]) / 2 + oz;
        mid.set(m, q); rankNow[i] = rank[order[i]] ?? 1;
        const D = 2 * Math.max(Math.hypot(m[0] - from[q], m[1] - from[q + 1], m[2] - from[q + 2]), Math.hypot(target[j] - m[0], target[j + 1] - m[1], target[j + 2] - m[2]));
        need = Math.max(need, (1.875 * D) / LIMITS.speed, Math.sqrt((5.7735 * D) / LIMITS.accel));
      }
      flightC = Math.max(TEMPO.cloud * cloudTime, need / TEMPO.cloudWindow, 1.1 * carried / TEMPO.cloudWindow);
      flight = Math.max(flightC, flightN + spreadN); spread = 0;
    }
    // Wolke: Start nach der Stelle im Lichtlauf, die Form baut sich in ihrer eigenen Reihenfolge auf; sonst gestaffelte
    // Starts nur für Drohnen, die wirklich reisen (eine Drohne, die bleibt, hat auf nichts zu warten)
    for (let i = 0; i < leaveEnd; i++) {
      if (i < n && inCloud[i]) { delay[i] = (rankNow[i] * 0.25 + hash(i * 2.13 + k) * 0.15) * flightC; continue; }
      const j = order[i] ?? 0, d = i < n ? Math.hypot(from[i * 3] - target[j * 3], from[i * 3 + 1] - target[j * 3 + 1], from[i * 3 + 2] - target[j * 3 + 2]) : 0;
      delay[i] = flowOf[i] && i < n ? hash(i * 1.37 + k * 7.1) * spreadN * Math.min(1, d / 0.3) : 0;
    }
    canvas.dataset.points = String(n); canvas.dataset.beat = String(k); canvas.dataset.cloud = cloud ? (parts ? "part" : "all") : "";
    canvas.dataset.flight = (flight + spread).toFixed(2); // Dauer des Anflugs in Sekunden der Show-Uhr (Prüfwerkzeuge der Show-Folge)
    onBeat?.(k, b, scene.beats.length);
    if (still()) settle(t, k);
  }

  /** Shows beat k formed and at rest (paused, reduced motion, first view). */
  function settle(t, k = motifEnd(beat), offset = 2.5) {
    ensureCapacity(Math.max(scene.beats[k].pts.length, active, leaveEnd));
    const previousEnd = Math.max(active, leaveEnd);
    beat = k;
    const b = scene.beats[k], n = b.pts.length;
    useFit(b);
    order = Int32Array.from({ length: n }, (_, i) => i); active = n;
    let start = 0;
    for (const g of groupsOf(b)) { for (let q = 0; q < g.count; q++) { groupOf[start + q] = g.name; localOf[start + q] = q; flowOf[start + q] = g.rigid ? 0 : 1; } start += g.count; }
    // A held field can show a representative pose. That pose's time counts toward the configurator hold on resume.
    const poseTime = still() ? b.stillAt ?? offset : offset;
    flight = 0; spread = 0; flightN = 0; flightC = 0; cloud = false; inCloud.fill(0);
    beatAt = t - poseTime; settled = playFromStart ? 0 : poseTime;
    for (let i = 0; i < n; i++) { const r = restAt(i, t); pos[i * 3] = r[0]; pos[i * 3 + 1] = r[1]; pos[i * 3 + 2] = r[2]; alpha[i] = r[3]; col[i * 3] = r[4]; col[i * 3 + 1] = r[5]; col[i * 3 + 2] = r[6]; }
    for (let i = n; i < previousEnd; i++) { away(i, spot); pos.set(spot, i * 3); alpha[i] = 0; }
    vel.fill(0); leaveEnd = n;
    canvas.dataset.beat = String(k); canvas.dataset.points = String(n); canvas.dataset.cloud = ""; onBeat?.(k, b, scene.beats.length);
  }

  /** Shows a scene at a size factor (1 = fills the stage), starting at beat at; instant: already formed (first view
   * of the page) at exactly that beat, and the show plays on from there. Paused or reduced motion shows the motif of
   * that beat at rest (its last picture).
   * Runde 7 (Marc, 13.12.2026: „Frischer Browser: Winter & Silvester startet nicht beim ersten Motiv, sondern mittendrin,
   * der Stern formt sich aus dem Christbaum“): instant stand bis dahin auch im laufenden Ablauf am Ende des Motivs
   * (motifEnd). Bei einer Geschichte wie Schneeflocke → Lichterbaum → Stern sprang die erste Ansicht so an deren Ende. */
  function show(next, droneCountOf, sizeFactor = 1, { instant = false, at = 0, cloud: viaCloud = false, reveal = false } = {}) {
    if (!next?.beats?.length) return; // eine Szene ohne Bilder ändert nichts: das bisherige Bild bleibt stehen
    let required = Math.max(active, leaveEnd);
    for (const b of next.beats) required = Math.max(required, b.pts.length);
    ensureCapacity(required);
    scene = next; size = sizeFactor; droneCount = droneCountOf || 300;
    if (!fitWhenUsed) fit(scene.beats);
    groupOf.fill(""); // a new scene: every drone is free to take any place
    const k = Math.max(0, Math.min(scene.beats.length - 1, at));
    if (still()) settle(now(), motifEnd(k)); else if (instant) settle(now(), k, playFromStart ? 0 : undefined); else startBeat(k, now(), false, viaCloud);
    if (instant && reveal && !still()) {
      revealR = new Float32Array(active);
      let cx = 0, cy = 0, m = 0, R = 1e-6;
      for (let i = 0; i < active; i++) if (alpha[i] > 0.01) { cx += pos[i * 3]; cy += pos[i * 3 + 1]; m++; }
      cx /= m || 1; cy /= m || 1;
      for (let i = 0; i < active; i++) { revealR[i] = Math.hypot(pos[i * 3] - cx, pos[i * 3 + 1] - cy); R = Math.max(R, revealR[i]); }
      for (let i = 0; i < active; i++) revealR[i] /= R;
      revealAt = now();
    } else revealAt = -1;
    render(); sync();
  }
  /** Ergänzt fertige Ausschnitte, ohne den laufenden Flug anzufassen. */
  function extend(next, beats, { complete, joined }) {
    next.beats.push(...beats);
    if (complete) {
      next.loopTo = 0;
      if (joined) next.loopJoined = true;
    }
    if (scene !== next) return;
    if (!fitWhenUsed) fit(beats);
    estimates.delete(scene);
    sync();
  }
  /** Tauscht die laufende Szene gegen eine, die dieselben Bilder ab Stelle `offset` enthält (Konfigurator: das zuerst gezeigte
   * Motiv geht in die ganze Runde auf). Flug, Uhr und Lage der Drohnen laufen unverändert weiter. */
  function adopt(next, offset) {
    if (!scene || !next.beats[beat + offset]) return;
    scene = next; beat += offset;
    useFit(scene.beats[beat]);
    canvas.dataset.beat = String(beat);
    sync();
  }
  /** Jumps to act k of the current scene (back/forward buttons). */
  function goto(k) {
    if (!scene) return;
    const target = Math.max(0, Math.min(scene.beats.length - 1, k));
    if (still()) { settle(now(), target); render(); tick(); } else { startBeat(target, now()); sync(); }
  }

  /** Advances the simulation; returns whether anything still moves. */
  function step(t) {
    const movingEnd = Math.max(active, leaveEnd);
    prev.set(movingEnd === capacity ? pos : pos.subarray(0, movingEnd * 3));
    const b = scene.beats[beat], elapsed = t - beatAt;
    const W = flightC * TEMPO.cloudWindow;
    const quiet = quietLightStrength(b.quietLight, elapsed - flight - spread, b.hold ?? 2.2);
    for (let i = 0; i < active; i++) {
      const r = restAt(i, t, quiet), k = i * 3;
      if (inCloud[i] && elapsed - delay[i] < W) {
        const q = Math.max(0, (elapsed - delay[i]) / W), e = ease(q), span = delay[i] + W, w = Math.min(1, elapsed / span), carry = span * (w - 2 * w * w + w * w * w);
        const A = (1 - e) * (1 - e), B = 2 * (1 - e) * e, C = e * e;
        for (let d = 0; d < 3; d++) pos[k + d] = A * from[k + d] + B * mid[k + d] + C * r[d] + fromVel[k + d] * carry;
        const f = Math.min(1, q * 1.4);
        for (let d = 0; d < 3; d++) col[k + d] = fromCol[k + d] + (r[4 + d] - fromCol[k + d]) * f;
        // wartend: das alte Bild verlischt; im Flug gedimmt, einzelne Drohnen blitzen auf; kurz vor der Ankunft an.
        // Das Verlöschen läuft auch nach dem Start einer Drohne weiter (kein Helligkeitssprung, wenn sie losfliegt).
        const fading = fromAlpha[i] > 0.05 ? fromAlpha[i] * Math.max(0, 1 - (elapsed / flightC) * 3) : 0;
        if (b.drawLead) {
          // Die ersten Linien übernehmen das Licht direkt von der vorherigen
          // Formation. Keine aufblitzende Wolke vor der feinen Kontur.
          const dim = fromAlpha[i] * (1 - smooth(elapsed / flightC));
          const reveal = smooth((q - 0.72) / 0.28);
          alpha[i] = dim * (1 - reveal) + r[3] * reveal;
        } else if (joinLate && fromAlpha[i] < 0.02) alpha[i] = q < 0.7 ? 0 : r[3] * smooth((q - 0.7) / 0.3); // kommt dunkel dazu
        else if (q <= 0) alpha[i] = fromAlpha[i] > 0.05 ? Math.max(TEMPO.cloudDim, fading) : fromAlpha[i];
        else if (q < 0.88) alpha[i] = Math.max(fading, hash(i * 0.731 + Math.floor(t / TEMPO.cloudBlink + hash(i) * 7) * 1.917) < TEMPO.cloudTwinkle ? TEMPO.cloudSpark : TEMPO.cloudDim);
        else alpha[i] = TEMPO.cloudDim + (r[3] - TEMPO.cloudDim) * ((q - 0.88) / 0.12);
        continue;
      }
      const u = flightN && !inCloud[i] ? Math.min(1, Math.max(0, (elapsed - delay[i]) / flightN)) : 1;
      if (u < 1) {
        // a flight continues the drone's current velocity from the moment the beat starts, also while it waits for
        // its staggered start (Hermite term over its whole window, gone at arrival)
        const span = flightN + delay[i], w = Math.min(1, elapsed / span), carry = span * (w - 2 * w * w + w * w * w), e = ease(u), arc = Math.sin(Math.PI * u) ** 2;
        let fx = from[k], fy = from[k + 1];
        if (b.swirl) { const a0 = -b.swirl; fx = from[k] * Math.cos(a0) - from[k + 1] * Math.sin(a0); fy = from[k] * Math.sin(a0) + from[k + 1] * Math.cos(a0); }
        along(fx, fy, from[k + 2], r[0], r[1], r[2], u, t, out, flowOf[i]);
        let x = out[0], y = out[1];
        if (b.swirl) { const sw = b.swirl * (1 - e), cs = Math.cos(sw), sn = Math.sin(sw), x0 = x; x = x0 * cs - y * sn; y = x0 * sn + y * cs; }
        if (b.lift) { const moved = Math.min(1, Math.hypot(r[0] - fx, r[1] - fy) / 0.3); x += b.lift[0] * arc * size * moved; y += b.lift[1] * arc * size * moved; } // only what flies far arcs
        pos[k] = x + fromVel[k] * carry; pos[k + 1] = y + fromVel[k + 1] * carry; pos[k + 2] = out[2] + fromVel[k + 2] * carry;
        const f = Math.min(1, u * 1.4);
        for (let q = 0; q < 3; q++) col[k + q] = fromCol[k + q] + (r[4 + q] - fromCol[k + q]) * f;
        alpha[i] = joinLate && fromAlpha[i] < 0.02 ? r[3] * smooth((u - 0.6) / 0.4) : fromAlpha[i] + (r[3] - fromAlpha[i]) * Math.min(1, u * 2.5); // joining drones light up as they fly in
      } else { pos[k] = r[0]; pos[k + 1] = r[1]; pos[k + 2] = r[2]; alpha[i] = r[3]; col[k] = r[4]; col[k + 1] = r[5]; col[k + 2] = r[6]; }
    }
    // drones no longer needed fly out of the picture and switch off
    for (let i = active; i < leaveEnd; i++) {
      const k = i * 3, u = flight ? Math.min(1, elapsed / flight) : 1, carry = flight * (u - 2 * u * u + u * u * u); away(i, spot);
      along(from[k], from[k + 1], from[k + 2], spot[0], spot[1], spot[2], u, t, out);
      pos[k] = out[0] + fromVel[k] * carry; pos[k + 1] = out[1] + fromVel[k + 1] * carry; pos[k + 2] = out[2] + fromVel[k + 2] * carry; alpha[i] = Math.max(0, fromAlpha[i] * (1 - u * (joinLate ? 4 : 1.6)));
    }
    const arrived = elapsed >= flight + spread;
    if (arrived) leaveEnd = active;
    const dt = lastT ? t - lastT : 0; lastT = t;
    if (dt > 0) for (let k = 0; k < movingEnd * 3; k++) vel[k] = (pos[k] - prev[k]) / dt;
    if (arrived && elapsed - flight - spread - settled >= (b.hold ?? 2.2)) {
      if (beat < scene.beats.length - 1) startBeat(beat + 1, t, true);
      // vierzehnte Fassung (Marc): vom letzten Bild zurück zum ersten immer durch die lebendige Wolke, in jedem Paket.
      // Runde 17: außer das letzte Bild baut das erste schon selbst zusammen (scene.loopJoined, Schleife im Teaser)
      else if (scene.loopTo !== undefined) startBeat(scene.loopTo, t, true, !scene.loopJoined, Boolean(scene.loopJoined));
    }
    return revealAt >= 0 || !arrived || beat < scene.beats.length - 1 || scene.loopTo !== undefined || Boolean(b.live) || Boolean(b.shimmer);
  }

  function render() {
    if (!scene) return;
    const visibleEnd = Math.max(active, leaveEnd);
    renderer ??= createFieldRenderer(canvas, render);
    const paint = renderer.begin(canvas.width, canvas.height, visibleEnd * 2);
    const ct = TILT_C, st = TILT_S, fr = frameOf();
    const S = fr.S * DPR, ox = fr.ox * DPR, oy = fr.oy * DPR;
    const rv = revealAt >= 0 ? (now() - revealAt) / REVEAL : Infinity;
    if (rv > 1.4) revealAt = -1;
    // alle Lichter additiv wie in der Probe (die Reihenfolge spielt dabei keine Rolle); Tiefe macht ein Licht etwas
    // größer bzw. kleiner (Perspektive), Licht über 1 legt das helle Sprite darüber
    const goal = Math.round(dotRadius(scene.beats[beat]?.drones ?? droneCount, S / DPR) * lightScale * 4) / 4, halo = haloOf(S / DPR);
    // ein Bild mit eigener Drohnenzahl: die Lichtgröße wandert in Viertelpixel-Schritten dorthin (kein Sprung)
    const wall = performance.now();
    if (!(radNow > 0) || still()) radNow = goal;
    else if (radNow !== goal && wall - radAt > 90) { radAt = wall; radNow = Math.abs(goal - radNow) <= 0.25 ? goal : radNow + Math.sign(goal - radNow) * 0.25; }
    const kScale = radNow / SPRITE_RAD, depthDiv = size * fitK || 1;
    let litCount = 0;
    for (let i = 0; i < visibleEnd; i++) {
      if (alpha[i] < 0.01) continue;
      const w = rv === Infinity || i >= revealR.length ? 1 : smooth((rv - revealR[i] * 0.75) / 0.3);
      if (w < 0.01) continue;
      litCount++;
      if (!paint) continue;
      const k = i * 3, y = pos[k + 1], z = pos[k + 2];
      const Y = y * ct - z * st, Z = y * st + z * ct, pr = 3.4 / (3.4 - Z);
      // depth shading: drones further back are dimmer, which makes volumes read as volumes
      const depth = Math.max(0, Math.min(1, (Z / depthDiv + 0.6) / 1.2));
      const px = ox + pos[k] * S * pr, py = oy - Y * S * pr;
      const a = w * alpha[i] * (0.78 + 0.22 * depth);
      const key = spriteKey(col[k], col[k + 1], col[k + 2], halo), scale = kScale * pr;
      renderer.sprite(key, halo, px, py, scale, Math.min(1, a));
      if (a > 1.02) renderer.sprite(key + 10_000, halo, px, py, scale, Math.min(1, a - 1));
    }
    if (paint) renderer.end();
    if (litCount !== lastLit) { lastLit = litCount; canvas.dataset.lit = String(litCount); }
  }

  // Himmel, Runde 5 (18.11.2026): Während eines Bildes steht frame auf −1. Startet jemand aus dem Bild heraus eine neue
  // Szene (onTick → show() → sync(), so wechselt die Show-Folge ihre Stücke), darf sync() keine zweite Schleife anstoßen.
  // Vorher lief nach jedem Wechsel eine Schleife mehr: nach 5 Minuten rund 15 parallel, die Show-Uhr rückte je Frame
  // mehrfach vor und die Frame-Zeit stieg bei 4× gedrosselter CPU von 17 auf 83 ms.
  function loop(ms) {
    frame = -1; again = false;
    // Hält das Bild an (reduzierte Bewegung, Pause, verdeckter Tab), stellt der Loop den Ruhezustand selbst her, statt sich
    // allein auf das change-Ereignis zu verlassen: Chromium verschluckt es, wenn matches kurz vor dem Umschalten gelesen wurde.
    if (!visible || still() || !scene) { frame = 0; sync(); return; }
    const real = ms / 1000;
    if (lastReal) vt += Math.min(0.1, Math.max(0, real - lastReal)) * (flightRate && vt - beatAt < flight + spread ? Math.max(flightRate, flightMax ? (flight + spread) / flightMax : 0) : rate);
    lastReal = real;
    const t = vt, busy = step(t);
    render(); tick();
    // physics test hook: positions of every drone in the air, in display units
    if (window.__showTrace) window.__showTrace.push([t, Array.from(pos.subarray(0, Math.max(active, leaveEnd) * 3)), beat, active, leaveEnd]);
    if (frame !== -1) return; // sync() hat in diesem Bild angehalten (oder schon neu angestoßen)
    if (busy || again) { frame = 1; frames.request(loop); }
    else { frame = 0; canvas.dataset.running = "false"; } // nothing moves: no more frames until the next change
  }
  function sync() {
    if (visible && !still()) { if (frame === -1) again = true; else if (!frame && scene) { canvas.dataset.running = "true"; lastReal = 0; frame = 1; frames.request(loop); } }
    else {
      if (frame > 0) frames.cancel(loop);
      frame = 0; canvas.dataset.running = "false";
      // reduzierte Bewegung, globale Pause, verdeckter Tab: das Motiv in Ruhe; Pause der Vorführ-Steuerung: genau dieses Bild
      if (scene && held()) settle(now(), beat);
      if (scene && visible) { render(); tick(); }
    }
  }

  /** Fortschritt für die Vorführ-Steuerung: Schätzdauer je Bild und wie weit das laufende Bild ist. */
  const estimates = new WeakMap();
  function timeline() {
    if (!scene) return null;
    if (!estimates.has(scene)) estimates.set(scene, scene.beats.map((b) => (b.cloud ? TEMPO.cloud : 2.4) + (b.hold ?? 2.2)));
    const b = scene.beats[beat], total = flight + spread + (b.hold ?? 2.2);
    return { beat, beats: scene.beats, est: estimates.get(scene), frac: total > 0 ? Math.min(1, Math.max(0, (vt - beatAt - settled) / total)) : 1, paused: userPaused, rate };
  }
  function tick() { onTick?.(timeline()); }
  /** Pause der Vorführ-Steuerung: friert das aktuelle Bild ein; weiter läuft es genau von dort. */
  function setPaused(p) { userPaused = Boolean(p); sync(); tick(); }

  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(canvas);
  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(canvas);
  document.addEventListener("flyingstars:motion-change", sync);
  document.addEventListener("visibilitychange", sync);
  reduceQuery.addEventListener("change", sync);
  resize();
  /** Runde 27: where the points of the current picture stand on the canvas (CSS px), by point index; null for points without
   * a drone. For picking on the stage (logo mode): the same projection as render(). */
  function screenOf() {
    const b = scene?.beats[beat]; if (!b || !order) return null;
    const ct = TILT_C, st = TILT_S, { S, ox, oy } = frameOf(), out = new Array(b.pts.length).fill(null);
    for (let i = 0; i < active; i++) {
      const j = order[i]; if (j < 0 || j >= b.pts.length) continue;
      const k = i * 3, y = pos[k + 1], z = pos[k + 2], Y = y * ct - z * st, Z = y * st + z * ct, pr = 3.4 / (3.4 - Z);
      out[j] = [ox + pos[k] * S * pr, oy - Y * S * pr];
    }
    return out;
  }
  /** Lage (Canvas-Pixel, Projektion wie render()), Licht und Farbe der ersten n Drohnen; nicht fliegende sind dunkel. */
  function drones(n) {
    ensureCapacity(n);
    const { S, ox, oy } = frameOf(), lit = Math.max(active, leaveEnd), out = [];
    for (let i = 0; i < n; i++) {
      const k = i * 3, y = pos[k + 1], z = pos[k + 2], Y = y * TILT_C - z * TILT_S, Z = y * TILT_S + z * TILT_C, pr = 3.4 / (3.4 - Z);
      out.push([ox + pos[k] * S * pr, oy - Y * S * pr, i < lit ? alpha[i] : 0, col[k] | 0, col[k + 1] | 0, col[k + 2] | 0]);
    }
    return out;
  }
  return { relayout: resize, drones, radius: () => radNow, setMotionIndependent(v) { motionIndependent = !!v; sync(); tick(); }, show, extend, adopt, isShowing: (next) => scene === next, replay: () => goto(0), goto, beat: () => beat, setPaused, paused: () => userPaused, setRate: (r) => { rate = r; tick(); }, timeline, screenOf };
}
