import { moveCamera } from './show-sequence-direction.mjs';

// Eine Fahrt pro Zielrahmen. Die Uhr läuft in Wiedergabesekunden. Auch beim
// plötzlichen Wechsel des Flugtempos bleibt die Kamera auf ihrer S-Kurve.
export function createCameraTravel() {
  let travel;
  return (view, aim, dt, dpr) => {
    if (aim.direct || !view) {
      travel = null;
      if (view) { view.x = aim.x; view.y = aim.y; view.s = aim.s; }
      return;
    }
    if (travel?.target !== aim) {
      const distance = Math.hypot(view.x - aim.x, view.y - aim.y) * Math.max(view.s, aim.s) + Math.abs(view.s - aim.s) * .5;
      // Längere Fahrten erhalten mehr Zeit, um die Beschleunigung zu begrenzen.
      const seconds = Math.min(.95, Math.max(.32, Math.sqrt(distance / dpr) / 31));
      travel = { from: { ...view }, target: aim, elapsed: 0, seconds };
    }
    travel.elapsed += dt;
    moveCamera(view, travel.from, aim, travel.elapsed / travel.seconds);
  };
}

// Beim Wechsel der Koordinatenräume dürfen die Lichtfilter keine Resthelligkeit
// auf einen neuen Ort übertragen. Gleiches gilt für einseitig belegte Bahnen.
export function resetAfterDip(lit, current, previousAlpha) {
  lit.set(current);
  previousAlpha.fill(0);
}

// Die Belegung zu Beginn entscheidet über den Weg bis zum Ende. Ein LED-Wechsel
// darf einen Punkt nicht auf halber Strecke an den Anfang seiner Bahn versetzen.
export function mixTracks(a, b, out, lit, paths, transition, w) {
  const first = w < .5;
  const src = first ? a : b;
  const u = Math.abs(2 * w - 1);
  const fade = u * u * (3 - 2 * u);
  for (let o = 0, j = 0; o < out.length; o += 6, j++) {
    const a0 = a[o + 5], a1 = b[o + 5];
    if (!transition.pathsSet) paths[j] = a0 > .01 && a1 > .01;
    if (!paths[j]) {
      for (let d = 0; d < 5; d++) out[o + d] = src[o + d];
      out[o + 5] = src[o + 5] * fade;
      if (!first && !transition.switched) lit[o + 5] = 0;
      continue;
    }
    for (let d = 0; d < 6; d++) out[o + d] = a[o + d] + (b[o + d] - a[o + d]) * w;
  }
  transition.pathsSet = true;
  if (!first) transition.switched = true;
}

// In eng gerahmten Zeitraffern bekommen direkt verbundene Motive einen
// gemeinsamen Ausschnitt. Ab einem Viertel Größenverlust neu ansetzen.
export function sharedFrames(scenes, joined, aspect) {
  const frames = new Map();
  const span = ([[l,b],[r,t]]) => Math.max((r-l)/aspect,t-b);
  let group, smallest;
  for (const [i, scene] of scenes.entries()) {
    if (!scene.box) { group = null; continue; }
    const [[l,b],[r,t]] = scene.box;
    const size = span(scene.box);
    const union = group && [[Math.min(l,group[0][0]),Math.min(b,group[0][1])],
      [Math.max(r,group[1][0]),Math.max(t,group[1][1])]];
    if (union && joined(i-1,i) && Math.min(smallest, size) >= .75 * span(union)) {
      group[0] = union[0];
      group[1] = union[1];
      smallest = Math.min(smallest,size);
    } else {
      group = [[l,b],[r,t]];
      smallest = size;
    }
    frames.set(scene.id, group);
  }
  return frames;
}
