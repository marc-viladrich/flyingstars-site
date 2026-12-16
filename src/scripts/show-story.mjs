import { createLightSweep, SWEEP_SECONDS } from './show-reel-sweep.mjs';

// Dieselbe Lichtwelle wie im Kopf, mit mehr Zeit pro Richtung.
const STRETCH = 1.8;
export const STORY_WAVE = SWEEP_SECONDS * STRETCH;
export function createStorySweep(tracks) {
  const filter = createLightSweep(tracks);
  return (lit, sinceCut, view, room) => {
    const t = sinceCut / STRETCH;
    return filter(lit, t < 0 ? Infinity : t, t < 0 ? -t : Infinity, view, room);
  };
}

// Der Decoder markiert die Standzeiten und die Wolken schon für die lange
// Show. Bewegungen innerhalb eines hellen Abschnitts (z. B. der Countdown)
// bleiben zusammen. Bei einer weiteren Wolke folgt ein neuer Lichtwechsel.
export function storyWindows(scene, clip) {
  const still = scene.still ?? clip.duration / 2;
  if (scene.storyStill || scene.stillFade) return [{ from: still, to: still }];
  const shots = [];
  let current;
  const hasStand = clip.pace.some(p => p.stand);
  for (const p of clip.pace) {
    if (p.kind === 'dark') { current = null; continue; }
    if (!current) {
      // Der fliegende Reiter hat keine Ruhephase. Mitten in der ersten
      // Bewegung ist er bereits zu erkennen.
      if (!p.stand && (hasStand || p.kind !== 'move')) continue;
      const [a, b] = p.stand ?? [p.a, p.b];
      const from = a + Math.min(.5, (b - a) / 3);
      current = { from, to: b };
      shots.push(current);
    }
    current.to = p.stand?.[1] ?? p.b;
  }
  return shots.length ? shots : [{ from: still, to: still }];
}
