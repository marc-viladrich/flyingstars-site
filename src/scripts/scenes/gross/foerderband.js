import { t as message } from '../../../i18n/ui.mjs';
// Das Förderband (Runde 11b, große Motive, Anlass Marketing, ab 400 Drohnen). Kandidat FSK-021 der Motiv-Shortlist
// (freelance/clients/flyingstars/25-motiv-shortlist-2026-11-20), Referenz „Factory conveyor belt sequence · 500“.
// Runde 7 (13.12.2026, Marc: „Fließband-Motiv: Roboter und Disassembly mit reinnehmen“): Bis Runde 15 lief im Teaser
// erst die Roboter-Geschichte (der kleine Roboter zerlegt sich und wird zum Greifarm) und im direkten Flug das Förderband
// („…und setzt euer Produkt aufs Band“); seit dem Teaser-Umbau vom 12.12. (c4972230) fehlte das Band dort, und im Motiv
// selbst arbeiteten nur ein Portalgreifer und eine Presse, kein Roboter. Jetzt steht der Roboterarm am Band:
//   - Der Arm ist ein Rig aus roboterarm.js (Kinematik aus dem Robotergreifer, Glieder als modellierte Kapseln mit
//     Konturen auf beiden Flanken, Motorblock hinter dem Ellbogen, Flansch und Parallelbacken). Er steht hinter dem Band
//     auf einer Säule; neben ihm eine Ablage mit den Teilen des Produkts (Modul, Deckel).
//   - Das Band ist eine geschlossene Schleife um zwei Umlenkrollen: zwei Kanten und Querleisten. Sein Lauf ist Licht,
//     wie in echten Shows: helle Streifen wandern im Bandtempo die Schleife entlang, an den Rollen laufen Lichter um die
//     Speichen; die Drohnen selbst stehen (Runde 11b: Drohnen, die um eine Rolle laufen, kehren die Richtung um, das
//     meldete der Finten-Wächter). Alles, was auf dem Band liegt, fährt genau so weit wie das Licht.
//   - Teile wechseln den Träger, ohne zu springen: Was der Arm greift, hängt ab dem Greifen starr an seiner Hand; was er
//     absetzt, fährt ab dem Loslassen starr mit dem Band (Rahmen werden im Augenblick der Übergabe gemerkt).
//   - Zusammensetzen und Zerlegen (Marc, Runde 16: „großer Fan … dieser Art Disassembly/Reassembly“): Der Arm setzt das
//     Produkt zusammen; am Bandende hebt es ab, wird groß und zerlegt sich in der Luft in seine Teile (Explosions-
//     ansicht wie bei Produktvorstellungen: Deckel oben, Modul in der Mitte, Gehäuse unten), dreht sich und fügt sich
//     wieder zusammen.
// Mehr Drohnen bringen Stützrollen und Streben, Achskappen und Nähte am Arm, vier Beine an der Ablage.
//
//   conveyor3d (3D, ab 400): ein fertiges Produkt fährt zum Arm, der Arm hebt es an, dreht es zur Prüfung um 90° und
//     setzt es zurück aufs Band, das es weiterträgt; das Ganze schwenkt langsam.
//   conveyorStory (3D+, ab 400): ein leeres Gehäuse fährt zum Arm → der Arm holt das Modul von der Ablage und setzt es
//     ein → er holt den Deckel und setzt ihn auf → das fertige Produkt fährt ans Bandende und hebt ab → in der Luft
//     zerlegt es sich und fügt sich wieder zusammen (Höhepunkt).
// Steht im Marketing direkt hinter den Zahnrädern (die Mechanik dreht weiter). Wächter: scripts/foerderband.test.mjs.
import { TAU, GOLD, WARM, CYAN, BLUE, DIAMOND, ORANGE, GREEN, mix, smooth, yaw, pitch, part, act } from '../../show-motion.js';
import { curves, spot, assemble } from '../catalog-3d/kit.js';
import { createArm, program, ARM_LINKS, frame, flatFrame, toWorld, toLocal, relFrame, compose, ease } from './roboterarm.js';

const lerp = (a, b, u) => a + (b - a) * u;
const circle = (c, r, k = 32, plane = 'xy') => ({ pts: Array.from({ length: k }, (_, i) => { const a = (i / k) * TAU; return plane === 'xy' ? [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2]] : [c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r]; }), closed: true });
const rect = (x0, x1, y, z0, z1) => ({ pts: [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], closed: true });

/** Detailstufe nach Drohnen: 0 bis 699, 1 bis 899, 2 ab 900. */
export const beltLevel = (n) => (n >= 900 ? 2 : n >= 700 ? 1 : 0);

