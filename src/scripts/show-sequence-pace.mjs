// Abschnitte und Standzeiten eines Ausschnitts für den Highlight-Takt (show-sequence-time.mjs). Eigenes Modul, weil es im
// Worker läuft (show-clip-worker.js, mit dem Entpacken): auf dem Hauptthread kostete die Analyse beim ersten Abspielen
// eines Ausschnitts bis 80 ms in einem einzigen Bild (E.ON e03, Chromium 6× CPU, 09.12.2026). Reine Funktion ohne
// Abhängigkeiten, damit das Worker-Bündel klein bleibt und der Hauptthread sie nur im Notfall lädt.
// Highlight-Takt der Showfolge oben (Marc, 07.12.2026: „kein Motiv sollte länger als anderthalb Sekunden … die Transitions
// müssen nicht Teil der anderthalb Sekunden sein, aber relativ kurz“). Jeder Ausschnitt wird beim Laden in Abschnitte geteilt:
// dark = dunkel, gedimmte Wolke oder kuratierte Lücke (scene.gaps), still = Motiv steht, move = Motiv bewegt sich (Drehung,
// Atmen, Umformen). Je Abschnitt gilt eine Höchstdauer in Echtzeit; der Player läuft dort mindestens so schnell, dass sie
// eingehalten wird.
// Standzeit (Marc, 09.12.2026: „1,5 Sekunden pro Motiv … viel zu schnell … dass jedes Motiv etwa 1,5 Sekunden bekommt,
// nachdem es fertig geformt wurde und nicht mehr in Wolken-transition ist“): Ein still-Abschnitt beginnt schon, wenn die
// Lichter bei 30 % stehen, und enthielt deshalb Anflug und Aufleuchten. Jetzt trägt er seine Standzeit stand = [f, e]:
// ab f stehen die Drohnen (Tempo der leuchtenden Drohnen höchstens SETTLE) und leuchten voll (≥ FULL × Plateau), ab e
// beginnt das Auflösen. Dieses Stück dauert genau PACE_CAPS.stand (oder scene.stand / index.stand) in Echtzeit, auch wenn
// das langsamer ist als sonst. Anflug [a, f] und Auflösen [e, b] behalten ihr bisheriges Tempo.
const LIT = 0.25, DIM = 0.3, MOVING = 0.009, RECOLOR = 0.12, STEP = 0.2, WINDOW = 1, MIN_RUN = 0.8;
// Fertig geformt (f): leuchtende Drohnen höchstens SETTLE Bildbreiten je Sekunde (oder 1,5 × das Minimum des Abschnitts,
// wenn das Motiv als Ganzes langsam treibt), Helligkeit mindestens FULL × Plateau (90. Perzentil des Abschnitts). Das
// Auflösen (e) beginnt nach der letzten Probe, in der das Motiv noch steht (Tempo höchstens MOVING, wie der Abschnitt
// selbst) und mindestens FADE × Plateau hell ist, auch gemessen an der Helligkeit bei f (sonst stand das Abblenden am Anfang
// von Bokkenrijders b02, das b01 fortsetzt); langsames Treiben und Funkeln (Bokkenrijders b09) gehören zum Stehen.
// Eine Standzeit braucht mindestens MIN_STAND Ausschnittsekunden, vor einer Bewegung im selben Motiv das Doppelte: der
// erste Umkehrpunkt einer Schwingung (Bokkenrijders b14, 1,2 s) ist kein Stehen, eine Pose vor dem Umformen schon.
const SETTLE = 0.004, FULL = 0.85, FADE = 0.6, MIN_STAND = 1;

