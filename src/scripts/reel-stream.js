// Gemeinsamer Ablauf-Lader für den Konfigurator-Teaser (show-teaser.js) und den Seitenkopf der Hochzeitsseite (hero-show.js).
// Ohne Konfigurator-Inhalt, damit der Seitenkopf ihn nicht laden muss.

/** Ein eigener Task, wenn der Browser Luft hat (Safari 18 kennt requestIdleCallback nicht: setTimeout). Der Aufbau des
 * Showreels läuft so in Stücken statt in einem langen Task. */
export const idle = () => new Promise((res) => (typeof requestIdleCallback === "function" ? requestIdleCallback(() => res(), { timeout: 600 }) : setTimeout(res, 16)));

/** Die lebendige Wolke im Showreel: 55 % der Mindestdauer, Bahnen halb so weit ausgestellt. */
export const REEL_CLOUD = { cloudTime: 0.55, cloudSpread: 0.5 };

/** Zwei Abschnitte Vorlauf, damit kurze Logos beim Nachladen nicht warten müssen. parts: je Abschnitt eine Funktion, die
 * seine Bilder baut (bekommt die Bilder davor); joinEnd: optionaler Übergang vom letzten zurück zum ersten Bild. */
export async function openParts(field, parts, joinEnd = async () => undefined) {
  const scene = { beats: await parts[0]() };
  const starts = [0];
  let next = 1, pending = false;
  if (next === parts.length) scene.loopTo = 0;
  const advance = (beat) => {
    if (pending || beat < (starts[next - 2] ?? 0) || next === parts.length) return;
    pending = true;
    parts[next](scene.beats).then(async (beats) => {
      if (!field.isShowing(scene)) { pending = false; return; }
      const complete = next + 1 === parts.length;
      const join = complete && await joinEnd(beats.at(-1), scene.beats[0]);
      if (join) beats.push(join);
      starts.push(scene.beats.length);
      next += 1;
      pending = false;
      field.extend(scene, beats, { complete, joined: Boolean(join) });
      advance(field.beat());
    }).catch(() => {
      // Die Bühne bleibt stehen. Auch nach einem abgebrochenen Netzwechsel kann die Runde weiterlaufen.
      setTimeout(() => {
        pending = false;
        if (field.isShowing(scene)) advance(field.beat());
      }, 1500);
    });
  };
  return { scene, advance };
}