// ---------------------------------------------------------------------------------------------------------------------
// Bauplan (x längs des Bandes, y oben, z zum Publikum)
// ---------------------------------------------------------------------------------------------------------------------
const ROLL = { x: 1.0, y: -0.35, r: 0.16 }; // Umlenkrollen bei ±x
const W = 0.24; // halbe Bandbreite
const RAIL = W + 0.07; // Seitenrahmen und Rollenachsen
const FLOOR = -0.95;
const TOP = ROLL.y + ROLL.r; // Oberkante des Bandes
const LOOP = 4 * ROLL.x + TAU * ROLL.r; // Länge der Bandschleife
const SX = 0.22; // Arbeitsplatz des Arms auf dem Band
const BOX = { hx: 0.16, h: 0.17, hz: 0.13, x0: -0.88, y0: TOP + 0.035 }; // Gehäuse (steht auf den Leisten), Start am linken Bandende
const MOD = { r: 0.075, h: 0.05, seat: 0.065 }; // Modul (Puck), Mitte über dem Gehäuseboden, wenn es sitzt
const LID = { hx: BOX.hx + 0.012, hz: BOX.hz + 0.012, gap: 0.035 }; // Deckel, liegt knapp über dem Rand
// Ablage links hinter dem Arm, auf Bandhöhe; Modul und Deckel liegen etwa so weit vom Sockel wie der Platz auf dem Band
// (Schwenks auf fast gleichem Abstand, siehe around())
const TRAY = { c: [-1.2, -0.3, -0.9], hx: 0.24, hz: 0.27 };
const END = 0.9; // Bandende (Gehäusemitte), wo das Produkt abhebt
// die Hand dreht sich nie (Backen quer zum Band): Modul und Deckel werden an ihren Kanten längs x gegriffen
const GRIP = { open: 0.235, mod: MOD.r + 0.022, lid: LID.hx + 0.024 };
// Der Arm steht schräg hinter dem Band: Ablage und Band liegen auf einer Linie durch den Sockel, die von der Bühne aus
// (Blick um 0,42 gedreht) fast quer läuft. So sieht man ihn beim Greifen und Absetzen von der Breitseite, nicht von der
// Kante (Runde 7, erster Kontaktbogen: frontal hinter dem Band las er sich als zwei parallele Linien).
const VIEW_YAW = 0.42; // Dreiviertelansicht der Bühne (view)
const ARM = createArm({ base: [-0.55, FLOOR, -0.5], sh: 0.72, l1: 0.66, l2: 0.62, lw: 0.08, palm: 0.05, fing: 0.12, open: GRIP.open });

// Ruhelagen der Teile (Mitte des Teils, Weltkoordinaten) -------------------------------------------------------------
const BOX_C0 = [BOX.x0, BOX.y0, 0]; // Rahmen des Gehäuses: Mitte des Bodens
const MOD_TRAY = [-1.31, TRAY.c[1] + MOD.h / 2 + 0.012, -0.73];
const LID_TRAY = [-1.16, TRAY.c[1] + 0.012, -1.02];
const MOD_IN = (x) => [x, BOX.y0 + MOD.seat, 0]; // Mitte des Moduls im Gehäuse bei Gehäuse-x
const LID_ON = (x) => [x, BOX.y0 + BOX.h + LID.gap, 0];

/** Punkt der Bandschleife an Stelle u (0 … LOOP): oben von links nach rechts, um die rechte Rolle, unten zurück, um die linke. */
function loopAt(u, z, out) {
  const L = 2 * ROLL.x, half = Math.PI * ROLL.r;
  u = ((u % LOOP) + LOOP) % LOOP;
  if (u < L) { out[0] = -ROLL.x + u; out[1] = TOP; }
  else if (u < L + half) { const a = Math.PI / 2 - (u - L) / ROLL.r; out[0] = ROLL.x + Math.cos(a) * ROLL.r; out[1] = ROLL.y + Math.sin(a) * ROLL.r; }
  else if (u < 2 * L + half) { out[0] = ROLL.x - (u - L - half); out[1] = ROLL.y - ROLL.r; }
  else { const a = -Math.PI / 2 - (u - 2 * L - half) / ROLL.r; out[0] = -ROLL.x + Math.cos(a) * ROLL.r; out[1] = ROLL.y + Math.sin(a) * ROLL.r; }
  out[2] = z;
  return out;
}

/** Produktteile in eigenen Koordinaten (Ursprung: Mitte des Teils bzw. Boden des Gehäuses, y oben). */
function productLines() {
  const c = (sx, y, sz) => [sx * BOX.hx, y, sz * BOX.hz], y1 = BOX.h;
  const housing = [rect(-BOX.hx, BOX.hx, 0, -BOX.hz, BOX.hz), rect(-BOX.hx, BOX.hx, y1, -BOX.hz, BOX.hz), ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [c(a, 0, b), c(a, y1, b)])];
  const module = [circle([0, MOD.h / 2, 0], MOD.r, 20, 'xz'), circle([0, -MOD.h / 2, 0], MOD.r, 20, 'xz')];
  const star = Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU, r = i % 2 ? 0.032 : 0.078; return [Math.sin(a) * r, 0.005, Math.cos(a) * r]; });
  return { housing, module, lid: [rect(-LID.hx, LID.hx, 0, -LID.hz, LID.hz)], star: [{ pts: star, closed: true }] };
}
const place = (lines, f) => lines.map((l) => (Array.isArray(l) ? { pts: l.map((p) => toWorld(f, p)) } : { ...l, pts: l.pts.map((p) => toWorld(f, p)) }));

