import { Swarm } from './swarm.js';
import { dogRig, putDog, CHOPPER_COUNT, DOG_CENTER } from './chopper.js';
import { happyPose } from './chopper-moods.js';
import { sstep } from './rig2d.js';

const SCALE = 0.67;
export const PEEK_EDGE = 0.5 / SCALE; // quadratische Bühne, Ursprung in der Mitte
export const PEEK_DURATION = 2.45;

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
  return (t, tx, ty) => {
    const { q, stage } = happyPose(0.24 + 1.35 * t);
    const enter = sstep(t / 0.4);
    const look = sstep((t - 0.21) / 0.2) * (1 - sstep((t - 0.49) / 0.2));
    const leap = Math.max(0, Math.min(1, (t - 1.96) / (PEEK_DURATION - 1.96)));
    const spring = 4 * leap * (1 - leap);

    // Ein federnder Schritt, dann kurz die Pfote heben. Der Salto bleibt
    // an der Kante verankert, auch wenn sich die Bühnengröße ändert.
    const step = Math.sin(Math.PI * enter);
    q.head += 0.23 * look + 0.12 * spring;
    q.legs.fN[0] += 0.46 * look + 0.44 * step + 0.56 * spring;
    q.legs.fF[0] += 0.32 * spring - 0.33 * step;
    q.legs.hN[0] -= 0.52 * spring;
    q.legs.hF[0] -= 0.32 * spring;
    q.legs.hN[1] += 0.37 * spring;
    q.legs.hF[1] += 0.23 * spring;
    q.ear[0] -= 0.32 * spring;

    const turn = sstep((t - 1.72) / 0.25);
    const body = Math.PI * sstep((t - 1.94) / 0.28);
    const head = Math.PI * turn;
    const lean = 0.07 * turn * (1 - sstep((t - 2.04) / 0.18));
    stage.x = PEEK_EDGE - 0.025 + 0.62 * (1 - enter) - lean + 0.74 * leap ** 2;
    stage.y -= 0.065 * step + 0.2 * spring;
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

export function createPeek(canvas) {
  const rig = dogRig();
  const frame = createPeekMotion(rig);
  const sw = new Swarm(canvas, { count: CHOPPER_COUNT, scale: SCALE, dot: 2.25 });
  return () => new Promise((resolve) => {
    sw.follow((time, tx, ty) => {
      const t = Math.max(0, time - sw.t0 / 1000);
      if (!time || t >= PEEK_DURATION) {
        sw.set([], { mode: 'direct' });
        resolve();
        return;
      }
      sw.wt.set(rig.light);
      frame(t, tx, ty);
    }, { colors: rig.colors, dur: 1 });
  });
}