/** Abschnitte [{ a, b, kind }] eines entpackten Ausschnitts (show-data.js unpackClip) in Ausschnittzeit. */
export function paceSegments(clip, gaps = []) {
  const { K, FP, FC, posFps, colFps, duration, pos, col, box } = clip;
  const scale = Math.max(box[1][0] - box[0][0], box[1][1] - box[0][1], 0.2);
  const colorAt = (t) => { const f = Math.min(FC - 1, Math.max(0, Math.round(t * colFps))); return (j) => col[f * K + j]; };
  const frame = (t) => Math.min(FP - 1, Math.max(0, Math.round(t * posFps)));
  const samples = [];
  for (let i = 0; i * STEP < duration - 1e-6; i++) {
    const t = Math.round(i * STEP * 1000) / 1000, mid = Math.min(duration, t + STEP / 2), c0 = colorAt(mid), cPrev = colorAt(mid - STEP);
    const w0 = Math.max(0, mid - WINDOW / 2), w1 = Math.min(duration, mid + WINDOW / 2), f0 = frame(w0), f1 = frame(w1), ca = colorAt(w0), cb = colorAt(w1);
    let sum = 0, moved = 0, n = 0, recolor = 0, shown = 0;
    for (let j = 0; j < K; j++) {
      const v = c0(j), p = cPrev(j), l = v ? Math.max((v >> 16) & 255, (v >> 8) & 255, v & 255) / 255 : 0;
      sum += l;
      if (v || p) { shown++; recolor += (Math.abs(((v >> 16) & 255) - ((p >> 16) & 255)) + Math.abs(((v >> 8) & 255) - ((p >> 8) & 255)) + Math.abs((v & 255) - (p & 255))) / 765; }
      const va = ca(j), vb = cb(j);
      if (va && vb && Math.max((va >> 16) & 255, (va >> 8) & 255, va & 255) > LIT * 255) {
        const i0 = 3 * (f0 * K + j), i1 = 3 * (f1 * K + j); moved += Math.hypot(pos[i1] - pos[i0], pos[i1 + 1] - pos[i0 + 1]); n++;
      }
    }
    const gap = gaps.some(([a, b]) => mid >= a && mid < b);
    samples.push({ t, sum, gap, jump: t > 0 && shown > 0 && recolor / shown > RECOLOR, speed: n && w1 > w0 ? moved / n / (w1 - w0) / scale : 0 });
  }
  const peak = Math.max(1e-6, ...samples.map((s) => s.sum));
  // 1) Läufe nach Art; Farbwechsel werden nur vermerkt
  const runs = [];
  for (const s of samples) {
    const kind = s.gap || s.sum < DIM * peak ? 'dark' : s.speed > MOVING ? 'move' : 'still';
    const last = runs.at(-1), b = Math.min(duration, Math.round((s.t + STEP) * 1000) / 1000);
    if (last && last.kind === kind) last.b = b;
    else runs.push({ a: s.t, b, kind, jumps: [] });
    if (s.jump && kind !== 'dark') runs.at(-1).jumps.push(s.t);
  }
  // 2) Kurze Ausreißer (ein Funkeln, ein Ruck) gehören zum Abschnitt davor
  const merged = [];
  for (const r of runs) {
    const last = merged.at(-1);
    if (last && r.b - r.a < MIN_RUN) { last.b = r.b; last.jumps.push(...r.jumps); }
    else if (last && last.b - last.a < MIN_RUN) { last.b = r.b; last.kind = r.kind; last.jumps.push(...r.jumps); }
    else merged.push({ ...r, jumps: [...r.jumps] });
  }
  // 3) Ein Farbwechsel beginnt nur dann ein neues Motiv, wenn das neue Bild danach steht. Flackern (Feuerwerk, Funkeln)
  //    wechselt laufend die Farben und bleibt ein Motiv.
  const out = [];
  for (const { a: start, b: end, kind, jumps } of merged) {
    let a = start;
    jumps.forEach((t, i) => {
      const next = jumps[i + 1] ?? end;
      if (kind !== 'dark' && t - a >= MIN_RUN && next - t >= MIN_RUN && end - t >= MIN_RUN) { out.push({ a, b: t, kind }); a = t; }
    });
    out.push({ a, b: end, kind });
  }
  // 4) Standzeit je still-Abschnitt. Ein Ruhepunkt zwischen zwei Bewegungen (Schwingen, Gehen) gehört zur Animation.
  out.forEach((seg, k) => {
    if (seg.kind !== 'still' || (out[k - 1]?.kind === 'move' && out[k + 1]?.kind === 'move')) return;
    const own = samples.filter((s) => s.t >= seg.a - 1e-6 && s.t < seg.b - 1e-6);
    if (!own.length) return;
    const sums = own.map((s) => s.sum).sort((x, y) => x - y), plateau = sums[Math.min(sums.length - 1, Math.floor(sums.length * 0.9))];
    const settle = Math.min(MOVING, Math.max(SETTLE, 1.5 * Math.min(...own.map((s) => s.speed))));
    const first = own.find((s) => s.sum >= FULL * plateau && s.speed <= settle);
    const last = first && own.findLast((s) => s.t >= first.t && s.sum >= FADE * Math.max(plateau, first.sum) && s.speed <= MOVING);
    if (!first || !last) return;
    const f = first.t, e = Math.min(seg.b, Math.round((last.t + STEP) * 1000) / 1000);
    if (e - f >= MIN_STAND * (out[k + 1]?.kind === 'move' ? 2 : 1)) seg.stand = [f, e];
  });
  return out;
}
