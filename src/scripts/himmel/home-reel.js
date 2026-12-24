import { withTexts } from '../../i18n/ui-parts.mjs';

// Shots use the original scene clock, without the configurator's arrival,
// braking or dwell. Each range is [act, in, out, seconds on screen].
// Only join acts that already share a pose. Give transformations time to read.
const shot = (build, n, ...ranges) => ({ build, n, ranges });
export const HOME_REEL = {
  feuerwerk: shot('fireworkFinale', 480, [0, 0.04, 2.45, 1.77], [1, 0, 1.95, 1.38]),
  logo: shot('showclip:fs-logo:swing', 300, [0, 0.7, 7, 2.37]),
  phoenix: shot('phoenixStory', 800, [0, 0.6, 6.2, 2.41]),
  gt: shot('grandTourer', 700, [0, 0.6, 5.3, 1.87]),
  fledermaeuse: shot('catalog:fledermaeuse:ODYSSEY:kultur', 360, [1, 0.65, 4.1, 1.68]),
  bokkenrijders: shot('bokkenrijdersStory', 600, [0, 2.35, 4, 0.8], [1, 0, 5.1, 1.29], [2, 0, 3.1, 1.06]),
  astronaut: shot('astronautStory', 600, [0, 2.6, 8.6, 2.14]),
  satellit: shot('satellite3d', 560, [0, 0.6, 6.5, 1.89]),
  galaxie: shot('showclip:fs-galaxie', 300, [0, 0.4, 7.3, 1.87]),
  sprung: shot('diveStory', 440, [1, 1.12, 7.3, 2.13]),
  delfin: shot('showclip:st-delfin-qualle', 702, [0, 2, 9.2, 2.17]),
  krake: shot('octopusStory', 540, [3, 0.25, 8.4, 2.27]),
  wal: shot('showclip:st-wal', 702, [0, 1.8, 6, 1.89]),
  elphi: shot('elphiPlus', 420, [1, 6.3, 10.1, 1.75]),
  schall: shot('soundFieldStory', 640, [2, 0.5, 5.8, 1.95]),
  // The face only resolves after 4.2s of source time. Hold its gaze and
  // cut just before the LED wall switches to the scrolling text.
  display: shot('showclip:fs-led-321', 300, [0, 0.53, 3.44, 1.86], [0, 3.44, 4.22, 0.34], [0, 4.22, 8.44, 2.74]),
  auge: shot('showclip:fe-auge', 220, [0, 5.25, 14.25, 2.29]),
  biene: shot('catalog:biene:ODYSSEY:festival', 360, [1, 0.22, 3.35, 1.77]),
  hund: shot('catalog:hund:ODYSSEY:festival', 440, [1, 0.55, 6.5, 2.31]),
  torte: shot('cakeNumberStory', 440, [0, 1.85, 3.4, 0.82], [1, 0, 5.1, 1.26], [2, 0, 1.65, 0.94]),
  konfetti: shot('catalog:konfetti:ODYSSEY:silvester', 350, [1, 0, 3.1, 1.51]),
  weinglas: shot('wineGlassStory', 600, [0, 2.8, 9.7, 2.24]),
  dampflok: shot('steamTrainStory', 600, [0, 2, 8.4, 2.07]),
  schloss: shot('castleStory', 660, [2, 0, 5.9, 2.14]),
  augen: shot('showclip:fs-eulenaugen', 300, [0, 0, 3.9, 1.64]),
  drache: shot('dragonHead', 480, [3, 0.12, 5.95, 2.25]),
  taube: shot('catalog:taube:ODYSSEY:hochzeit', 380, [1, 0.15, 3.5, 1.84]),
  rentier: shot('reindeerLeapStory', 700, [0, 3.38, 6.58, 1.94]),
  kuppel: shot('starDomeStory', 600, [0, 3.1, 11.6, 2.14]),
  countdown: shot('countdownStory', 600, [0, 0, 7.8, 2.59], [1, 0, 5.7, 1.67]),
};

const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);

// A diagonal wave passes through the actual points. Only switch geometry
// in the dark. Keep moving throughout both edges of the cut.
export function sweep(t, remaining, position) {
  return smooth((t - 0.15 * position) / 0.14) * smooth((remaining - 0.14 * (1 - position)) / 0.13);
}