/** Feste und bewegte Teile in Ruhelage (das Band selbst wird eigens verteilt). story: Teile auf der Ablage (3D+) oder
 * das fertige Produkt auf dem Band (3D). */
function parts(lv, q0, story) {
  const P = [];
  // Rahmen: Seitenholme, Beine; ab Stufe 1 Querstreben
  P.push(curves('gestell', [-1, 1].flatMap((s) => [[[-ROLL.x + ROLL.r * 0.95, ROLL.y, s * RAIL], [ROLL.x - ROLL.r * 0.95, ROLL.y, s * RAIL]], ...[-0.7, 0.7].map((x) => [[x, ROLL.y, s * RAIL], [x, FLOOR, s * RAIL]])]), { w: 0.8 }));
  if (lv >= 1) P.push(curves('gestell', [...[-0.7, 0.7].map((x) => [[x, FLOOR + 0.12, -RAIL], [x, FLOOR + 0.12, RAIL]]), ...[-1, 1].map((s) => [[-0.7, FLOOR + 0.12, s * RAIL], [-0.3, ROLL.y, s * RAIL]])], { w: 0.65 }));
  // Rollen: Stirnkreise mit drei Speichen auf beiden Seiten (ihr Lauf ist Licht)
  for (const sx of [-1, 1]) for (const s of [-1, 1]) {
    const c = [sx * ROLL.x, ROLL.y, s * RAIL];
    P.push(curves(sx < 0 ? 'rolleL' : 'rolleR', [circle(c, ROLL.r * 0.8, 24), ...[0, 1, 2].map((k) => { const a = (k / 3) * TAU; return [c, [c[0] + Math.cos(a) * ROLL.r * 0.72, c[1] + Math.sin(a) * ROLL.r * 0.72, c[2]]]; })], { w: 0.85 }));
  }
  if (lv >= 1) for (const x of [-0.35, 0.35]) P.push(curves('stuetzrolle', [-1, 1].map((s) => circle([x, TOP - 0.07, s * RAIL], 0.05, 12)), { w: 0.65 }));
  // Ablage hinter dem Arm (nur 3D+, dort liegen die Teile): Platte, Beine
  const t = TRAY, ty = t.c[1], legs = lv >= 1 ? [[-1, -1], [1, -1], [1, 1], [-1, 1]] : [[-1, 1], [1, 1]];
  if (story) P.push(curves('ablage', [rect(t.c[0] - t.hx, t.c[0] + t.hx, ty, t.c[2] - t.hz, t.c[2] + t.hz), ...legs.map(([a, b]) => [[t.c[0] + a * (t.hx - 0.03), ty, t.c[2] + b * (t.hz - 0.03)], [t.c[0] + a * (t.hx - 0.03), FLOOR, t.c[2] + b * (t.hz - 0.03)]])], { w: 0.7 }));
  // Roboterarm (Sockel fest, Glieder beweglich)
  P.push(...ARM.parts(lv, q0, curves));
  if (lv >= 2) P.push(...[0, 1, 2, 3].map((k) => { const a = (k / 4) * TAU + 0.4, b = ARM.spec.base; return spot('schraube', [b[0] + Math.cos(a) * 0.14, b[1] + 0.006, b[2] + Math.sin(a) * 0.14], 1); }));
  if (lv >= 1) P.push(spot('armlicht', toWorld(flatFrame(ARM.spec.base), [0, ARM.spec.sh - 0.2, 0.115]), 1));
  // Produkt: Gehäuse auf dem Band; Modul und Deckel auf der Ablage (3D+) bzw. eingebaut (3D)
  const L = productLines(), boxF = flatFrame(BOX_C0);
  const modF = flatFrame(story ? MOD_TRAY : add3(BOX_C0, [0, MOD.seat, 0])), lidF = flatFrame(story ? LID_TRAY : add3(BOX_C0, [0, BOX.h + LID.gap, 0]));
  P.push(curves('gehaeuse', place(L.housing, boxF), { w: lv ? 1.15 : 1.45 }));
  P.push(curves('modul', place(L.module, modF), { w: lv ? 1.25 : 1.5 }), spot('chip', toWorld(modF, [0, MOD.h / 2 + 0.005, 0]), 4, 0.022, [0, 1, 0]));
  P.push(curves('deckel', place(L.lid, lidF), { w: lv ? 1.15 : 1.45 }), curves('logo', place(L.star, lidF), { w: lv ? 1.3 : 1.5 }));
  return P;
}
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const lineLen = (l) => { const p = l.closed ? [...l.pts, l.pts[0]] : l.pts; let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2]); return L; };

