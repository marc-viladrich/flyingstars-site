import { t as message } from "../../i18n/ui.mjs";
import { prepareCatalogScene } from "./catalog.js";
import { reserve } from "./catalog-beat.js";
import { lightRunCandidate, isLineFormation } from "../show-tempo.js";
import { SANTA_COUNT } from "./formation-budgets.js";
import { GROSS } from "./gross/index.js";
import { compute } from './compute.js';
import { once } from "./load-once.js";

// Verwandte Fassungen teilen sich ein Modul. Der Bauname gilt anlassübergreifend.
const groups = [
  ["ringsLink heartTunnel wingedHeart lotus3d lotusStory butterfly2d butterfly3d butterflyStory ringStory weddingRings2d", () => import("./hochzeit.js")],
  ["kick2d kickHorizon kickStory diveHorizon diveStory", () => import("./jubilaeum.js")],
  ["qr2d qrHorizon qrStory qrLogoStory spiral2d spiral3d spiralStory", () => import("./launch.js")],
  ["book2d book3d bookStory harpHorizon harpStory dancer2d dancer3d dancerStory", () => import("./kultur.js")],
  ["fireworkSpark fireworkHorizon fireworkStory snow2d tree3d treeStory champagne3d", () => import("./winter.js")],
  ["compass2d compass3d travelStory planeStory dragon3d dragonStory wheel2d wheel3d wheelStory", () => import("./festival.js")],
  ["hummingbird2d hummingbird3d hummingbirdStory dolphin2d dolphin3d dolphinStory", () => import("./natur.js")],
  ["sphere3d torus3d", () => import("./kugel.js")],
  ["equalizer2d equalizer3d equalizerStory", () => import("./equalizer.js")],
  ["snow3d snowTree3d snowTreeStory snowTreeStarStory", () => import("./schnee.js")],
  ["fernsehturm2d fernsehturm3d fernsehturmPlus rheinturm2d rheinturm3d rheinturmPlus tor2d tor3d torPlus dom2d dom3d domPlus elphi2d elphi3d elphiPlus schwebebahn2d schwebebahn3d schwebebahnPlus schluessel2d schluessel3d schluesselPlus skyline2d skyline3d skylinePlus siegessaeule2d siegessaeule3d siegessaeulePlus jahre2d jahre3d jahrePlus", () => import("./wahrzeichen.js")],
  ["dragonRise dragonHead", () => import("./catalog-3d/drache.js")],
  ["cakeNumberStory tachoCarStory grandTourer", () => import("./umbau-geschichten.js")],
  ["rings3d heart2d heartsStory flutes2d flutes3d flutesStory", () => import("./alt-ehe.js")],
  ["trophy2d trophy3d trophyStory", () => import("./alt-pokal.js")],
  ["bulb2d bulb3d bulbStory", () => import("./alt-gluehbirne.js")],
  ["clover2d clover3d cloverStory", () => import("./alt-kleeblatt.js")],
  ["shield shield3d shieldStory", () => import("./alt-wappen.js")],
  ["tower tower3d towerStory", () => import("./alt-fernsehturm.js")],
  ["rocket rocket3d rocketStory", () => import("./rakete.js")],
  ["logo logo3d logoStory", () => import("./alt-logo.js")],
  ["notes2d masks masks3d maskStory curtain curtainStar curtainStory", () => import("./alt-theater.js")],
  ["clock clock3d clockStory champagneStory", () => import("./alt-uhr.js")],
];
const modules = new Map(groups.flatMap(([names, load]) => {
  const module = once(load);
  return names.split(" ").map((name) => [name, module]);
}));
const loadText = once(() => import("./text.js"));
const loadDevil = once(() => import("./bokkenrijders-quelle.js"));
const loadSkull = once(() => import("./bokkenrijders.js"));
const loadClips = once(() => import("./showclip.js"));
const textTiers = new Map(["SPARK", "HORIZON", "ODYSSEY"].map((tier) => ["text" + tier, tier]));
const aliases = {
  medalStory: "diveStory", fireworkFinale: "fireworkStory",
  maskStoryAll: "maskStory", clockStoryAll: "clockStory",
};
const slices = {
  diveStory: [0, 3], medalStory: [3, 4, () => message('showScenes.ripplesBecomeYourNumber')],
  fireworkStory: [0, 3], fireworkFinale: [3, 5],
  maskStory: [0, 3], clockStory: [0, 4],
};
const canBeWhole = new Set(["diveStory", "fireworkStory", "maskStory", "clockStory"]);
const grossModules = new Map();

/**
 * 12.12.2026 (Marc: „viele Motive werden einfach zu dicht und heller … wie Countdown, Uhr, Schneeflocke, Weihnachtsbaum,
 * Eisläuferpaar … ab irgendwann nicht mehr detaillierter werden, wie bei Schneemann/Diskokugel/Konfettikanone“):
 * Optimale Höchstzahl leuchtender Drohnen je Builder. Überzählige Drohnen warten dunkel in Reserve hinter der Figur
 * (wie catalog-body.js), die Punktgröße (beat.drones) bleibt scharf und fitPts hält den Ausschnitt stabil.
 */
