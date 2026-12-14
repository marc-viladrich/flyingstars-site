import { t as message } from '../../i18n/ui.mjs';
// The visitor's own text as the finale of the show (round 11, Marc: "Ich kann meinen eigenen Text da reinschreiben und
// er erscheint dort direkt" – the wow effect of the client's Vercel prototype, now not a static lettering).
// Three styles: Druckschrift (FlyingStars' own text planner — Einstrich & bold Umriss double-line), Schreibschrift
// (clean single-stroke Catmull-Rom script with couple-name stacking), Initialen ("A & B" wrapped in a heart).
// Points keep each generator's true stroke-by-stroke writing order so light traces letters organically and smoothly.
import { textFormationAsync, chars } from "../text-formation.js";
import { scriptFormation, initials } from "../script-formation.js";
import { heartOutline } from "../show-geometry.js";
import { WARM, GOLD, PINK, TAU, paint, mix, smooth, part, act, share } from "../show-motion.js";

const WIDTH = 1.44; // generous half width of the lettering in scene units
const MAX_PRINT_LIT = 500;
const MAX_FRAME_LIT = 140;
const MAX_TEXT_HEIGHT = 1.65;
// Derselbe feste Bildausschnitt für Finale, Schriftwechsel und alle drei Typen des Text-Durchlaufs.
const TEXT_FRAME = [[-1.48, -1.38, 0], [-1.48, 1.38, 0], [1.48, -1.38, 0], [1.48, 1.38, 0]];
const writeTime = (label) => Math.min(4.5, 1.6 + 0.15 * chars(label));
/** Fortlaufender Rang 0..1 entlang der natürlichen Strich- bzw. Glyphenfolge (kein Raster-Wisch, kein Nachbar-Springen). */
const strokeRank = (len) => Float32Array.from({ length: len }, (_, i) => (len > 1 ? i / (len - 1) : 0));
/** Symmetrischer Rang 0..1 rund um das Herz: beide Flügel laufen gleichzeitig von der oberen Kerbe zur Spitze. */
const heartRank = (len) => Float32Array.from({ length: len }, (_, i) => {
  const u = len > 1 ? i / (len - 1) : 0;
  return 1 - Math.abs(1 - 2 * u);
});

/** Fünfzehnte Fassung (Marc): Der Schriftzug FLYINGSTARS steht wie im Logo ohne Querstrich im A. Der Textplaner hat
 * dafür die Glyphe „Λ“ (U+039B, formwerk/font.js); wer „FlyingStars“ tippt, bekommt sie in der Druckschrift. */
export const brandText = (value) => String(value).replace(/flying\s*stars/gi, "FLYINGST\u039BRS");

/** Überzählige Drohnen ruhig hinter dem Schriftzug ablegen (in live() auf o[3] = 0 dunkel geschaltet). */
const reserveBehind = (count, form) => Array.from({ length: count }, (_, i) => {
  const p = form[(i * 7) % Math.max(1, form.length)] ?? [0, 0, 0];
  return [p[0], p[1], (p[2] || 0) - 0.55 - 0.04 * (i % 3)];
});
const paintReserve = (pts) => pts.map(([x, y, z = 0]) => [x, y, z, 40, 40, 40]);

/** Print lettering from FlyingStars' planner, centred, k points. High counts cap lit density sensibly and park
 * surplus drones dark in reserve instead of drawing a dense underline bar. */
async function print(value, k, halfWidth = WIDTH) {
  const nChars = Math.max(1, chars(value));
  const budget = Math.min(k, Math.min(MAX_PRINT_LIT, Math.max(120, nChars * 60)));
  // vorberechnete Formationen (primeTextFormation, z. B. der Teaser-Schriftzug) sofort, sonst im Worker (Runde 6)
  const r = await textFormationAsync(brandText(value), budget);
  if (!r || !r.pts.length) return null;
  const pts = r.pts.slice(0, k), xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const w = Math.max(1e-6, Math.max(...xs) - Math.min(...xs));
  const h = Math.max(1e-6, Math.max(...ys) - Math.min(...ys));
  const mx = (Math.max(...xs) + Math.min(...xs)) / 2, my = (Math.max(...ys) + Math.min(...ys)) / 2;
  const s = r.lines?.length > 1 ? Math.min((halfWidth * 2) / w, (halfWidth * 1.48) / h) : (halfWidth * 2) / w;
  // Flos formwerk liefert Punkte bereits in natürlicher Glyphen- und Strichreihenfolge — diese exakt beibehalten!
  const litPts = pts.map(([x, y]) => [(x - mx) * s, (y - my) * s, 0]);
  const out = k > litPts.length ? litPts.concat(reserveBehind(k - litPts.length, litPts)) : litPts;
  out.lit = litPts.length;
  out.glyphs = r.glyphs;
  return out;
}

/** Points of the text in a style, preserving each engine's continuous stroke-by-stroke writing order. Exportiert für das
 * Startseiten-Showreel (Logo mit Schriftzug, show-teaser.js). `pts.lit` gibt die Anzahl leuchtender Drohnen an. */