/** Gruppen (je ein starrer Teil für Engine und Finten-Wächter): fest, Glieder des Arms, Produktteile. */
const GROUP_OF = (tag) => (tag === 'wrist' ? 'hand' : ARM_LINKS.includes(tag) ? tag : tag === 'gehaeuse' ? 'gehaeuse' : tag === 'modul' || tag === 'chip' ? 'modul' : tag === 'deckel' || tag === 'logo' ? 'deckel' : 'anlage');
const GROUP_ORDER = ['anlage', 'turret', 'upper', 'fore', 'hand', 'fingerA', 'fingerB', 'gehaeuse', 'modul', 'deckel'];

/** Das Modell: Banddrohnen (Stelle auf der Schleife, Tiefe) + alle übrigen Teile aus assemble(), nach Gruppen geordnet,
 * jede Drohne mit ihren Koordinaten im Rahmen ihres Teils. */
export function beltModel(n, story = true) {
  const lv = beltLevel(n), q0 = (story ? PLAN_STORY : PLAN_3D).arm(0), F0 = ARM.frames(q0), P = parts(lv, q0, story);
  const other = P.reduce((s, p) => s + (p.lines ? p.lines.reduce((a, l) => a + lineLen(l) * (p.w ?? 1), 0) : 0), 0);
  const SL = lv >= 2 ? 16 : lv ? 12 : 10, share = lv ? 0.72 : 0.6, beltLen = 2 * LOOP + SL * 2 * W; // zwei Kanten + Querleisten
  const nb = Math.round((n * beltLen * share) / (beltLen * share + other)), gap = beltLen / nb;
  const per = Math.max(2, Math.round((2 * W) / gap) - 1), edges = nb - SL * per, E = [Math.floor(edges / 2), Math.ceil(edges / 2)];
  const belt = [];
  E.forEach((cnt, e) => { for (let i = 0; i < cnt; i++) belt.push({ u: ((i + 0.5 * e) / cnt) * LOOP, z: e ? W : -W, edge: true }); });
  for (let k = 0; k < SL; k++) for (let i = 0; i < per; i++) belt.push({ u: (k / SL) * LOOP + 0.37 * (LOOP / SL), z: -W + ((i + 1) * 2 * W) / (per + 1), edge: false });
  const raw = assemble(P, n - belt.length);
  const perm = raw.pts.map((_, j) => j).sort((a, b) => GROUP_ORDER.indexOf(GROUP_OF(raw.tags[a])) - GROUP_ORDER.indexOf(GROUP_OF(raw.tags[b])) || a - b);
  const pts = perm.map((j) => raw.pts[j]), tags = perm.map((j) => raw.tags[j]);
  const groups = [{ name: 'band', count: belt.length }, ...GROUP_ORDER.map((name) => ({ name, count: tags.filter((t) => GROUP_OF(t) === name).length })).filter((g) => g.count)];
  const rest0 = { gehaeuse: flatFrame(BOX_C0), modul: flatFrame(story ? MOD_TRAY : add3(BOX_C0, [0, MOD.seat, 0])), deckel: flatFrame(story ? LID_TRAY : add3(BOX_C0, [0, BOX.h + LID.gap, 0])) };
  const local = pts.map((p, j) => { const t = tags[j], g = GROUP_OF(t), f = F0[t] ?? rest0[g]; return f ? toLocal(f, p) : null; });
  return { lv, belt, B: belt.length, pts, tags, local, groups };
}