const CAP_GROUPS = [
  [156, "clock"],
  [208, "clock3d"],
  [240, "wheel2d bulb2d kick2d rocket"],
  [250, "fernsehturm2d rheinturm2d"],
  [270, "champagne3d"],
  [280, "clockStory champagneStory trophyStory dolphin2d rheinturm3d rheinturmPlus"],
  [300, "hummingbird2d fernsehturm3d fernsehturmPlus"],
  [280, "snow2d snow3d clover2d clover3d cloverStory heart2d weddingRings2d rings3d notes2d logo logo3d logoStory masks"],
  [340, "ringStory tree3d treeStory snowTree3d snowTreeStory snowTreeStarStory spiral2d spiral3d spiralStory torus3d sphere3d qrStory qrLogoStory"],
  [260, "qr2d qrHorizon"],
  [360, "flutes2d bulb3d bulbStory trophy2d trophy3d shield shield3d shieldStory tower tower3d towerStory book2d book3d bookStory harpHorizon harpStory masks3d maskStory curtain curtainStar curtainStory compass2d compass3d wheel3d wheelStory jahre2d adventskranz2d"],
  [450, "dancer2d dancer3d dancerStory hummingbird3d hummingbirdStory dolphin3d dolphinStory butterfly2d butterfly3d butterflyStory lotus3d lotusStory dragon3d dragonStory dragonRise travelStory kickHorizon diveHorizon"],
  [480, "fireworkSpark fireworkHorizon fireworkStory kickStory diveStory heartsStory heartTunnel wingedHeart ringsLink planeStory"], // Runde 8: großer Papierflieger mit Leuchtspur, ab 480 scharf mit Reserve
  [700, "dragonHead"], // Runde 7 (13.12.2026): Drachenkopf als modellierte Hülle mit Konturlinien, bis 700 kommen Teile dazu
  [580, "adventskranz3d adventskranzStory"],
  [620, "countdown3d countdownStory"],
  [420, "rocket3d rocketStory skaters3d skatersStory"],
  [680, "marketSquare3d marketSquareStory potteryWheel3d potteryWheelStory octopus3d octopusStory"],
  [600, "pralinen3d pralinenStory satellite3d satelliteStory"],
  [640, "factoryCampus3d factoryCampusStory"],
  [720, "cyclist3d cyclistStory"],
  [760, "sleigh3d sleighStory robotArm3d robotArmStory"],
  [820, "firstDance3d firstDanceStory robotGripperStory spalier3d spalierStory"],
  [850, "celestialClockwork3d celestialClockworkStory"],
  [900, "organ3d organStory aurora3d auroraStory conveyor3d conveyorStory"],
  [950, "headquarters3d headquartersStory"],
  [1000, "soundField3d soundFieldStory"],
  [SANTA_COUNT, "santaWave"],
];
export const SCENE_MAX = new Map(CAP_GROUPS.flatMap(([cap, names]) => names.split(" ").map((name) => [name, cap])));

/**
 * Ergänzt überzählige Drohnen als dunkle Reserve hinter der Figur (wie catalog-body.js):
 * - fitPts sichert den unveränderten Bildausschnitt
 * - run wird vor dem Auffüllen bestimmt, damit dunkle Reserve-Drohnen den Lichtlauf von Linien nicht abschalten
 * - beat.drones = k hält die Lichtpunktgröße auf der leuchtenden Zahl (kein Verkleinern bei 1.500 Drohnen)
 */
function padReserve(beat, n, previous) {
  const k = beat.pts?.length ?? 0;
  if (!k || k >= n) return beat;
  if (beat.original || (beat.offstageDrones ?? 0) > 0) return { ...beat, offstageDrones: n - k };
  const run = beat.run !== undefined ? beat.run : (lightRunCandidate(beat) ?? isLineFormation(beat.pts));
  const fitPts = beat.fitPts ?? beat.pts.map((p) => p.slice(0, 3));
  // Auch dunkle Drohnen zählen beim Positionsvergleich der Engine. Sie bleiben
  // über nahtlose Schnitte stehen, damit keine zusätzliche Flugpause entsteht.
  // Auch getrennt benannte Ausschnitte können dieselben Einpassungspunkte
  // teilen (z. B. der Aufstieg des Kraken).
  const sameView = previous?.frame === beat.frame || (beat.fitPts && previous?.fitPts === beat.fitPts);
  const reuse = beat.seamless && previous?.drones === k && previous.pts.length === n && sameView;
  const rest = reuse ? previous.pts.slice(k) : reserve(n - k, beat.pts);
  const origLive = beat.live;
  const live = origLive
    ? (b, j, t, o) => { if (j >= k) { o[3] = 0; return; } origLive(b, j, t, o); }
    : (b, j, t, o) => { if (j >= k) o[3] = 0; };
  const groups = beat.groups ? [...beat.groups, { name: "reserve", count: n - k, rigid: false }] : undefined;
  return { ...beat, pts: [...beat.pts, ...rest], fitPts, run, live, drones: beat.drones ?? k, ...(groups ? { groups } : {}) };
}

