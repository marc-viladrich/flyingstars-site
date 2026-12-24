// Runde 14 (Marc und Moritz, 21.11.2026): Formationen aus dem Show-Konfigurator im Seitenkopf einer Anlass-Seite, statt des
// Showreels (landingHero mit `show:` statt `video:`). Dieselbe Engine und derselbe Ablauf-Baukasten wie der
// Konfigurator-Teaser (show-field.js, reel-stream.js), ohne Wireframe. Die Motive kommen fertig aufgelöst aus dem HTML
// (src/lib/hero-shots.mjs), damit der Seitenkopf weder Motivlisten noch Texte des Konfigurators lädt. Die Ecke links oben nennt die Art der
// Show wie im Konfigurator („2D“, „3D“, „3D+“), damit die Steigerung 2D → 3D lesbar wird.
// Laden und Anzeigen (LandingHero.astro): bis das erste Bild fliegt, steht das Standbild im Rahmen (kein leerer Rahmen);
// bei reduzierter Bewegung, globaler Pause beim Laden oder ohne JavaScript bleibt das Standbild. Außerhalb des Bildes und
// bei verstecktem Tab zeichnet die Engine nicht (show-field.js).
import { t as message } from "../i18n/ui.mjs";
import { createField } from "./show-field.js";
import { buildSequence } from "./show-scenes.js";
import { rankOf } from "./show-tempo.js";
import { idle, openParts, REEL_CLOUD } from "./reel-stream.js";

/** Tempo gegenüber der Konfigurator-Vorschau: ruhiger als der Teaser (3,4×), ein Hochzeits-Seitenkopf erzählt, er zählt nicht auf. */
export const HERO_RATE = 2.2;
/** Runde 15 (Marc: „zu klein“): das Motiv füllt den Rahmen weiter als im Teaser (0,82), Rand bleibt für Eigenbewegung. */
export const HERO_ZOOM = 0.94;
/** Art der Show je Fassung, dieselben Wörter wie die Pills „Art der Show“ im Konfigurator. */
const ART = { SPARK: "preise.art.2d", HORIZON: "preise.art.3d", ODYSSEY: "preise.art.story" };

/** Baut die Bilder eines Eintrags aus heroShots(). Jede Stufe hat ihren eigenen Bildausschnitt (frame); die lebendige Wolke
 * steht nur vor dem ersten Bild eines Motivs. */
export async function shotBeats({ id, occasion, segment, step, n, pkg, tint, version, beats: which }, zoom = HERO_ZOOM) {
  const { beats } = await buildSequence([{ id, label: "", tiers: { [pkg]: { ...version, caption: "", minDrones: 0 } } }], pkg, n, tint, occasion);
  const all = beats.filter((b) => !b.interlude), pick = which ? which.map((i) => all.at(i)) : all;
  const framed = pick.map((b, i) => ({ ...b, frame: `${b.frame ?? ""}#${step}`, segment, zoom, cloud: step === 0 && i === 0, drones: n, reel: { pkg, n } }));
  for (const b of framed) rankOf(b); // Lichtlauf vor dem Anzeigen rechnen (O(n²))
  return framed;
}

/** Startet die Show im Rahmen root ([data-lh-show], Ablauf im Attribut). */
export async function initHeroShow(root) {
  if (root.dataset.lhShowReady) return;
  root.dataset.lhShowReady = "true";
  const shots = JSON.parse(root.dataset.lhShots);
  const canvas = root.querySelector("[data-lh-field]"), art = root.querySelector("[data-lh-art]");
  let shown = "", reelPlayback;
  const label = (beat) => {
    const key = ART[beat?.reel?.pkg];
    if (!key || key === shown) return;
    shown = key;
    art.textContent = message(key);
  };
  // Die Ecke wechselt, wenn das neue Bild sich formt (60 % des Anflugs), nicht beim Abflug: sonst stand „3D+“ noch über dem
  // Herztunnel. onTick kommt je gezeichnetem Bild; die Dauer des Anflugs steht am Canvas (show-field.js, data-flight).
  const onTick = (tl) => {
    if (!tl) return;
    const b = tl.beats[tl.beat], flight = Number(canvas.dataset.flight) || 0, total = flight + (b.hold ?? 2.2);
    if (tl.frac * total >= flight * 0.6) label(b);
  };
  // oben Platz für die Ecken-Beschriftung, unten nur ein schmaler Rand: am Handy ist der Rahmen flach, das Motiv soll ihn füllen
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const field = createField(canvas, { onTick, onBeat: (k) => reelPlayback?.advance(k), ...REEL_CLOUD, fitProjected: true, view: () => ({ top: rem() * 1.5, bottom: rem() * 0.5 }) });
  field.setRate(HERO_RATE);
  reelPlayback = await openParts(field, shots.map((shot) => async () => { await idle(); return shotBeats(shot); }));
  const { scene } = reelPlayback;
  field.show(scene, 300, 1, { at: 0, cloud: true });
  label(scene.beats[0]);
  // erst jetzt über das Standbild blenden: die ersten Drohnen fliegen schon ein
  requestAnimationFrame(() => root.classList.add("is-live"));
}
