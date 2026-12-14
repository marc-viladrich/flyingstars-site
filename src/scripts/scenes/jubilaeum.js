import { t as message } from '../../i18n/ui.mjs';
// jubilaeum motifs of the eleventh version (see src/content/show-configurator.js for the build names).
// Fußball and Kopfsprung, after FlyingStars' sports pictures in Eisenhüttenstadt (round 2: a stick figure with a ball
// that drifts up, a diver over rows of water with a light running through them), as own figures: the footballer is a
// body with joints from catalog-3d/sport.js (Runde 9), the diver shares its joints and sweeps both arms into a swan dive.
import { sampleOutline, circle } from "../show-geometry.js";
import { textFormationAsync } from "../text-formation.js";
import { schuss, schuss2d, springer, pose as fussPose, fussball3d, GROUND as FOOT_GROUND, VIEW } from "./catalog-3d/sport.js";
import { TAU, WARM, GOLD, CYAN, BLUE, mix, paint, smooth, hash, sway, glint, sparkle, chase, burstLight, share, part, act, drift } from "../show-motion.js";

const line = (...pts) => ({ pts, closed: false });
const sample = (paths, k) => (k > 0 ? sampleOutline(paths, k).map(([x, y]) => [x, y, 0]) : []);
const shift = (pts, dx = 0, dy = 0, dz = 0) => pts.map(([x, y, z = 0, ...c]) => [x + dx, y + dy, z + dz, ...c]);
/** Cosine ease: for a given move the lowest peak acceleration, so limbs and balls start and stop softly. */
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * u));
/** A value along eased keyframes [[t, v], …], held before the first and after the last. */
function keys(K, t) {
  if (t <= K[0][0]) return K[0][1];
  for (let i = 1; i < K.length; i++) if (t < K[i][0]) return K[i - 1][1] + (K[i][1] - K[i - 1][1]) * ease((t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]));
  return K[K.length - 1][1];
}
const bez = (P0, P1, P2, s) => P0.map((v, i) => (1 - s) ** 2 * v + 2 * (1 - s) * s * P1[i] + s * s * P2[i]);
/** The number of the jubilee in FlyingStars' own lettering, centred on (cx, cy); unused drones underline it. */
async function number(value, k, halfWidth, cx, cy, z = 0) {
  const r = await textFormationAsync(value, k); // vorberechnet sofort, sonst im Worker (Runde 6)
  const pts = r ? r.pts.slice(0, k) : [];
  if (!pts.length) return sample([circle(cx, cy, halfWidth * 0.7, 80)], k).map(([x, y]) => [x, y, z]);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), s = (halfWidth * 2) / (Math.max(...xs) - Math.min(...xs)), my = (Math.max(...ys) + Math.min(...ys)) / 2, mx = (Math.max(...xs) + Math.min(...xs)) / 2;
  const out = pts.map(([x, y]) => [(x - mx) * s + cx, (y - my) * s + cy, z]), bottom = Math.min(...out.map((p) => p[1]));
  return out.concat(sample([line([cx - halfWidth * 0.8, bottom - 0.12], [cx + halfWidth * 0.8, bottom - 0.12])], k - out.length).map(([x, y]) => [x, y, z]));
}
const NUMBER = "25";

// ---------- Fußball ----------
// Runde 9 (Marc, 19.11.2026: „crazy, wie schlecht im Vergleich dann dieser Fußballer ist“): Spieler und Ball sind
// Körper nach der Methode der Katalogfiguren (catalog-3d/sport.js, docs/katalog-3d.md). Die alte Strichfigur (rig aus
// Einzellinien, flacher Ball, der durch das Bein flog) ist ersetzt. SPARK: Doppelkontur im Durchschwung, der Ball steigt
// und bremst (Referenz Eisenhüttenstadt); HORIZON: der ganze Schuss aus der Anlaufstellung; ODYSSEY: Schuss ins Tor.
function kick2d(n, caption) {
  return { beats: [{ ...schuss2d(n), caption }] };
}

