import { t as message } from '../../i18n/ui.mjs';
// The visitor's own text as the finale of the show (round 11, Marc: "Ich kann meinen eigenen Text da reinschreiben und
// er erscheint dort direkt" – the wow effect of the client's Vercel prototype, now not a static lettering).
// Three styles: Druckschrift (FlyingStars' own text planner — Einstrich & bold Umriss double-line), Schreibschrift
// (clean single-stroke Catmull-Rom script with couple-name stacking), Initialen ("A & B" wrapped in a heart).
// Points keep each generator's true stroke-by-stroke writing order so light traces letters organically and smoothly.
import { textFormationAsync, chars } from "../text-formation.js";
import { scriptFormation, initials } from "../script-formation.js";
import { heartOutline } from "../show-geometry.js";
import { WARM, GOLD, PINK, TAU, paint, mix, smooth, part, act, breathe, yaw, share, reveal, wander } from "../show-motion.js";

const WIDTH = 1.44; // generous half width of the lettering in scene units
const MAX_PRINT_LIT = 500;
const MAX_FRAME_LIT = 140;
const HOLD = 3.6; // nach dem Schreiben
// Bei BASE_RATE = 2 ergeben 2,0 + 0,24 s/Zeichen ~1,8–3,0 s reale Schreibdauer — ruhig, organisch und flüssig
const writeTime = (label) => 2.0 + 0.24 * Array.from(label).length;
const REVEAL_SOFT = 0.72;
/** Fortlaufender Rang 0..1 entlang der natürlichen Strich- bzw. Glyphenfolge (kein Raster-Wisch, kein Nachbar-Springen). */
const strokeRank = (len) => Float32Array.from({ length: len }, (_, i) => (len > 1 ? i / (len - 1) : 0));
/** Symmetrischer Rang 0..1 rund um das Herz: beide Flügel laufen gleichzeitig von der oberen Kerbe zur Spitze. */
const heartRank = (len) => Float32Array.from({ length: len }, (_, i) => {
  const u = len > 1 ? i / (len - 1) : 0;
  return 1 - Math.abs(1 - 2 * u);
});
/** Licht des Textes: erst weich und organisch in Schreibreihenfolge gezeichnet, danach ein ruhiger wandernder Schein. */
const textLight = (u, tt, write, delay = 0.25) => (tt < delay + write + REVEAL_SOFT
  ? reveal(u, tt, write, { delay, soft: REVEAL_SOFT })
  : wander(u, tt - delay - write - REVEAL_SOFT, 6.0, 0.3));

/** Fünfzehnte Fassung (Marc): Der Schriftzug FLYINGSTARS steht wie im Logo ohne Querstrich im A. Der Textplaner hat
 * dafür die Glyphe „Λ“ (U+039B, formwerk/font.js); wer „FlyingStars“ tippt, bekommt sie in der Druckschrift. */
export const brandText = (value) => String(value).replace(/flying\s*stars/gi, "FLYINGST\u039BRS");

/** Überzählige Drohnen ruhig hinter dem Schriftzug ablegen (in live() auf o[3] = 0 dunkel geschaltet). */
const reserveBehind = (count, form) => Array.from({ length: count }, (_, i) => {
  const p = form[(i * 7) % Math.max(1, form.length)] ?? [0, 0, 0];
  return [p[0], p[1], (p[2] || 0) - 0.55 - 0.04 * (i % 3)];
});
const paintReserve = (pts) => pts.map(([x, y, z = 0]) => [x, y, z, 40, 40, 40]);

