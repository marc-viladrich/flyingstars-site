import { t as message } from "../../i18n/ui.mjs";
// Die Rakete nach FlyingStars' Katalogmotiv Nr. 148 (Marc 02.12.2026: „die kannst du von mir aus wirklich ersetzen durch die
// aus dem Katalog, weil die ist viel, viel besser als unsere … für 3D Plus passt diese Animation deutlich besser zu dem
// Assembly and Disassembly into dann halt den Satelliten“). Quelle: freelance/clients/flyingstars/32-katalog-delta-und-
// motivglaettung-2026-12-02 (Pose m-ebd6512e8a3f581d, Clip 148-1). Gemessen an der Pose, nicht nachgepaust: schlanker Rumpf mit
// spitzer Nase, zwei Goldringe (Kapsel | Oberstufe | Unterstufe), zwei Booster als Winkel neben dem Heck, Flammen darunter.
// Was den Katalogclip trägt, ist die Stufentrennung: Erst lösen sich die Booster, dann fällt die Unterstufe zurück, die
// Oberstufe zündet ihre eigene Flamme. Planet und Umlaufbahn des Clips sind bewusst nicht dabei.
//   rocket (2D):  saubere Kontur, Start mit flackernder Flamme, Booster und Unterstufe fallen ab und verlöschen.
//   rocket3d (3D): derselbe Ablauf als Rotationskörper (Meridiane, Goldringe als Reifen, vier Booster), der sich dreht.
//   rocketStory (3D+): der Start wie in 3D, dann zerlegt sich die Oberstufe: Die Kapsel bleibt ein starres Teil und neigt
//     sich, die Drohnen des Stufenrumpfs fliegen auf geraden Bahnen zu zwei blauen Solarflügeln (wie scenes/umbau.js), der
//     Satellit dreht sich zum Schluss um seine Achse.
// Bewegung ohne Finte (scripts/show-finte.test.mjs): Abgetrennte Teile gleiten mit der Geschwindigkeit der Rakete weiter,
// bremsen bis zum Stillstand, stehen kurz und fallen dann verlöschend zurück; jede Flamme flackert nur mit Licht.
import { TAU, WARM, GOLD, ORANGE, RED, mix, frac, smooth, sparkle, chase, glint, share } from "../show-motion.js";
import { assignScalable } from "../show-field.js";

const PANEL = [70, 118, 255], PANEL_INNER = [46, 88, 236];
const lerp = (a, b, u) => a + (b - a) * u;
const clamp = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u);
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));

// ---------------------------------------------------------------------------------------------------------------------
// Bauplan in Katalogeinheiten der Pose (Radius r, Höhe y; Spitze 27,8, Heck −12,3), umgerechnet: 1/20, Mitte bei y 7,75
// ---------------------------------------------------------------------------------------------------------------------
const K = 1 / 20, MID = 7.75;
const s = ([r, y]) => [r * K, (y - MID) * K];
const CAPSULE = [[0, 27.8], [1.35, 26.6], [2.2, 24.8], [2.8, 22.8], [3.1, 21], [3.2, 19.5], [3.2, 16]].map(s);
const RING_A = s([3.2, 16]), STAGE2 = [[3.2, 15.3], [3.2, 0.9], [2.6, -0.5]].map(s), STAGE1 = [[2.45, -1.4], [1.9, -3.4], [1.9, -12.3]].map(s);
const BOOSTER = [[3.9, 0.2], [8.6, -7.8], [8.6, -12.3], [3.4, -12.3]].map(s);
const NOZZLE1 = s([0, -12.3])[1], NOZZLE2 = s([0, -0.5])[1], BOOSTER_NOZZLE = s([6.0, -12.3]);
const PIVOT = s([0, 21])[1], ATTACH = s([0, 19.5])[1]; // Neigepunkt der Kapsel, Ansatz der Solarflügel
const STAGE1_MID = s([0, -6.8])[1];
const B_CENTER = [6.2 * K, (-6.5 - MID) * K]; // Schwerpunkt eines Boosters (Radius, Höhe)