async function getBuilder(name) {
  if (modules.has(name)) return (await modules.get(name)()).builders[name];
  if (!Object.hasOwn(GROSS, name)) throw new Error(`Unbekannter Szenen-Bauname: ${name}`);
  if (!grossModules.has(name)) grossModules.set(name, once(GROSS[name]));
  return (await grossModules.get(name)()).builders[name];
}

/** Lädt die benötigten Module und Daten. Die zurückgegebene Funktion baut die Szene. */
export async function prepareScene(version, n) {
  const { build, caption } = version;
  if (build.startsWith("catalog:")) {
    const [, key, tier] = build.split(":");
    const render = await prepareCatalogScene(key, tier, n);
    return () => render(caption);
  }
  // Ausschnitte aus echten Shows (scenes/showclip.js): „showclip:<id>[+<id>…]“, oder „clipOr:<id>[+<id>…]:<Bauname>“ =
  // der Ausschnitt ab so vielen Drohnen, wie die Show Spuren hat, darunter die genannte bisherige Fassung
  if (build.startsWith("showclip:") || build.startsWith("clipOr:")) {
    // clipOr: der Rest ist die Fassung darunter (darf selbst wieder clipOr:… sein, z. B. Logo aus Triple Z ab 300, aus
    // Essen ab 198); Optionen (clipOptions, z. B. „swing,sweep,hold=6“) hinter den IDs nach „|“ oder bei showclip als Rest
    const [kind, list, ...more] = build.split(":"), rest = more.join(":"), [idPart, optPart = ""] = list.split("|"), ids = idPart.split("+"), clips = await loadClips();
    if (kind === "clipOr" && n < Math.max(...ids.map(clips.clipTracks))) return prepareScene({ ...version, build: rest }, n);
    await Promise.all(ids.map(clips.loadClip));
    return () => clips.clipScene(ids, n, caption, clips.clipOptions(kind === "showclip" ? [optPart, rest].filter(Boolean).join(",") : optPart));
  }
  if (textTiers.has(build)) {
    const { textScene } = await loadText();
    return () => textScene(n, caption, version, textTiers.get(build));
  }
  if (build === "devilStory" || build === "bokkenrijdersStory") {
    const [source, skull, buildHead] = await Promise.all([
      loadDevil().then(async (module) => { await module.loadFigure(); return module; }),
      build === "bokkenrijdersStory" ? loadSkull() : null,
      build === "bokkenrijdersStory" ? prepareScene({ build: "showclip:bk-totenkopf" }, n) : null,
    ]);
    return async () => skull
      ? skull.maskSkullStory(await source.devilBeat(n, caption), (await buildHead()).beats[0], { linger: version.linger ?? 0 })
      : { beats: [await source.devilBeat(n, message('showScenes.theDevilFromOurBokkenrijdersShow'), 4)] };
  }
  // Erst bei voller Punktzahl folgt dem Gespann der winkende Weihnachtsmann.
  // Sein eigenes Budget bleibt auch bei größeren Shows auf 1.000 begrenzt.
  if (build === "reindeerLeapStory" && n >= SANTA_COUNT) {
    const [team, santa] = await Promise.all([
      getBuilder(build),
      prepareScene({ build: "santaWave", caption: message('showConfigurator.santa.wave') }, n),
    ]);
    return async () => ({ beats: [...team(n, caption).beats, ...(await santa()).beats] });
  }
  const slice = version.whole && canBeWhole.has(build) ? null : slices[build];
  const name = aliases[build] ?? build;
  const [builder] = await Promise.all([
    getBuilder(name),
    name === "maskStory" && !slice ? loadDevil().then((module) => module.loadFigure()) : null,
  ]);
  return async () => {
    const cap = SCENE_MAX.get(name);
    const buildN = cap ? Math.min(n, cap) : n;
    // Die gewählte Showgröße steuert die Detailstufe. Nur die Anzahl
    // leuchtender Punkte wird auf das lesbare Budget der Figur begrenzt.
    const options = { ...version, detailDrones: n };
    if (name === "maskStory" && slice) options.omitDevil = true;
    const scene = await builder(buildN, caption, options, compute);
    const rawBeats = slice ? scene.beats.slice(slice[0], slice[1]) : scene.beats;
    if (slice?.[2]) rawBeats[0] = { ...rawBeats[0], caption: slice[2]() }; // Bildunterschrift in der Seitensprache (23.11.: war fest Deutsch)
    if (buildN === n) return { ...scene, beats: rawBeats };
    const beats = [];
    for (const b of rawBeats) beats.push(padReserve(b, n, beats.at(-1)));
    return { ...scene, beats };
  };
}

/** Zugriff für Motivprüfungen, ohne die übrigen Builder einzulesen. */
export const loadBuilder = getBuilder;
export const hasBuilder = (name) => modules.has(name);
