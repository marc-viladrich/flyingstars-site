// Eine diagonale Welle löscht das alte Bild von links nach rechts.
// Am Schnitt ist jede Spur aus. Die nächste Welle setzt ohne Dunkelpause ein.
// Ortsabhängige Verzögerung und weiche Rampe in Sekunden bei 1×.
const DELAY = 0.090;
const FADE = 0.095;
export const SWEEP_SECONDS = DELAY + FADE;
const clamp = x => Math.min(1, Math.max(0, x));
function ease(x) {
  const u = clamp(x);
  return u * u * (3 - 2 * u);
}

// Der Lichtfilter des Players bleibt intakt, auch beim Anhalten und Neuzeichnen.
export function createSweep(reel, tracks) {
  const filter = createLightSweep(tracks);
  return (lit, time, view, room) => {
    const shot = reel.shots.find(s => time < s.end) ?? reel.shots[0];
    return filter(lit, time - shot.start, shot.end - time, view, room);
  };
}

// Das Reel kennt den Anfang und das Ende jeder Einstellung. Beim Scrollen
// steht nur die Zeit bis zum Schnitt oder seit dem Schnitt fest.
export function createLightSweep(tracks) {
  const buffer = new Float32Array(tracks * 6);
  return (lit, elapsed, left, view, room) => {
    if (Math.min(elapsed, left) >= SWEEP_SECONDS) return lit;
    buffer.set(lit);
    for (let o = 0; o < lit.length; o += 6) {
      if (!lit[o + 5]) continue;
      const x = (lit[o] - view.x) * view.s / room.w;
      const y = (lit[o + 1] - view.y) * view.s / room.h;
      const phase = clamp(.5 + x - y * .32);
      buffer[o + 5] *= elapsed < left
        ? ease((elapsed - DELAY * phase) / FADE)
        : ease((left - DELAY * (1 - phase)) / FADE);
    }
    return buffer;
  };
}
