import { catalogOutline } from './catalog-outlines.js';
import { dove, elephant } from './catalog-wildlife.js';
import { GEARS as GEARS_2D, GEAR_SPEED, gearOutline, gearPhases } from './gear-train.js';
// Semantic masks traced against the catalogue point renders, not x<0: tilted bowls cross the centre.
// Indices refer to immutable catalogue variants. Spark points above the rims belong to neither glass.
import { smooth, roll, TAU } from '../show-motion.js';
import { circle, sampleOutline } from '../show-geometry.js';
import { assemble, curves } from './catalog-3d/kit.js';

/** Glatter als smooth: Geschwindigkeit UND Beschleunigung sind an beiden Enden null (ruhiges Anfliegen, sanftes Ankommen). */
const smooth5 = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
/** Mittlere Farbe der Katalogdrohnen (die eigenen Formen behalten den Ton des Katalogbilds). */
const tone = (pts) => [3, 4, 5].map((k) => Math.round(pts.reduce((s, p) => s + (p[k] ?? 255), 0) / Math.max(1, pts.length)));
/** Punkte gleichmäßig auf offenen Polylinien, so ausgedünnt, dass keine zwei näher als g stehen. */
function thinned(dense, g) {
  const out = [], grid = new Map(), cell = (x, y) => `${Math.floor(x / g)},${Math.floor(y / g)}`;
  for (const p of dense) {
    const gx = Math.floor(p[0] / g), gy = Math.floor(p[1] / g); let ok = true;
    for (let dx = -1; dx <= 1 && ok; dx++) for (let dy = -1; dy <= 1 && ok; dy++) for (const q of grid.get(`${gx + dx},${gy + dy}`) ?? []) if (Math.hypot(q[0] - p[0], q[1] - p[1]) < g) { ok = false; break; }
    if (ok) { out.push(p); const k = cell(p[0], p[1]); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p); }
  }
  return out;
}

// ------------------------------------------------------------------ Handschlag ----------
// Die beiden Hände im fertigen Händedruck (nachgezeichnet am Endbild von Katalogclip 24, m-3a2eec826186dbb9): links die
// Hand, die von links kommt (Arm, dann die Finger schräg nach unten), rechts die Hand von rechts (Arm, Daumen oben, die
// gekrümmten Finger unten). Jede Hand ist ein Stück und bleibt eins.
const HANDS = [
  [[-1,.53],[-.65,.48],[-.30,.47],[-.15,.39],[.02,.25],[.23,.08],[.43,-.11],[.40,-.21],[.30,-.23],[.10,-.08],[.34,-.28],[.29,-.38],[.19,-.38],[-.02,-.22],[.19,-.42],[.11,-.50],[.02,-.48],[-.19,-.30],[-.04,-.49],[-.14,-.55],[-.31,-.46],[-.62,-.23],[-1,-.13]],
  [[1,.53],[.64,.49],[.33,.50],[.10,.47],[-.05,.38],[-.11,.20],[-.06,.09],[.05,.07],[.14,.20],[.25,.18],[.42,.01],[.55,-.08],[.35,-.34],[.08,-.57],[-.12,-.56],[-.31,-.46],[-.37,-.35],[-.28,-.29],[-.13,-.39],[-.26,-.26],[-.19,-.18],[-.04,-.27],[-.16,-.15],[-.07,-.08],[.11,-.20],[.42,-.28],[.68,-.15],[1,.03]],
];
/**
 * n Drohnen auf den beiden Händen (Endbild), je Hand gleichmäßig; Startlage: die Hände so weit auseinander, dass zwischen
 * ihnen deutlich Luft ist (mehr als 3 Linienabstände), die linke etwas tiefer, die rechte etwas höher.
 * fade: Drohnen der rechten Hand, die im fertigen Händedruck auf einer Drohne der linken stünden (Kreuzungen) — sie
 * gehen beim Zugreifen aus, damit das Endbild keinen Klumpen hat.
 */
