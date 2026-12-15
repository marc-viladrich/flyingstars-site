// Echte Logos aus FlyingStars-Shows als Motive im Konfigurator (15.12.2026, ersetzt den Logo-Modus): Bauname „showlogo:<id>“.
// Punkte, Farben und Bewegung wie bisher im Schaufenster (logo-showcase.mjs, PUMA-Sprung aus puma-jump.mjs); überzählige
// Drohnen warten dunkel hinter dem Logo. Das Bild trägt `realLogo` (Name), daran hängen Vignette und Hinweis im Konfigurator,
// und show-scenes.js färbt seine weißen Punkte nicht in die Farbe der Art um (es sind die echten Logofarben).
import { loadShowcase, decodeLogo, showcaseLogoMotion } from "../logo-showcase.mjs";

export const LOGO_HOLD = 6;

export async function prepareShowLogo(id, n) {
  const logo = (await loadShowcase()).find((l) => l.id === id);
  if (!logo) throw new Error(`Show-Logo ${id} fehlt in showcase-logos.json`);
  return (caption) => {
    const lit = decodeLogo(logo), k = lit.length, motion = showcaseLogoMotion(logo.id, lit);
    const reserve = Array.from({ length: Math.max(0, n - k) }, (_, i) => { const q = lit[(i * 7) % k]; return [q[0], q[1], -0.45 - 0.04 * (i % 3), 0, 0, 0]; });
    const beat = {
      pts: [...lit, ...reserve], caption, realLogo: logo.label, logoId: logo.id,
      fitPts: motion ? motion.fitPts : lit,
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
