// Semantic masks traced against the catalogue point renders, not x<0: tilted bowls cross the centre.
// Indices refer to immutable catalogue variants. Spark points above the rims belong to neither glass.
import { smooth, roll, TAU } from '../show-motion.js';
import { circle, sampleOutline } from '../show-geometry.js';
import { CLEAR, SPARK_LINE_SPACING } from './catalog-resample.js';
import { assemble, curves } from './catalog-3d/kit.js';

/** Glatter als smooth: Geschwindigkeit UND Beschleunigung sind an beiden Enden null (ruhiges Anfliegen, sanftes Ankommen). */
const smooth5 = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * u * (u * (u * 6 - 15) + 10));
/** Mittlere Farbe der Katalogdrohnen (die eigenen Formen behalten den Ton des Katalogbilds). */
const tone = (pts) => [3, 4, 5].map((k) => Math.round(pts.reduce((s, p) => s + (p[k] ?? 255), 0) / Math.max(1, pts.length)));
// ------------------------------------------------------------------ Handschlag ----------
// Die Kontur liefert die Zugehörigkeit. Überlappende Finger bleiben auch jenseits der Bildmitte bei ihrer Hand.
const GRIP = 0.384; // im Griff liegt die rechte Hand um diesen Anteil der Handlänge in der linken (Runde 4)
function handshake(drawn, hand) {
  // Die Zeichnung zeigt die Hände getrennt (catalog-2d-contours.mjs); der Griff entsteht hier
  const side = (h, f) => f(...drawn.filter((_, j) => hand[j] === h).map((p) => p[0]));
  const close = side(1, Math.min) - side(0, Math.max) + GRIP * (side(0, Math.max) - side(0, Math.min));
  const pts = drawn.map((p, j) => [p[0] + (hand[j] ? -close / 2 : close / 2), ...p.slice(1)]);
  const x = pts.map((p) => p[0]), width = Math.max(...x) - Math.min(...x);
  const gap = SPARK_LINE_SPACING * width;
  const sets = [0, 1].map((h) => pts.filter((_, j) => hand[j] === h));
  // Im Startbild liegen selbst die äußersten Finger der beiden Hände mindestens drei Linienabstände auseinander (gemessen
  // am wirklichen Punktabstand: bei wenigen Drohnen stehen die Punkte weiter als der Linienabstand)
  const nnOf = (set) => set.map((p) => Math.min(...set.map((q) => (q === p ? Infinity : Math.hypot(p[0] - q[0], p[1] - q[1]))))).sort((a, b) => a - b);
  const nn = Math.max(...sets.map((set) => { const d = nnOf(set); return d[d.length >> 1] ?? 0; }));
  const d = (Math.max(...sets[0].map((p) => p[0])) - Math.min(...sets[1].map((p) => p[0])) + 3.6 * Math.max(gap, nn)) / 2;
  const start = [[-d, -0.12 * d], [d, 0.12 * d]];
  // Runde 4: im fertigen Griff liegt die rechte Hand hinter der linken. Was von ihr innerhalb der linken Hand liegt (links und
  // rechts, oben und unten davon Punkte der linken Hand, je im Band eines Linienabstands), geht aus; dazu Punkte direkt auf
  // einer Linie der linken Hand. So bleiben zwei vollständige Hände, von denen die hintere teilweise verdeckt ist.
  const band = 1.6 * gap, near = (a, b) => Math.abs(a - b) < band;
  const inside = (p) => {
    const row = sets[0].filter((q) => near(q[1], p[1])), col = sets[0].filter((q) => near(q[0], p[0]));
    return row.some((q) => q[0] < p[0]) && row.some((q) => q[0] > p[0]) && col.some((q) => q[1] < p[1]) && col.some((q) => q[1] > p[1]);
  };
  const fade = new Set(pts.flatMap((p, j) => hand[j] === 1 &&
    (inside(p) || sets[0].some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < CLEAR * gap)) ? [j] : []));
  return { pts: pts.map((p, j) => [p[0] + start[hand[j]][0], p[1] + start[hand[j]][1], ...p.slice(2)]), hand, start, fade };
}