function handshake(src) {
  const n = src.length, lens = HANDS.map((h) => h.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - h[i][0], p[1] - h[i][1]), 0));
  const dense = HANDS.map((h) => sampleOutline([{ pts: h, closed: false }], Math.ceil(n * 10 * lens[HANDS.indexOf(h)] / (lens[0] + lens[1]))));
  const both = (g) => dense.map((d) => thinned(d, g));
  let lo = 1e-4, hi = 0.5;
  for (let it = 0; it < 24; it++) { const mid = (lo + hi) / 2; if (both(mid).reduce((s, q) => s + q.length, 0) >= n) lo = mid; else hi = mid; }
  const g = hi, sets = both(g);
  // knapp zu wenige: die fehlenden dorthin, wo auf ihrer Hand am meisten Platz ist
  while (sets[0].length + sets[1].length < n) {
    let best = null;
    sets.forEach((q, h) => dense[h].forEach((c) => { const d = Math.min(...q.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1]))); if (!best || d > best.d) best = { d, c, h }; }));
    sets[best.h].push(best.c);
  }
  while (sets[0].length + sets[1].length > n) sets[sets[0].length > sets[1].length ? 0 : 1].pop();
  const final = [...sets[0], ...sets[1]], hand = [...sets[0].map(() => 0), ...sets[1].map(() => 1)];
  // Abstand der Hände beim Start: so weit, dass zwischen ihnen mindestens 3 g Luft ist
  const gapAt = (d) => { let m = Infinity; for (const p of sets[0]) for (const q of sets[1]) m = Math.min(m, Math.hypot(q[0] + d - p[0] + d, q[1] + 0.12 * d - p[1] + 0.12 * d)); return m; };
  // (Linienabstand = mittlerer Abstand zum nächsten Nachbarn in der eigenen Hand; g ist nur der Mindestabstand)
  const nn = sets.flatMap((q) => q.map((p, i) => Math.min(...q.map((r, k) => (k === i ? Infinity : Math.hypot(r[0] - p[0], r[1] - p[1])))))).sort((x, y) => x - y), sp = nn[nn.length >> 1];
  let d = 0.1; while (gapAt(d) < 3.3 * sp && d < 1) d += 0.02;
  const start = [[-d, -0.12 * d], [d, 0.12 * d]];
  const fade = new Set(sets[1].flatMap((q, i) => (sets[0].some((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.5 * g) ? [sets[0].length + i] : [])));
  const c = tone(src);
  return { pts: final.map((p, j) => [p[0] + start[hand[j]][0], p[1] + start[hand[j]][1], 0, ...c]), hand, start, meet: g, fade };
}

