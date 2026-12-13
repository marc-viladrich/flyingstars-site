// Industrieroboter als Rig für große Motive (Runde 7, 13.12.2026, Marc: „Fließband-Motiv: Roboter und Disassembly mit
// reinnehmen“). Die Kinematik stammt aus dem Robotergreifer (robotergreifer.js: Vorwärtskinematik über Gliederrahmen,
// inverse Kinematik mit Ellbogen oben, Bahnsteuerung zwischen Greifpunkten), hier mit frei wählbaren Maßen, damit der
// Arm in andere Szenen passt (zuerst ins Förderband).
// Die Glieder sind keine Kästen aus vier Kanten mehr, sondern modellierte Volumen wie beim Phönix/Rentier: jedes Glied
// ist eine Kapsel mit verjüngtem Querschnitt (Kreis am Gelenk, Kreis am nächsten Gelenk, Tangenten dazwischen), und die
// Drohnen sitzen auf ihren Konturlinien, je eine Kontur auf beiden Flanken. Von schräg gesehen ergibt das zwei
// hintereinanderliegende Umrisse, also Tiefe; frontal einen klaren Umriss. Gelenke tragen Achskappen (kleine Kreise),
// der Unterarm einen Motorblock hinter dem Ellbogen, die Hand einen Flansch und zwei Parallelbacken.
// Starres Rig: Jede Drohne gehört genau einem Glied (Gewicht 1), die Gliederrahmen folgen der Kette Turm → Oberarm →
// Unterarm → Handgelenk → Hand → Backen; nichts reißt, weil Gelenke als Kreise um die Achse gezeichnet sind.
import { TAU } from '../../show-motion.js';

const lerp = (a, b, u) => a + (b - a) * u;
export const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const UP = [0, 1, 0];

/** Rahmen: Ursprung o und Achsen X, Y, Z (Einheitsvektoren). */
export const frame = (o, X, Y, Z) => ({ o, X, Y, Z });
export const toWorld = (f, l, out = [0, 0, 0]) => { for (let c = 0; c < 3; c++) out[c] = f.o[c] + l[0] * f.X[c] + l[1] * f.Y[c] + l[2] * f.Z[c]; return out; };
export const toLocal = (f, p) => { const d = sub(p, f.o); return [dot(d, f.X), dot(d, f.Y), dot(d, f.Z)]; };
/** Rahmen b in den Koordinaten von a (für starres Anhängen: b = a ∘ rel). */
export const relFrame = (a, b) => ({ o: toLocal(a, b.o), X: [dot(b.X, a.X), dot(b.X, a.Y), dot(b.X, a.Z)], Y: [dot(b.Y, a.X), dot(b.Y, a.Y), dot(b.Y, a.Z)], Z: [dot(b.Z, a.X), dot(b.Z, a.Y), dot(b.Z, a.Z)] });
const vec = (f, v) => [v[0] * f.X[0] + v[1] * f.Y[0] + v[2] * f.Z[0], v[0] * f.X[1] + v[1] * f.Y[1] + v[2] * f.Z[1], v[0] * f.X[2] + v[1] * f.Y[2] + v[2] * f.Z[2]];
export const compose = (a, rel) => frame(toWorld(a, rel.o), vec(a, rel.X), vec(a, rel.Y), vec(a, rel.Z));
/** Waagerecht liegender Rahmen um die Senkrechte gedreht (y oben). */
export const flatFrame = (c, roll = 0) => frame(c, [Math.cos(roll), 0, Math.sin(roll)], UP, [-Math.sin(roll), 0, Math.cos(roll)]);

/** Kreis in der Ebene (u, v) um c. */
const ring = (c, u, v, r, k) => ({ pts: Array.from({ length: k }, (_, i) => { const a = (i / k) * TAU; return add(c, add(mul(u, Math.cos(a) * r), mul(v, Math.sin(a) * r))); }), closed: true });
/** Umriss einer verjüngten Kapsel in der Gliedebene (x längs, y quer) auf Höhe z: Kreis (x0, r0), Kreis (x1, r1), äußere
 * Tangenten. Läuft als geschlossene Linie um beide Gelenke (die Kontur des Volumens). */