const len3 = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], (b[2] || 0) - (a[2] || 0));
const lineLength = (L) => { let d = 0; const P = L.pts, m = L.closed ? P.length : P.length - 1; for (let i = 0; i < m; i++) d += len3(P[i], P[(i + 1) % P.length]); return d; };
/** n Punkte gleichmäßig über alle Linien eines Teils (3D-Polylinien mit eigener Farbe): [x, y, z, r, g, b]. */
function sampleLines(lines, n) {
  if (n <= 0) return [];
  const segs = [];
  let total = 0;
  for (const L of lines) { const P = L.pts, m = L.closed ? P.length : P.length - 1; for (let i = 0; i < m; i++) { const a = P[i], b = P[(i + 1) % P.length], d = len3(a, b); segs.push([a, b, d, L.color]); total += d; } }
  const step = total / n, out = [];
  let seg = 0, along = 0;
  for (let k = 0; k < n; k++) {
    const d = (k + 0.5) * step;
    while (seg < segs.length - 1 && d - along > segs[seg][2]) { along += segs[seg][2]; seg++; }
    const [a, b, l, c] = segs[seg], u = l ? Math.min(1, (d - along) / l) : 0;
    out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, (a[2] || 0) + ((b[2] || 0) - (a[2] || 0)) * u, ...c]);
  }
  return out;
}
const at = (a) => (r, y) => [Math.cos(a) * r, y, Math.sin(a) * r];
const meridian = (profile, a, color, from = 0) => ({ pts: profile.slice(from).map(([r, y]) => at(a)(r, y)), color });
const hoop = (r, y, color, k = 36) => ({ pts: Array.from({ length: k }, (_, i) => at((i / k) * TAU)(r, y)), closed: true, color });
const mirror = (profile) => profile.map(([r, y]) => [-r, y, 0]);
const flat = (profile) => profile.map(([r, y]) => [r, y, 0]);

/** Linien je Teil. 2D: die Kontur in der Bildebene, zwei Booster. 3D: Meridiane und Reifen, vier Booster ringsum. */
function drawing(flatMode, M) {
  if (flatMode) {
    const left = mirror(CAPSULE).reverse(), right = flat(CAPSULE);
    return {
      capsule: [{ pts: [...left, ...right.slice(1)], color: WARM }, { pts: [[-RING_A[0], RING_A[1], 0], [RING_A[0], RING_A[1], 0]], color: GOLD }],
      stage2: [{ pts: mirror(STAGE2), color: WARM }, { pts: flat(STAGE2), color: WARM }, { pts: [[-STAGE2[2][0], STAGE2[2][1], 0], [STAGE2[2][0], STAGE2[2][1], 0]], color: WARM }],
      stage1: [{ pts: [[-STAGE1[0][0], STAGE1[0][1], 0], [STAGE1[0][0], STAGE1[0][1], 0]], color: GOLD }, { pts: [...mirror(STAGE1), ...flat(STAGE1).reverse()], color: WARM }],
      boosters: [Math.PI, 0].map((a) => [{ pts: BOOSTER.map(([r, y]) => at(a)(r, y)), color: WARM }]),
      boosterAngles: [Math.PI, 0],
    };
  }
  const angles = Array.from({ length: M }, (_, k) => ((k + 0.5) / M) * TAU), M1 = Math.max(4, Math.round(M / 2));
  const lower = Array.from({ length: M1 }, (_, k) => ((k + 0.5) / M1) * TAU);
  const boosterAngles = [0.25, 0.75, 1.25, 1.75].map((q) => q * Math.PI);
  return {
    // jede zweite Linie endet unter der Spitze, sonst drängen sich die Drohnen dort
    capsule: [...angles.map((a, k) => meridian(CAPSULE, a, WARM, k % 2 ? 2 : 0)), hoop(RING_A[0], RING_A[1], GOLD), ...(M >= 8 ? [hoop(CAPSULE[5][0], CAPSULE[5][1], WARM, 30)] : [])],
    stage2: [...angles.map((a) => meridian(STAGE2, a, WARM)), hoop(STAGE2[2][0], STAGE2[2][1], WARM, 30), ...(M >= 8 ? [hoop(STAGE2[0][0], s([0, 7.5])[1], WARM)] : [])],
    stage1: [hoop(STAGE1[0][0], STAGE1[0][1], GOLD, 30), ...lower.map((a) => meridian(STAGE1, a, WARM)), hoop(STAGE1[2][0], STAGE1[2][1], WARM, 24)],
    boosters: boosterAngles.map((a) => [{ pts: BOOSTER.map(([r, y]) => at(a)(r, y)), color: WARM }]),
    boosterAngles,
  };
}
const total = (lines) => lines.reduce((d, L) => d + lineLength(L), 0);