// ------------------------------------------------------------------ Zahnräder ----------
export { GEARS_2D, gearPhases };
/** Zwei oder drei Räder mit Nabenring; gear[j] = Rad der Drohne. */
function gearTrain(src, { n = src.length, spark } = {}) {
  const gears = GEARS_2D.slice(0, n < 170 ? 2 : 3), ph = gearPhases(), c = tone(src);
  const outlines = gears.map((g, i) => gearOutline(g, ph[i]));
  const hubs = gears.map((g) => circle(...g.c, g.pitch * 0.26, 24));
  if (spark) {
    // Gleiche Zahl pro Zahn: Nach einer Zahnteilung leuchten wieder dieselben Positionen.
    const perTooth = gears.length === 2 ? 4 : 6;
    // Die Abtastung beginnt an unterschiedlichen Zahnflanken, damit am Eingriff zwei Lichter
    // im Ausgangsbild nicht aufeinanderliegen.
    const startAt = gears.length === 2 ? [5, 2] : [3, 1, 3];
    const rings = gears.map(({ teeth }, i) => {
      const { pts } = outlines[i], start = startAt[i];
      const outline = { pts: [...pts.slice(start), ...pts.slice(0, start)] };
      return [...sampleOutline([outline], teeth * perTooth), ...sampleOutline([hubs[i]], teeth)];
    });
    return {
      pts: rings.flatMap((points) => points.map(([x, y]) => [x, y, 0, ...c])),
      gear: rings.flatMap((points, i) => points.map(() => i)),
    };
  }
  const parts = gears.flatMap((_, i) => [
    curves(`g${i}`, [outlines[i]]), curves(`h${i}`, [hubs[i]], { w: 0.8 }),
  ]);
  const shape = assemble(parts, src.length);
  return { pts: shape.pts.map((p) => [p[0], p[1], 0, ...c]), gear: shape.tags.map((t) => +t.slice(1)) };
}
const LEFT = {
  'm-a819a681c8cee7a2': [0,1,2,4,5,6,8,9,10,11,12,14,15,16,18,19,20,21,24,25,26,27,28,30,33,41,42,45,46,53,54,56,62,63,64,66],
  'm-c0934127db49df2e': [0,7,8,9,10,14,15,18,20,21,22,23,25,29,38,40,43,44,45,47,48,51,53,54,55,56,57,58,59,60,61,63,65,69,73,77,78,79,80,82,83,86,87],
  'm-d4538cee3c87fc1b': [0,1,2,3,4,6,9,11,13,14,15,18,20,21,22,24,26,27,33,35,38,41,49,52,53,54,55,60,62,63,64,65,66,68,69,74,75,77,80,83,85,86,87,88,92,93,94,96,97,99,106],
  'm-de8bd2e761a7d1ed': [0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,30,31,32,33,34,35,36,37,38,41,43,44,45,48,55,58,59,60,61,62,63,64,65,66,67,68,70,78,88,90,91,92,93,94,95,96,97,99,101,102,118,119,120,121,122,123,124,125,126,130,133,134,135,142],
};
export function glassGroups(f) {
  const left = new Set(LEFT[f.id]);
  if (!LEFT[f.id]) throw new Error(`Unreviewed glass variant ${f.id}`);
  const sparks = new Set();
  // Explicit sparks also cover the different vertical crop of each source.
  const extra = { 'm-a819a681c8cee7a2':[38,39], 'm-c0934127db49df2e':[16,62], 'm-d4538cee3c87fc1b':[34,42,47,70,73,107], 'm-de8bd2e761a7d1ed':[17,40,46,49,52,54,73,75,85,89] };
  extra[f.id].forEach(j=>sparks.add(j));
  return { left, right: new Set(f.points.flatMap((_,j)=>!left.has(j)&&!sparks.has(j)?[j]:[])), sparks };
}
const progress = (t, start, duration) => smooth((t-start)/duration);
const interpolate = (p,q,u,o) => { for(let k=0;k<3;k++) o[k]=p[k]+(q[k]-p[k])*u; };
// Katalog Nr. 131. Drei voneinander getrennte Silhouetten. Die beiden
// Handflügel folgen dem Arm mit Verzögerung, der Körper federt leicht nach.
function bats(pts) {
  const flock = [
    { x: -0.5, y: 0.07, tilt: -0.29, phase: 0, beats: 4 },
    { x: 0.54, y: 0.39, tilt: 0.21, phase: 2.2, beats: 5 },
    { x: 0.53, y: -0.3, tilt: 0.28, phase: 4.3, beats: 4 },
  ];
  const joints = pts.map(([x,y]) => {
    const bat = flock[x < 0.06 ? 0 : y > 0 ? 1 : 2];
    const c = Math.cos(bat.tilt), s = Math.sin(bat.tilt);
    const span = (x-bat.x)*c + (y-bat.y)*s, side = Math.sign(span);
    const pivot = distance => [bat.x + side*distance*c, bat.y + side*distance*s];
    return { bat, side, arm: Math.abs(span) > .086, hand: Math.abs(span) > .245,
      shoulder: pivot(.086), wrist: pivot(.245) };
  });
  const duration = 6;
  return { duration, live: (b,j,t,o) => {
    const {bat,side,arm,hand,shoulder,wrist} = joints[j];
    const u = TAU*t/duration, phase = bat.beats*u + bat.phase;
    const gain = smooth(t/.4) * smooth((duration-t)/.4);
    if (hand) roll(o, side*.117*gain*Math.sin(phase-.85), wrist[0], wrist[1]);
    if (arm) roll(o, side*.111*gain*Math.sin(phase), shoulder[0], shoulder[1]);
    roll(o, .04*gain*Math.sin(u+bat.phase), bat.x, bat.y);
    o[1] += gain*(.022*Math.cos(u+bat.phase) - .009*Math.sin(phase-.45));
  }};
}

