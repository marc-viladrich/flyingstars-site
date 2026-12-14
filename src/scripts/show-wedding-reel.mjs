import { caseEffect } from './show-ring-case.mjs';

// Nur für die kurzen Rekonstruktions-Reels. Quelle und lange Wiedergabe bleiben
// unangetastet. Alle Zeiten sind lokale Clipzeiten, auch beim Zurückspulen.
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = x => {
  const u = clamp(x);
  return u * u * (3 - 2 * u);
};

// Je Clip einmal beim Laden. Positionen und Farben haben verschiedene Bildraten.
function finalFrame({ K, FP, FC, pos, col }) {
  return Array.from({ length: K }, (_, j) => {
    const i = ((FP - 1) * K + j) * 3;
    return { offset: j * 6, x: pos[i], y: pos[i + 1], rgb: col[(FC - 1) * K + j] };
  });
}

function lettering(clip) {
  // Das letzte Bild enthält den vollständigen Schriftzug. Die frühere Lichtuhr
  // zündete Rasterpunkte beider Zeilen durcheinander. Der Bogen läuft nun zuerst
  // über die Frage, leicht versetzt über die zweite Zeile.
  const { box, duration } = clip;
  const lines = clip.id === 'a05';
  const [lo, hi] = box;
  const points = [];
  for (const p of finalFrame(clip)) {
    const { rgb, offset } = p;
    if (!rgb) continue;
    const x = (p.x - lo[0]) / (hi[0] - lo[0]);
    const y = (p.y - lo[1]) / (hi[1] - lo[1]);
    const lower = lines && y < .5;
    const v = lines ? (lower ? y : y - .5) * 2 : y;
    const arc = .5 - v + .26 * Math.sin(6 * x + 2.4 * v);
    const start = (lines ? .28 : .34) * x + (lower ? .123 : 0) + .048 * arc;
    points.push({ offset, start, r: rgb >> 16, g: rgb >> 8 & 255, b: rgb & 255 });
  }
  return (t, out) => {
    const u = t / duration;
    for (const { offset: o, start, r, g, b } of points) {
      const age = u - start;
      const warm = 1 - smooth(age / .17);
      out[o + 2] = r;
      out[o + 3] = g * (1 - .22 * warm);
      out[o + 4] = b * (1 - .46 * warm);
      out[o + 5] = smooth(age / .105);
    }
  };
}

function cupid(clip) {
  // a07 und h03 teilen dasselbe Schlussmotiv. Die Rekonstruktion ordnet zuvor
  // noch die Punkte des Vogels um. Hier fliegt der fertige Pfeil als ein Körper.
  const { duration } = clip;
  const heart = [], arrow = [], spare = [];
  for (const p of finalFrame(clip)) {
    if (!p.rgb) spare.push(p.offset);
    else if ((p.rgb >> 16) > 2 * (p.rgb >> 8 & 255)) heart.push(p);
    else arrow.push(p);
  }
  if (heart.length < 3 || arrow.length < 4) return null;
  // Den ausgesparten Rand der Herzlinie ergänzen. Die tatsächliche Überdeckung
  // folgt der Spitze durch das Herz.
  const cx = (Math.min(...heart.map(p => p.x)) + Math.max(...heart.map(p => p.x))) / 2;
  const angle = p => Math.atan2(p.y, p.x - cx);
  const contour = [...heart].sort((a, b) => angle(a) - angle(b));
  contour.forEach((p, i) => {
    const q = contour[(i + 1) % contour.length];
    const distance = Math.hypot(q.x - p.x, q.y - p.y);
    const n = Math.round(distance / .049);
    for (let k = 1; k < n && spare.length; k++) {
      heart.push({ offset: spare.pop(), x: p.x + (q.x - p.x) * k / n, y: p.y + (q.y - p.y) * k / n });
    }
  });

  // Flugachse aus den äußersten Spitzen von Feder und Pfeil. Die beiden
  // Federenden und die beiden Lichter an der Spitze liegen jeweils quer dazu.
  const along = p => p.x + .4 * p.y;
  arrow.sort((a, b) => along(a) - along(b));
  const tail = (arrow[0].x + arrow[1].x) / 2, tip = (arrow.at(-1).x + arrow.at(-2).x) / 2;
  const dy = (arrow.at(-1).y + arrow.at(-2).y - arrow[0].y - arrow[1].y) / 2;
  const slope = dy / (tip - tail);
  return (t, out) => {
    const u = t / duration;
    const pull = smooth(u / .21);
    const fly = smooth((u - .21) / .37);
    const strike = smooth((u - .54) / .095) * (1 - smooth((u - .635) / .26));
    const dx = -.375 - .025 * pull + .4 * fly;
    const lift = .043 * fly * (1 - fly);
    for (const o of spare) out[o + 5] = 0;
    for (const { offset: o, x, y } of arrow) {
      out[o] = .23 + (x - tip) * .66 + dx;
      out[o + 1] = y * .66 + slope * dx + lift;
      out[o + 2] = 238;
      out[o + 3] = 247;
      out[o + 4] = 255;
      out[o + 5] = 1;
    }
    for (const { offset: o, x, y } of heart) {
      out[o] = .34 + (x - cx) * (.9 + .026 * strike);
      out[o + 1] = y * (.9 + .026 * strike);
      out[o + 2] = 255;
      out[o + 3] = 13 + 36 * strike;
      out[o + 4] = 35 + 46 * strike;
      let alpha = 1;
      if (x < .18 && y < .23) {
        for (const p of arrow) {
          const ax = out[p.offset] - out[o], ay = out[p.offset + 1] - out[o + 1];
          alpha = Math.min(alpha, smooth((ax * ax + ay * ay - .00094) / .0026));
        }
      }
      out[o + 5] = alpha;
    }
  };
}

export function createWeddingEffect(clip) {
  if (clip.id === 'a07' || clip.id === 'h03') return cupid(clip);
  if (clip.id === 'a01' || clip.id === 'a05') return lettering(clip);
  return null;
}

export function createProposalEffect(clip, short) {
  return caseEffect(clip, short) ?? (short ? createWeddingEffect(clip) : null);
}
