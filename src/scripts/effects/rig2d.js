// Kleines 2D-Rig für Leuchtpunkt-Figuren der Swarm-Bühne (Chopper-Spielszene, Runde 7 vom 13.12.2026).
// Gleiches Paradigma wie Phönix und Rentier (scenes/gross/rentiersprung.js), nur für den flachen 2D-Renderer:
//   1. Anatomie als Volumen: Ellipsen, konische Kapseln und Umriss-Flächen mit Signed Distance, glatt vereinigt
//      (smooth union je Gruppe). Keine Rechtecke und Ovale nebeneinander, die Übergänge sind ausgerundet.
//   2. Drohnen auf Konturlinien: die Silhouette ist die Nullinie des vereinigten Felds (Marching Squares), Ebenen
//      (Haare über dem Kopf, Ohr über dem Hund, Arm neben dem Körper) verdecken die Linien darunter. Binnenlinien (Falten,
//      Haarsträhnen, Halsband) sind eigene Bahnen und leuchten ruhiger. Gleicher Abstand auf allen Bahnen (allot).
//   3. Bewegung über ein hierarchisches Skelett mit Linear Blend Skinning: jede Drohne hängt mit weichen Gewichten an
//      bis zu drei Knochen (Gewichte aus den nahen Volumen und deren Bindung), nichts reißt.
// Koordinaten: Figurrahmen mit y oben. Affinmatrizen [a, b, c, d, e, f]: x' = a x + b y + e, y' = c x + d y + f.

export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const sstep = (u) => { const x = clamp01(u); return x * x * (3 - 2 * x); };
const lerp = (a, b, u) => a + (b - a) * u;

// ---------- Volumen ----------
/** Ellipse um c mit Halbachsen r, um rot gedreht. */
export function ell(c, r, rot, bind, tag) {
  const cr = Math.cos(rot), sr = Math.sin(rot), mn = Math.min(r[0], r[1]);
  const sd = (p) => { const dx = p[0] - c[0], dy = p[1] - c[1]; return (Math.hypot((dx * cr + dy * sr) / r[0], (-dx * sr + dy * cr) / r[1]) - 1) * mn; };
  return { sd, c, R: Math.max(r[0], r[1]), bind, tag };
}
/** Konische Kapsel von a (Radius ra) nach b (Radius rb). */
export function cap(a, b, ra, rb, bind, tag) {
  const ab = [b[0] - a[0], b[1] - a[1]], L2 = ab[0] ** 2 + ab[1] ** 2 || 1e-9;
  const sd = (p) => { const px = p[0] - a[0], py = p[1] - a[1], t = clamp01((px * ab[0] + py * ab[1]) / L2); return Math.hypot(px - ab[0] * t, py - ab[1] * t) - lerp(ra, rb, t); };
  return { sd, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], R: Math.sqrt(L2) / 2 + Math.max(ra, rb), bind, tag };
}
/** Kette aus Kapseln entlang einer Mittellinie mit Radien je Stützpunkt (Schwanz, Zopf). */
export const chain = (pts, radii, bind, tag) => pts.slice(1).map((p, i) => cap(pts[i], p, radii[i], radii[i + 1], bind, tag));
/** Catmull-Rom durch Stützpunkte (geschlossen oder offen), k Punkte je Abschnitt. */
export function spline(ctrl, k = 8, closed = false) {
  const n = ctrl.length, out = [], at = (i) => ctrl[closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let s = 0; s < k; s++) {
      const u = s / k, u2 = u * u, u3 = u2 * u;
      out.push([0, 1].map((d) => 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * u + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * u2 + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * u3)));
    }
  }
  if (!closed) out.push(ctrl[n - 1].slice());
  return out;
}
/** Fläche aus einem geschlossenen Umriss (Kleid, Haare, Ohr), glatt durch die Stützpunkte gezogen. */
export function blob(ctrl, bind, tag, k = 8) {
  const pts = spline(ctrl, k, true);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const c = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  const R = Math.max(...pts.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1])));
  const n = pts.length, X = Float64Array.from(pts, (q) => q[0]), Y = Float64Array.from(pts, (q) => q[1]);
  const sd = (p) => {
    const px = p[0], py = p[1];
    let d2 = Infinity, inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = X[j], ay = Y[j], ex = X[i] - ax, ey = Y[i] - ay, qx = px - ax, qy = py - ay;
      let t = (qx * ex + qy * ey) / (ex * ex + ey * ey || 1e-12); t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = qx - ex * t, dy = qy - ey * t, e2 = dx * dx + dy * dy;
      if (e2 < d2) d2 = e2;
      if ((ay > py) !== (Y[i] > py) && px < (ex * (py - ay)) / ey + ax) inside = !inside;
    }
    return inside ? -Math.sqrt(d2) : Math.sqrt(d2);
  };
  return { sd, c, R, bind, tag };
}