/** Warm-gold-to-white shimmer across the letters (reine Lichtveredelung, kein Farbflackern). */
function applyShimmer(o, baseCol, warmCol, u, tt) {
  const wave = 0.5 + 0.5 * Math.sin(u * TAU * 1.4 - tt * 1.35);
  const k = 0.15 + 0.45 * wave;
  o[4] = Math.round(baseCol[0] + (warmCol[0] - baseCol[0]) * k);
  o[5] = Math.round(baseCol[1] + (warmCol[1] - baseCol[1]) * k);
  o[6] = Math.round(baseCol[2] + (warmCol[2] - baseCol[2]) * k);
}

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
  const s = r.lines && r.lines.length > 1 ? Math.min((halfWidth * 2) / w, (halfWidth * 1.48) / h) : (halfWidth * 2) / w;
  // Flos formwerk liefert Punkte bereits in natürlicher Glyphen- und Strichreihenfolge — diese exakt beibehalten!
  const litPts = pts.map(([x, y]) => [(x - mx) * s, (y - my) * s, 0]);
  const out = k > litPts.length ? litPts.concat(reserveBehind(k - litPts.length, litPts)) : litPts;
  out.lit = litPts.length;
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
      warmColor: occasion === "hochzeit" ? mix(GOLD, PINK, 0.35) : GOLD,
    };
  }

  // Volltext: nur bei Hochzeit mit dezentem schwebendem Herz-Akzent; sonst reine, große Architektur-Typografie
  const wantHeart = withWeddingAccent && occasion === "hochzeit" && n >= 160;
  const decoBudget = wantHeart ? Math.min(34, Math.max(16, Math.round(n * 0.1))) : 0;
  const rawText = await lettering(value, style, n - decoBudget);
  const litT = rawText.lit ?? rawText.length;
  const litText = rawText.slice(0, litT);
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
    warmColor: occasion === "hochzeit" ? mix(GOLD, WARM, 0.35) : GOLD,
  };
}

