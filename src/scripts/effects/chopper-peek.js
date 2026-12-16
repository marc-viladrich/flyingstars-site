import { Swarm } from './swarm.js';
import { dogRig, putDog, CHOPPER_COUNT } from './chopper.js';
import { happyPose } from './chopper-moods.js';
import { clamp01, sstep } from './rig2d.js';

const SCALE = 0.67;
export const PEEK_EDGE = 0.5 / SCALE; // quadratische Bühne, Ursprung in der Mitte
const ENTER = 0.8, IDLE = 7.5, LAND = 0.85, FLIP = 2.1, TURN = 0.8, JUMP = 0.8;

// Bis zur zweiten Geste läuft nur der Einflug. Rückwärts denselben Weg
// nehmen, auch bei Abbruch mitten im Einflug. Das Zeitlimit läuft erst
// nach dem Ankommen. Weitere Gesten starten keine zweite Nummer.
export function createSequence() {
  let decision = null, start = 0, limit = 1, initialRoom;
  return (t, request, room = 1) => {
    if (room <= 0) return { phase: 'done' };
    initialRoom ??= room;
    limit = Math.min(limit, room / initialRoom);
    // Der Scrollweg schiebt Chopper stufenlos hinaus (limit); erst ganz draußen ist der Auftritt vorbei.
    if (limit <= 0 && (!decision || (decision === 'play' && t < ENTER))) {
      decision = 'leave';
      start = t;
    }
    if (!decision && (request || t >= ENTER + IDLE)) {
      decision = request || 'leave';
      start = decision === 'play' ? Math.max(ENTER, t) : t;
    }
    const play = decision === 'play';
    const action = Math.max(0, t - start);
    const enter = decision === 'leave' ? Math.min(start, ENTER) - action : Math.min(t, ENTER);
    const trick = play ? Math.min(action, LAND + FLIP) : 0;
    const away = play ? Math.max(0, action - LAND - FLIP) : 0;
    const phase = decision === 'leave' ? (enter > 0 ? 'retreat' : 'done')
      : t < ENTER ? 'enter' : !play ? 'idle'
      : trick < LAND ? 'land' : trick < LAND + FLIP ? 'flip'
      : away < TURN ? 'turn' : away < TURN + JUMP ? 'jump' : 'done';
    return { phase, enter: sstep(Math.min(limit, enter / ENTER)), trick, away };
  };
}

// Chopper bleibt, bis das zweite Element der nächsten Section (am Über-uns
// der zweite Meilenstein) ins Bild kommt (Marc, 16.12.2026, Runde 14; vorher:
// die Überschrift, das war zu früh). Ab dann schiebt der Scrollweg ihn
// stufenlos hinaus, über mindestens span Pixel, und ist draußen, bevor dessen
// Titel ganz sichtbar ist. Das gilt nur, wenn eine der Zeilen horizontal unter der Bühne liegt.
// Zeilen in Section-Koordinaten, offset = aktuelle Oberkante der Section.
export function peekRoom(stage, team, lines = [], offset = 0, viewportHeight = Infinity, span = 0) {
  let top = Infinity, bottom = -Infinity, under = false;
  for (const r of lines) {
    top = Math.min(top, r.top); bottom = Math.max(bottom, r.bottom);
    if (r.right > stage.left && r.left < stage.right) under = true;
  }
  const fromTeam = (stage.top - team.top) / (stage.height / 3);
  if (!under) return clamp01(fromTeam);
  // Etwas Vorlauf für asynchrones Scrollen in WebKit: draußen 8 px vor der vollen Sichtbarkeit.
  const way = Math.max(1, span, bottom - top);
  return clamp01(Math.min(fromTeam, (bottom + offset - viewportHeight - 8) / way));
}

// Zeilenboxen aller Texte in root, relativ zur Oberkante von frame (der Section).
export function textLines(root, frame = root) {
  const out = [], base = frame.getBoundingClientRect().top, range = document.createRange();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node; (node = walker.nextNode());) {
    if (!node.data.trim()) continue;
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      if (r.width && r.height) out.push({ top: r.top - base, bottom: r.bottom - base, left: r.left, right: r.right });
    }
  }
  return out;
}