// ---------------------------------------------------------------------------------------------------------------------
// Bewegung: Bandweg, Arm (Ziele → inverse Kinematik), Träger der Teile, Höhepunkt
// ---------------------------------------------------------------------------------------------------------------------
/** Bandweg (Strecke, die das Band seit Beginn gelaufen ist) aus getakteten Fahrten [Start, Dauer, Strecke]. */
const travel = (moves) => (T) => moves.reduce((s, [t0, d, len]) => s + len * ease((T - t0) / d), 0);
/** Ziel: Greifpunkt P (mit Hub lift), Backenrichtung phi (Weltwinkel), Backenabstand grip; joint: Schwenk im Gelenkraum. */
const tgt = (P, phi, grip, lift = 0, joint = false) => ({ P: add3(P, [0, lift, 0]), phi, grip, joint });
const TRAVEL = 0.1; // Fahrhöhe der Hand bei Schwenks
const ABOVE = 0.26; // Hub über einem Greif- oder Absetzpunkt (3D)
const HOME = tgt([-0.2, TRAVEL, -0.42], 0, GRIP.open); // geknickt, über dem Sockel nach vorn
/** Schwenk auf Fahrhöhe über P, auf einer Zylinderbahn um die Turmachse; yaw legt die Seite fest (hinten herum). */
const swing = (P, phi, grip, yaw) => ({ P: [P[0], TRAVEL, P[2]], phi, grip, cyl: true, yaw });
const up = (P, phi, grip) => ({ P: [P[0], TRAVEL, P[2]], phi, grip });
/** Turmwinkel zu einem Punkt (wie ik), durchgehend gezählt ab dem Wert near. */
const yawTo = (P, near) => { let y = Math.atan2(P[2] - ARM.spec.base[2], P[0] - ARM.spec.base[0]); while (y - near > Math.PI) y -= TAU; while (near - y > Math.PI) y += TAU; return y; };
// Schwenks zwischen Band (vorn rechts) und Ablage (hinten links) laufen hinten herum, nie über das Band, mit einem
// kurzen Halt ganz hinten (Runde 7, Finten-Wächter): Auf dem Bildschirm steigt die Hand bis dorthin und sinkt danach;
// ohne Halt hieße das bei ungleichen Tiefen von Band und Ablage Ausholen bzw. Überschwingen.
const Y_BACK = VIEW_YAW - Math.PI / 2; // Richtung, in der die Hand am weitesten hinten steht
const Y_TRAY = yawTo(MOD_TRAY, Y_BACK - 1.2), Y_LIDT = yawTo(LID_TRAY, Y_BACK - 1.2), Y_SEAT = yawTo(MOD_IN(SX), Y_BACK + 1.2), Y_HOME = yawTo(HOME.P, Y_BACK + 1.2);
const radius = (P) => Math.hypot(P[0] - ARM.spec.base[0], P[2] - ARM.spec.base[2]);
/** Schwenk nach P über den hintersten Punkt: zwei Schritte, dazwischen der Halt. */
const around = (from, P, phi0, phi, grip, yaw, d = 1.6) => {
  // der Halt liegt auf dem größeren der beiden Abstände: so wandert die Hand auf dem Weg nach hinten nur nach hinten und
  // danach nur nach vorn (läge er dazwischen, zöge die Abstandsänderung sie hinter dem Halt noch ein Stück weiter zurück)
  const r = Math.max(radius(from), radius(P)), b = ARM.spec.base;
  return [[d, swing([b[0] + r * Math.cos(Y_BACK), 0, b[2] + r * Math.sin(Y_BACK)], (phi0 + phi) / 2, grip, Y_BACK)], [d, swing(P, phi, grip, yaw)]];
};

/** Träger eines Teils über die Zeit: erst eine Ruhelage (fest oder auf dem Band), dann je Griff [Greifen, Loslassen]
 * an der Hand und danach auf dem Band. Übergaben merken den Rahmen im Augenblick der Übergabe: nichts springt. */
function carrier(rest, grips, handAt, beltAt) {
  const steps = []; let rule = rest;
  for (const [tg, tr] of grips) {
    const before = rule, hRel = relFrame(handAt(tg), before(tg)), inHand = (T) => compose(handAt(T), hRel);
    const bRel = relFrame(beltAt(tr), inHand(tr)), onBelt = (T) => compose(beltAt(T), bRel);
    steps.push([tg, inHand], [tr, onBelt]); rule = onBelt;
  }
  return (T) => { let f = rest; for (const [t0, r] of steps) if (T >= t0) f = r; return f(T); };
}

/** Ein Zeitplan: Band, Arm, Griffe je Teil, Höhepunkt. */
function makePlan({ moves, keys, grips, hero = null, hold }) {
  const s = travel(moves), arm = ARM.track(keys), handAt = (T) => ARM.frames(arm(T)).hand, beltAt = (T) => flatFrame([s(T), 0, 0]);
  const onBelt = (c) => { const r = relFrame(beltAt(0), flatFrame(c)); return (T) => compose(beltAt(T), r); };
  const fixed = (c) => { const f = flatFrame(c); return () => f; };
  const bodies = {
    gehaeuse: carrier(onBelt(BOX_C0), grips.gehaeuse ?? [], handAt, beltAt),
    modul: carrier(grips.story ? fixed(MOD_TRAY) : onBelt(add3(BOX_C0, [0, MOD.seat, 0])), grips.modul ?? [], handAt, beltAt),
    deckel: carrier(grips.story ? fixed(LID_TRAY) : onBelt(add3(BOX_C0, [0, BOX.h + LID.gap, 0])), grips.deckel ?? [], handAt, beltAt),
  };
  return { s, arm, bodies, hero, hold, story: Boolean(grips.story) };
}