function kickHorizon(n, caption) {
  return { beats: [{ ...schuss(n), caption }] };
}

async function kickStory(n) {
  // Ein Spieler mit Ball (aus der lebendigen Wolke) → Schuss, der Ball fliegt mit Lichtspur ins Tor → Tor! → der Ball
  // wird zur Zahl. Das Tor steht von Anfang an als Linie (gedimmt). Der Spieler trägt den größten Teil der Drohnen (als
  // Körper braucht er sie), höchstens 320; die übrigen teilen sich Ball, Spur, Netz und Rahmen.
  const PN = Math.min(320, Math.round(n * 0.46)), [BN, TN, NN, FN] = share(n - PN, [36, 40, 50, 40]), PX = -1.25, R = 0.13;
  const GX0 = 0.0, GX1 = 1.55, GT = -0.12, BK = -0.5, BT = -0.32, BX0 = 0.15, BX1 = 1.4, GROUND = FOOT_GROUND;
  const G1 = [0.85, -0.55, -0.38], K = [-0.35, 0.95, -0.1];
  // der Schuss: dieselbe Figur wie in HORIZON, der Blick steht (die Geschichte schwenkt als Ganzes), der Ball fliegt ins Tor
  const kick = schuss(PN + BN, { ballDrones: BN, R, view: { ...VIEW, amp: 0 }, target: [G1[0] - PX, G1[1], G1[2]], lift: 0.28, flight: { rise: 0.24, x: 0.75, y: 0.75 } });
  const at = (pts) => shift(pts, PX), rest = at(kick.pts), restPlayer = rest.slice(0, PN), restBall = rest.slice(PN);
  const cheer = at(fussPose(PN, 'jubel'));
  const kickLive = (j, t, o) => { kick.live(null, j, t, o); o[0] += PX; };
  // the goal, its mouth towards the audience; the net goes back in depth
  const frame = sample([line([GX0, GROUND], [GX0, GT], [GX1, GT], [GX1, GROUND])], FN);
  const netLines = [line([BX0, GROUND, BK], [BX0, BT, BK], [BX1, BT, BK], [BX1, GROUND, BK]), line([GX0, GT, 0], [BX0, BT, BK]), line([GX1, GT, 0], [BX1, BT, BK]),
    ...[0.25, 0.5, 0.75].flatMap((u) => { const x = BX0 + (BX1 - BX0) * u; return [line([x, BT, BK], [x, GROUND, BK]), line([GX0 + (GX1 - GX0) * u, GT, 0], [x, BT, BK])]; }), line([BX0, (BT + GROUND) / 2, BK], [BX1, (BT + GROUND) / 2, BK])];
  // the net in 3D: sample the lines in x-y, then give every point the depth of its line at that place
  const net = sample3(netLines, NN);
  // die Lichtspur steht entlang der wirklichen Ballbahn und leuchtet hinter dem Ball auf
  const uOf = (k) => 0.06 + 0.88 * (k + 0.5) / TN, bahn = (u) => { const c = kick.ballSeen(kick.kickAt + kick.timeFor(u)); return [c[0] + PX, c[1], c[2]]; };
  const trail = Array.from({ length: TN }, (_, k) => { const [x, y, z] = bahn(uOf(k)); return [x, y + (k % 2 ? 0.025 : -0.025), z - 0.12]; });
  const RAYS = 9, burst = Array.from({ length: TN }, (_, k) => { const a = ((k % RAYS) / RAYS) * TAU + 0.2, u = Math.floor(k / RAYS) / Math.max(1, Math.ceil(TN / RAYS) - 1); return [0.78 + Math.cos(a) * (0.2 + 0.4 * u), 0.45 + Math.sin(a) * (0.2 + 0.4 * u), (hash(k) - 0.5) * 0.2]; });
  const stars = Array.from({ length: TN }, (_, k) => [-1.5 + 3.2 * hash(k * 2.3 + 1), -0.2 + 1.1 * hash(k * 4.1 + 2), (hash(k * 7.7) - 0.5) * 0.6]);
  const num = await number(NUMBER, BN + TN, 0.48, 0.78, 0.45, 0.1);
  const twinkle = (j, t, o) => { o[3] = sparkle(j, t, 0.5, 1.2); drift(o, j, t, 0.03); }; // vierzehnte Fassung: die Sterne treiben sanft
  const goal = (netPts = net, framePts = frame) => [part("net", paint(netPts, mix(WARM, CYAN, 0.25))), part("frame", paint(framePts, WARM))];
  const inGoal = shift(fussball3d(BN, R * 0.8).pts, ...G1).map((p) => [p[0], p[1], p[2]]);
  const T0 = PN, T1 = PN + BN, T2 = T1 + TN; // index ranges: player | ball | trail | net | frame
  const landed = kick.kickAt + kick.timeFor(0.97);
  return { beats: [
    act([part("player", restPlayer), part("ball", restBall), part("trail", paint(stars, GOLD)), ...goal()], { caption: message('jubilaeum.aPlayerAndHisGoal'), hold: 1.8, cloud: true, live: (b, j, t, o) => {
      if (j >= T1 && j < T2) twinkle(j, t, o); else if (j >= T2) o[3] = 0.45;
      sway(o, t, 0.15);
    } }),
    act([part("player", restPlayer), part("ball", restBall), part("trail", paint(trail, GOLD)), ...goal()], { caption: message('jubilaeum.heShoots'), hold: Math.max(4.4, landed + 0.6), live: (b, j, t, o) => {
      if (j < T1) kickLive(j, t, o);
      else if (j < T2) { const d = kick.progress(t) - uOf(j - T1); o[3] = d < 0 ? 0.06 : 0.35 + 1.2 * Math.exp(-d / 0.12); } // the light trail follows the ball
      else if (j < T2 + NN && t > landed) o[3] = 1 + 0.6 * Math.exp(-(t - landed) / 0.4); // the net catches the ball
    } }),
    act([part("player", cheer), part("ball", paint(inGoal, GOLD)), part("trail", paint(burst, GOLD)), ...goal()], { caption: message('jubilaeum.goal'), hold: 2.6, live: (b, j, t, o) => {
      if (j >= T1 && j < T2) o[3] = burstLight(Math.hypot(b[0] - 0.78, b[1] - 0.45) / 0.6, t, 2.6)[0];
      else if (j >= T2 && j < T2 + NN) o[3] = chase(Math.hypot(b[0] - G1[0], b[1] - G1[1]), -t, 0.5, 0.6, 0.8, 1.7); // the net glows outward from the ball
      else if (j >= T0 && j < T1) o[3] = sparkle(j, t, 1, 1.5);
      sway(o, t, 0.15);
    } }),
    act([part("player", cheer), part("number", paint(num, GOLD)), ...goal()], { caption: message('jubilaeum.andTheBallBecomesYourNumber'), live: (b, j, t, o) => {
      if (j >= PN && j < T2) o[3] = glint(b[0], t, 3.2, 0.45, -0.1, 1.7);
      sway(o, t, 0.2);
    } }),
  ] };
}
/** Points along 3D polylines (by their length in the picture), each with the depth of its line at that place. */
function sample3(paths, k) {
  const segs = [];
  for (const { pts } of paths) for (let i = 0; i < pts.length - 1; i++) segs.push([pts[i], pts[i + 1]]);
  const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], (b[2] - a[2]) * 0.6), total = segs.reduce((s, [a, b]) => s + len(a, b), 0), out = [];
  let seg = 0, along = 0;
  for (let q = 0; q < k; q++) {
    const d = ((q + 0.5) * total) / k;
    while (seg < segs.length - 1 && d - along > len(...segs[seg])) { along += len(...segs[seg]); seg++; }
    const [a, b] = segs[seg], L = len(a, b), u = L ? Math.min(1, (d - along) / L) : 0;
    out.push([0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * u));
  }
  return out;
}