function capsule(x0, r0, x1, r1, z, k = 40) {
  const d = x1 - x0, a = Math.acos(Math.max(-1, Math.min(1, (r0 - r1) / d))); // Winkel des Tangentenpunkts gegen +x
  const pts = [], arcN = (from, to, n, cx, r) => { for (let i = 0; i <= n; i++) { const t = from + ((to - from) * i) / n; pts.push([cx + Math.cos(t) * r, Math.sin(t) * r, z]); } };
  const n1 = Math.max(4, Math.round((k * (TAU - 2 * a)) / TAU)), n2 = Math.max(3, Math.round((k * 2 * a) / TAU));
  arcN(a, TAU - a, n1, x0, r0); // um das hintere Gelenk
  arcN(-a, a, n2, x1, r1); // um das vordere Gelenk
  return { pts, closed: true };
}

/**
 * Ein Arm mit Maßen spec: base (Sockelmitte am Boden), sh (Schulterhöhe über base), l1, l2 (Ober-, Unterarm), lw
 * (Handgelenk bis Flansch), palm, fing (Backenlänge), open/closed (Backenabstand von der Mitte), r (Dicken).
 */
export function createArm(spec) {
  const { base, sh, l1, l2, lw = 0.08, palm = 0.05, fing = 0.12 } = spec;
  const R = { ped: 0.11, drum: 0.13, sh: 0.085, el: 0.068, wr: 0.042, ...spec.r };
  const TOOL = lw + palm + fing * 0.7; // Handgelenk bis Greifpunkt
  const S0 = add(base, [0, sh, 0]);

  /** Vorwärtskinematik: q = { yaw, a1, a2, a3, roll, grip } → Rahmen aller Glieder. */
  function frames(q) {
    const dir = [Math.cos(q.yaw), 0, Math.sin(q.yaw)], n = [-Math.sin(q.yaw), 0, Math.cos(q.yaw)];
    const axis = (a) => [add(mul(dir, Math.cos(a)), mul(UP, Math.sin(a))), add(mul(dir, -Math.sin(a)), mul(UP, Math.cos(a)))];
    const [X1, Y1] = axis(q.a1), E = add(S0, mul(X1, l1));
    const [X2, Y2] = axis(q.a1 + q.a2), W = add(E, mul(X2, l2));
    const [X3, Y3] = axis(q.a1 + q.a2 + q.a3), H = add(W, mul(X3, lw));
    const c = Math.cos(q.roll), s = Math.sin(q.roll), F = add(mul(n, c), mul(cross(X3, n), s)), G = cross(X3, F);
    const hand = frame(H, X3, F, G);
    return {
      turret: frame(base, dir, UP, n), upper: frame(S0, X1, Y1, n), fore: frame(E, X2, Y2, n), wrist: frame(W, X3, Y3, n), hand,
      fingerA: frame(add(H, mul(F, q.grip)), X3, F, G), fingerB: frame(add(H, mul(F, -q.grip)), X3, F, G),
      tip: add(H, mul(X3, palm + fing * 0.7)),
    };
  }
  /** Inverse Kinematik: Greifpunkt P, Hand senkrecht nach unten, Backen quer zur Weltrichtung phi; Ellbogen oben. */
  function ik(P, phi, grip) {
    const W = add(P, [0, TOOL, 0]), d = sub(W, S0);
    const yawA = Math.atan2(d[2], d[0]), r = Math.hypot(d[0], d[2]), h = d[1], D = Math.min(l1 + l2 - 1e-6, Math.hypot(r, h));
    const a2 = -Math.acos(Math.max(-1, Math.min(1, (D * D - l1 * l1 - l2 * l2) / (2 * l1 * l2))));
    const a1 = Math.atan2(h, r) - Math.atan2(l2 * Math.sin(a2), l1 + l2 * Math.cos(a2));
    return { yaw: yawA, a1, a2, a3: -Math.PI / 2 - a1 - a2, roll: phi - (yawA + Math.PI / 2), grip };
  }
  function solve(g, yawRef) {
    const q = ik(g.P, g.phi, g.grip);
    let y = q.yaw; while (y - yawRef > Math.PI) y -= TAU; while (yawRef - y > Math.PI) y += TAU;
    return { ...q, yaw: y, roll: g.phi - (y + Math.PI / 2) };
  }
  /** Zeitplan aus Zielen [Zeit, Ziel] (wie robotergreifer.js): zwischen zwei Zielen eine gerade Bahn der Hand, weich an-
   * und abgebremst; Ziele mit joint fahren im Gelenkraum (große Schwenks). Backenrichtung modulo π stetig. */
  function track(keys0) {
    const ref = [], keys = [];
    keys0.forEach(([t, g], i) => {
      // turn: eine gewollte Drehung der Hand (sonst wählt die Bahn die kürzeste Lage modulo π, die Backen sind symmetrisch)
      // yaw: gewünschter Turmwinkel (durchgehend gezählt), legt bei Schwenks um etwa 180° die Seite fest
      // Backenrichtung in der Welt stetig (modulo π, die Backen sind symmetrisch): bei großen Turmschwenks hält die Hand
      // ihre Lage zur Welt, statt sich unterwegs halb umzudrehen
      const q = solve(g, g.yaw ?? (i ? ref[i - 1].yaw : ik(g.P, g.phi, g.grip).yaw)), want = i ? keys[i - 1][1].phi + (g.turn ?? 0) : g.phi;
      const k = Math.round((want - g.phi) / Math.PI), gg = { ...g, phi: g.phi + k * Math.PI };
      keys.push([t, gg]); ref.push({ ...q, roll: q.roll + k * Math.PI });
    });
    return (T) => {
      if (T <= keys[0][0]) return ref[0];
      for (let i = 1; i < keys.length; i++) if (T <= keys[i][0]) {
        const u = ease((T - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0])), a = keys[i - 1][1], b = keys[i][1];
        if (b.joint) return Object.fromEntries(Object.keys(ref[i]).map((k) => [k, lerp(ref[i - 1][k], ref[i][k], u)]));
        // Schwenk auf einer Zylinderbahn um die Turmachse: Winkel, Abstand und Höhe der Hand wandern je in eine Richtung
        // (im Gelenkraum stieg und fiel die Hand ungleich, für den Finten-Wächter ein Überschwingen)
        if (b.cyl) {
          const pa = sub(a.P, S0), pb = sub(b.P, S0), r = lerp(Math.hypot(pa[0], pa[2]), Math.hypot(pb[0], pb[2]), u), th = lerp(ref[i - 1].yaw, ref[i].yaw, u);
          const g = { P: [S0[0] + r * Math.cos(th), lerp(a.P[1], b.P[1], u), S0[2] + r * Math.sin(th)], phi: lerp(a.phi, b.phi, u), grip: lerp(a.grip, b.grip, u) };
          return solve(g, th);
        }
        const g = { P: [0, 1, 2].map((k) => lerp(a.P[k], b.P[k], u)), phi: lerp(a.phi, b.phi, u), grip: lerp(a.grip, b.grip, u) };
        return solve(g, lerp(ref[i - 1].yaw, ref[i].yaw, u));
      }
      return ref.at(-1);
    };
  }

  // Glieder in ihren eigenen Koordinaten (x längs, y quer in der Armebene, z Gelenkachse) --------------------------------
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
  /** lv 0: Konturen auf beiden Flanken; ab lv 1 zusätzlich Achskappen und eine Mittelnaht auf dem Oberarm. */
  const LINKS = {
    // Sockel (fest, Weltrahmen um base): Fußplatte, Säule als zwei Ringe und Mantellinien
    sockel: (lv) => [
      ring([0, 0.004, 0], X, Z, R.ped * 1.55, 30),
      ring([0, sh - 0.2, 0], X, Z, R.ped, 22),
      ...[0.5, 2.07, 3.64, 5.21].map((a) => [[Math.cos(a) * R.ped * 1.5, 0.004, Math.sin(a) * R.ped * 1.5], [Math.cos(a) * R.ped, 0.06, Math.sin(a) * R.ped], [Math.cos(a) * R.ped, sh - 0.2, Math.sin(a) * R.ped]]),
      ...(lv >= 1 ? [ring([0, 0.06, 0], X, Z, R.ped, 22)] : []),
    ],
    // Drehturm (dreht um die Senkrechte): Drehkranz, Schulterbock als Wangen auf beiden Seiten mit Achskreis
    turret: (lv) => [
      ring([0, sh - 0.17, 0], X, Z, R.drum, 26),
      ...[-1, 1].map((s) => ({ pts: [[-R.drum * 0.8, sh - 0.17, s * 0.13], [-R.sh * 1.05, sh - 0.03, s * 0.13], ...Array.from({ length: 11 }, (_, i) => { const a = Math.PI - (i / 10) * Math.PI; return [Math.cos(a) * R.sh * 1.05, sh + Math.sin(a) * R.sh * 1.05, s * 0.13]; }), [R.sh * 1.05, sh - 0.03, s * 0.13], [R.drum * 0.8, sh - 0.17, s * 0.13]] })),
      ...(lv >= 1 ? [-1, 1].map((s) => ring([0, sh, s * 0.135], X, Y, R.sh * 0.45, 12)) : []),
    ],
    upper: (lv) => [
      ...[-1, 1].map((s) => capsule(0, R.sh, l1, R.el, s * 0.085, 44)), // außen: Gabel um den Unterarm
      ...(lv >= 1 ? [[[R.sh, 0, 0.095], [l1 - R.el, 0, 0.095]]] : []),
    ],
    // Unterarm mit Motorblock hinter dem Ellbogen (typisch Industrieroboter)
    fore: (lv) => [
      ...[-1, 1].map((s) => capsule(-0.12, R.el * 0.82, l2, R.wr, s * 0.034, 40)), // innen, in der Gabel des Oberarms
      ...(lv >= 1 ? [-1, 1].map((s) => ring([0, 0, s * 0.105], X, Y, R.el * 0.42, 12)) : []),
    ],
    // Handgelenk: Achskappe und Hals zum Flansch
    wrist: () => [ring([0, 0, 0], X, Y, R.wr * 0.95, 14), [[R.wr, 0, 0], [lw, 0, 0]]],
    // Hand (x zur Spitze, y Öffnungsrichtung, z quer): Flansch als Ring um die Werkzeugachse, Backenträger quer
    hand: () => [ring([0, 0, 0], Y, Z, 0.048, 16), { pts: [[palm, -spec.open - 0.025, -0.03], [palm, spec.open + 0.025, -0.03], [palm, spec.open + 0.025, 0.03], [palm, -spec.open - 0.025, 0.03]], closed: true }],
    // Backe: schmaler Rahmen längs der Greifrichtung
    finger: () => [{ pts: [[palm + 0.01, 0, -0.03], [palm + fing, 0, -0.022], [palm + fing, 0, 0.022], [palm + 0.01, 0, 0.03]], closed: true }],
  };
  /** Teile des Arms für assemble() in Ruhelage q0 (Weltkoordinaten) und die Rahmen dazu. */
  function parts(lv, q0, curves, weights = {}) {
    const F = frames(q0), world = (f, lines) => lines.map((l) => (Array.isArray(l) ? { pts: l.map((p) => toWorld(f, p)) } : { ...l, pts: l.pts.map((p) => toWorld(f, p)) }));
    const W0 = { sockel: 0.8, turret: 0.95, upper: 1.05, fore: 1.05, wrist: 1, hand: 1.1, fingerA: 1.25, fingerB: 1.25, ...weights };
    const base0 = frame(base, X, Y, Z);
    return [
      { ...curves('sockel', world(base0, LINKS.sockel(lv))), w: W0.sockel },
      { ...curves('turret', world(F.turret, LINKS.turret(lv))), w: W0.turret },
      { ...curves('upper', world(F.upper, LINKS.upper(lv))), w: W0.upper },
      { ...curves('fore', world(F.fore, LINKS.fore(lv))), w: W0.fore },
      { ...curves('wrist', world(F.wrist, LINKS.wrist(lv))), w: W0.wrist },
      { ...curves('hand', world(F.hand, LINKS.hand(lv))), w: W0.hand },
      { ...curves('fingerA', world(F.fingerA, LINKS.finger(lv))), w: W0.fingerA },
      { ...curves('fingerB', world(F.fingerB, LINKS.finger(lv))), w: W0.fingerB },
    ];
  }
  return { frames, ik, solve, track, parts, TOOL, spec };
}
/**
 * Programm eines Arms aus Schritten [Dauer, Ziel, Name?] ab Zeit t0: jedes Ziel wird danach `dwell` s gehalten
 * (Industrieroboter stehen an jedem Wegpunkt kurz; für den Finten-Wächter trennt die Pause zwei Bewegungen, die sonst wie
 * Ausholen aussähen). → { keys: [[Zeit, Ziel]], at: { Name: Ankunftszeit }, end }.
 */
export function program(start, t0, steps, dwell = 0.3) {
  const keys = [[0, start]], at = {};
  let t = t0;
  if (t0 > 0) keys.push([t0, start]);
  for (const [d, g, name] of steps) { t += d; keys.push([t, g]); if (name) at[name] = t; t += dwell; keys.push([t, { ...g, turn: 0 }]); } // die Pause dreht nicht noch einmal
  return { keys, at, end: t };
}
/** Glieder des Arms, die sich bewegen (je ein starrer Teil für Engine und Finten-Wächter). */
export const ARM_LINKS = ['turret', 'upper', 'fore', 'wrist', 'hand', 'fingerA', 'fingerB'];
