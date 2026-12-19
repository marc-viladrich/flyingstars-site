// #warum-drohnen: animierte Ausschnitte aus dem Konfigurator und den Shows.
// Der Seitenschwarm startet das Feuerwerk mit 300 aufsteigenden Funken.
// Indoor, Nachhaltigkeit und das Formular behalten ihre eigenen Flugübergänge.
import { HOME_REEL, buildShot } from "./home-reel.js";
import { LED_CLIP, LED_DURATION } from "./led-display.js";
import { createField } from "../show-field.js";
import { steadyClock, yaw } from "../show-motion.js";
import { rankOf } from "../show-tempo.js";


/** Tempo der Show-Uhr bei der Blüte (wie bisher). */
const RATE = 1.25;
/** Tempo der Show-Uhr in jedem Übergang (Wolke, Flug). Runde 4: 4,2 statt 2,4, und kein Wechsel länger als 0,6 s (ein
 *  weiter Weg läuft entsprechend schneller): Wechsel in etwa 0,5–0,6 s statt 0,6–1,2 s. */
const FLIGHT = 4.2, FLIGHT_MAX = 0.6;
/** Geschichten: je Akt etwa 1,3 s Standzeit, mindestens 2-fach. */
const STORY_RATE = 2, STORY_BEAT = 1.3;
export const N = 300;
const O = (build, extra = {}) => ({ build, pkg: "ODYSSEY", n: N, ...extra });
/** Indoor-Reihe (scenes/indoor.js): bis 50 Drohnen, einfache Motive, in fester Runde. */
const NI = 50;
// Runde 6 (Marc: „die Wechsel bzw. die Anzahl und Art der Formen sollten schneller rotieren“): zehn Motive, flach und
// räumlich im Wechsel, je 1,4 s Standzeit (vorher sechs à 2 s).
// Runde 10 (Marc, 20.11.2026: Indoor ist meist ein Business-Event, „mehr solche geometrischen Formen“): Herz, Gesicht,
// Initialen und Ring raus, Würfel, Formen-Morph, Raster, Tetraeder und liegende Acht dazu; flach und räumlich im Wechsel.
// Motive mit eigener Handlung stehen länger (Sekunden): die Formen laufen durch vier Gestalten, der Wellenring braucht Zeit.
const I = (key, hold = 1.4) => ({ build: `indoor:${key}`, pkg: "SPARK", n: NI, hold, rate: 1 });
const INDOOR_ROW = [["welle"], ["wuerfel", 2.2], ["stern"], ["spirale"], ["formen", 3.4], ["raster", 2.4], ["diamant"], ["tetraeder", 2.0], ["noten"], ["lissajous", 2.4], ["krone"]];
const INDOOR = Object.fromEntries(INDOOR_ROW.map(([k, hold]) => [k, { kind: "indoor", tags: [], steps: [I(k, hold)] }]));

/** Nachhaltigkeit auf der Startseite (Runde 14, scenes/eco.js): die drei Figuren der früheren Scrollstory (Schallwelle,
 *  geparkte Flotte, Blitz) in fester Runde, 120 Drohnen wie die Scrollstory auf schmalen Bildschirmen. Die Schallwelle
 *  steht länger, sie ist die Hauptaussage („Kein Knall“). */
const NE = 120;
const E = (key, hold) => ({ build: `eco:${key}`, pkg: "SPARK", n: NE, hold, rate: 1 });
const ECO_ROW = [["schall", 3.2], ["flotte", 2.6], ["blitz", 2.4]];
const ECO = Object.fromEntries(ECO_ROW.map(([k, hold]) => [k, { kind: "eco", tags: [], steps: [E(k, hold)] }]));

/** Himmelsfenster über dem Anfrageformular bei der Art 3D+ (Formular Runde 7, Marc 03.12.2026: „statt nur des Torus 2–3
 *  zusammenhängende Motive in Schleife mit Dramaturgie … z. B. Zusammenbau/Zerfall des Roboters oder der Weihnachtsbaum“,
 *  „ganz klein, im bestehenden Himmelsfenster“). Der Schwarm kommt als Torus des Pakets (Übergabebild wie die Blüte oben),
 *  dann in fester Runde: der kleine Roboter erwacht und zerlegt sich zum Greifarm, der ein Modul einsetzt (robotGripperStory,
 *  ab 400 Drohnen, die 100 zusätzlichen steigen dunkel von unten auf), der Lichterbaum (Flocke → räumlich → Baum → sein
 *  Stern wächst, snowTreeStarStory) und wieder der Torus. Dieselben Geschichten und Übergänge wie im Konfigurator; zwischen
 *  den Stücken die lebendige Wolke. Keine Beschriftung. Reduzierte Bewegung und Pause: der Torus steht (schwarm.ts). */