// Die beiden Kelche drehen um ihren Fuß. Der Wein gleicht die Neigung aus
// und schwingt nach dem Kontakt gedämpft gegen die jeweilige Glaswand.
function clink(f, sampled, { parent, anchors }) {
  const groups = glassGroups(f), parents = parent.slice(), pts = sampled.slice();
  const ids = group => pts.flatMap((_, j) => group.has(parents[j]) ? [j] : []);
  const sparks = ids(groups.sparks);
  // Bei 100 Drohnen sind nur zwei Funken im Original. Zusätzliche Lichter
  // von den dichtesten weißen Zwischenpunkten nehmen, nie von der Konturvorlage.
  const extras = pts.flatMap((p,j) => j >= anchors && p[5] > 180 ? [j] : []);
  const original = pts.slice(0, anchors);
  const spacing = extras.map(j => [j, Math.min(...original.map(p => Math.hypot(p[0]-pts[j][0],p[1]-pts[j][1])))]);
  for (const [j] of spacing.sort((a,b) => a[1]-b[1]).slice(0, Math.max(0,10-sparks.length))) {
    parents[j] = parents[sparks[0]];
    sparks.push(j);
  }
  const bowl = group => {
    const indices = ids(group).sort((a,b) => pts[a][1]-pts[b][1]);
    const foot = indices.slice(0,6);
    const pivot = [0,1].map(k => foot.reduce((s,j) => s+pts[j][k],0)/foot.length);
    const wine = indices.filter(j => pts[j][5] < 100);
    const center = wine.reduce((s,j) => s+pts[j][0],0) / Math.max(1,wine.length);
    // Ein flacher Meniskus ersetzt die mit dem Glas gekippte gelbe Linie.
    const level = wine.reduce((s,j) => s+pts[j][1],0) / Math.max(1,wine.length);
    for (const j of wine) {
      const [x,y,z] = pts[j];
      pts[j] = [x,level+.16*(y-level),z,255,211,70];
    }
    return {pivot, center, rim: indices.slice(-Math.ceil(indices.length*.32))};
  };
  const left = bowl(groups.left), right = bowl(groups.right);
  let nearest = Infinity, hit;
  for (const i of left.rim) for (const j of right.rim) {
    const a=pts[i], b=pts[j], d=Math.hypot(a[0]-b[0], a[1]-b[1]);
    if (d < nearest) {
      nearest = d;
      hit = [(a[0]+b[0])/2,(a[1]+b[1])/2];
    }
  }
  const rays = new Map();
  sparks.forEach((j,i) => {
    const theta = (i / Math.max(1,sparks.length-1)-.5)*2.22;
    const r = [.42,.59,.35,.52][i%4];
    const x = r*Math.sin(theta), y = .18+r*Math.cos(theta);
    rays.set(j, {x,y,delay:(i*3%7)*.014});
    pts[j] = [hit[0]+x*.1, hit[1]+y*.1, 0, 255, i%3 ? 204 : 245, i%3 ? 66 : 196];
  });
  const contact = 1.95;
  const angle = t => .12*(progress(t,.4,.9)-progress(t,contact-.6,.6))
    + .022*(progress(t,contact,.25)-progress(t,contact+.25,.5));
  return { pts, parents, duration:4.5, live(b,j,t,o) {
    const dt = t-contact;
    const ray = rays.get(j);
    if (ray) {
      // Vor dem Aufleuchten schon in Bewegung, damit kein heller Knoten entsteht.
      const u = dt-ray.delay, spread = smooth5((u+.42)/1.18);
      const fall = smooth5((u-.24)/.95);
      o[0] += ray.x*.9*spread;
      o[1] += ray.y*.9*spread - .23*fall;
      o[3] = progress(u,0,.085)*(1-progress(u,.36+ray.delay,.56))*(1.16+.28*Math.sin(17*u+j));
      return;
    }
    const sign = groups.left.has(parents[j]) ? 1 : -1;
    const {pivot,center} = sign === 1 ? left : right;
    const tilt = sign*angle(t);
    if (b[5] < 100) {
      const elapsed = Math.max(0,dt);
      const wave = .235*Math.sin(9*elapsed)*Math.exp(-1.9*elapsed)
        * progress(elapsed,0,.22)*(1-progress(elapsed,1.5,.7));
      o[1] += (b[0]-center)*(-.86*tilt + sign*wave);
    }
    roll(o,tilt,...pivot);
  }};
}

