/** Walk original time, giving each static hold its own duration at the default display speed. */
export function advanceSceneTime(time, elapsed, rate, holds, userSpeed) {
  for (const [from, to, seconds] of holds) {
    if (time >= to) continue;
    if (time < from) {
      const untilHold = (from - time) / rate;
      if (elapsed < untilHold) return time + elapsed * rate;
      elapsed -= untilHold;
      time = from;
    }
    const holdRate = ((to - from) / seconds) * userSpeed;
    const remaining = (to - time) / holdRate;
    if (elapsed < remaining) return time + elapsed * holdRate;
    elapsed -= remaining;
    time = to;
  }
  return time + elapsed * rate;
}

// Highlight-Takt der Showfolge oben: Höchstdauer je Abschnitt in Echtzeit. Die Abschnitte selbst (dark/still/move mit
// Standzeit stand = [f, e]) bestimmt paceSegments in show-sequence-pace.mjs; der Player bekommt sie fertig mit dem
// entpackten Ausschnitt (clip.pace, show-clip-decoder.js). Hier stehen nur die Regeln, die im Takt jedes Bildes laufen;
// paceSegments wird bewusst nicht von hier re-exportiert: sonst verpackt der Bundler das Modul für den Notfall-Import im
// Decoder als Namensraum, und das Startbündel der Fallstudien wächst.
/**
 * Lichtuhr der Showfolge oben (scene.lightPace: [[a, b, skip], …] in Ausschnittzeit). Im Fenster [a, b) läuft das Licht
 * um den Faktor (b − a − skip) / (b − a) langsamer als die Drohnen; bei b springt es um `skip` (ganze Takte oder Pulse,
 * damit das Muster dort gleich aussieht) und läuft danach wieder synchron. Marc, 09.12.2026 (Extraschicht u01, Triple Z
 * f07): „nur das Blinken verlangsamen, die Bewegung der Drohnen bleibt gleich“. Abschnitte und Standzeiten (paceSegments)
 * rechnen weiter mit den unveränderten Farbdaten, der Takt der Szene bleibt gleich.
 */
export function lightAt(pace, t) {
  if (pace) for (const [a, b, skip] of pace) if (t >= a && t < b) return a + ((t - a) * (b - a - skip)) / (b - a);
  return t;
}

export const PACE_CAPS = { dark: 0.8, still: 1.3, move: 2.2, stand: 1.5 };

const sectionAt = (segments, t) => segments.find((s) => t >= s.a && t < s.b);
const standing = (s, t) => s?.stand && t >= s.stand[0] && t < s.stand[1] ? s.stand : null;

/** Standzeit [f, e] zur Zeit t, sonst null. */
export function standAt(segments, t) {
  return standing(sectionAt(segments, t), t);
}

/** Ende der letzten Standzeit des Ausschnitts (0 ohne): vorher beginnt keine Überblendung zur nächsten Szene. */
export const lastStandEnd = (segments) => segments.reduce((m, s) => (s.stand ? Math.max(m, s.stand[1]) : m), 0);

/** Schritt von `from` nach `to`, der höchstens bis zum Beginn der nächsten Standzeit reicht (ein schnelles Bild davor
 *  übersprang sonst bis zu 0,8 Ausschnittsekunden davon, E.ON e08 nach der langen e07-Wolke). */
export function stopAtStand(segments, from, to) {
  for (const s of segments) if (s.stand && s.stand[0] > from && s.stand[0] < to) return s.stand[0];
  return to;
}

/** Beginn der ersten Standzeit (Infinity ohne): bis dahin läuft eine Szene, die gerade eingeblendet wird, höchstens. */
export const firstStandStart = (segments) => segments.find((s) => s.stand)?.stand[0] ?? Infinity;

/** Mindesttempo (Ausschnittsekunden je Sekunde) zur Zeit t, damit kein Abschnitt länger als seine Höchstdauer steht. */
export function paceFloor(segments, t, caps = PACE_CAPS) {
  const s = sectionAt(segments, t) ?? segments.at(-1);
  return s ? (s.b - s.a) / caps[s.kind] : 0;
}

/**
 * Tempo mit Highlight-Takt: in einer Standzeit genau so schnell, dass sie caps.stand Sekunden dauert (holds gelten dort
 * nicht, sie stammen aus dem Tempo der Geschichte); sonst natürliches Tempo (in einem hold dessen feste Dauer), mindestens
 * paceFloor. userSpeed skaliert alles.
 */
export function pacedRate(t, natural, holds, segments, userSpeed, caps = PACE_CAPS) {
  const phrase = sectionAt(segments, t);
  if (phrase?.seconds) return ((phrase.b - phrase.a) / phrase.seconds) * userSpeed;
  const stand = standing(phrase, t);
  if (stand) return ((stand[1] - stand[0]) / (caps.stand ?? PACE_CAPS.stand)) * userSpeed;
  const hold = holds.find(([from, to]) => t >= from && t < to);
  const base = hold ? ((hold[1] - hold[0]) / hold[2]) * userSpeed : natural;
  return Math.max(base, paceFloor(segments, t, caps) * userSpeed);
}

/**
 * Advances paced clip time across dt without discarding the remaining frame fraction at a stand boundary.
 * Preserves stand duration (no fast overshoot into a stand) while preventing single-frame hitches.
 */
export function advancePacedStep(segments, tau, dt, rate, rateAt, rateTau = 0.12) {
  if (!(dt > 0)) return { tau, rate };
  const target = rateAt(tau);
  let nextRate = target < rate && standAt(segments, tau)
    ? target
    : rate + (target - rate) * (1 - Math.exp(-dt / rateTau));
  const rawNext = tau + dt * nextRate;
  const s0 = stopAtStand(segments, tau, rawNext);
  if (s0 < rawNext && nextRate > 0) {
    const used = (s0 - tau) / nextRate;
    const rem = Math.max(0, dt - used);
    const standTarget = rateAt(s0);
    nextRate = standTarget < nextRate
      ? standTarget
      : nextRate + (standTarget - nextRate) * (1 - Math.exp(-rem / rateTau));
    const stand = standAt(segments, s0);
    const limit = stand ? stand[1] : rawNext;
    return { tau: Math.min(limit, s0 + rem * nextRate), rate: nextRate };
  }
  return { tau: rawNext, rate: nextRate };
}

/**
 * Smooths raw rAF timestamp deltas for long sequence playback: exact 1.0x pace on steady refresh
 * rates (30/60/90/120 Hz), damps alternating rAF jitter, and cushions single-frame stalls.
 */
export function createFrameStep({ maxDt = 0.05, firstMaxDt = 1 / 30, alpha = 0.25 } = {}) {
  let last = null, previous = 0, smooth = 0;
  return {
    next(now) {
      if (last === null) { last = now; return 0; }
      const raw = (now - last) / 1000;
      last = now;
      if (!(raw > 0)) return 0;
      const clamped = Math.min(maxDt, raw);
      // Bei abwechselnd kurzem und langem Bildabstand würde die Kamera
      // trotz Glättung bei jedem zweiten Bild beschleunigen.
      const period = previous ? (previous + clamped) * .5 : clamped;
      previous = clamped;
      smooth = smooth ? smooth + (period - smooth) * alpha : Math.min(firstMaxDt, period);
      return smooth;
    },
    reset() { last = null; previous = smooth = 0; },
  };
}