// 3D+: Schritte des Arms [Dauer, Ziel, Name]; Greifen = Ende des Schließens, Loslassen = Ende des Öffnens ----------------
const XS = SX - BOX.x0; // Fahrt bis zum Arm
const PI2 = Math.PI / 2;
const STORY = program(HOME, 0.4, [
  ...around(HOME.P, MOD_TRAY, 0, 0, GRIP.open, Y_TRAY), [1.0, tgt(MOD_TRAY, 0, GRIP.open), 'atTray'], [0.6, tgt(MOD_TRAY, 0, GRIP.mod), 'grabMod'],
  [1.0, up(MOD_TRAY, 0, GRIP.mod)], ...around(MOD_TRAY, MOD_IN(SX), 0, 0, GRIP.mod, Y_SEAT, 1.7), [0.9, tgt(MOD_IN(SX), 0, GRIP.mod)],
  [0.6, tgt(MOD_IN(SX), 0, GRIP.open), 'relMod'], [0.8, up(MOD_IN(SX), 0, GRIP.open), 'modDone'],
  ...around(MOD_IN(SX), LID_TRAY, 0, 0, GRIP.open, Y_LIDT, 1.7), [1.0, tgt(LID_TRAY, 0, GRIP.open)], [0.6, tgt(LID_TRAY, 0, GRIP.lid), 'grabLid'],
  [1.0, up(LID_TRAY, 0, GRIP.lid)], ...around(LID_TRAY, LID_ON(SX), 0, 0, GRIP.lid, Y_SEAT, 1.7), [0.7, tgt(LID_ON(SX), 0, GRIP.lid)],
  [0.6, tgt(LID_ON(SX), 0, GRIP.open), 'relLid'], [0.7, up(LID_ON(SX), 0, GRIP.open), 'lidDone'], [1.6, swing(HOME.P, 0, GRIP.open, Y_HOME)],
], 0.4);
const HERO = { lift: STORY.at.lidDone + 2.9 };
HERO.explode = HERO.lift + 3.0; HERO.merge = HERO.explode + 2.6;
// Bilder: Gehäuse kommt | Modul | Deckel | Produkt hebt ab, zerlegt sich und fügt sich zusammen (vier Bilder wie zuvor:
// ein fünftes rückte die feste Teil-Wolke der Glühbirne an die nächste Motiv-Wolke, show-clouds.test.mjs)
// Bildwechsel nur, wo alles steht (die Uhr der Engine bremst vor jedem Wechsel, steadyClock)
const ACT = [0, STORY.at.atTray - 1.2, STORY.at.modDone + 0.15, STORY.at.lidDone + 0.05, HERO.merge + 2.0];
const PLAN_STORY = makePlan({
  moves: [[0.3, 2.8, XS], [STORY.at.lidDone + 0.1, 2.3, END - SX]],
  keys: STORY.keys,
  grips: { story: true, modul: [[STORY.at.grabMod, STORY.at.relMod]], deckel: [[STORY.at.grabLid, STORY.at.relLid]] },
  hero: HERO,
  hold: ACT.at(-1),
});
// 3D: das fertige Produkt fährt zum Arm, wird angehoben, um 90° gedreht und zurückgesetzt, dann weitergetragen
const PRODUCT_C = (x) => [x, BOX.y0 + BOX.h + LID.gap, 0]; // Greifpunkt am Deckel
const D3 = program(HOME, 1.4, [
  [1.6, swing(PRODUCT_C(SX), 0, GRIP.open, Y_SEAT)], [1.0, tgt(PRODUCT_C(SX), 0, GRIP.open)], [0.6, tgt(PRODUCT_C(SX), 0, GRIP.lid), 'grab'],
  [0.9, tgt(PRODUCT_C(SX), 0, GRIP.lid, 0.2)], [1.4, { ...tgt(PRODUCT_C(SX), PI2, GRIP.lid, 0.2), turn: PI2 }], [0.9, tgt(PRODUCT_C(SX), PI2, GRIP.lid)],
  [0.6, tgt(PRODUCT_C(SX), PI2, GRIP.open), 'release'], [0.8, up(PRODUCT_C(SX), PI2, GRIP.open), 'clear'], [1.6, swing(HOME.P, PI2, GRIP.open, Y_HOME)],
], 0.4);
const PLAN_3D = makePlan({
  moves: [[0.3, 2.8, XS], [D3.at.clear + 0.1, 2.3, END - SX - 0.05]],
  keys: D3.keys,
  grips: { gehaeuse: [[D3.at.grab, D3.at.release]], modul: [[D3.at.grab, D3.at.release]], deckel: [[D3.at.grab, D3.at.release]] },
  hold: D3.end + 0.6,
});

/** Höhepunkt: das fertige Produkt hebt am Bandende ab, steigt über die Anlage, wird größer, zerlegt sich (Deckel oben,
 * Modul in der Mitte), dreht sich und fügt sich wieder zusammen. Rechnet auf Weltpunkten des Produkts. */