// ---------------------------------------------------------------------------------------------------------------------
// Flamme: schmal an der Düse, bauchig, spitz am Ende; innen weiß-gold, außen orange, an der Spitze rot (fünfzehnte Fassung)
// ---------------------------------------------------------------------------------------------------------------------
const flameF = (k, m) => ((k + 0.5) / m) ** 1.25;
const flameSide = (k) => 2 * frac(k * 0.618034 + 0.31) - 1;
const flameHalf = (f) => Math.sin(Math.PI * (0.16 + 0.84 * f)) ** 0.85 * (1 - 0.35 * f);
const flameTint = (k, m) => { const f = flameF(k, m); return f < 0.45 ? mix(mix(WARM, GOLD, 0.5), ORANGE, f / 0.45) : mix(ORANGE, RED, ((f - 0.45) / 0.55) * 0.85); };
const flameLight = (k, m, t) => { const f = flameF(k, m); return (1.35 - 0.85 * f) * sparkle(k + 101, t * 1.6, 0.72, 1.12) * chase(f, t, 1.3, 0.45, 0.82, 1.18); };
/** Lage von Flammendrohne k (von m) relativ zur Düse: Länge len, halbe Breite w; im Raum ein Kegel. */
function flameOffset(k, m, len, w, depth) {
  const f = flameF(k, m), side = flameSide(k), h = flameHalf(f) * w;
  if (!depth) return [side * h, -f * len, 0];
  // im Raum: dieselbe Verteilung quer zum Publikum wie in 2D, die Tiefe schließt den Kegel
  return [side * h, -f * len, (k % 2 ? 1 : -1) * Math.sqrt(1 - side * side) * h];
}

// ---------------------------------------------------------------------------------------------------------------------
// Der Start (alle Fassungen): Zündung, Aufstieg, Booster ab, Unterstufe ab, die Oberstufe zündet
// ---------------------------------------------------------------------------------------------------------------------
const H1 = 9, T0 = 1, RISE = 0.55, TB = 3.3, TS = 5.5, COAST = 1, REST = 0.45, FALL_T = 1.9, SPIN = 0.28;
const rise = (t) => { const u = clamp((t - T0) / (H1 - T0)); return RISE * u * u; };
const riseV = (t) => { const u = clamp((t - T0) / (H1 - T0)); return (2 * RISE * u) / (H1 - T0); };
/** Abgetrenntes Teil (Trennung bei ts): gleitet mit der Geschwindigkeit der Rakete weiter und bremst bis zum Stillstand,
 * steht kurz, fällt dann um `fall`. Liefert [Höhenversatz, Anteil des Abfalls 0..1, Anteil des Gleitens 0..1]. */
function separated(t, ts, fall) {
  if (t <= ts) return [rise(t), 0, 0];
  const c = clamp((t - ts) / COAST), drop = smooth((t - ts - COAST - REST) / FALL_T);
  return [rise(ts) + riseV(ts) * COAST * (c - (c * c) / 2) - fall * drop, drop, c];
}
/** Drehung um die Raketenachse: läuft mit der Rakete, nach der Trennung läuft ein Teil gleichmäßig aus. */
const spinAt = (t, ts) => (ts === undefined || t <= ts ? SPIN * t : SPIN * (ts + COAST * (clamp((t - ts) / COAST) - clamp((t - ts) / COAST) ** 2 / 2)));
const yawPt = (p, a) => { const c = Math.cos(a), sn = Math.sin(a); return [p[0] * c + p[2] * sn, p[1], -p[0] * sn + p[2] * c]; };
const fadeOut = (t, from, dur) => 1 - smooth((t - from) / dur);

/**
 * Baut die Rakete für n Drohnen. mode: '2d' | '3d' | 'story'. Liefert Teile (Punkte je Teil in Startlage), die Teilnamen
 * und eine Funktion pose(j, t, out), die Lage und Licht der Drohne j im Start zur Zeit t schreibt (ohne Uhr).
 */
