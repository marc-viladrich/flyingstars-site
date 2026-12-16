import { Swarm } from './swarm.js';
import { dogRig, putDog, CHOPPER_COUNT } from './chopper.js';
import { happyPose } from './chopper-moods.js';
import { sstep } from './rig2d.js';

export function createPeek(canvas) {
  const rig = dogRig();
  const sw = new Swarm(canvas, { count: CHOPPER_COUNT, scale: 0.67, dot: 2.25 });
  return () => new Promise((resolve) => {
    // Die Wolke startet komplett außerhalb der rechten Kante.
    sw.x.fill(0.94);
    sw.y.fill(0.1);
    sw.follow((time, tx, ty) => {
      const t = Math.max(0, time - sw.t0 / 1000);
      if (!time || t >= 3.65) {
        sw.set([]);
        resolve();
        return;
      }
      const enter = sstep((t - 1.05) / 0.68);
      const leave = sstep((t - 2.92) / 0.73);
      const look = sstep((t - 0.45) / 0.35) * (1 - sstep((t - 1.04) / 0.37));
      const { q, stage } = happyPose(Math.max(0, t - 0.5));
      q.head += 0.23 * look;
      q.legs.fN[0] += 0.46 * look;
      q.blade += 3 * Math.min(t, 0.5);
      stage.face = -1;
      stage.x = 0.61 * (1 - enter) + 1.36 * leave;
      stage.y += 0.24 * leave;
      sw.wt.set(rig.light);
      putDog(rig, q, stage, tx, ty);
    }, { colors: rig.colors, dur: 680 });
  });
}