// ---------- Kopfsprung ----------
// Der Schwanensprung öffnet die Schultern am Scheitel. Beim Abtauchen
// schließen erst die Arme und dann die Hüfte, die Zehen bleiben gestreckt.
const FLAT = Math.PI / 2, STRAIGHT = { torso: 0, arms: 0, thigh: 0, shin: 0, foot: 0 };
/** Farben des Körpers (Badehose), auch wenn die Punkte eines Bildes neu gestellt sind. */
const skin = (sp) => (p, i) => sp.pts[i].slice(3);
// the water seen from slightly above: a point at depth d (further back = larger d) lies a little higher on the stage
const TIP = 0.32;
const surf = (x, d, wy) => [x, wy + d * Math.sin(TIP), -d * Math.cos(TIP)];
/** Rows of water on the surface; depth of each row in d. */
function waterRows(k, rows, x0, x1, wy) {
  const counts = share(k, rows.map(() => 1));
  return rows.flatMap((d, r) => Array.from({ length: counts[r] }, (_, i) => surf(x0 + ((x1 - x0) * (i + (r % 2 ? 0.75 : 0.25))) / counts[r], d, wy)));
}
/** Drones below the water line glow out: the diver visibly disappears into the water. */
const underwater = (y, wy) => 1 - 0.97 * smooth((wy - y) / 0.12);