function heroAt(o, h, T, group) {
  const t = T - h.lift; if (t <= 0) return o;
  const cx = BOX.x0 + XS + (END - SX), cy = BOX.y0 + BOX.h / 2;
  const up = ease(t / 2.6), grow = ease((t - 0.3) / 2.6), k = lerp(1, 2.3, grow);
  // Explosionsansicht: Abstand der Teile im Produktmaß (vor der Vergrößerung), auf und zu mit einer Pause dazwischen
  const e = ease((T - h.explode) / 1.4) - ease((T - h.merge) / 1.4), dy = (group === 'deckel' ? 0.12 : group === 'modul' ? 0.06 : -0.02) * e - 0.05 * e; // um die Mitte des Stapels
  const x = (o[0] - cx) * k, y = (o[1] - cy + dy) * k, z = o[2] * k;
  // eine ruhige Vierteldrehung um die Senkrechte, während das Produkt zerlegt ist
  const a = PI2 * ease((T - h.explode - 0.3) / (h.merge - h.explode + 0.8));
  const X = x * Math.cos(a) + z * Math.sin(a), Z0 = -x * Math.sin(a) + z * Math.cos(a);
  // beim Aufsteigen kippt die Oberseite zum Publikum, so sieht man Deckel und Stern von oben
  const b = 0.3 * up, Y = y * Math.cos(b) - Z0 * Math.sin(b), Z = y * Math.sin(b) + Z0 * Math.cos(b);
  o[0] = lerp(cx, 0.58, up) + X; o[1] = lerp(cy, 0.5, up) + Y; o[2] = lerp(0, 0.1, up) + Z;
  return o;
}

/** Lage aller Drohnen zur Zeit T (je T einmal die Rahmen von Arm und Teilen). */
function makePose(m, plan) {
  let at = NaN, F = null, bodies = null;
  return (j, T, o) => {
    if (T !== at) { at = T; F = ARM.frames(plan.arm(T)); bodies = { gehaeuse: plan.bodies.gehaeuse(T), modul: plan.bodies.modul(T), deckel: plan.bodies.deckel(T) }; }
    // Runde 11b (Finten-Wächter): Band und Rollen stehen, ihr Lauf ist Licht (siehe lightOf)
    if (j < m.B) { const b = m.belt[j]; return loopAt(b.u, b.z, o); }
    const k = j - m.B, tag = m.tags[k], g = GROUP_OF(tag);
    if (F[tag] && tag !== 'tip') return toWorld(F[tag], m.local[k], o);
    if (bodies[g]) { toWorld(bodies[g], m.local[k], o); return plan.hero ? heroAt(o, plan.hero, T, g) : o; }
    const p = m.pts[k]; o[0] = p[0]; o[1] = p[1]; o[2] = p[2]; return o;
  };
}

const COLOURS = {
  gestell: mix(DIAMOND, BLUE, 0.35), rolleL: GOLD, rolleR: GOLD, stuetzrolle: mix(GOLD, WARM, 0.4), ablage: mix(DIAMOND, BLUE, 0.5),
  sockel: mix(DIAMOND, BLUE, 0.3), turret: mix(ORANGE, GOLD, 0.25), upper: ORANGE, fore: ORANGE, wrist: mix(ORANGE, GOLD, 0.5),
  hand: mix(DIAMOND, CYAN, 0.45), fingerA: CYAN, fingerB: CYAN, armlicht: GREEN, schraube: mix(DIAMOND, BLUE, 0.3),
  gehaeuse: mix(WARM, DIAMOND, 0.5), modul: GREEN, chip: mix(GREEN, WARM, 0.4), deckel: GOLD, logo: WARM,
};
const beltColour = (b) => (b.edge ? mix(WARM, DIAMOND, 0.4) : mix(DIAMOND, BLUE, 0.45));

/** Licht: ein Lichtlauf über das Band zeigt die Laufrichtung; Chip und Logo leuchten beim Einsetzen auf; im Höhepunkt
 * glänzt das Produkt. */