export async function lettering(value, style, k, halfWidth = WIDTH) {
  if (style === "initials") {
    return scriptFormation(initials(value) || value, k, halfWidth * 0.54, { maxPerChar: 44, maxLit: 180, singleLine: true });
  }
  if (style === "script") return scriptFormation(value, k, halfWidth);
  const p = await print(value, k, halfWidth);
  return p ?? scriptFormation(value, k, halfWidth);
}

/** Frame of the initials: always wrapped cleanly in a graceful heart (Marc 12.12.2026). */
function frame(_occasion, k, r) {
  return heartOutline(k).map(([x, y]) => [(x / 16) * r * 1.15, (y / 16) * r * 1.15 + 0.08, 0]);
}

/** Ein einziges, dezentes schwebendes Herz über dem Paarnamen – ausschließlich für Hochzeiten (keine billigen Ecksternchen). */
function weddingHeartAccent(k, top) {
  const s = 0.17;
  return heartOutline(Math.max(14, k)).slice(0, k).map(([x, y]) => [(x / 16) * s, top + 0.34 + (y / 16) * s, 0]);
}

const topOf = (pts) => Math.max(...pts.map((p) => p[1]));

/** Runde 10b (Marc: „die Initialen sind nicht richtig im Herz drin“): Im Herz stehen die Initialen etwas kleiner und
 * höher, dort, wo das Herz am breitesten ist; mittig gesetzt berührte der Schwung des A ab 150 Drohnen die Linie. */
const intoFrame = (_occasion, pts) => {
  const out = pts.map(([x, y, z, ...c]) => [x * 0.85, y * 0.85 + 0.14, z, ...c]);
  if (pts.lit !== undefined) out.lit = pts.lit;
  return out;
};

/** Baut Textpunkte samt optionalem Hochzeits-Akzent oder Initialen-Rahmen und trennt leuchtende Drohnen sauber von der Reserve. */
async function buildComposition(value, style, occasion, n, { withWeddingAccent = false } = {}) {
  const accentColor = occasion === "hochzeit" ? PINK : GOLD;
  const textColor = occasion === "hochzeit" ? mix(WARM, PINK, 0.08) : WARM;

  if (style === "initials") {
    const [tBudget, fBudget] = share(n, [3, 2]);
    const rawLetters = intoFrame(occasion, await lettering(value, "initials", tBudget));
    const litT = rawLetters.lit ?? rawLetters.length;
    const litF = Math.min(fBudget, MAX_FRAME_LIT);
    const letterPts = paint(rawLetters.slice(0, litT), WARM);
    const framePts = paint(frame(occasion, litF, 1.02), accentColor);
    const surplus = n - litT - litF;
    // Reserve-Punkte im Inneren der Initialen (z = −0,55, dunkel), damit auch Initialen-im-Herz-Prüfungen bei jedem n gelten
    const resPts = surplus > 0 ? paintReserve(reserveBehind(surplus, rawLetters.slice(0, litT))) : [];
    return {
      textPts: letterPts,
      decoPts: framePts,
      resPts,
      litT,
      litD: litF,
      isFrame: true,
      textColor: WARM,
      palette: [GOLD, mix(WARM, PINK, 0.55)],
    };
  }

  // Volltext: nur bei Hochzeit mit dezentem schwebendem Herz-Akzent; sonst reine, große Architektur-Typografie
  const wantHeart = withWeddingAccent && occasion === "hochzeit" && n >= 160;
  const decoBudget = wantHeart ? Math.min(34, Math.max(16, Math.round(n * 0.1))) : 0;
  const rawText = await lettering(value, style, n - decoBudget);
  const litT = rawText.lit ?? rawText.length;
  const rawLit = rawText.slice(0, litT);
  const height = topOf(rawLit) - Math.min(...rawLit.map((p) => p[1]));
  const scale = height > MAX_TEXT_HEIGHT ? MAX_TEXT_HEIGHT / height : 1;
  const litText = scale < 1 ? rawLit.map(([x, y, z]) => [x * scale, y * scale, z]) : rawLit;
  const textPts = paint(litText, textColor);
  const decoPts = decoBudget > 0 ? paint(weddingHeartAccent(decoBudget, topOf(litText)), PINK) : [];
  const surplus = n - litT - decoPts.length;
  const resPts = surplus > 0 ? paintReserve(reserveBehind(surplus, litText)) : [];
  return {
    textPts,
    decoPts,
    resPts,
    litT,
    litD: decoPts.length,
    isFrame: false,
    textColor,
    glyphs: rawText.glyphs,
    palette: style === "print" && occasion !== "hochzeit"
      ? [[255, 139, 55], [255, 220, 94], [255, 112, 163]]
      : [GOLD, mix(WARM, PINK, 0.48)],
  };
}