function launch(n, mode) {
  const flatMode = mode === "2d", depth = !flatMode;
  const M = flatMode ? 0 : n < 260 ? 4 : n < 400 ? 6 : n < 600 ? 8 : n < 800 ? 10 : 12;
  const D = drawing(flatMode, M), nb = D.boosters.length;
  const F = Math.max(16, Math.min(90, Math.round(n * 0.17)));
  const [fTrail, fBoost, f2] = share(F, [0.44, 0.3, 0.26]), fEach = share(fBoost, Array(nb).fill(1));
  // Linien: so viele Drohnen, wie das Bild trägt; dichter als MIN_GAP liest sich nicht besser, der Rest wartet am Boden
  const lines = [D.capsule, D.stage2, D.stage1, ...D.boosters], lengths = lines.map(total), sum = lengths.reduce((a, b) => a + b, 0);
  const MIN_GAP = flatMode ? 0.038 : 0.042, L = Math.min(n - F, Math.floor(sum / MIN_GAP));
  const counts = share(L, lengths);
  const [capsule, stage2, stage1, ...boosters] = lines.map((l, i) => sampleLines(l, counts[i]));
  const w1 = STAGE1[2][0] * 1.7, wb = 2.2 * K * 1.4;
  const flameLen0 = 0.12, flameLen1 = 0.42, flame2Len = 0.3;
  const trail = Array.from({ length: fTrail }, (_, k) => { const o = flameOffset(k, fTrail, flameLen0, w1, depth); return [o[0], NOZZLE1 + o[1], o[2], ...flameTint(k, fTrail)]; });
  const bflames = D.boosterAngles.map((a, i) => Array.from({ length: fEach[i] }, (_, k) => { const o = flameOffset(k, fEach[i], 0.08, wb, depth), [x, , z] = at(a)(BOOSTER_NOZZLE[0], 0); return [x + o[0], BOOSTER_NOZZLE[1] + o[1], z + o[2], ...flameTint(k, fEach[i])]; }));
  const flame2 = Array.from({ length: f2 }, (_, k) => { const o = flameOffset(k, f2, flame2Len * 0.3, STAGE2[2][0] * 1.6, depth); return [o[0], NOZZLE2 + o[1], o[2], ...flameTint(k, f2)]; });
  // Reihenfolge der Teile = Reihenfolge der Drohnen; die Kapsel heißt „rocket“ wie in der Satelliten-Geschichte danach
  const parts = [["rocket", capsule], ["stage2", stage2], ["flame2", flame2], ["stage1", stage1], ["trail", trail], ...boosters.map((b, i) => [`booster${i}`, [...b, ...bflames[i]]])].filter(([, p]) => p.length);
  const kind = [], local = [], meta = [];
  parts.forEach(([name, pts]) => pts.forEach((_, k) => { kind.push(name); local.push(k); }));
  const pts = parts.flatMap(([, p]) => p);
  // Booster-Drohnen: welche gehören zur Flamme (k ≥ Linienzahl), und ihr Winkel
  const boosterOf = (name) => (name.startsWith("booster") ? Number(name.slice(7)) : -1);
  for (let j = 0; j < pts.length; j++) {
    const b = boosterOf(kind[j]);
    meta.push(b >= 0 ? { b, flame: local[j] >= boosters[b].length, k: local[j] - boosters[b].length } : null);
  }
  const spin = depth ? SPIN : 0;
  // Booster in ihrer eigenen Ebene (Radius, Höhe): kippen nach außen und driften weg
  const boosterLocal = pts.map((p, j) => { const m = meta[j]; if (!m) return null; const a = D.boosterAngles[m.b]; return [p[0] * Math.cos(a) + p[2] * Math.sin(a), p[1], -p[0] * Math.sin(a) + p[2] * Math.cos(a)]; });
  const pose = (j, t, o) => {
    const p = pts[j], name = kind[j], k = local[j];
    let x = p[0], y = p[1], z = p[2], alpha = 1, a = spin ? spinAt(t) : 0;
    if (name === "rocket" || name === "stage2") { y += rise(t); }
    else if (name === "flame2") {
      // dunkel unter der Oberstufe, nach der Trennung zündet sie: die Flamme wächst an der Düse
      const on = smooth((t - TS - 0.25) / 0.6), off = flameOffset(k, f2, flame2Len * (0.3 + 0.7 * on), STAGE2[2][0] * 1.6, depth);
      x = off[0]; y = NOZZLE2 + off[1] + rise(t); z = off[2];
      alpha = on * flameLight(k, f2, t);
    } else if (name === "stage1" || name === "trail") {
      const [dy] = separated(t, TS, 0.32), tilt = 0.22 * smooth((t - TS) / (COAST + REST + FALL_T));
      if (name === "trail") {
        const g = smooth(t / 2), off = flameOffset(k, fTrail, flameLen0 + (flameLen1 - flameLen0) * g, w1 * (0.85 + 0.35 * g), depth);
        x = off[0]; y = NOZZLE1 + off[1]; z = off[2];
        alpha = (0.62 + 0.38 * smooth(t / 0.9)) * flameLight(k, fTrail, t) * fadeOut(t, TS, 0.35);
      } else alpha = fadeOut(t, TS + 0.3, COAST + REST + FALL_T - 0.4);
      // die Unterstufe kippt beim Fallen ein wenig (in der Bildebene, um ihre Mitte)
      const cy = STAGE1_MID, dx = x, dyy = y - cy, c = Math.cos(tilt), sn = Math.sin(tilt);
      x = dx * c - dyy * sn; y = cy + dx * sn + dyy * c + dy;
      a = spin ? spinAt(t, TS) : 0;
    } else if (name.startsWith("booster")) {
      const m = meta[j], [r0, y0, w0] = boosterLocal[j], [dy] = separated(t, TB, 0.26), u = smooth((t - TB) / (COAST + REST + FALL_T));
      let r = r0, yy = y0, w = w0;
      if (m.flame) {
        const off = flameOffset(m.k, fEach[m.b], 0.08 + 0.1 * smooth(t / 2), wb, depth);
        r = BOOSTER_NOZZLE[0] + off[0]; yy = BOOSTER_NOZZLE[1] + off[1]; w = off[2];
        alpha = (0.62 + 0.38 * smooth(t / 0.9)) * flameLight(m.k + 40 * m.b, fEach[m.b], t) * fadeOut(t, TB + 0.1, 0.6);
      } else alpha = fadeOut(t, TB + 0.4, COAST + REST + FALL_T - 0.5);
      // nach außen kippen (die Spitze zuerst) und wegdriften
      const tip = 0.5 * u, dr = r - B_CENTER[0], dh = yy - B_CENTER[1], c = Math.cos(tip), sn = Math.sin(tip);
      r = B_CENTER[0] + dr * c + dh * sn + 0.2 * u; yy = B_CENTER[1] - dr * sn + dh * c + dy;
      const ang = D.boosterAngles[m.b];
      x = r * Math.cos(ang) - w * Math.sin(ang); z = r * Math.sin(ang) + w * Math.cos(ang); y = yy;
      a = spin ? spinAt(t, TB) : 0;
    }
    if (name !== "stage1" && name !== "trail" && !name.startsWith("booster")) a = spin ? spinAt(t, undefined) : 0;
    const q = a ? yawPt([x, y, z], a) : [x, y, z];
    o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; o[3] = alpha;
    if (name === "rocket" || name === "stage2") o[3] = glint(y - rise(t), t, 4.2, 0.3, -1.1, 1.1);
    return o;
  };
  // Startlage = Lage bei t = 0 (die Flammen stehen dort schon an ihren Düsen)
  for (let j = 0; j < pts.length; j++) { const o = pose(j, 0, [0, 0, 0, 1]); pts[j] = [o[0], o[1], o[2], ...pts[j].slice(3)]; }
  const groups = parts.map(([name, p]) => ({ name, count: p.length, rigid: name === "rocket" }));
  return { pts, groups, kind, pose, used: pts.length, depth };
}

