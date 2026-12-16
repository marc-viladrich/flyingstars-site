// Optionaler Schnitt nur für die Vorschau über der Fallstudie. Ein gemeinsamer Rahmen
// pro Gruppe hält die Kamera bei zusammengehörenden Szenen an derselben Stelle.
// Schnittliste je Szene: [Ende in der Showspur, Wiedergabedauer, Art]. Die Standzeit
// des fertig aufgebauten Bilds kommt weiterhin aus dem Player, auch bei Tempowahl.
export function teaserDirection(plan) {
  if (!plan?.frames) return null;
  const boxes = new Map(),
    sections = new Map();
  for (const [ids, box] of plan.frames) for (const id of ids) boxes.set(id, box);
  for (const [id, cuts] of Object.entries(plan.cuts)) {
    sections.set(
      id,
      cuts.map(([b, seconds, kind = 'move'], i) => {
        const a = i ? cuts[i - 1][0] : 0;
        return seconds === 'stand' ? { a, b, kind: 'still', stand: [a, b] } : { a, b, kind, seconds };
      }),
    );
  }
  return { boxes, sections };
}

// Die Kamerafahrt beginnt und endet in Ruhe. Keine Restbewegung im fertigen Bild.
// Auf der logarithmischen Skala wirken Hinein- und Herausfahren gleich schnell.
export function moveCamera(view, from, to, phase) {
  const u = Math.max(0, Math.min(1, phase));
  const k = u * u * u * (10 + u * (6 * u - 15));
  view.x = from.x + k * (to.x - from.x);
  view.y = from.y + k * (to.y - from.y);
  view.s = from.s * (to.s / from.s) ** k;
}

// Im kurzen Schnitt ist auch ein einzelner Ausschnitt aus dem zweiten Teil
// eine eigene Karte (z. B. das Field Goal). Die lange Fassung gruppiert weiter.
export function reelScenes(index) {
  const ids = new Set(index.teaser.reel.map(([id]) => id));
  return index.scenes.filter(s => !s.storyOnly && ids.has(s.id)).map(s => ({
    ...s, part: false, box: index.teaser.reelBoxes?.[s.id] ?? s.box,
  }));
}

// Hero-Schnitt. Eine Einstellung = [Clip, In, Out, Sekunden, Tempobogen].
// Ein Clip kann mehrere Einstellungen haben, die Karten bleiben in Showreihenfolge.
// Innerhalb einer Einstellung bleibt die Kamera fest. Der Tempobogen verteilt
// Zeit zwischen Aufbau und fertigem Bild, ohne innen zum Stillstand zu kommen.
export function highlightReel(plan, scenes) {
  if (!plan?.reel) return null;
  let duration = 0;
  const shots = plan.reel.map(([id, from, to, seconds, bend = 0]) => {
    const i = scenes.findIndex(s => s.id === id);
    if (i < 0 || !(0 <= from && from < to && to <= scenes[i].duration && seconds > 0 && Math.abs(bend) < 1)) {
      throw new Error('Ungültiger Reel-Ausschnitt ' + id);
    }
    const start = duration;
    duration += seconds;
    return { i, from, to, start, end: duration, seconds, bend };
  });
  const first = i => shots.find(s => s.i === i);
  function at(time) {
    const t = time % duration;
    const shot = shots.find(s => t < s.end);
    const { i, start, seconds, from, to, bend } = shot;
    const u = (t-start)/seconds;
    const tau = from + (to-from)*u*(1+bend*(1-u));
    const a = first(i).start;
    const end = shots.findLast(s => s.i === i).end;
    return { i, tau, progress: (t-a)/(end-a) };
  }
  return { shots, duration, first, at };
}

/** Nächste abweichende Szene im Reel samt verbleibender Reel-Zeit in Sekunden (inkl. Schleife). */
export function reelNextScene(reel, time) {
  if (!reel?.shots?.length) return null;
  const { shots, duration } = reel;
  const t = ((time % duration) + duration) % duration;
  const idx = shots.findIndex(s => t < s.end);
  const cur = idx < 0 ? 0 : idx;
  const scene = shots[cur].i;
  for (let k = 1; k < shots.length; k++) {
    const nextIndex = (cur + k) % shots.length;
    const next = shots[nextIndex];
    if (next.i !== scene) {
      const remaining = cur + k < shots.length ? next.start - t : (duration - t) + next.start;
      return { i: next.i, remaining };
    }
  }
  return null;
}