/** Dedicated actions share the catalogue's stable point identity and the engine's reduced-motion path. */
export function catalogAction(key,f,pts,options) {
  if (['strandliege','palme','hubschrauber'].includes(key)) return catalogOutline(key, options.n);
  if(key==='taube') return dove(pts);
  if(key==='elefant') return elephant(options.n);
  if(key==='fledermaeuse') return bats(pts);
  if(key==='smiley') {
    const eye=pts.flatMap((p,j)=>p[0]>.12&&p[0]<.55&&p[1]>.02&&p[1]<.36?[j]:[]).sort((a,b)=>pts[a][0]-pts[b][0]);
    // Claude, Runde 28: alle Augendrohnen auf einer kurzen Linie standen dichter als jede andere Stelle des Bildes und
    // lasen sich als Balken. Jede zweite Drohne (in x-Reihenfolge) bildet das geschlossene Lid als flachen Bogen über die
    // Breite des offenen Auges; die anderen bleiben an ihrem Platz und schalten für das Zwinkern das Licht aus.
    const xs=eye.map(j=>pts[j][0]), x0=Math.min(...xs), x1=Math.max(...xs), lid=eye.filter((_,i)=>i%2===0);
    const targets=new Map(lid.map((j,i)=>{const s=i/Math.max(1,lid.length-1); return [j,[x0+(x1-x0)*s,.17+.035*(1-(2*s-1)**2),pts[j][2]]];}));
    const off=new Set(eye.filter((_,i)=>i%2===1));
    return { live:(b,j,t,o)=>{const u=progress(t,.5,.9)*(1-progress(t,1.65,.9)); const q=targets.get(j); if(q) interpolate(b,q,u,o); else if(off.has(j)) o[3]*=1-progress(t,.5,.35)*(1-progress(t,1.75,.35)); }, duration:3 };
  }
  if(key==='handschlag') {
    // Runde 10b (Marc 20.11.: „aktuell morphen die Hände quasi ineinander … so wie die Animation von FlyingStars geplant ist,
    // sieht man die Hände erst getrennt, und dann fliegen sie slowly but surely ineinander“): zwei STARRE Hände. Jede Hand
    // ist eine der beiden Konturen des fertigen Händedrucks (Katalogclip 24, Endbild); sie stehen zuerst getrennt, gleiten
    // dann langsam aufeinander zu, bis die eine Hand in der anderen liegt, und schütteln sich zweimal. Kein Punkt wechselt
    // dabei seinen Platz in der Hand (Wächter: catalog-2d-motion.test.mjs).
    const {pts:out,hand,start,meet,fade}=handshake(pts);
    const T0=.8,T1=4.3,PUMP=4.6;
    const u=(t)=>smooth5((t-T0)/(T1-T0));
    // hidden: Drohnen der hinteren Hand, die im fertigen Händedruck verdeckt sind und deshalb ausgehen (Artefakt-Audit)
    return {pts:out, parts:hand, hidden:fade.size, duration:6.4, live:(b,j,t,o)=>{
      const v=u(t), s=start[hand[j]];
      o[0]=b[0]-s[0]*v; o[1]=b[1]-s[1]*v;
      // zweimal schütteln, beide Hände zusammen (starr)
      o[1]+=.035*Math.sin((t-PUMP)*TAU/.7)*(t>PUMP&&t<PUMP+1.4?Math.sin((t-PUMP)*Math.PI/1.4):0);
      if(fade.has(j)) o[3]*=1-smooth((u(t)-.82)/.18);
    }, meet};
  }
  if(key==='batterie') {
    // Runde 6 (Marc 03.12.2026: „wie in einer digitalen Batterieanzeige … von Rot zu Orange zu Grün … sanftes Befüllen und
    // Farbänderung, das reicht“): Gehäuse und Pol stehen ruhig, die vier Balken gehen nacheinander weich an; alle leuchtenden
    // Balken tragen die Farbe des Ladestands. Voll hält sie, dann gehen die Balken sanft aus, und es lädt von vorn.
    const xs=pts.map(p=>p[0]), ys=pts.map(p=>p[1]), x0=Math.min(...xs), x1=Math.max(...xs), y0=Math.min(...ys), y1=Math.max(...ys);
    const W=x1-x0, H=y1-y0;
    // Balken: innen (Abstand zum Gehäuserand), Index nach x; Gehäuse und Pol: der Rest (Zeichnung: Gehäuse 12–80, Pol bis 87)
    const bodyR=x0+W*(68/75), inner=(p)=>p[0]>x0+W*0.06&&p[0]<bodyR-W*0.06&&p[1]>y0+H*0.12&&p[1]<y1-H*0.12;
    const bar=pts.map(p=>inner(p)?Math.max(0,Math.min(3,Math.round((12+(p[0]-x0)/W*75-24.875)/15.25))):-1); // Balkenmitten 24,875 + 15,25·k
    const LEVEL=[[255,70,55],[255,150,40],[200,220,60],[80,225,110]], CYCLE=7.2, STEP=1.0, FILL=0.45;
    const level=(t)=>{const u=t%CYCLE; return Math.min(4,u/STEP);};
    return {pts, parts:bar.map(b=>b<0?0:1+b), duration:CYCLE, live:(b,j,t,o)=>{
      const k=bar[j]; if(k<0) return;
      const u=t%CYCLE, L=level(t), out=u>CYCLE-1.0?smooth((CYCLE-u)/1.0):1;
      const on=smooth((L-k)/FILL)*out, c=Math.min(3,Math.max(0,Math.ceil(L)-1)), f=smooth((L-c)/FILL), prev=LEVEL[Math.max(0,c-1)], col=LEVEL[c];
      o[3]=0.12+0.88*on;
      o[4]=prev[0]+(col[0]-prev[0])*f; o[5]=prev[1]+(col[1]-prev[1])*f; o[6]=prev[2]+(col[2]-prev[2])*f;
    }};
  }
  if(key==='zahnraeder') {
    // Runde 10b (Marc: „die Zahnräder sind ein bisschen awkward … könnten sich ja auch ineinander drehen, so wie bei der
    // 3D-Version“): vorher drehte sich das ganze Katalogbild (ein Rad und zwei angeschnittene Räder) als ein Stück. Jetzt
    // ganze Räder im Eingriff wie in catalog-3d/technik.js: Zahn greift in Lücke, Drehzahl umgekehrt proportional zur
    // Zähnezahl, gegenläufig; jede Drohne fährt starr mit ihrem Rad.
    const {pts:out,gear}=gearTrain(pts, options);
    return {pts:out, parts:gear, live:(b,j,t,o)=>{const g=GEARS_2D[gear[j]]; roll(o,GEAR_SPEED*g.w*t,g.c[0],g.c[1]);}};
  }
  if(key==='anstossen') return clink(f,pts,options);
  if(key==='konfetti') {
    const confetti=new Set(f.id.startsWith('bild-')
      ? [...Array.from({length:22},(_,j)=>j),24]
      : [0,26,48,55,64,71,80,84,96,97,105,127,129,132,137,140,147,148]);
    // The blue pull-cord and the white ring below it are pulled away from the barrel together.
    const trigger=new Set(pts.flatMap((p,j)=>!confetti.has(j)&&p[1]<-.42?[j]:[]));
    const muzzle=f.id.startsWith('bild-')?[.05,.16]:[.18,.58];
    const start=pts.map((p,j)=>confetti.has(j)?[muzzle[0]+(p[0]-muzzle[0])*.32,muzzle[1]+(p[1]-muzzle[1])*.12,p[2],...p.slice(3)]:p);
    return {pts:start,duration:5,live:(b,j,t,o)=>{
      if(trigger.has(j)){const u=progress(t,.3,1.2);o[0]-=.08*u;o[1]-=.12*u;}
      if(confetti.has(j)){const u=progress(t,1.6,2.8);interpolate(b,pts[j],u,o);o[3]=progress(t,1.6,.5);}
    }};
  }
  return null;
}