const raw = (R, t) => R.pts.map((_, j) => R.pose(j, t, [0, 0, 0, 1]).slice());
const off = (n, used) => (n > used ? { offstageDrones: n - used } : {});
/** Was im Bild bleiben muss: die ganze Rakete beim Start und die Oberstufe oben (abfallende Teile verlöschen). */
const launchFit = (R) => { const end = raw(R, H1); return [...R.pts.map((p) => p.slice(0, 3)), ...end.filter((o) => o[3] > 0.2).map((o) => o.slice(0, 3))]; };

function launchBeat(n, caption, mode) {
  const R = launch(n, mode);
  return { R, beat: { pts: R.pts, groups: R.groups, caption, hold: H1, frame: "rakete", fitPts: launchFit(R), live: (b, j, t, o) => R.pose(j, t, o), ...off(n, R.used) } };
}

// ---------------------------------------------------------------------------------------------------------------------
// 3D+: die Oberstufe wird zum Satelliten
// ---------------------------------------------------------------------------------------------------------------------
const TILT = -0.5, H2 = 5.2, CAP_T = 2.1, SPREAD = 2.2, FLY = 2, LEAVE0 = 0.6, H3 = 6.5;
const TURN = Math.PI / H3; // eine halbe Drehung: der Satellit endet wieder flach zum Publikum
const rot2 = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