/** Polynomielles smooth-min (Rundungsradius k). */
export const smin = (a, b, k) => {
  if (k <= 0) return Math.min(a, b);
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
/** Feld einer Ebene: Gruppen [prims, kIn, kJoin], innerhalb glatt (kIn), untereinander mit kJoin vereinigt. */
export function makeField(groups) {
  const prims = groups.flatMap(([g]) => g);
  const field = (p) => {
    let d = Infinity;
    for (const [g, kIn = 0, kJoin = 0] of groups) {
      let gd = Infinity;
      for (const q of g) { const far = Math.hypot(p[0] - q.c[0], p[1] - q.c[1]) - q.R; const v = far > 0.08 ? far : q.sd(p); gd = gd === Infinity ? v : smin(gd, v, kIn); }
      d = d === Infinity ? gd : smin(d, gd, kJoin);
    }
    return d;
  };
  return { prims, field };
}

// ---------- Konturen ----------
/** Nullinien von f im Rechteck box = [x0, y0, x1, y1] mit Rasterweite h (Marching Squares), als Polylinien. */
export function contours(f, box, h = 0.004) {
  const [x0, y0, x1, y1] = box, nx = Math.ceil((x1 - x0) / h) + 1, ny = Math.ceil((y1 - y0) / h) + 1;
  // Schmalband: erst grob (4 h), fein nur nahe der Nulllinie; weiter weg genügt der grobe Wert (Abstandsfeld, Lipschitz ≈ 1)
  const G = 4, cx = Math.ceil((nx - 1) / G) + 1, cy = Math.ceil((ny - 1) / G) + 1, coarse = new Float64Array(cx * cy);
  for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) coarse[j * cx + i] = f([x0 + i * G * h, y0 + j * G * h]);
  const v = new Float64Array(nx * ny), band = 2.5 * G * h;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const c = coarse[Math.round(j / G) * cx + Math.round(i / G)];
    v[j * nx + i] = Math.abs(c) > band ? c : f([x0 + i * h, y0 + j * h]);
  }
  const pt = new Map(), adj = new Map();
  const edgePt = (id) => {
    if (pt.has(id)) return id;
    const k = id >> 1, i = k % nx, j = (k - i) / nx, a = v[k], b = id & 1 ? v[k + nx] : v[k + 1], t = a / (a - b);
    pt.set(id, id & 1 ? [x0 + i * h, y0 + (j + t) * h] : [x0 + (i + t) * h, y0 + j * h]);
    return id;
  };
  const link = (a, b) => { edgePt(a); edgePt(b); (adj.get(a) ?? adj.set(a, []).get(a)).push(b); (adj.get(b) ?? adj.set(b, []).get(b)).push(a); };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const k = j * nx + i, s0 = v[k] < 0;
    if (s0 === (v[k + 1] < 0) && s0 === (v[k + nx] < 0) && s0 === (v[k + nx + 1] < 0)) continue;
    const c = [s0, v[k + 1] < 0, v[k + nx + 1] < 0, v[k + nx] < 0];
    const e = [2 * k, 2 * (k + 1) + 1, 2 * (k + nx), 2 * k + 1]; // unten, rechts, oben, links
    const cut = [0, 1, 2, 3].filter((q) => c[q] !== c[(q + 1) % 4]).map((q) => e[q]);
    if (cut.length === 2) link(cut[0], cut[1]);
    else if (cut.length === 4) {
      const mid = (v[k] + v[k + 1] + v[k + nx] + v[k + nx + 1]) / 4 < 0;
      if (mid === c[0]) { link(e[0], e[1]); link(e[2], e[3]); } else { link(e[3], e[0]); link(e[1], e[2]); }
    }
  }
  const seen = new Set(), lines = [];
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const walk = (from, first) => { const out = []; let prev = from, cur = first; while (cur !== undefined && !seen.has(cur)) { seen.add(cur); out.push(cur); const nb = adj.get(cur).find((q) => q !== prev && !seen.has(q)); prev = cur; cur = nb; } return out; };
    seen.add(start);
    const nb = adj.get(start), fwd = walk(start, nb[0]);
    const closed = nb.length === 2 && adj.get(fwd.at(-1) ?? start).includes(start) && fwd.length > 2;
    const back = closed ? [] : walk(start, nb[1]);
    const ids = [...back.reverse(), start, ...fwd];
    lines.push({ pts: ids.map((id) => pt.get(id)), closed });
  }
  return lines.map((l) => ({ ...l, pts: relax(l.pts, l.closed, 2) }));
}
/** Leichtes Glätten (Treppen des Rasters). */
function relax(pts, closed, it) {
  let p = pts;
  for (let r = 0; r < it; r++) p = p.map((q, i) => {
    if (!closed && (i === 0 || i === p.length - 1)) return q;
    const a = p[(i - 1 + p.length) % p.length], b = p[(i + 1) % p.length];
    return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4];
  });
  return p;
}
/** Teilt eine Linie dort, wo keep() nein sagt. Geschlossene Linien bleiben geschlossen, wenn nichts fehlt. */
export function clip({ pts, closed }, keep) {
  const ok = pts.map(keep);
  if (ok.every(Boolean)) return [{ pts, closed }];
  let start = 0;
  if (closed) { start = ok.indexOf(false); }
  const out = []; let cur = [];
  for (let s = 0; s < pts.length; s++) {
    const i = (start + s) % pts.length;
    if (ok[i]) cur.push(pts[i]); else if (cur.length) { out.push(cur); cur = []; }
  }
  if (cur.length) out.push(cur);
  return out.filter((c) => c.length > 1).map((c) => ({ pts: c, closed: false }));
}
export const polyLen = (pts, closed) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (closed) L += Math.hypot(pts[0][0] - pts.at(-1)[0], pts[0][1] - pts.at(-1)[1]); return L; };