/** The planner identifies every outline, inner contour and dot by its original glyph. */
function printTiming(comp) {
  const glyphs = comp.glyphs?.slice(0, comp.litT);
  if (!glyphs?.length || glyphs.some((g) => g === undefined)) return null;
  const counts = new Map();
  for (const g of glyphs) counts.set(g, (counts.get(g) ?? 0) + 1);
  const order = new Map([...counts.keys()].sort((a, b) => a - b).map((g, i) => [g, i]));
  const written = new Map();
  const mean = glyphs.reduce((sum, g) => sum + (order.get(g) % 2 ? 1 : -1), 0) / glyphs.length;
  return glyphs.map((g) => {
    const index = order.get(g), points = counts.get(g);
    const j = written.get(g) ?? 0;
    written.set(g, j + 1);
    const position = index / Math.max(1, order.size - 1);
    return {
      rank: 0.72 * position + 0.28 * j / Math.max(1, points - 1),
      offset: order.size > 1 ? 0.08 * ((index % 2 ? 1 : -1) - mean) : 0,
      position,
    };
  });
}

/** One uninterrupted cue: write, settle the letters, then keep the readable shape in moving colour. */
function letteringBeat(comp, caption, write, hold, { cloud, tour } = {}) {
  const rank = strokeRank(comp.litT), print = printTiming(comp), decoRank = heartRank(comp.litD);
  const parts = [part("text", comp.textPts)];
  if (comp.litD) parts.push(part(comp.isFrame ? "frame" : "accent", comp.decoPts));
  if (comp.resPts.length) parts.push(part("reserve", comp.resPts, { offstage: true }));
  const litEnd = comp.litT + comp.litD;
  const colorAt = write + 0.65;

  return act(parts, {
    caption, hold, cloud, tour, fitPts: TEXT_FRAME, run: false, stillAt: hold,
    live: (b, j, tt, o) => {
      if (j >= litEnd) { o[3] = 0; return; }
      if (j >= comp.litT) {
        const u = decoRank[j - comp.litT];
        const on = write ? smooth((tt - 0.18 - u * write * 0.8) / 0.7) : 1;
        o[3] = on * (1.02 + 0.02 * Math.sin(TAU * (tt / 4.2 - u)));
        return;
      }

      const timing = print?.[j];
      const u = timing?.rank ?? rank[j];
      const position = timing?.position ?? u;
      const age = tt - write * u;
      // Wie bei der Hugenpoet-Frage folgt die helle Kontur einem weichen Schreibbogen.
      const on = write ? smooth(age / 0.68) : 1;
      // VGH Final, DANKE 690–704 s: alternating baselines level out in white.
      // A restrained offset keeps the glyphs legible and never rotates the lettering or shifts its framing.
      if (timing && write) o[1] += timing.offset * (1 - smooth((tt - 0.45 - position * 0.45) / (write + 0.55)));

      // VGH DANKE and PARTY ON!: warm white gives way to colour. A travelling blend replaces the blackout in the source.
      const phase = TAU * ((tt - colorAt) / 5.2 - 0.86 * position) + b[1] * 2.2;
      const wave = 0.5 + 0.5 * Math.sin(phase);
      const tint = smooth((tt - colorAt + 0.2 * (1 - position)) / 1.15);
      const paletteIndex = wave * (comp.palette.length - 1);
      const i = Math.min(comp.palette.length - 2, Math.floor(paletteIndex));
      const blend = smooth(paletteIndex - i);
      // Leave the contour at full brightness after the reveal, including between colour passes.
      o[3] = on * (1 + 0.09 * tint * wave);
      for (let channel = 0; channel < 3; channel++) {
        const base = comp.textColor[channel];
        const colors = comp.palette;
        const hue = colors[i][channel] + (colors[i + 1][channel] - colors[i][channel]) * blend;
        o[4 + channel] = base + (hue - base) * tint * (0.66 + 0.29 * wave);
      }
    },
  });
}

/** The text motif for one package. version: { value, style, occasion }. */
export async function textScene(n, caption, version, pkg) {
  const { value, style = "script", occasion = "" } = version;
  const label = style === "initials" ? (initials(value) || value) : value;
  const write = writeTime(label);
  const withWeddingAccent = pkg !== "SPARK";
  const comp = await buildComposition(value, style, occasion, n, { withWeddingAccent });
  const extraHold = pkg === "ODYSSEY" ? 5 : pkg === "HORIZON" ? 4.2 : 3.6;
  const beats = [letteringBeat(comp, caption, write, write + extraHold, { cloud: pkg === "ODYSSEY" })];
  if (pkg === "ODYSSEY") {
    // Der Text-Durchlauf zeigt alle Schriften, dort bleibt nur der erste Akt jeder Schrift erhalten.
    const otherStyle = style !== "initials" && initials(value) ? "initials" : "script";
    const other = await buildComposition(value, otherStyle, occasion, n, { withWeddingAccent });
    const title = otherStyle === "initials" ? message('text.andBecomeYourInitials') : message('text.andWriteThemselvesAnew');
    beats.push(letteringBeat(other, title, 0, 4.6, { tour: false }));
  }
  return { beats };
}