// ------------------------------------------------------------------ Zahnräder ----------
// Wie die 3D-Fassung (catalog-3d/technik.js: großes Rad oben rechts wie im Katalog, darunter ein mittleres, links ein
// kleines), aber flach und so gesetzt, dass jedes Rad wirklich im Eingriff mit dem vorigen steht: Achsabstand = Summe der
// Teilkreise, gleicher Modul (Teilkreis ∝ Zähnezahl). w: Drehzahl relativ zum großen Rad = −Zähne(vorheriges)/Zähne.
const GEAR_SPEED = -0.32; // rad/s des großen Rads (wie GEAR_W in 3D, im Uhrzeigersinn)
const MODULE = 0.053, TIP = 0.07;
const gearAt = (from, dir, teeth) => { const r = MODULE * teeth, d = from.pitch + r + 0.012; return { c: [from.c[0] + Math.cos(dir) * d, from.c[1] + Math.sin(dir) * d], pitch: r, teeth }; };
const G0 = { c: [0.36, 0.2], pitch: MODULE * 10, teeth: 10 }, G1 = gearAt(G0, Math.atan2(-0.7, -0.65), 7), G2 = gearAt(G1, Math.atan2(0.44, -0.64), 5);
export const GEARS_2D = [G0, G1, G2].reduce((list, g, i) => [...list, { ...g, w: i ? (-list[i - 1].w * list[i - 1].teeth) / g.teeth : 1 }], []);
/** Zahnkontur: Fuß, Flanke, Kopf, Flanke, Fuß (Zahnmitte bei u = 0,35 einer Teilung, wie in 3D). */
function gearOutline({ c, pitch, teeth }, phase, k = 6) {
  const tip = pitch + TIP, root = pitch - TIP, pts = [];
  for (let i = 0; i < teeth; i++) {
    const a = phase + (i / teeth) * TAU, d = TAU / teeth;
    for (const [u, r] of [[0, root], [0.12, root], [0.22, tip], [0.48, tip], [0.58, root]]) pts.push([c[0] + Math.cos(a + u * d) * r, c[1] + Math.sin(a + u * d) * r, 0]);
    for (let m = 1; m < k / 2; m++) { const u = 0.58 + (0.42 * m) / (k / 2); pts.push([c[0] + Math.cos(a + u * d) * root, c[1] + Math.sin(a + u * d) * root, 0]); }
  }
  return { pts, closed: true };
}
/** Phasen: am Berührpunkt steht bei Rad i eine Zahnmitte genau dort, wo Rad i+1 eine Lückenmitte hat (s_i + s_k = ½). */
export function gearPhases(gears = GEARS_2D, phase0 = 0.15) {
  const ph = [phase0];
  for (let k = 1; k < gears.length; k++) {
    const a = gears[k - 1], b = gears[k], th = Math.atan2(b.c[1] - a.c[1], b.c[0] - a.c[0]), da = TAU / a.teeth, db = TAU / b.teeth;
    const si = ((((th - ph[k - 1]) / da - 0.35) % 1) + 1) % 1, sk = 0.5 - si;
    ph.push(th + Math.PI - (sk + 0.35) * db);
  }
  return ph;
}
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
/** Dedicated actions share the catalogue's stable point identity and the engine's reduced-motion path. */
export function catalogAction(key,f,pts,options) {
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
    const {pts:out,hand,start,fade}=handshake(pts, options.lineParts);
    const T0=.8,T1=4.3,PUMP=4.6;
    const u=(t)=>smooth5((t-T0)/(T1-T0));
    // hidden: Drohnen der hinteren Hand, die im fertigen Händedruck verdeckt sind und deshalb ausgehen (Artefakt-Audit)
    return {pts:out, parts:hand, hidden:fade.size, duration:6.4, live:(b,j,t,o)=>{
      const v=u(t), s=start[hand[j]];
      o[0]=b[0]-s[0]*v; o[1]=b[1]-s[1]*v;
      // zweimal schütteln, beide Hände zusammen (starr)
      o[1]+=.035*Math.sin((t-PUMP)*TAU/.7)*(t>PUMP&&t<PUMP+1.4?Math.sin((t-PUMP)*Math.PI/1.4):0);
      if(fade.has(j)) o[3]*=1-smooth((u(t)-.82)/.18);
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
  if(key==='anstossen') {
    // Runde 5 (Marc, 18.11.: „kaputt, schon lange“): Vorher schob sich das rechte Glas ganz auf das linke, das linke erlosch,
    // übrig blieb ein Glas. Jetzt stoßen beide an: Jedes Glas schwenkt um seinen Fuß nach außen, schwingt zurück, bis die
    // Ränder sich berühren (die Ruhelage des Katalogbilds), prallt kaum merklich ab und steht wieder. Im Moment der Berührung
    // springen die Funken über den Rändern nach außen und leuchten auf. Am Ende steht exakt das Katalogbild.
    const {left,right,sparks}=glassGroups(f);
    const foot=(idx)=>{const low=[...idx].sort((a,c)=>pts[a][1]-pts[c][1]).slice(0,6); return [0,1].map(k=>low.reduce((s,j)=>s+pts[j][k],0)/low.length);};
    const pl=foot(left),pr=foot(right),hit=[(pl[0]+pr[0])/2,Math.max(...[...left,...right].map(j=>pts[j][1]))*.92];
    const OPEN=.12,BOUNCE=.022,CLINK=1.95;
    const angle=(t)=>OPEN*(progress(t,.4,.9)-progress(t,CLINK-.6,.6))+BOUNCE*(progress(t,CLINK,.25)-progress(t,CLINK+.25,.5));
    const turn=(o,p,a)=>{const dx=o[0]-p[0],dy=o[1]-p[1],c=Math.cos(a),s=Math.sin(a); o[0]=p[0]+dx*c-dy*s; o[1]=p[1]+dx*s+dy*c;};
    return { duration:4.5, live:(b,j,t,o)=>{
      const a=angle(t);
      if(left.has(j)) turn(o,pl,a); else if(right.has(j)) turn(o,pr,-a);
      else if(sparks.has(j)) {
        const out=.14*progress(t,CLINK,.7)*(1-progress(t,3.1,1.1)), dx=b[0]-hit[0], dy=b[1]-hit[1], d=Math.hypot(dx,dy)||1;
        o[0]+=dx/d*out; o[1]+=dy/d*out;
        // vor dem Anstoßen gedimmt, beim Klirren hell, danach wieder normal
        const base=t<CLINK?1-.65*progress(t,.4,.6):.35+.65*progress(t,2.6,1), flash=Math.max(0,1-Math.abs(t-CLINK-.1)/.5)*1.1;
        o[3]*=base+flash;
      }
    }};
  }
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