/** m Punkte in gleichem Bogenabstand; offene Linien mit halbem Abstand vor den Enden (ends: genau auf den Enden). */
export function resample(pts, m, closed, ends = false) {
  if (pts.length === 1) return Array.from({ length: m }, () => pts[0].slice());
  const P = closed ? [...pts, pts[0]] : pts, cum = [0];
  for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const L = cum.at(-1), out = [];
  let j = 1;
  for (let k = 0; k < m; k++) {
    const d = closed ? (k / m) * L : ends ? (m === 1 ? L / 2 : (k / (m - 1)) * L) : ((k + 0.5) / m) * L;
    while (j < P.length - 1 && cum[j] < d) j++;
    const u = (d - cum[j - 1]) / ((cum[j] - cum[j - 1]) || 1);
    out.push([lerp(P[j - 1][0], P[j][0], u), lerp(P[j - 1][1], P[j][1], u)]);
  }
  return out;
}
/** Verteilt genau m Drohnen auf die Bahnen: gemeinsamer Abstand (je Bahn mit Gewicht mult), feste Zahlen (n) bleiben. */
export function allot(curves, m) {
  const fixed = curves.reduce((s, c) => s + (c.n ?? 0), 0), free = curves.filter((c) => c.n == null);
  const want = (rho) => free.map((c) => c.L * rho * (c.mult ?? 1));
  const count = (w) => w.reduce((s, v) => s + Math.max(1, Math.round(v)), 0);
  let lo = 0, hi = 4000;
  for (let it = 0; it < 50; it++) { const mid = (lo + hi) / 2; if (count(want(mid)) > m - fixed) hi = mid; else lo = mid; }
  const w = want(lo), k = w.map((v) => Math.max(1, Math.round(v)));
  let diff = m - fixed - k.reduce((s, v) => s + v, 0);
  const order = w.map((v, i) => [v - Math.round(v), i]).sort((a, b) => b[0] - a[0]);
  for (let q = 0; diff !== 0 && q < order.length * 8; q++) { const i = order[q % order.length][1]; if (diff > 0) { k[i]++; diff--; } else if (k[i] > 1) { k[i]--; diff++; } }
  let f = 0;
  return { counts: curves.map((c) => c.n ?? k[f++]), spacing: 1 / lo };
}