function swan(open, fold) {
  return { ...STRAIGHT, torso: 0.18*open - 0.34*fold, thigh: 0.64*fold - 0.08*open,
    nod: 0.24*open - 0.19*fold - 0.12, arms: 0.24*open, spread: 1.95*open, elbow: 0.1*open };
}

// Der Wasserrand öffnet sich in einer flachen Krone. Die äußeren Tropfen
// folgen den inneren, die erste Welle läuft ab dem Eintritt der Hände.
function splash(b, o, x, since) {
  if (since <= 0) return;
  const dx = b[0]-x, d = -b[2]/Math.cos(TIP), r = Math.hypot(dx,d);
  const phase = Math.atan2(d,dx), petal = Math.cos(5*phase + 0.6);
  const near = Math.exp(-(((r-0.155)/0.163)**2));
  const u = Math.min(1, Math.max(0, (since-0.35*r)/(1.46+0.13*petal)));
  const lift = 16*u*u*(1-u)*(1-u)*near, spread = 0.37*lift*(0.6+u)/(r+0.04);
  o[0] += dx*spread;
  o[1] += (0.32 + 0.115*petal)*lift + d*spread*Math.sin(TIP);
  o[2] -= d*spread*Math.cos(TIP);
  o[3] += lift*0.8 + 0.96*smooth(since/0.28)*Math.exp(-(((r-0.56*since)/0.13)**2));
}