/** The text motif for one package. version: { value, style, occasion }. */
export async function textScene(n, caption, version, pkg) {
  const { value, style = "script", occasion = "" } = version;
  const label = style === "initials" ? (initials(value) || value) : value;
  const write = writeTime(label);

  if (pkg === "SPARK") {
    const comp = await buildComposition(value, style, occasion, n, { withWeddingAccent: false });
    const rank = strokeRank(comp.litT);
    const decoRank = comp.decoPts.length ? heartRank(comp.litD) : null;
    const pts = [...comp.textPts, ...comp.decoPts, ...comp.resPts];
    const litEnd = comp.litT + comp.litD;
    const beat = {
      pts,
      ...(comp.resPts.length ? { fitPts: [...comp.textPts, ...comp.decoPts] } : {}),
      caption,
      hold: write + HOLD,
      live: (b, j, tt, o) => {
        if (j >= litEnd) { o[3] = 0; return; }
        if (j < comp.litT) o[3] = textLight(rank[j], tt, write);
        else o[3] = textLight(decoRank[j - comp.litT], tt, Math.max(1.2, write * 0.65), 0.25 + write * 0.38);
      },
    };
    return { beats: [beat] };
  }

  if (pkg === "HORIZON") {
    const comp = await buildComposition(value, style, occasion, n, { withWeddingAccent: true });
    const rank = strokeRank(comp.litT);
    const decoRank = comp.decoPts.length ? heartRank(comp.litD) : null;
    const parts = [part("text", comp.textPts)];
    if (comp.decoPts.length) parts.push(part(comp.isFrame ? "frame" : "accent", comp.decoPts));
    if (comp.resPts.length) parts.push(part("reserve", comp.resPts, { offstage: true }));
    const litEnd = comp.litT + comp.litD;
    return { beats: [act(parts, {
      caption,
      hold: write + HOLD + 1,
      live: (b, j, tt, o) => {
        if (j >= litEnd) { o[3] = 0; return; }
        // Sanftes Schweben und dezentes 3D-Atmen der großen Himmelstypografie
        o[1] += -0.03 * (0.5 - 0.5 * Math.cos((tt * TAU) / 9));
        o[0] += 0.025 * Math.sin((tt * TAU) / 11);
        yaw(o, 0.065 * Math.sin((tt * TAU) / 13));
        if (j < comp.litT) {
          o[3] = textLight(rank[j], tt, write);
          if (tt > write + 0.6) applyShimmer(o, comp.textColor, comp.warmColor, rank[j], tt);
        } else if (comp.isFrame) {
          o[3] = textLight(decoRank[j - comp.litT], tt, Math.max(1.2, write * 0.65), 0.25 + write * 0.38);
        } else {
          // Dezentes Hochzeits-Herz erblüht symmetrisch in beiden Bögen zugleich
          const d = 0.25 + write * 0.55, dur = 1.1;
          o[3] = tt < d + dur + REVEAL_SOFT ? reveal(decoRank[j - comp.litT], tt, dur, { delay: d, soft: REVEAL_SOFT }) : breathe(tt, 2.8);
        }
      },
    })] };
  }

  // ODYSSEY: reine, große Architektur-Typografie in drei Akten (ohne klobigen Ring)
  const comp1 = await buildComposition(value, style, occasion, n, { withWeddingAccent: true });
  const other = style === "initials" ? "script" : "initials";
  const otherStyle = other === "initials" && !initials(value) ? "script" : other;
  const comp2 = await buildComposition(value, otherStyle, occasion, n, { withWeddingAccent: true });

  const rank1 = strokeRank(comp1.litT);
  const decoRank1 = comp1.decoPts.length ? heartRank(comp1.litD) : null;
  const rank2 = strokeRank(comp2.litT);
  const decoRank2 = comp2.decoPts.length ? heartRank(comp2.litD) : null;

  const buildParts = (comp) => {
    const list = [part("text", comp.textPts)];
    if (comp.decoPts.length) list.push(part(comp.isFrame ? "frame" : "accent", comp.decoPts));
    if (comp.resPts.length) list.push(part("reserve", comp.resPts, { offstage: true }));
    return list;
  };
  const litEnd1 = comp1.litT + comp1.litD;
  const litEnd2 = comp2.litT + comp2.litD;

  return { beats: [
    act(buildParts(comp1), {
      caption: message('showConfigurator.lightWritesYourText'),
      hold: 1.8 + write,
      cloud: true,
      live: (b, j, tt, o) => {
        if (j >= litEnd1) { o[3] = 0; return; }
        if (j < comp1.litT) o[3] = reveal(rank1[j], tt, write, { delay: 0.2, soft: REVEAL_SOFT });
        else o[3] = reveal(decoRank1[j - comp1.litT], tt, Math.max(1.1, write * 0.55), { delay: 0.2 + write * 0.48, soft: REVEAL_SOFT });
      },
    }),
    act(buildParts(comp1), {
      caption: message('text.theLettersSwayIn3d'),
      hold: 5,
      live: (b, j, tt, o) => {
        if (j >= litEnd1) { o[3] = 0; return; }
        const k = smooth(tt / 1.5);
        if (j < comp1.litT) {
          o[2] += k * 0.16 * Math.sin(b[0] * 2.2 - tt * 1.6);
          o[1] += k * 0.032 * Math.sin(b[0] * 2.2 - tt * 1.6 + 1.2);
          yaw(o, 0.1 * k * Math.sin(tt * 0.65));
          o[3] = wander(rank1[j], tt, 5.2, 0.34);
          applyShimmer(o, comp1.textColor, comp1.warmColor, rank1[j], tt);
        } else {
          o[2] += k * 0.08 * Math.sin(b[0] * 1.8 - tt * 1.6);
          yaw(o, 0.1 * k * Math.sin(tt * 0.65));
          o[3] = comp1.isFrame ? wander(decoRank1[j - comp1.litT], tt, 5.2, 0.32) : breathe(tt, 2.8);
        }
      },
    }),
    // im Text-Durchlauf (drei Schriften nacheinander) entfällt der Wechsel in die andere Schrift: der Durchlauf zeigt sie ohnehin
    act(buildParts(comp2), {
      caption: otherStyle === "initials" ? message('text.andBecomeYourInitials') : message('text.andWriteThemselvesAnew'),
      hold: HOLD + 1,
      tour: false,
      live: (b, j, tt, o) => {
        if (j >= litEnd2) { o[3] = 0; return; }
        yaw(o, 0.08 * Math.sin((tt * TAU) / 12));
        if (j < comp2.litT) {
          o[3] = wander(rank2[j], tt, 5.2, 0.32);
          applyShimmer(o, comp2.textColor, comp2.warmColor, rank2[j], tt);
        } else {
          o[3] = comp2.isFrame ? wander(decoRank2[j - comp2.litT], tt, 5.2, 0.3) : breathe(tt, 2.8);
        }
      },
    }),
  ] };
}