const FORM_PIECES = {
  roboter: { kind: "story", tags: [], steps: [O("robotGripperStory", { n: 400, story: 11 })] },
  baum: { kind: "story", tags: [], steps: [O("snowTreeStarStory", { story: 10 })] },
  torus: { kind: "raum", tags: [], steps: [O("torus3d", { swing: 0, rate: 1, hold: 3.2 })] },
};

// Das frontale LED-Display spielt nur Gesicht und Laufschrift. light 1.3 hebt das dunkle Violett im kleinen Fenster an.
const LED_PIECES = {
  display: { kind: "story", tags: [], steps: [{ build: `showclip:${LED_CLIP}`, pkg: "ODYSSEY", n: N, swing: 0, rate: 1, hold: LED_DURATION }] },
};

/** Varianten: Startseite (Übergabe vom Himmel-Schwarm), Indoor-Seite (eigene Bühne in #unterschied), Nachhaltigkeit der
 *  Startseite (eigene Bühne in #nachhaltigkeit) und das Himmelsfenster des Anfrageformulars (Übergabe wie die Startseite;
 *  bleed: das Canvas deckt genau das Fenster, Innenabstand des Fensters um das Bild, nichts ragt über seinen Rand). */
const VARIANTS = {
  form: { n: N, pieces: FORM_PIECES, first: ["roboter", "baum", "torus"], fill: 0.92, light: 1, cloud: { cloudTime: 0.45, cloudSpread: 0.45 }, bleed: { x: 20, top: 18, bottom: 17 } },
  led: { n: N, pieces: LED_PIECES, first: ["display"], fill: 0.92, light: 1.3, cloud: { cloudTime: 0.45, cloudSpread: 0.45 }, bleed: { x: 20, top: 18, bottom: 17 }, handover: "first" },
  himmel: { n: N, pieces: HOME_REEL, first: Object.keys(HOME_REEL), reel: true, fill: 0.95, light: 1 },
  indoor: { n: NI, pieces: INDOOR, first: Object.keys(INDOOR), fill: 0.9, light: 1.6, cloud: { cloudTime: 0.4, cloudSpread: 0.45 } },
  eco: { n: NE, pieces: ECO, first: Object.keys(ECO), fill: 0.9, light: 1.3, cloud: { cloudTime: 0.45, cloudSpread: 0.5 } },
};
/** Varianten mit eigener Bühne (ohne Schwarm, Canvas per CSS in der Bühne): data-folge an der Bühne. */
const STAGED = new Set(["indoor", "eco"]);

/** Ein eigener Task, wenn der Browser Luft hat (Safari kennt requestIdleCallback nicht: setTimeout). */
const idle = (timeout = 1200) => new Promise((res) => (typeof requestIdleCallback === "function" ? requestIdleCallback(() => res(), { timeout }) : setTimeout(res, 40)));

/** Legt ein Bild auf eine neue Uhr: Eigenbewegung (b.steady.raw aus show-scenes.js) läuft hold Sekunden Show-Uhr lang,
 *  sanft an und aus (steadyClock, keine Finten); swing schwenkt das Bild dabei einmal von −swing nach +swing um die
 *  Hochachse durch seine Mitte. Bei t ≤ 0 steht es bei −swing: Dorthin fliegen die Drohnen an, es gibt keinen Sprung. */
function restage(b, swing, hold) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const p of b.fitPts ?? b.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); z0 = Math.min(z0, p[2] || 0); z1 = Math.max(z1, p[2] || 0); }
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, motion = Math.max(0.6, hold);
  const clock = steadyClock(motion, { from: b.steady?.from ?? 0 }), turn = steadyClock(motion);
  const raw = b.steady?.raw, light = b.steady ? null : b.live;
  if (!raw && !light && !swing) return;
  b.live = (p, j, t, o) => {
    if (raw) raw(p, j, clock(t), o); else if (light) light(p, j, t, o);
    if (swing) yaw(o, swing * ((2 * turn(t)) / motion - 1), cx, cz);
  };
  b.hold = clock.hold; b.restaged = true;
}
/** Wie show-scenes.js steady(): ein bewegtes Bild läuft auf steadyClock (für die Indoor-Motive, die ohne buildSequence
 *  entstehen). */