/** Solarflügel aus q Drohnen je Seite: Rahmen mit Zellen, mehr Drohnen kaufen mehr Zellen und Längslinien, dazu der Ausleger.
 * Koordinaten im Satellitenrahmen: s entlang der Flügel (vom Rumpf weg), w quer (entlang der Kapselachse). */
function panelLines(q, side) {
  const S0 = 0.25, LP = 0.66, WP = 0.18, gap = 0.05;
  let C = 3, Kl = 2;
  const length = () => Kl * LP + (C + 1) * WP + (S0 - 0.17);
  while (length() < q * gap && (C < 10 || Kl < 4)) { if (C < 10) C++; else Kl++; }
  const P = (sv, w) => [side * sv, w, 0];
  const out = [{ pts: [P(0.17, 0), P(S0, 0)], color: GOLD }];
  for (let i = 0; i < Kl; i++) { const w = -WP / 2 + (i * WP) / (Kl - 1); out.push({ pts: [P(S0, w), P(S0 + LP, w)], color: i === 0 || i === Kl - 1 ? PANEL : PANEL_INNER }); }
  for (let j = 0; j <= C; j++) { const sv = S0 + (j * LP) / C; out.push({ pts: [P(sv, -WP / 2), P(sv, WP / 2)], color: j === 0 || j === C ? PANEL : PANEL_INNER }); }
  return out;
}