// ---------- Skinning ----------
/** Skin-Gewichte eines Punkts: weiches Minimum über die nahen Volumen, jedes trägt seine Bindung bei (bis zu 3 Knochen). */
export function weightsAt(prims, p, soft = 0.01) {
  const ds = prims.map((q) => { const far = Math.hypot(p[0] - q.c[0], p[1] - q.c[1]) - q.R; return far > 0.08 ? far : q.sd(p); });
  const dmin = Math.min(...ds), acc = new Map();
  let tag = prims[0].tag, best = Infinity;
  prims.forEach((q, qi) => {
    const e = ds[qi] - dmin; if (e > 5 * soft) return;
    const sw = Math.exp(-e / soft);
    for (const [b, w] of q.bind(p)) acc.set(b, (acc.get(b) ?? 0) + sw * w);
    if (ds[qi] < best) { best = ds[qi]; tag = q.tag; }
  });
  const ranked = [...acc].filter(([, v]) => v > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 3), tot = ranked.reduce((s, [, v]) => s + v, 0) || 1;
  return { tag, b: ranked.map(([k]) => k), w: ranked.map(([, v]) => v / tot) };
}
export const comp = (P, C) => [P[0] * C[0] + P[1] * C[2], P[0] * C[1] + P[1] * C[3], P[2] * C[0] + P[3] * C[2], P[2] * C[1] + P[3] * C[3], P[0] * C[4] + P[1] * C[5] + P[4], P[2] * C[4] + P[3] * C[5] + P[5]];
export const apply = (M, x, y) => [M[0] * x + M[1] * y + M[4], M[2] * x + M[3] * y + M[5]];
/** Gelenk: um den Drehpunkt (px, py) drehen (a), längs skalieren (sx, sy) und verschieben (tx, ty). */
export function joint(px, py, { a = 0, sx = 1, sy = 1, tx = 0, ty = 0 } = {}) {
  const c = Math.cos(a), s = Math.sin(a);
  const A = c * sx, B = -s * sy, C = s * sx, D = c * sy;
  return [A, B, C, D, px + tx - A * px - B * py, py + ty - C * px - D * py];
}
/** Matrix, die die Strecke a0→b0 auf a1→b1 abbildet (Drehung + Streckung längs, quer unverändert): Bein mit festem Fuß. */
export function reach(a0, b0, a1, b1) {
  const v0 = [b0[0] - a0[0], b0[1] - a0[1]], v1 = [b1[0] - a1[0], b1[1] - a1[1]], L0 = Math.hypot(...v0), L1 = Math.hypot(...v1);
  const ang = Math.atan2(v1[1], v1[0]) - Math.atan2(v0[1], v0[0]), s = L1 / L0;
  // erst in Achsenrichtung strecken, dann drehen, dann verschieben
  const u = [v0[0] / L0, v0[1] / L0], S = [1 + (s - 1) * u[0] * u[0], (s - 1) * u[0] * u[1], (s - 1) * u[0] * u[1], 1 + (s - 1) * u[1] * u[1]];
  const c = Math.cos(ang), sn = Math.sin(ang), R = [c * S[0] - sn * S[2], c * S[1] - sn * S[3], sn * S[0] + c * S[2], sn * S[1] + c * S[3]];
  return [R[0], R[1], R[2], R[3], a1[0] - R[0] * a0[0] - R[1] * a0[1], a1[1] - R[2] * a0[0] - R[3] * a0[1]];
}
/** Weltlage aller Knochen: bones = [{ name, parent, at: [px, py] }]. local(name, M) liefert Gelenkparameter (relativ
 *  zum Elternknochen) oder direkt eine Weltmatrix (Array, z. B. ein Bein mit festem Fuß aus reach()). */
