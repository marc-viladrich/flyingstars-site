import { expect, test, type Page } from '@playwright/test';

type Frame = [number, number[], ...unknown[]];
type Trace = Frame[];
type Point = [number, number, number];

// Display units for the time-lapse preview. The margin above flight planning (1.8 / 3)
// covers the flow drift and staggered starts.
const LIMITS = { speed: 2.6, accel: 5.5 };
const MIN_TRIPLES_PER_SECOND = 30; // At least half the requested duration at 60 Hz.

/**
 * Bewusste Impulse (09.12.2026): Bilder, in denen ein Spieler einen Ball schießt (scenes/catalog-3d/sport.js schuss(),
 * scenes/jubilaeum.js). Im Moment des Kontakts geht die Beschleunigung des Balls von 0 auf ihr Maximum und klingt dann ab
 * (drag(): die Geschwindigkeit steigt ab 0 stetig an, kein Sprung in der Position, Tempo bleibt unter der Grenze). Im
 * Bild liest sich das als Schuss: der Fuß trifft, der Ball löst sich und steigt (Bildfolge im Bericht zu
 * fix/physik-spruenge). Erlaubt ist darum genau ein solcher Stoß je Auftritt des Bildes: alle Überschreitungen der
 * Beschleunigungsgrenze innerhalb von `seconds` ab der ersten und höchstens `accel`; die Geschwindigkeitsgrenze gilt
 * unverändert. Erkannt wird das Bild an seiner Bildunterschrift (#cfg-scene, deutsche Fassung).
 */
export const IMPULSES = [
  { caption: 'er schießt', accel: 12, seconds: 0.25 }, // jubilaeum.heShoots (3D+, die Geschichte zum Torschuss)
  { caption: 'Der Spieler schießt, der Ball fliegt mit Drall', accel: 12, seconds: 0.25 }, // showConfigurator.thePlayerShootsTheBallSpinsThroughTheAir
];
type Impulse = (typeof IMPULSES)[number];
type MeasureOptions = { impulses?: Impulse[]; limit?: number };

/**
 * Startet die Aufzeichnung der Show im Konfigurator. Jedes Bild bekommt die Bildunterschrift des laufenden Bildes
 * angehängt (show-field.js ruft onBeat vor dem Eintrag in die Spur), damit measure() die bewussten Impulse zuordnen kann.
 */
export const startTrace = (page: Page) => page.evaluate(() => {
  const scene = document.querySelector('#cfg-scene');
  const trace: unknown[][] = [];
  trace.push = function (...frames: unknown[][]) { for (const f of frames) f.push(scene?.textContent ?? ''); return Array.prototype.push.apply(this, frames); };
  (window as unknown as { __showTrace: unknown[] }).__showTrace = trace;
});

/** Runs in the browser to avoid transferring the full trace. Unit tests supply their own frames. */
export function measureTrace(input?: Trace | MeasureOptions) {
  let trace = Array.isArray(input) ? input : undefined;
  const { impulses = [], limit = Infinity } = Array.isArray(input) ? {} : (input ?? {});
  if (trace === undefined) {
    const source = globalThis as typeof globalThis & { __showTrace?: Trace };
    trace = (source.__showTrace ?? []).slice();
    if (source.__showTrace) source.__showTrace.length = 0; // dieselbe Spur (mit ihrem push) läuft weiter
  }

  let speed = 0, accel = 0, triples = 0, drones = 0;
  const impulse = { accel: 0, seconds: 0, caption: '' };
  let runTag: unknown = null, runStart = NaN;
  const velocity = (from: number[], to: number[], k: number, dt: number): Point => [
    (to[k] - from[k]) / dt,
    (to[k + 1] - from[k + 1]) / dt,
    (to[k + 2] - from[k + 2]) / dt,
  ];
  for (let f = 2; f < trace.length; f++) {
    const [t0, p0] = trace[f - 2], [t1, p1] = trace[f - 1], [t2, p2] = trace[f];
    const tag = trace[f][5];
    if (tag !== runTag) { runTag = tag; runStart = NaN; }
    const d1 = t1 - t0, d2 = t2 - t1;
    if (d1 < 0.012 || d2 < 0.012 || Math.abs(d1 - d2) > 0.002) continue;
    const count = Math.floor(Math.min(p0.length, p1.length, p2.length) / 3);
    if (!count) continue;
    triples++;
    drones = Math.max(drones, count);
    const allowed = typeof tag === 'string' ? impulses.find((i) => i.caption === tag) : undefined;
    for (let k = 0; k < count * 3; k += 3) {
      const a = velocity(p0, p1, k, d1), b = velocity(p1, p2, k, d2);
      speed = Math.max(speed, Math.hypot(...b));
      const ac = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / ((d1 + d2) / 2);
      if (allowed && ac > limit) {
        if (Number.isNaN(runStart)) runStart = t1;
        impulse.accel = Math.max(impulse.accel, ac);
        impulse.seconds = Math.max(impulse.seconds, t1 - runStart);
        impulse.caption = allowed.caption;
        continue;
      }
      accel = Math.max(accel, ac);
    }
  }
  return { speed, accel, triples, drones, impulse };
}

export const measure = (page: Page) => page.evaluate(measureTrace, { impulses: IMPULSES, limit: LIMITS.accel });

export function expectFlyable(result: ReturnType<typeof measureTrace>, label: string, drones: number, seconds: number) {
  test.info().annotations.push({ type: 'measure', description: `${label}: ${JSON.stringify(result)}` });
  expect(result.triples, `${label}: auswertbare Frame-Tripel`).toBeGreaterThanOrEqual(seconds * MIN_TRIPLES_PER_SECOND);
  expect(result.drones, `${label}: Drohnen in der Luft`).toBeGreaterThanOrEqual(drones);
  expect.soft(result.speed, `${label}: speed`).toBeLessThanOrEqual(LIMITS.speed);
  expect.soft(result.accel, `${label}: acceleration`).toBeLessThanOrEqual(LIMITS.accel);
  if (result.impulse.caption) {
    const allowed = IMPULSES.find((i) => i.caption === result.impulse.caption)!;
    expect.soft(result.impulse.accel, `${label}: Stoß „${allowed.caption}“`).toBeLessThanOrEqual(allowed.accel);
    expect.soft(result.impulse.seconds, `${label}: Dauer des Stoßes „${allowed.caption}“`).toBeLessThanOrEqual(allowed.seconds);
  }
}
