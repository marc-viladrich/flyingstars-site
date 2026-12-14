import { t as message } from '../../i18n/ui.mjs';
// Die Maske kommt aus der Originalformation bei 558,42 s. Für den Totenkopf mit Zylinder
// spielt das gleiche 3D-Original wie in der Einzelansicht (tools/showfolge-takt/bokkenrijders-skull.py).
// Die beiden Umbauten sind eigens für den Konfigurator choreografiert.
import { smooth, sway, reveal } from '../show-motion.js';
import { reassemble } from './umbau.js';

// ---------- Maske ----------
/** Teile der echten Maske, einmal aus den ungetönten Farben bestimmt: Hörner, Grinsen (Zähne und Augen), Gesicht. */
function maskParts(pts) {
  const horn = pts.map((p) => p[1] > 0.36 || (Math.abs(p[0]) > 0.56 && p[1] > 0.1));
  const grin = pts.map((p) => p[3] > 200 && p[4] > 100);
  const face = pts.map((p, j) => !horn[j] && !grin[j]);
  const fy = pts.filter((_, j) => face[j]).map((p) => p[1]), top = Math.max(...fy), bottom = Math.min(...fy);
  const down = pts.map((p) => (top - p[1]) / (top - bottom)); // 0 Stirn … 1 Kinn
  // Hörner wachsen aus der Wurzel an der Seite der Stirn; Stelle entlang des Horns 0 (Wurzel) … 1 (Spitze)
  const root = (p) => [Math.sign(p[0]) * 0.6, 0.2, -0.05];
  const along = pts.map((p) => { const r = root(p); return Math.min(1, Math.hypot(p[0] - r[0], p[1] - r[1]) / 0.85); });
  return { horn, grin, face, down, along, root };
}

/**
 * Die Maske aus der Show (Bild aus show-scenes.js, devilBeat), mit eigener Bewegung: mode 'enter' (Grinsen, Gesicht von
 * oben, Hörner wachsen) oder 'leave' (am Ende bleibt nur das Grinsen). Augen und Zähne glühen, sie schwenkt leicht.
 */
function maskBeat(mask, parts, mode, { fadeEnd, ...extra }) {
  // fadeEnd: bis wann Hörner und Gesicht verloschen sind (Standard: zum Ende des Bildes); was danach bleibt, ist das Grinsen
  const { horn, grin, face, down, along, root } = parts, hold = fadeEnd ?? extra.hold;
  return { ...mask, ...extra, live: (b, j, t, o) => {
    let a = grin[j] ? 0.8 + 0.5 * Math.abs(Math.sin(t * 1.5)) : 1;
    if (mode === 'enter') {
      if (face[j]) a *= reveal(down[j], t, 1.7, { delay: 0.5, soft: 0.45 });
      if (horn[j]) {
        // die Hörner wachsen aus dem Kopf: von 80 % ihrer Länge auf ganz, die Spitze leuchtet zuletzt auf
        const g = 0.8 + 0.2 * smooth((t - 1.4) / 2), r = root(b);
        o[0] = r[0] + (b[0] - r[0]) * g; o[1] = r[1] + (b[1] - r[1]) * g; o[2] = r[2] + ((b[2] || 0) - r[2]) * g;
        a *= reveal(along[j], t, 1.5, { delay: 1.4, soft: 0.4 });
      }
    } else if (mode === 'leave') {
      // erst die Hörner (Spitzen zuerst), dann das Gesicht von der Stirn abwärts; das Grinsen bleibt
      if (horn[j]) a *= 1 - smooth((t - (hold - 1.9) - 0.5 * (1 - along[j])) / 0.4);
      if (face[j]) a *= 1 - smooth((t - (hold - 1.3) - 0.7 * down[j]) / 0.4);
    }
    o[3] = a;
    // Beide Umbauten treffen exakt die Publikumssicht der archivierten Maske.
    sway(o, Math.min(t, hold), 0.12, hold);
  } };
}

/**
 * Maske → Totenkopf → Maske. Die übrigen Drohnen warten in Reserve.
 * linger (s, Runde 17, Schleife im Startseiten-Teaser): so lange steht am Ende das Grinsen mit den glühenden Augen allein,
 * bevor das nächste Bild kommt (ohne: rund 0,2 s, im Konfigurator unverändert). Das letzte Bild trägt `handoff`: es endet
 * auf einem ruhigen Rest, aus dem sich das nächste Motiv zusammensetzen kann (show-teaser.js, buildReel).
 */
export function maskSkullStory(mask, skull, { linger = 0 } = {}) {
  const parts = maskParts(mask.pts);
  const first = maskBeat(mask, parts, 'enter', { hold: 4, caption: message('bokkenrijders.mask'), frame: 'bokkenrijders' });
  // seamless: Umbau und Bild danach beginnen ohne Pause, die Drohnen stehen schon an ihren Plätzen (show-field.js)
  const head = { ...skull, caption: message('bokkenrijders.skull'), frame: 'bokkenrijders', seamless: true };
  const last = maskBeat(mask, parts, 'leave', { hold: 5 + linger, fadeEnd: 5, caption: message('bokkenrijders.maskAgain'), frame: 'bokkenrijders', seamless: true, handoff: true });
  // ein Bildausschnitt für alle Bilder: die Maske und der Totenkopf zu mehreren Zeitpunkten ihrer Bewegung
  const at = (b, t) => b.pts.map((p, j) => { const o = [p[0], p[1], p[2] || 0, 1, NaN, 0, 0]; b.live?.(p, j, t, o); return o.slice(0, 3); });
  const fitPts = [...[0, 1.5, 3, 4].flatMap((t) => at(first, t)), ...head.fitPts];
  for (const b of [first, head, last]) b.fitPts = fitPts;
  const opts = { frame: 'bokkenrijders', spread: 2.8, fly: 2.3, seamless: true };
  // hin: der Totenkopf von unten nach oben, der Hut zuletzt; zurück: die Maske von den Hörnern abwärts
  const there = reassemble(first, head, { ...opts, caption: message('bokkenrijders.maskBecomesSkull') });
  const back = reassemble(head, last, { ...opts, caption: message('bokkenrijders.skullBecomesMask'), order: (p) => -p[1], leaveOrder: (p) => -p[1] });
  return { beats: [first, { ...there, fitPts }, head, { ...back, fitPts }, last] };
}
