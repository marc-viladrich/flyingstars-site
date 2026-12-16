import { Swarm } from './swarm.js';
import { dogRig, putDog, CHOPPER_COUNT, DOG_CENTER } from './chopper.js';
import { happyPose } from './chopper-moods.js';
import { clamp01, sstep } from './rig2d.js';

const SCALE = 0.67;
export const PEEK_EDGE = 0.5 / SCALE; // quadratische Bühne, Ursprung in der Mitte
const ENTER = 0.66, IDLE = 7.5, STEP = 0.75, FLIP = 1.85, TURN = 0.54, JUMP = 0.74;

// Ein Entschluss pro Auftritt. Auch ein Tipp während des Hereinschauens
// wartet die Landung ab. Der Leerlauf lässt die Salto-Uhr stehen.
export function createSequence() {
  let decision = null, start = 0;
  return (t, request) => {
    if (!decision && (request || t >= ENTER + IDLE)) {
      decision = request || 'leave';
      start = Math.max(ENTER, t);
    }
    const play = decision === 'play';
    const action = Math.max(0, t - start);
    const exit = action - (play ? STEP + FLIP : 0);
    const phase = t < ENTER ? 'enter' : !decision ? 'idle'
      : action < STEP && play ? 'step' : exit < 0 ? 'flip'
      : exit < TURN ? 'turn' : exit < TURN + JUMP ? 'jump' : 'done';
    return { phase, trick: play ? action : 0, away: decision ? Math.max(0, exit) : 0 };
  };
}

// Seitenansicht des Rigs um die Hochachse drehen. Die Schnauze führt,
// Brust und Pfoten folgen. In der Frontalansicht bleiben die Läufe getrennt.
function turnProfile({ x, y, b, tag }, bones) {
  const head = sstep((y - 0.39) / 0.13) * sstep((x - 0.03) / 0.06);
  const leg = b.find(name => /^[fh][NF]/.test(name));
  const depth = leg
    ? (leg[1] === 'N' ? -0.075 : 0.075) + 0.7 * (x - bones[leg][0])
    : -0.08 * Math.cos(7 * x);
  return { head, depth: tag === 'ear' ? -0.12 : depth };
}

export function createPeekMotion(rig) {
  const bones = Object.fromEntries(rig.bones.map(b => [b.name, b.at]));
  const profile = rig.pts.map(p => turnProfile(p, bones));
  const pivot = bones.head[0] - DOG_CENTER[0];
  return (t, { trick, away }, tx, ty) => {
    // happyPose: bei 0,85 s ducken, bei 2,95 s wieder sicher auf den Pfoten.
    const { q, stage } = happyPose(trick * 2.95 / (STEP + FLIP));
    const enter = sstep(t / ENTER), step = sstep(trick / STEP);
    const leap = clamp01((away - TURN) / JUMP);
    const spring = 4 * leap * (1 - leap);
    const look = sstep((t - 0.3) / 0.36) * (1 - step) * (1 - sstep(away / 0.35));
    const breath = Math.sin(t * 2.3) * look;
    q.neck += 0.035 * breath;
    q.head += 0.2 * look + 0.03 * breath + 0.12 * spring;
    q.ear[0] += 0.1 * Math.sin(t * 4.1) * look - 0.32 * spring;
    q.tail[0] += 0.19 * Math.sin(t * 5) * look;
    q.blade = 2.55 + 3 * t + 2.4 * trick;

    // Die angehobene Pfote setzt zuerst vor, das zweite Beinpaar holt auf.
    const arrive = Math.sin(Math.PI * enter);
    const stride = Math.sin(2 * Math.PI * step);
    q.legs.fN[0] += 0.4 * look + 0.44 * arrive + 0.3 * stride + 0.56 * spring;
    q.legs.fF[0] += 0.32 * spring - 0.33 * arrive - 0.38 * stride;
    q.legs.hN[0] -= 0.52 * spring + 0.27 * stride;
    q.legs.hF[0] += 0.27 * stride - 0.32 * spring;
    q.legs.hN[1] += 0.37 * spring;
    q.legs.hF[1] += 0.23 * spring;

    const turn = sstep(away / 0.39);
    const body = Math.PI * sstep((away - 0.28) / 0.47);
    const head = Math.PI * turn;
    const lean = 0.07 * turn * (1 - sstep(leap / 0.42));
    const advance = 0.39 * step;
    stage.x = PEEK_EDGE - 0.025 + 0.62 * (1 - enter) - advance - lean + (0.74 + advance) * leap ** 2;
    stage.y -= 0.065 * arrive + 0.045 * stride ** 2 + 0.2 * spring;
    stage.face = -1;
    putDog(rig, q, stage, tx, ty);
    if (!head) return;

    // Die Projektion setzt auf der fertigen Pose auf, einschließlich Kappe
    // und Rotor. Der Kopf dreht um den Hals und wird vom Rumpf mitgenommen.
    const torso = Math.cos(body), gaze = Math.cos(head);
    const side = Math.sin(body), cheek = Math.sin(head);
    for (let i = 0; i < CHOPPER_COUNT; i++) {
      const weight = profile[i]?.head ?? 1;
      const dx = tx[i] - stage.x;
      const yaw = weight * (gaze - torso) * (dx + stage.size * pivot);
      const z = (profile[i]?.depth ?? 0) * (side + weight * (cheek - side));
      tx[i] = stage.x + dx * torso + yaw + stage.size * z;
    }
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

export function createPeek(canvas, glass) {
  const rig = dogRig();
  const frame = createPeekMotion(rig);
  const outline = silhouette(rig);
  const percent = n => (50 + n * SCALE * 100).toFixed(2) + '%';
  const sw = new Swarm(canvas, { count: CHOPPER_COUNT, scale: SCALE, dot: 2.25 });
  return (session) => new Promise((resolve) => {
    const advance = createSequence();
    sw.follow((time, tx, ty) => {
      const t = Math.max(0, time - sw.t0 / 1000);
      const pose = advance(t, session.request);
      if (!time || session.stopped || pose.phase === 'done') {
        sw.set([], { mode: 'direct' });
        glass.style.clipPath = '';
        delete glass.dataset.phase;
        resolve();
        return;
      }
      sw.wt.set(rig.light);
      frame(t, pose, tx, ty);
      if (glass.dataset.phase !== pose.phase) glass.dataset.phase = pose.phase;
      glass.style.clipPath = `polygon(${outline.map(i => percent(tx[i]) + ' ' + percent(ty[i])).join(',')})`;
    }, { colors: rig.colors, dur: 1 });
  });
}
