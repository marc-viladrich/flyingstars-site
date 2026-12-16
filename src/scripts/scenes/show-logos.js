// Echte Logos aus FlyingStars-Shows als Motive im Konfigurator (15.12.2026, ersetzt den Logo-Modus): Bauname „showlogo:<id>“.
// Punkte, Farben und Bewegung wie bisher im Schaufenster (logo-showcase.mjs, PUMA-Sprung aus puma-jump.mjs); überzählige
// Drohnen warten dunkel hinter dem Logo. Das Bild trägt `realLogo` (Name), daran hängen Vignette und Hinweis im Konfigurator,
// und show-scenes.js färbt seine weißen Punkte nicht in die Farbe der Art um (es sind die echten Logofarben).
import { loadShowcase, decodeLogo, showcaseLogoMotion } from "../logo-showcase.mjs";

export const LOGO_HOLD = 6;

// Runde 10b (Marc: Hinweis unten, „mehr breathing room … überdeckt das Logo nicht“): unsichtbare Einpass-Marken lassen beim
// Einpassen Platz für den Hinweis über der Steuerleiste. Runde 11 (Marc 16.12.2026: „nicht ganz vertikal zentriert im
// Canvas, das stört“): die Reserve liegt je zur Hälfte über und unter dem Logo; es bleibt gleich groß, sitzt mittig und
// hält unten trotzdem Abstand zum Hinweis.
export const NOTE_ROOM = 0.34;
const withRoom = (pts) => {
  let lo = Infinity, hi = -Infinity, cx = 0;
  for (const p of pts) { if (p[1] < lo) lo = p[1]; if (p[1] > hi) hi = p[1]; cx += p[0]; }
  cx /= pts.length;
  return [...pts.map((p) => [p[0], p[1], p[2] || 0]), [cx, lo - NOTE_ROOM / 2, 0], [cx, hi + NOTE_ROOM / 2, 0]];
};

export async function prepareShowLogo(id, n, ref = null) {
  const logo = (await loadShowcase()).find((l) => l.id === id);
  if (!logo) throw new Error(`Show-Logo ${id} fehlt in showcase-logos.json`);
  return (caption) => {
    const lit = decodeLogo(logo), k = lit.length, motion = showcaseLogoMotion(logo.id, lit);
    const reserve = Array.from({ length: Math.max(0, n - k) }, (_, i) => { const q = lit[(i * 7) % k]; return [q[0], q[1], -0.45 - 0.04 * (i % 3), 0, 0, 0]; });
    const beat = {
      pts: [...lit, ...reserve], caption, realLogo: logo.label, logoId: logo.id, logoRef: ref,
      fitPts: withRoom(motion ? motion.fitPts : lit),
      live: motion
        ? (p, j, t, o) => { if (j >= k) { o[3] = 0; return; } motion.live(p, j, t, o); }
        : (_, j, __, o) => { if (j >= k) o[3] = 0; },
    };
    // wie früher im Schaufenster (SHOWCASE_HOLD): bei Standardtempo etwa 3 s Stand, damit Logo und Hinweis gelesen werden
    beat.hold = motion ? motion.hold : LOGO_HOLD;
    if (motion) beat.clock = "authored";
    return { beats: [beat] };
  };
}