export function cutShot({ ranges }, beats, { fade = true } = {}) {
  let duration = 0;
  const parts = ranges.map(([index, from, to, seconds]) => {
    const beat = beats[index];
    if (!beat?.live) throw new Error('Reel: kein bewegtes Bild für Akt ' + index);
    const start = duration;
    duration += seconds;
    return { beat, start, end: duration, from, rate: (to - from) / seconds };
  });
  const pts = parts.reduce((longest, { beat }) => beat.pts.length > longest.length ? beat.pts : longest, []);
  let lastTime, current, local;
  function pose(j, t, out) {
    if (t !== lastTime) {
      lastTime = t;
      current = parts.find(part => t < part.end) ?? parts.at(-1);
      local = current.from + (t - current.start) * current.rate;
    }
    const p = current.beat.pts[j];
    if (!p) { out[3] = 0; return; }
    out[0] = p[0]; out[1] = p[1]; out[2] = p[2] || 0; out[3] = 1;
    out[4] = p[3]; out[5] = p[4]; out[6] = p[5];
    current.beat.live(p, j, local, out);
  }

  // Fit the action in this cut, not the unplayed approach, exit or dark
  // reserves. One fixed camera across a whole transformation.
  const fitPts = [], out = [];
  let low = Infinity, high = -Infinity;
  for (let frame = 0; frame <= 12; frame++) {
    for (let j = 0; j < pts.length; j++) {
      pose(j, duration * frame / 12, out);
      if (out[3] < 0.05 || j >= current.beat.fitCount) continue;
      fitPts.push([out[0], out[1], out[2]]);
      const d = out[0] - 0.38 * out[1];
      low = Math.min(low, d); high = Math.max(high, d);
    }
  }
  if (!(high > low)) throw new Error('Reel: leeres Zeitfenster');
  // If a download misses the cut, keep moving inside the selected window.
  // Match the source clock and its speed exactly at the start of the stretch.
  let slowFrom = duration;
  const cut = {
    original: parts.some(({ beat }) => beat.original),
    pts, fitPts, hold: duration, rate: 1, stillAt: 0, drones: parts[0].beat.drones ?? pts.length,
    // Continue a single take on its source clock during a live handover.
    ...(!fade && parts.length === 1 ? {
      continueAt(j, elapsed, out) { pose(j, duration + elapsed, out); },
    } : {}),
    defer(t) {
      slowFrom = Math.min(slowFrom, t);
      cut.hold += 0.5;
    },
    live(_p, j, t, o) {
      const dt = t - slowFrom;
      const source = dt <= 0 ? t : slowFrom + dt * (duration - slowFrom) / (duration - slowFrom + dt);
      pose(j, source, o);
      if (!fade) return;
      const u = Math.max(0, Math.min(1, (o[0] - 0.38 * o[1] - low) / (high - low)));
      o[3] *= sweep(t, cut.hold - t, u);
    },
  };
  return cut;
}

// Same gaze and blink as the Essen hero. The aperture and eyelid are
// calculated once per frame on the original 220-point LED grid.
async function eyeBeat() {
  const [{ loadClip, clipBeat }, { createEssenEffect }] = await Promise.all([
    import('../scenes/showclip.js'), import('../show-essen-reel.mjs'),
  ]);
  const clip = await loadClip('fe-auge');
  const beat = clipBeat(clip, clip.K);
  const effect = createEssenEffect(clip);
  const frame = new Float32Array(clip.K * 6);
  let lastTime;
  return { ...beat, live(p, j, t, o) {
    if (t !== lastTime) {
      lastTime = t;
      effect(t, frame);
    }
    const i = j * 6;
    o[3] = frame[i + 5];
    o[4] = frame[i + 2]; o[5] = frame[i + 3]; o[6] = frame[i + 4];
  } };
}

export async function buildShot(shot, options) {
  if (shot.build === 'showclip:fe-auge') return cutShot(shot, [await eyeBeat()], options);
  const { prepareScene } = await withTexts('ui:szenen', () => import('../scenes/index.js'));
  const build = await prepareScene({ build: shot.build, caption: '' }, shot.n);
  return cutShot(shot, (await build()).beats, options);
}