function lightOf(m, plan, j, T, fx) {
  const s = plan.s(T);
  if (j < m.B) {
    // Ein Reflex läuft weiter über die Schiene, wenn das Band zur Montage anhält.
    const b = m.belt[j], u = ((b.u - s) % 0.5 + 0.5) % 0.5;
    const sheen = .5 + .5*Math.cos(TAU*(b.u - T*.31));
    return .76 + .58 * Math.exp(-(((u - .25) / .07) ** 2)) + .29 * sheen;
  }
  const k = j - m.B, tag = m.tags[k];
  if (tag === 'rolleL' || tag === 'rolleR' || tag === 'stuetzrolle') {
    const p = m.pts[k], cx = tag === 'rolleL' ? -ROLL.x : tag === 'rolleR' ? ROLL.x : p[0] < 0 ? -0.35 : 0.35, cy = tag === 'stuetzrolle' ? TOP - 0.07 : ROLL.y;
    const a = Math.atan2(p[1] - cy, p[0] - cx) + s / ROLL.r, d = (((a % (TAU / 3)) + TAU / 3) % (TAU / 3)) - TAU / 6;
    return 0.75 + 0.6 * Math.exp(-((d / 0.35) ** 2));
  }
  const hero = plan.hero && T > plan.hero.lift ? smooth((T - plan.hero.lift) / 2) : 0;
  if (tag === 'armlicht') return 0.8 + 0.4 * (0.5 + 0.5 * Math.sin(T * 2.4));
  if (tag === 'chip') return 1 + (fx.chip ? 0.7 * Math.exp(-(((T - fx.chip) / 0.45) ** 2)) + 0.3 * smooth((T - fx.chip) / 0.5) : 0) + 0.3 * hero;
  if (tag === 'logo' || tag === 'deckel') return 1 + (fx.lid ? 0.7 * Math.exp(-(((T - fx.lid) / 0.45) ** 2)) : 0) + hero * 0.35 * (0.5 + 0.5 * Math.sin(T * 2.2));
  if (tag === 'gehaeuse' || tag === 'modul') return 1 + 0.15 * hero;
  if (tag === 'fingerA' || tag === 'fingerB') return 1.1;
  return 1;
}

/** Bühnenlage: leichte Aufsicht und Dreiviertelansicht. */
const view = (o, ya) => { yaw(o, ya); pitch(o, 0.16); return o; };
const partsOf = (m, pts) => { let s = 0; return m.groups.map((g) => { const q = part(g.name, pts.slice(s, s + g.count), { rigid: true }); s += g.count; return q; }); };

export const builders = {
  conveyor3d: (n, caption) => {
    const m = beltModel(n, false), pose = makePose(m, PLAN_3D), col = [...m.belt.map(beltColour), ...m.tags.map((t) => COLOURS[t] ?? WARM)];
    const ya = () => VIEW_YAW; // fest: der Arm bringt die Bewegung, ein Dauerschwenk machte jeden Halt zur Rückbewegung
    const at = (T) => Array.from({ length: n }, (_, j) => [...view(pose(j, T, [0, 0, 0]), ya(T)), ...col[j]]);
    const fitPts = Array.from({ length: 12 }, (_, i) => (i * PLAN_3D.hold) / 11).flatMap((T) => at(T)).filter((_, i) => i % 3 === 0).map((p) => p.slice(0, 3));
    return { beats: [{ ...act(partsOf(m, at(0)), { caption, hold: PLAN_3D.hold, live: (b, j, t, o) => {
      view(pose(j, t, o), ya(t)); o[3] = lightOf(m, PLAN_3D, j, t, {});
    } }), fitPts }] };
  },
  conveyorStory: (n) => {
    const m = beltModel(n, true), pose = makePose(m, PLAN_STORY), col = [...m.belt.map(beltColour), ...m.tags.map((t) => COLOURS[t] ?? WARM)];
    // ohne Dauerschwenk: in den Pausen des Arms steht alles (Finten-Wächter: sonst zählt die Pause nicht als Ruhe)
    const ya = (T) => VIEW_YAW - 0.3 * smooth((T - PLAN_STORY.hero.lift - 0.5) / 2.5);
    const at = (T) => Array.from({ length: n }, (_, j) => [...view(pose(j, T, [0, 0, 0]), ya(T)), ...col[j]]);
    const fitPts = Array.from({ length: 22 }, (_, i) => (i * PLAN_STORY.hold) / 21).flatMap((T) => at(T)).filter((_, i) => i % 3 === 0).map((p) => p.slice(0, 3));
    const fx = { chip: STORY.at.relMod - 0.3, lid: STORY.at.relLid - 0.3 };
    const caps = ['foerderband.housingArrives', 'foerderband.moduleIn', 'foerderband.lidOn', 'foerderband.finished'];
    return { beats: caps.map((key, a) => ({ ...act(partsOf(m, at(ACT[a])), { caption: message(key), hold: ACT[a + 1] - ACT[a], live: (b, j, t, o) => {
      const T = ACT[a] + t; view(pose(j, T, o), ya(T)); o[3] = lightOf(m, PLAN_STORY, j, T, fx);
    } }), fitPts })) };
  },
};
/** Für Wächter und Werkzeuge: Teilname jeder Drohne (Band oder Teil der Anlage). */
export const labelOf = (name, n, j) => { const m = beltModel(n, name !== 'conveyor3d'); return j < m.B ? (m.belt[j].edge ? 'bandkante' : 'leiste') : m.tags[j - m.B]; };
export { PLAN_STORY, PLAN_3D, ACT, ARM };