function steadyBeat(b) {
  const own = b.live; if (!own) return b;
  b.steady = { raw: own, from: 0 };
  return b;
}

/**
 * Bühne in canvas. burst: die Punkte der Feuerwerksblüte [x, y, z, r, g, b] (dieselben wie im Himmel-Schwarm).
 * Gibt { ready, place, canEnter, enter, start, peek, play, leave, hide, radius } zurück (siehe unten).
 * variant "indoor": eigene Bühne ohne Schwarm; das Canvas liegt per CSS in seiner Bühne (siehe mountFolge()).
 * @param {HTMLCanvasElement} canvas
 * order: eigene Reihenfolge der Stücke ohne Auftakt (Prüfwerkzeuge, Kontaktbögen).
 * @param {{ locale?: string, burst?: number[][], variant?: "himmel" | "indoor" | "eco" | "form" | "led", order?: string[], buildShow?: (step: {build: string, pkg: string, n: number, whole?: boolean}) => Promise<object[]> }} [opts]
 */
export function createFolge(canvas, { burst = [], variant = "himmel", order = null, buildShow } = {}) {
  const V = VARIANTS[variant] ?? VARIANTS.himmel, NV = V.n, PIECE = V.pieces;
  // Hinzukommende Drohnen warten unter dem Bild (Anzeigeeinheiten, das Bild reicht bis etwa ±0,75 · size), über die Breite
  // verteilt, als lockerer Schwarm; dank joinLate fliegen sie dunkel und leuchten erst an ihrem Platz auf
  let size = 1;
  const hash = (x) => { const s = Math.sin(x * 12.9898 + 78.233) * 43758.5453; return s - Math.floor(s); };
  const below = (i, out) => { const r = hash(i + 0.5); out[0] = (hash(i) - 0.5) * 2.1 * size; out[1] = -(1.0 + 0.7 * r * r) * size; out[2] = (hash(i + 0.25) - 0.5) * 0.5 * size; return out; };

  /** Fertige Stücke ({ beats, loopTo }), die als Nächstes spielen. */
  const ready = [];
  let scene = null, seg = 0, swapping = false, playing = false, building = null;
  const field = createField(canvas, {
    ...V.cloud, balanceLights: V.reel, playFromStart: V.reel, fitProjected: V.reel, outside: below,
    flightRate: FLIGHT, flightMax: FLIGHT_MAX, joinLate: true, lightScale: V.light,
    onBeat: (k, b) => field?.setRate(b.rate ?? RATE),
    onTick: advance,
  });
  function advance(tl) {
    if (!playing || swapping || !tl || tl.beats !== scene?.beats) return;
    if (!ready.length) {
      // Bei langsamem Netz den Schnitt verschieben, bevor das Bild erlischt.
      const current = tl.beats[tl.beat];
      if (V.reel && (1 - tl.frac) * current.hold < 0.4) {
        current.defer(tl.frac * current.hold);
        if (!building) prepare();
      }
      return;
    }
    if (tl.beat === tl.beats.length - 1 && tl.frac >= (V.reel ? 1 : 0.97)) {
      swapping = true;
      scene = ready.shift();
      showScene(scene, V.reel ? { instant: true } : { cloud: true });
      swapping = false;
      prepare();
    }
  }
  // Startseite: Pause und reduzierte Bewegung steuert der Himmel-Schwarm (er zeigt dann ein stehendes Bild). Indoor: das
  // Feld selbst (Pause-Taste, reduzierte Bewegung → das Motiv steht).
  field.setMotionIndependent(variant === "himmel");
  field.setRate(RATE);
  field.setPaused(true);

  /** Ein Schritt als Bilder in der Paketfarbe, mit Tempo je Bild (onBeat → setRate) und gegebenenfalls Schwenk. */
  async function beatsOf(step, cloud) {
    const { build, pkg, n } = step;
    let all;
    if (build.startsWith("indoor:")) {
      const { indoorScene } = await import("../scenes/indoor.js");
      all = indoorScene(build.slice(7), n).beats.map(steadyBeat);
    } else if (build.startsWith("eco:")) {
      const { ecoScene } = await import("../scenes/eco.js");
      all = ecoScene(build.slice(4), n).beats.map(steadyBeat);
    } else {
      if (!buildShow) throw new Error('Für die Himmel-Folge fehlt der Szenenlader');
      all = await buildShow(step);
    }
    const s = seg++;
    const beats = all.filter((b) => !b.interlude).slice(step.from ?? 0, step.to);
    const total = beats.reduce((sum, b) => sum + (b.hold ?? 2.2), 0);
    const storyRate = Math.max(STORY_RATE, total / (step.story ?? STORY_BEAT * beats.length + 1));
    return beats.map((b, i) => {
      let rate = storyRate;
      const last = i === beats.length - 1;
      if (last && step.rate) { rate = step.rate; restage(b, step.swing ?? 0, step.hold * rate); }
      return { ...b, segment: s, drones: n, rate, cloud: i === 0 ? cloud : Array.isArray(b.cloud) ? b.cloud : false };
    });
  }

  if (order && (!order.length || order.some(id => !Object.hasOwn(PIECE,id)))) throw Error('Ungültige Showfolge');
  const queue = [...(order ?? V.first)];
  async function buildPiece(id) {
    const piece = PIECE[id];
    if (V.reel) {
      // Der Auftakt wird schon beim Annähern geladen. Ein langes Idle-Limit
      // würde ihn während des Scrollens um bis zu 1,2 Sekunden verzögern.
      if (id !== "feuerwerk") await idle(160);
      const cut = await buildShot(piece);
      return { id, beats: [cut] };
    }
    const beats = [];
    for (const [i, step] of piece.steps.entries()) {
      await idle();
      beats.push(...await beatsOf(step, i === 0)); // im ersten Schritt Wolke, danach Verwandlung (Flug, dieselben Drohnen)
    }
    for (const b of beats) { await idle(); rankOf(b); }
    return { beats, loopTo: beats.length - 1, id };
  }
  /** Vorrat auffüllen: ein Stück, solange die Bühne nicht spielt, zwei, wenn sie spielt. */
  function prepare() {
    if (building || ready.length >= (playing ? 2 : 1)) return building;
    building = (async () => {
      let built = false;
      for (let tries = 0; tries < 4 && !built; tries++) {
        const id = queue.shift();
        queue.push(id);
        try {
          ready.push(await buildPiece(id));
          built = true;
        } catch (e) { console.warn("Show-Folge:", id, e); }
      }
      building = null;
      // nach vier Fehlschlägen (Netz weg, Fehler im Motiv) nicht sofort weiter versuchen, sonst läuft das endlos
      if (built && ready.length < (playing ? 2 : 1)) prepare();
    })();
    return building;
  }
  const burstBeat = () => ({ pts: burst, segment: -1, drones: NV, hold: 1.1, rate: RATE });

  /** Zoom je Motiv: Das Feld passt jedes Bild in ein festes Querformat (±1,15 × ±0,75 · S); auf der hohen Bühne hier füllen
   *  hohe Motive damit nur zwei Drittel der Höhe. Darum je Motiv so weit vergrößern, dass es die Bühne in Breite oder Höhe
   *  zu fill füllt. Bei Bildern mit eigener Uhr (restage) wird gemessen, wohin sie sich in ihrer Standzeit wirklich bewegen
   *  (Eigenbewegung und Schwenk an neun Zeitpunkten), um die Mitte, die das Feld für das Motiv nimmt. */
  function zoomAll(beats) {
    const W = frame.w, H = frame.h, S = Math.min(W * 0.36, H * (W < 600 ? 0.38 : 0.6)), segs = new Map(), o = [0, 0, 0, 1];
    for (const b of beats) { const k = b.segment ?? 0; if (!segs.has(k)) segs.set(k, []); segs.get(k).push(b); }
    for (const list of segs.values()) {
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const b of list) for (const p of b.fitPts ?? b.pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      let hw = (x1 - x0) / 2, hh = (y1 - y0) / 2;
      for (const b of list) {
        if (!b.restaged || b.fitPts) continue; // nur Bilder mit eigener Uhr (Schwenk, Riesenrad, Indoor); Geschichten wie bisher
        const span = b.hold ?? 2.2;
        for (let s = 0; s <= 8; s++) {
          const t = (span * s) / 8;
          b.pts.forEach((p, j) => {
            o[0] = p[0]; o[1] = p[1]; o[2] = p[2] || 0; o[3] = 1; b.live(p, j, t, o);
            if (o[3] < 0.05) return; // dunkle Reserve zählt nicht
            hw = Math.max(hw, Math.abs(o[0] - cx)); hh = Math.max(hh, Math.abs(o[1] - cy));
          });
        }
      }
      hw = Math.max(hw, 1e-6); hh = Math.max(hh, 1e-6);
      const fw = Math.max((x1 - x0) / 2, 1e-6), fh = Math.max((y1 - y0) / 2, 1e-6);
      // gewünschte Pixel je Einheit, und was das Feld ohne Zoom gäbe (fit() in show-field.js)
      // eigenes fill eines Motivs (scenes/eco.js: Blitz) geht vor dem der Variante
      const fill = list.find((b) => b.fill)?.fill ?? V.fill;
      const want = fill * Math.min(box.w / 2 / hw, box.h / 2 / hh), live = list.some((b) => b.live) ? 0.9 : 1;
      const base = (live / Math.max(fw / 1.15, fh / 0.75)) * size * S;
      for (const b of list) b.zoom = want / base;
    }
  }
  const showScene = (s, opts) => {
    if (V.reel) field.relayout();
    if (V.reel) {
      const margin = (1 - V.fill * box.h / frame.h) / 2;
      s.beats[0].area = { top: margin, bottom: 1 - margin, width: V.fill * box.w / frame.w, maxZoom: 2 };
    } else zoomAll(s.beats);
    canvas.dataset.piece = s.id ?? "";
    field.show(s, NV, size, opts);
  };

  /** Canvas in Seitenkoordinaten: das Bild füllt box, das Canvas reicht darüber hinaus (aufsteigende Drohnen unter dem Bild),
   *  aber nie über den Fensterrand. Die Feldmitte liegt in der Canvas-Mitte, darum ringsum symmetrische Ränder.
   *  Indoor: box in Koordinaten der Bühne (0, 0, Breite, Höhe); Lage und Größe des Canvas stehen im CSS. */
  let frame = { x: 0, y: 0, w: 0, h: 0 }, box = { x: 0, y: 0, w: 1, h: 1 };
  let viewportWidth = 0;
  function place(b, vw) {
    const staged = STAGED.has(variant);
    if (!staged) {
      vw ??= document.documentElement.clientWidth;
      if (viewportWidth === vw && box.x === b.x && box.y === b.y && box.w === b.w && box.h === b.h) return frame;
      viewportWidth = vw;
    }
    box = b;
    if (staged) {
      // Bühnenkoordinaten; Lage und Größe des Canvas stehen im CSS der Komponente (--stage-bleed ringsum symmetrisch, die
      // Feldmitte ist die Canvas- und damit die Bühnenmitte)
      frame = { x: canvas.offsetLeft, y: canvas.offsetTop, w: canvas.offsetWidth, h: canvas.offsetHeight };
    } else {
      const bl = V.bleed;
      const mx = bl ? bl.x : Math.max(0, Math.min(80, box.x, vw - box.x - box.w)), my = Math.round(Math.min(240, box.h * 0.6));
      frame = bl ? { x: Math.round(box.x - bl.x), y: Math.round(box.y - bl.top), w: Math.round(box.w + 2 * bl.x), h: Math.round(box.h + bl.top + bl.bottom) }
        : { x: Math.round(box.x - mx), y: Math.round(box.y - my), w: Math.round(box.w + 2 * mx), h: Math.round(box.h + 2 * my) };
      const st = canvas.style;
      st.left = frame.x + "px"; st.top = frame.y + "px"; st.width = frame.w + "px"; st.height = frame.h + "px";
    }
    // Projektion des Feldes (render): S = min(W·0,36, H·0,6); das Bild reicht bis ±1,15 · S · size bzw. ±0,75 · S · size
    const W = frame.w, H = frame.h, narrow = W < 600, S = Math.min(W * 0.36, H * (narrow ? 0.38 : 0.6));
    size = Math.min(box.w / (2.3 * S), box.h / (1.5 * S));
    return frame;
  }

  return {
    /** Das erste Stück ist gebaut. */
    ready: prepare().then(() => { if (!ready.length) throw new Error("Show-Folge: kein Bild"); }),
    place,
    /** Ist das nächste Stück gebaut? (Wer schnell zurückkommt, wartet sonst auf es.) */
    canEnter: () => ready.length > 0,
    /** Für den Anflug die 300 Übergabepunkte und ihre Lichtgröße bereitstellen. */
    enter(b, vw) {
      place(b, vw);
      if (!ready.length) return null;
      if (V.reel) {
        // Der Schwarm erlischt während des Aufstiegs. Das erste Bild liegt
        // bereits auf seiner eigenen Uhr bei null, auch wenn der Tab pausiert.
        scene = ready.shift();
        field.setPaused(true);
        showScene(scene, { instant: true });
        prepare();
        return { pts: this.peek(), radius: field.radius() };
      }
      const first = ready.shift();
      // Übergabe im ersten Bild des Ausschnitts: Platz und Licht kommen aus derselben Abtastung. Das eigene Segment
      // hält die Startzeit bei 0, auch wenn das Feld den Anflug schon vorab für die Übergabe auswertet.
      let hand = burstBeat();
      if (V.handover === "first") {
        const head = first.beats[0];
        hand = { pts: head.pts, fitPts: head.fitPts, live: (p, j, _t, out) => head.live?.(p, j, 0, out), segment: -1, drones: NV, hold: 0.5, rate: 1 };
        first.beats[0] = { ...head, cloud: false };
      }
      scene = { beats: [hand, ...first.beats], loopTo: first.beats.length, id: first.id };
      field.setPaused(true);
      showScene(scene, { instant: true, at: 0 });
      prepare();
      return { pts: this.peek(), radius: field.radius() };
    },
    /** Indoor: ohne Schwarm. Die Drohnen steigen dunkel von unten auf und bilden das erste Motiv (bei reduzierter Bewegung
     *  oder Pause steht es sofort). */
    start(b) {
      place(b);
      if (!ready.length) return false;
      const first = ready.shift();
      scene = first;
      playing = true; field.setPaused(false);
      showScene(scene, { cloud: true });
      prepare();
      return true;
    },
    /** Lage, Licht und Farbe der Drohnen in Seitenkoordinaten: [x, y, Licht, r, g, b]. */
    peek: () => field.drones(NV).map(([x, y, a, r, g, b]) => [x + frame.x, y + frame.y, a, r, g, b]),
    /** Übergabe: die Bühne spielt (und baut ihren Vorrat auf zwei Stücke aus). */
    play() { playing = true; canvas.style.visibility = "visible"; field.setPaused(false); prepare(); },
    /** Rückgabe an den Schwarm: friert ein, versteckt sich, gibt die Drohnen zurück. */
    leave() { const pts = this.peek(); this.hide(); return pts; },
    hide() { playing = false; field.setPaused(true); canvas.style.visibility = "hidden"; },
    get radius() { return field.radius(); },
  };
}