export function createPeekMotion(rig) {
  return (t, { enter, trick, away }, tx, ty) => {
    const { q, stage } = happyPose(trick);
    const land = sstep(trick / LAND), fly = 1 - land;
    const hop = clamp01(away / TURN), leap = clamp01((away - TURN) / JUMP);
    const bounce = Math.sin(Math.PI * hop) ** 2;
    const spring = 4 * leap * (1 - leap) * sstep(leap / 0.12);
    const look = enter * fly;
    const breath = Math.sin(t * 1.65) * look;
    q.neck += 0.035 * breath;
    q.head += 0.2 * look + 0.03 * breath + 0.12 * spring;
    q.ear[0] += 0.1 * Math.sin(t * 4.1) * look - 0.32 * spring - 0.18 * bounce;
    q.tail[0] += 0.19 * Math.sin(t * 5) * look;
    q.blade = 2.55 + 3 * t + 2.4 * (trick + away);

    // Leichtes Paddeln wie beim fliegenden Chopper der 404. Erst beim
    // Aufsetzen schließen sich die Läufe, dann federt happyPose ein.
    const pad = 0.06 * Math.sin(t * 3.2) * fly;
    const reach = fly + 0.68 * bounce;
    q.legs.fN[0] += 0.32 * reach + pad + 0.56 * spring;
    q.legs.fF[0] += 0.19 * reach - pad + 0.32 * spring;
    q.legs.hN[0] -= 0.34 * reach + pad + 0.52 * spring;
    q.legs.hF[0] -= 0.23 * reach - pad + 0.32 * spring;
    q.legs.fN[1] -= 0.18 * reach;
    q.legs.fF[1] -= 0.14 * reach;
    q.legs.hN[1] += 0.22 * reach + 0.37 * spring;
    q.legs.hF[1] += 0.16 * reach + 0.23 * spring;

    // Im Hopser dreht er sich um die Hochachse: die Seitenansicht schmilzt
    // zur Mitte zusammen und öffnet sich gespiegelt, ohne Sprung (Marc, 16.12.2026).
    stage.face = -Math.cos(Math.PI * sstep(clamp01((hop - 0.15) / 0.7)));
    stage.x = PEEK_EDGE - 0.025 + 0.62 * (1 - enter) - 0.53 * land * enter + 1.27 * leap ** 2;
    stage.y -= (0.105 + 0.03 * Math.sin(t * 1.65)) * fly + 0.15 * bounce + 0.2 * spring;
    putDog(rig, q, stage, tx, ty);
  };
}

// Die Außenbahnen einmal aus dem Rig lesen. Der Kiefer gehört zur
// Körperlinie. Hin- und Rückweg zwischen den Teilflächen decken sich,
// sodass das CSS-Polygon dort keine zusätzliche Fläche einschließt.
export function silhouette(rig) {
  const lines = new Map();
  const body = rig.pts.find(p => p.tag === 'hat').line;
  for (const [i, p] of rig.pts.entries()) {
    const key = p.line === 'jaw' ? body : p.line;
    if (!lines.has(key)) lines.set(key, []);
    lines.get(key).push(i);
  }
  const anchor = lines.get(body)[0];
  const outline = [anchor];
  for (const line of lines.values()) {
    if (line.some(i => ['ear', 'hat', 'paw', 'tail'].includes(rig.pts[i].tag))) {
      outline.push(...line, line[0], anchor);
    }
  }
  return outline;
}

const RETREAT = 72; // px Scrollweg, über den Chopper mindestens hinausgleitet

export function createPeek(canvas, glass, section) {
  // Die nächste echte Section; Skripte oder Trenner direkt hinter dem Team zählen nicht
  // (16.12.2026: ein <script> hinter der Team-Section ließ Chopper am Desktop nie erscheinen).
  let next = section.nextElementSibling;
  while (next && next.tagName !== 'SECTION') next = next.nextElementSibling;
  const rig = dogRig();
  const frame = createPeekMotion(rig);
  const outline = silhouette(rig);
  const percent = n => (50 + n * SCALE * 100).toFixed(2) + '%';
  const sw = new Swarm(canvas, { count: CHOPPER_COUNT, scale: SCALE, dot: 2.25, precise: true });
  let lines = [];
  // Ziel: Titel des zweiten Listeneintrags; ohne Liste die Überschrift der Section.
  const item = next?.querySelectorAll('li')[1];
  const target = item?.querySelector('h1, h2, h3, h4') ?? item ?? next?.querySelector('h1, h2, h3') ?? next;
  const room = () => peekRoom(canvas.getBoundingClientRect(), section.getBoundingClientRect(),
    lines, next ? next.getBoundingClientRect().top : 0, window.innerHeight, RETREAT);
  return (session) => new Promise((resolve) => {
    lines = target ? textLines(target, next) : [];
    const advance = createSequence();
    function finish() {
      window.removeEventListener('scroll', checkEdge);
      sw.set([], { mode: 'direct' });
      glass.style.clipPath = '';
      delete glass.dataset.phase;
      resolve();
    }
    // Ein Scrollsprung kann schon vor dem nächsten Animationsframe ankommen.
    function checkEdge() {
      if (room() <= 0) finish();
    }
    window.addEventListener('scroll', checkEdge, { passive: true });
    sw.follow((time, tx, ty) => {
      const t = Math.max(0, time - sw.t0 / 1000);
      const pose = advance(t, session.request, room());
      if (!time || session.stopped || pose.phase === 'done') return finish();
      sw.wt.set(rig.light);
      frame(t, pose, tx, ty);
      if (glass.dataset.phase !== pose.phase) glass.dataset.phase = pose.phase;
      glass.style.clipPath = `polygon(${outline.map(i => percent(tx[i]) + ' ' + percent(ty[i])).join(',')})`;
    }, { colors: rig.colors, dur: 1 });
  });
}
