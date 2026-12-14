// Optionaler Schnitt nur für die Vorschau über der Fallstudie. Ein gemeinsamer Rahmen
// pro Gruppe hält die Kamera bei zusammengehörenden Szenen an derselben Stelle.
// Schnittliste je Szene: [Ende in der Showspur, Wiedergabedauer, Art]. Die Standzeit
// des fertig aufgebauten Bilds kommt weiterhin aus dem Player, auch bei Tempowahl.
export function teaserDirection(plan) {
  if (!plan) return null;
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