/**
 * Indoor-Reihe bzw. Nachhaltigkeits-Figuren in ihrer Bühne (Sustainability.astro, `data-folge="indoor|eco"`): Canvas darin, Start erst, wenn die Bühne
 * zu einem Drittel im Bild ist; das erste Motiv wird vorher in Leerlauf-Tasks gebaut.
 * @param {HTMLElement} stage
 */
export function mountFolge(stage) {
  const canvas = stage.querySelector("canvas");
  const variant = stage.dataset.folge;
  if (!canvas || stage.dataset.folgeOn || !STAGED.has(variant)) return;
  stage.dataset.folgeOn = "1";
  const f = createFolge(canvas, { variant });
  const boxOf = () => ({ x: 0, y: 0, w: stage.clientWidth, h: stage.clientHeight });
  let started = false;
  f.ready.then(() => {
    f.place(boxOf()); // Canvas schon vor dem Start in seiner Größe, damit das erste Bild nicht im alten Maßstab steht
    const io = new IntersectionObserver((entries) => {
      if (started || !entries.some((e) => e.isIntersecting)) return;
      started = f.start(boxOf());
      if (started) { io.disconnect(); stage.classList.add("is-live"); }
    }, { threshold: 0.33 });
    io.observe(stage);
  }).catch((e) => console.warn("Show-Bühne nicht verfügbar:", e));
  if ("ResizeObserver" in window) new ResizeObserver(() => f.place(boxOf())).observe(stage);
}