export function pose(bones, local) {
  const M = {};
  for (const b of bones) {
    const l = local(b.name, M) ?? {};
    if (Array.isArray(l)) { M[b.name] = l; continue; }
    const L = joint(b.at[0], b.at[1], l);
    M[b.name] = b.parent ? comp(M[b.parent], L) : L;
  }
  return M;
}
/** Linear Blend Skinning eines Punkts mit Knochen b und Gewichten w. */
export function skin(M, d, out = [0, 0]) {
  let X = 0, Y = 0;
  for (let i = 0; i < d.b.length; i++) { const m = M[d.b[i]], w = d.w[i]; X += w * (m[0] * d.x + m[1] * d.y + m[4]); Y += w * (m[2] * d.x + m[3] * d.y + m[5]); }
  out[0] = X; out[1] = Y; return out;
}

// ---------- Bau einer Figur ----------
/**
 * Figur aus Ebenen und Bahnen bauen.
 *  layers: [{ name, field: makeField(...), box, over: [Namen der Ebenen, die diese verdecken], light, group, mult }]
 *  extra:  [{ pts, closed, tag, light, group, n?, ends?, inside?: Ebenenname (nur innerhalb), mult }]
 *  groups: { Gruppenname: Drohnenzahl } – jede Gruppe wird für sich auf genau diese Zahl verteilt.
 *  prims:  alle Volumen (für die Gewichte), bind über die Volumen selbst.
 * Liefert Drohnen [{ x, y, tag, b, w, light, group, line }] in Reihenfolge der Gruppen; line: Bahn, auf der die Drohne sitzt.
 */
export function buildFigure({ layers, extra = [], groups, gap = 0.012, h = 0.005 }) {
  const byName = Object.fromEntries(layers.map((l) => [l.name, l]));
  const curves = [];
  for (const l of layers) {
    const over = (l.over ?? []).map((n) => byName[n].field.field);
    for (const line of contours(l.field.field, l.box, h)) {
      for (const piece of clip(line, (p) => over.every((f) => f(p) > gap))) {
        const L = polyLen(piece.pts, piece.closed);
        if (L > 0.02) curves.push({ ...piece, L, tag: null, layer: l, light: l.light ?? 1, group: l.group, mult: l.mult ?? 1 });
      }
    }
  }
  for (const e of extra) {
    let pieces = [{ pts: e.pts, closed: !!e.closed }];
    if (e.inside) { const f = byName[e.inside].field.field; pieces = pieces.flatMap((pc) => clip(pc, (p) => f(p) < -gap * 0.6)); }
    if (e.under) { const fs = e.under.map((n) => byName[n].field.field); pieces = pieces.flatMap((pc) => clip(pc, (p) => fs.every((f) => f(p) > gap))); }
    for (const pc of pieces) curves.push({ ...e, ...pc, L: Math.max(1e-3, polyLen(pc.pts, pc.closed)), layer: e.layer ? byName[e.layer] : byName[e.inside] ?? null, light: e.light ?? 0.55, mult: e.mult ?? 1 });
  }
  const out = [];
  for (const [g, m] of Object.entries(groups)) {
    const cs = curves.filter((c) => c.group === g), { counts } = allot(cs, m);
    cs.forEach((c, ci) => {
      const prims = c.prims ?? c.layer.field.prims, line = `${g}:${ci}`;
      for (const p of resample(c.pts, counts[ci], c.closed, c.ends)) {
        const sk = c.bones ? { b: c.bones, w: c.w ?? c.bones.map(() => 1 / c.bones.length), tag: c.tag } : weightsAt(prims, p);
        out.push({ x: p[0], y: p[1], tag: c.tag ?? sk.tag, b: sk.b, w: sk.w, light: c.light, group: g, line, closed: c.closed });
      }
    });
  }
  return out;
}