function diveHorizon(n, caption) {
  const [dv, w] = share(n, [1.5, 1]), WY = -0.55, P = 7.7, S = 1.15, ROWS = [-0.45, -0.15, 0.15, 0.45];
  const water = waterRows(w, ROWS, -1.4, 1.4, WY);
  const A = [-1.03,1.08,0], K = [0.34,2.38,0], E = [0.59,WY-1.42*S,0];
  const T0 = 0.18, TD = 4.12, angle = u => 0.49 - 2*ease(u/0.85);
  const at = (t) => {
    const c = t <= 0 ? 0 : t % P;
    if (c < T0 + TD) {
      const u = Math.max(0,(c-T0)/TD);
      const open = 1-ease((u-0.09)/0.52), fold = Math.sin(Math.PI*ease(u/0.68));
      return { c: bez(A,K,E,ease(u)), a: angle(u), g: swan(open,0.64*fold), lit: 1 };
    }
    const v = ease((c-T0-TD)/(P-T0-TD)), p = E.map((q,i) => q+(A[i]-q)*v);
    p[2] = -1.4 * Math.sin(Math.PI*v);
    return { c:p, a:angle(1)+(angle(0)-angle(1))*v, g:swan(v,0), lit:smooth((c-7.15)/0.55) };
  };
  let now = NaN, cur = at(0), g = cur.g;
  const sp = springer(dv, { S });
  // when and where the hands meet the water
  let tE = T0 + TD, xE = 0;
  for (let c = T0; c < T0 + TD; c += 0.01) { const q = at(c), hand = sp.hand(q.g, q.c, q.a); if (hand[1] < WY) { tE = c; xE = hand[0]; break; } }
  const q0 = at(0), q1 = at(T0 + TD * 0.4), start = sp.pts.map((q, j) => sp.at(j, q0.g, A, q0.a)), top = sp.pts.map((q, j) => sp.at(j, q1.g, q1.c, q1.a));
  // vierzehnte Fassung: ein ganzer Sprung, bis die Ringe verebbt sind (vorher endete das Bild nach 3 s mitten im Flug)
  return { beats: [{ ...act([part("diver", paint(start, skin(sp))), part("water", paint(water, (p) => mix(CYAN, BLUE, (p[1] - WY + 0.15) / 0.3)))]), fitPts: [...start, ...top, ...water], caption, hold: 6.7, live: (b, j, t, o) => {
    if (t !== now) { now = t; cur = at(t); g = cur.g; }
    if (j < dv) { const p = sp.at(j, g, cur.c, cur.a); o[0] = p[0]; o[1] = p[1]; o[2] = p[2]; o[3] = cur.lit * underwater(p[1], WY); return; }
    // the water: a slow swell, and after the dive rings that spread over the surface and settle again
    const k = j - dv, d = -b[2] / Math.cos(TIP), c = t <= 0 ? 0 : t % P, since = c - tE, rr = Math.hypot(b[0] - xE, d);
    const env = smooth(since / 0.4) * (1 - smooth((since - 2.6) / 1.4));
    const ring = since > 0 ? Math.exp(-(((rr - 0.5 * since) / 0.11) ** 2)) + 0.6 * Math.exp(-(((rr - 0.5 * (since - 0.7)) / 0.11) ** 2)) : 0;
    o[1] += 0.018 * Math.sin(b[0] * 2.4 - t * 1.3 + d * 4 + k * 0.01) + 0.06 * env * ring;
    o[3] = 0.85 + 0.12 * Math.sin(b[0] * 3 - t * 0.9 + d * 5) + env * 0.44 * ring;
    splash(b, o, xE, since);
  } }] };
}