function satelliteStory(n, caption) {
  const { R, beat: b1 } = launchBeat(n, message("showScenes.rocketIgnition"), "story");
  const A = raw(R, H1), N = R.pts.length, kind = R.kind;
  // Kapsel am Ende des Starts: Neigepunkt auf der Achse, die Achse selbst zeigt nach oben (die Drehung läuft um sie)
  const lift = rise(H1), pivot = [0, PIVOT + lift, 0];
  const axis = [-Math.sin(TILT), Math.cos(TILT), 0], across = [Math.cos(TILT), Math.sin(TILT), 0];
  const attach = [pivot[0] + axis[0] * (ATTACH - PIVOT), pivot[1] + axis[1] * (ATTACH - PIVOT), 0];
  const movers = []; for (let j = 0; j < N; j++) if (kind[j] === "stage2" || kind[j] === "flame2") movers.push(j);
  const [qL, qR] = share(movers.length, [1, 1]);
  const slots = [...sampleLines(panelLines(qL, -1), qL), ...sampleLines(panelLines(qR, 1), qR)].map((p) => {
    const sv = p[0], w = p[1];
    return { pos: [attach[0] + across[0] * sv + axis[0] * w, attach[1] + across[1] * sv + axis[1] * w, 0], color: p.slice(3, 6), order: Math.abs(sv) };
  });
  // Zuordnung schichtweise (wie scenes/umbau.js): innen zuerst, die Drohnen nahe der Kapsel zuerst
  const byOrder = slots.map((sl, i) => [sl.order, i]).sort((a, b) => a[0] - b[0]).map(([, i]) => i);
  const byNear = movers.map((j) => [Math.hypot(A[j][0] - pivot[0], A[j][1] - pivot[1]) + (kind[j] === "flame2" ? 10 : 0), j]).sort((a, b) => a[0] - b[0]).map(([, j]) => j);
  const target = new Map(), leave = new Map(), color = new Map(), rank = new Map(byOrder.map((i, r) => [i, r / Math.max(1, slots.length - 1)]));
  const layers = Math.max(1, Math.min(6, Math.ceil(slots.length / 24)));
  for (let l = 0; l < layers; l++) {
    const a = Math.floor((l * slots.length) / layers), b = Math.floor(((l + 1) * slots.length) / layers), S = byOrder.slice(a, b), Dr = byNear.slice(a, b);
    if (!S.length) continue;
    const m = assignScalable(Float64Array.from(Dr.flatMap((j) => A[j].slice(0, 3))), Float64Array.from(S.flatMap((i) => slots[i].pos)));
    Dr.forEach((j, r) => { const i = S[m[r]]; target.set(j, slots[i].pos); color.set(j, slots[i].color); leave.set(j, LEAVE0 + rank.get(i) * SPREAD); });
  }
  const capsuleAt = (p, u) => { const [x, y] = rot2(p[0] - pivot[0], p[1] - pivot[1], TILT * u); return [pivot[0] + x, pivot[1] + y, p[2]]; };
  const writes = R.groups.map((g) => g.name).filter((g) => g !== "rocket");
  const pts2 = A.map((o, j) => [o[0], o[1], o[2], ...R.pts[j].slice(3)]);
  const pose2 = (j, t, o) => {
    const p = pts2[j], name = kind[j];
    o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    if (name === "rocket") { const q = capsuleAt(p, ease(t / CAP_T)); o[0] = q[0]; o[1] = q[1]; o[2] = q[2]; o[3] = glint(p[1] - lift, t + H1, 4.2, 0.3, -1.1, 1.1); return o; }
    if (!target.has(j)) { o[3] = 0; return o; } // abgefallene Teile: dunkel, sie warten
    const u = ease((t - leave.get(j)) / FLY), q = target.get(j);
    for (let c = 0; c < 3; c++) o[c] = lerp(p[c], q[c], u);
    // die Flamme der Oberstufe erlischt zuerst, ihre Drohnen gehen im letzten Drittel des Flugs wieder an
    o[3] = name === "flame2" ? Math.max(A[j][3] * fadeOut(t, 0, 0.6), smooth((u - 0.6) / 0.4)) : 1 - 0.3 * Math.sin(Math.PI * u);
    const w = name === "flame2" ? (u > 0 ? 1 : 0) : smooth((u - 0.15) / 0.7), c1 = color.get(j);
    if (w > 0) for (let d = 0; d < 3; d++) o[4 + d] = p[3 + d] + (c1[d] - p[3 + d]) * w;
    return o;
  };
  const B = pts2.map((p, j) => { const o = pose2(j, H2, [0, 0, 0, 1, NaN, 0, 0]); return [o[0], o[1], o[2], ...(target.has(j) ? color.get(j) : p.slice(3))]; });
  // Schlussbild: der Satellit dreht sich um die Kapselachse und gleitet in die Bildmitte
  const fitAll = [...b1.fitPts, ...B.filter((_, j) => kind[j] === "rocket" || target.has(j)).map((p) => p.slice(0, 3))];
  const ys = fitAll.map((p) => p[1]), centre = (Math.max(...ys) + Math.min(...ys)) / 2, drift = centre - attach[1];
  const pose3 = (j, t, o) => {
    const p = B[j], name = kind[j];
    o[0] = p[0]; o[1] = p[1]; o[2] = p[2];
    if (name !== "rocket" && !target.has(j)) { o[3] = 0; return o; }
    const rel = [p[0] - attach[0], p[1] - attach[1], p[2]], along = rel[0] * axis[0] + rel[1] * axis[1], sx = rel[0] * across[0] + rel[1] * across[1], sz = rel[2];
    const psi = TURN * t, X = sx * Math.cos(psi) - sz * Math.sin(psi), Z = sx * Math.sin(psi) + sz * Math.cos(psi), d = drift * smooth(t / H3);
    o[0] = attach[0] + along * axis[0] + X * across[0]; o[1] = attach[1] + along * axis[1] + X * across[1] + d; o[2] = Z;
    // Licht läuft über die Zellen nach außen, die Kapsel schimmert
    o[3] = name === "rocket" ? glint(along, t, 4.2, 0.3, -0.5, 0.6) : glint(Math.abs(sx), t, 3.2, 0.45, 0.1, 1.05);
    return o;
  };
  const fitPts = [...fitAll, ...B.filter((_, j) => kind[j] === "rocket" || target.has(j)).map((p) => [p[0], p[1] + drift, p[2]])];
  const common = { groups: R.groups, frame: "rakete", fitPts, ...off(n, R.used) };
  return { beats: [
    { ...b1, fitPts },
    { ...common, pts: pts2, caption: message("showScenes.upperStageBecomesSatellite"), hold: H2, seamless: true, writes, umbau: { from: N, to: slots.length, fly: FLY }, live: (b, j, t, o) => pose2(j, t, o) }, // umbau: für scripts/umbau.test.mjs
    { ...common, pts: B, caption, hold: H3, seamless: true, writes, live: (b, j, t, o) => pose3(j, t, o) },
  ] };
}

export const builders = {
  rocket: (n, caption) => ({ beats: [launchBeat(n, caption, "2d").beat] }),
  rocket3d: (n, caption) => ({ beats: [launchBeat(n, caption, "3d").beat] }),
  rocketStory: satelliteStory,
};