async function diveStory(n) {
  // Sprungbrett → Absprung (Hocke, das Brett federt) → Kopfsprung ins Wasser, Spritzer aus Licht → Ringe auf dem
  // Wasser → die Ringe richten sich auf und werden zur Medaille mit eurer Zahl. The diver keeps its drones (a body)
  // until it is under water; its drones then join the rings.
  const [DV, BD, W] = share(n, [150, 45, 105]), WY = -0.6, BY = 0.3, TIPX = -0.7, POST = -1.7, S = 1.05;
  // a springboard: the plank, its post down to the pool edge and a brace; the plank's far end rests on the post
  const plank = [line([POST - 0.25, BY], [TIPX, BY]), line([POST - 0.25, BY - 0.045], [TIPX, BY - 0.045]), line([POST, BY - 0.045], [POST, WY + 0.02]), line([POST, BY - 0.42], [POST + 0.3, BY - 0.045])];
  const board = (() => { const [a, b] = share(BD, [1, 1]); return [...sample(plank, a).map(([x, y]) => [x, y, 0.08]), ...sample(plank, b).map(([x, y]) => [x, y, -0.08])]; })();
  const water = waterRows(W, [-0.4, -0.13, 0.13, 0.4], -0.8, 1.45, WY);
  const UP = Math.PI / 2, FEET = [TIPX - 0.055, BY + 0.012], sp = springer(DV, { S });
  const bend = x => Math.max(0, (x - POST) / (TIPX - POST)) ** 2;
  const compression = t => keys([[0.1, 0], [1.32, 1], [2.26, 0]], t);
  const dip = t => 0.135*compression(t) - 0.044*keys([[1.74,0],[2.28,1],[2.91,0]],t);
  const push = t => {
    const k = compression(t), sweep = keys([[0,0],[1.14,1],[2.46,0]], t);
    return {torso:-0.74*k, arms:-2.36*sweep, elbow:0.31*sweep, spread:0.66*sweep,
      nod:0.33*k-0.12, thigh:0.91*k, shin:-1.55*k, foot:(FLAT+0.91*k)*(1-ease((t-1.6)/1.04))};
  };
  const supported = t => {
    const g = push(t), a = UP-0.21*ease((t-1.32)/0.88);
    const sole = sp.sole(g,[0,0,0],a);
    return { g, a, c:[FEET[0]-sole[0], FEET[1]-dip(t)*bend(FEET[0])-sole[1], 0] };
  };
  // Eine Flugbahn über den Scheitel hinweg. Der Körper dreht sich im Flug
  // weiter und steht schon beim ersten Wasserkontakt beinahe senkrecht.
  const release = 2.12, start = supported(release), end = 6.72;
  const pose = t => {
    if (t <= release) return supported(t);
    const dt = Math.min(end,t)-release, u = dt/(end-release);
    const open = keys([[0.16,0],[1.39,1],[3.02,0]], dt), fold = keys([[1.16,0],[2.11,1],[3.2,0]], dt);
    const g = swan(open,fold);
    let a = start.a - (start.a+1.536)*ease(dt/3.46);
    const c = [start.c[0]+1.17*(1-(1-u)**1.92), start.c[1]+3.68*u-7.33*u*u, 0];
    // Mit der Geschwindigkeit des Bretts abheben. An beiden Enden der
    // Überblendung ist die Änderung ihres Gewichts null.
    if (dt < 0.41) {
      const q = supported(t), contact = 1-ease(dt/0.41);
      for (const k in g) g[k] += (q.g[k]-g[k])*contact;
      a += (q.a-a)*contact;
      for (let k=0;k<3;k++) c[k] += (q.c[k]-c[k])*contact;
    }
    return { c, g, a };
  };
  let tE = 0, xE = 0;
  for (let t = release; t < end; t += 0.008) {
    const { c, a, g } = pose(t), hand = sp.hand(g, c, a);
    if (hand[1] < WY) { tE = t; xE = hand[0]; break; }
  }
  const E = surf(xE, 0, WY);
  let cur = pose(0), time = 0;
  const standPts = sp.pts.map((q,j) => sp.at(j,cur.g,cur.c,cur.a));
  // Beim Strecken reichen die Hände höher als in der Ausgangsstellung.
  const fitPts = [...water, ...board, ...standPts];
  for (const t of [2.35, 2.65, 2.95, 3.5, 4.1, 4.75]) {
    const {g,c,a} = pose(t);
    for (let j=0;j<DV;j++) fitPts.push(sp.at(j,g,c,a));
  }
  // three rings on the water around the entry point, and the medal they become
  const RR = [0.32, 0.62, 0.92], ringCounts = share(n, RR);
  const rings = RR.flatMap((r, q) => Array.from({ length: ringCounts[q] }, (_, i) => { const a = (i / ringCounts[q]) * TAU + q * 0.3; return [...surf(xE + Math.cos(a) * r, Math.sin(a) * r * 0.9, WY), q]; }));
  const MC = [0.15, 0.75], MR = 0.62, [RIM, NUM, RIB] = share(n, [1.15, 1.25, 0.8]);
  const rim = (() => { const [a, b] = share(RIM, [1, 1]); return [...sample([circle(MC[0], MC[1], MR, 90)], a).map(([x, y]) => [x, y, 0.05]), ...sample([circle(MC[0], MC[1], MR * 0.9, 90)], b).map(([x, y]) => [x, y, -0.05])]; })();
  const num = await number(NUMBER, NUM, 0.36, MC[0], MC[1] - 0.02, 0.05);
  const strap = (x0, x1) => ({ pts: [[x0 - 0.11, MC[1] + 1.2], [x0 + 0.11, MC[1] + 1.2], [x1 + 0.07, MC[1] + MR + 0.02], [x1 - 0.07, MC[1] + MR + 0.02]] });
  const [ra, rb] = share(RIB, [1, 1]), ribbon = [...paint(sample([strap(MC[0] - 0.46, MC[0] - 0.09)], ra), BLUE), ...paint(sample([strap(MC[0] + 0.46, MC[0] + 0.09)], rb), CYAN)];
  const swell = (b, t, o) => { const d = -b[2] / Math.cos(TIP); o[1] += 0.016 * Math.sin(b[0] * 2.4 - t * 1.3 + d * 4); o[3] = 0.85 + 0.12 * Math.sin(b[0] * 3 - t * 0.9 + d * 5); };
  const set = (o, p) => { o[0] = p[0]; o[1] = p[1]; o[2] = p[2]; };
  const bodyCol = skin(sp), boardCol = mix(GOLD, WARM, 0.45), waterCol = (p) => mix(CYAN, BLUE, (p[1] - WY + 0.15) / 0.3);
  const D0 = DV, D1 = DV + BD; // index ranges: diver | board | water
  const scene = (diverPts, opts = {}) => [part("diver", paint(diverPts, bodyCol), { rigid: true, ...opts }), part("board", paint(board, boardCol)), part("water", paint(water, waterCol))];
  return { beats: [
    act(scene(standPts), { caption: message('jubilaeum.aDivingBoard'), hold: 1.4, live: (b, j, t, o) => { if (j >= D1) swell(b, t, o); } }),
    act(scene(standPts, { offstage: true }), { fitPts, caption: message('jubilaeum.headFirstDiveTheWaterSplashes'), hold: 7.3, live: (b, j, t, o) => {
      if (j < D0) {
        if (time !== t) { cur = pose(t); time = t; }
        const p = sp.at(j,cur.g,cur.c,cur.a);
        set(o, p);
        o[3] = underwater(p[1], WY);
      } else if (j < D1) o[1] -= dip(t) * bend(b[0]);
      else {
        swell(b, t, o);
        splash(b, o, xE, t-tE);
      }
    } }),
    act([part("water", paint(rings.map((p) => p.slice(0, 3)), (p, i) => mix(CYAN, BLUE, rings[i][3] / 2)))], { caption: message('jubilaeum.ripplesSpread'), hold: 2.8, live: (b, j, t, o) => {
      const q = rings[j][3], dx = b[0] - E[0], dy = b[1] - E[1], dz = b[2] - E[2], k = 1 + 0.06 * Math.sin(t * 1.4 - q * 1.1);
      o[0] = E[0] + dx * k; o[1] = E[1] + dy * k; o[2] = E[2] + dz * k;
      o[3] = chase(RR[q], t, 0.45, 0.9, 0.7, 1.5);
    } }),
    act([part("water", paint(rim, GOLD)), part("number", paint(num, WARM)), part("ribbon", ribbon)], { caption: message('jubilaeum.andBecomeYourNumber'), live: (b, j, t, o) => {
      if (j < RIM) o[3] = glint(Math.atan2(b[1] - MC[1], b[0] - MC[0]), t, 4, 0.5, -Math.PI, Math.PI);
      sway(o, t, 0.3);
    } }),
  ] };
}

export const builders = { kick2d, kickHorizon, kickStory, diveHorizon, diveStory };
