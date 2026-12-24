import { WAVE_COUNT, SANTA_COUNT } from '../scripts/scenes/formation-budgets.js';
import {occasionLabel,CONFIGURATOR_OWN_LABEL,FORM_OCCASION_IDS} from './occasions.mjs';
import { createTranslator } from '../i18n/ui.mjs';
/**
 * Show configurator prototype v9 (Marc, 7 October 2026). Two choices:
 *   Anlass picks a sequence of three motifs that plays as a little show (a real SPARK show also runs ten minutes
 *   through many pictures); Aufwand picks the package (one button per package, the only price driver).
 * Every motif has one version per package, so switching the package shows the SAME motif growing:
 *   SPARK = 2D pictures with gentle motion, HORIZON = 3D objects that move on their own, ODYSSEY = every motif told as
 *   a short story in acts with complex 3D animation. `build` names the picture builder in src/scripts/show-scenes.js.
 * Package texts are quoted from the client's reference; prices come from show-packages.ts only.
 */

import {PACKAGE_NAMES,packageLabel} from './package-identity.mjs';
import { DRONE_RANGES, DRONE_STEP, SHOW_ARTS, ART_TIER } from './show-packages.ts';
import { SPARK_AB } from './catalog-spark.js';
import catalog from './catalog-motifs.json' with { type: 'json' };
// Redaktionelle Motivauswahl (Editor: „Drohnenmotive“, „Konfigurator-Anlässe“); die Technik bleibt in den Buildern unten.
import motifsRegistry from './motifs-registry.json' with { type: 'json' };
import configuratorPlaylists from './configurator-playlists.json' with { type: 'json' };
import { stufeKatalog, STUFE_EIGEN, STUFE_FORMATION } from '../scripts/scenes/catalog-3d/stufen.js';

export { SPARK_AB };
export const PACKAGE_ORDER = PACKAGE_NAMES;
// The browser receives only its page dictionary; eager exports must use that same locale.
const defaultLocale=typeof document==='undefined'?'de':document.documentElement.lang;

const stepIncludes={
 SPARK:'showConfigurator.predefinedFormationsSuchAsHeartsOrRingsAndUpTo',
 HORIZON:'showConfigurator.everythingFromSparkPlusIndividual2dAnimationsAndSimple3d',
 ODYSSEY:'showConfigurator.everythingFromHorizonPlusComplex3dAnimationsVolumetricEffectsAnd',
};
function stepsFor(locale) { const t=createTranslator(locale);
 return PACKAGE_ORDER.map(pkg=>({pkg,label:packageLabel(pkg,t),includes:t(stepIncludes[pkg])}));
}
export const STEPS = stepsFor(defaultLocale);

/**
 * Sechzehnte Fassung (Marc, 31.10.2026: „Sehe ich das richtig, dass bei den meisten Anlässen keine neuen Motive
 * freigeschaltet werden, wenn wir mehr Drohnen auswählen? … mit mehr Drohnen neue, komplexere Motive freischalten“):
 * eine Freischalt-Leiter in jedem Paket. Der Einstieg folgt dem Drohnenbereich; die zweite Sprosse ist eine
 * feste inhaltliche Freischaltschwelle, unabhängig vom Vorschau-Maximum. Die Sprossen bleiben
 * SPARK 100/150, HORIZON 200/250, ODYSSEY 300/450.
 * Jedes Motiv nennt mit `from` die Sprosse, ab der es spielt ([Paket, 0 | 1]). Daraus bekommt jede Fassung ihr
 * `minDrones`: im ersten Paket die Zahl der Sprosse, in jedem größeren Paket dessen Einstieg. So gilt über den ganzen
 * Regler: Mehr Drohnen nehmen nie ein Motiv weg, und ein größeres Paket zeigt nie weniger Motive als ein kleineres.
 * Regeln (Wächter scripts/show-unlock.test.mjs): am Einstieg jedes Pakets mindestens drei Motive, in jedem Paket
 * mindestens eine Freischaltung innerhalb des Bereichs, die komplexeren Motive (mehr Teile, 3D, Geschichte) später.
 * PLATZHALTER: Die Zuordnung ist nicht mit FlyingStars abgestimmt (docs/show-motive-inventar.md, „Freischalt-Leiter“).
 */
// Runde 10: die zweite Sprosse von 3D+ liegt auf einer Preisstufe (300, 400, 500 …); 450 erschien seit Runde 9 erst bei 500
const SECOND_UNLOCK = { SPARK: 150, HORIZON: 250, ODYSSEY: 400 };
export const LADDER = Object.fromEntries(Object.entries(DRONE_RANGES).map(([pkg, { min }]) => [pkg, [min, SECOND_UNLOCK[pkg]]]));
/** Sprossen als Kurzform für die Motivliste. */
/** @type {[string, number]} */ const S0 = ['SPARK', 0];
/** @type {[string, number]} */ const S1 = ['SPARK', 1];
/** @type {[string, number]} */ const H1 = ['HORIZON', 1];
/** @type {[string, number]} */ const O0 = ['ODYSSEY', 0];
/** @type {[string, number]} */ const O1 = ['ODYSSEY', 1];
// spark/horizon may be null: some motifs need more than SPARK's drones to read (Marc, 10 October 2026: „Manche Motive
// sind mit 100–150 Drohnen einfach nicht umsetzbar“) or exist only as a story. A version before the motif's first
// package is not played even if it is given (its builder stays in scenes/).
/** @typedef {{ build: string, caption: string, minDrones: number }} Version */
/** @param {string} id @param {string} label @param {{ build: string, caption: string } | null} spark @param {{ build: string, caption: string } | null} horizon @param {{ build: string, caption: string }} odyssey @param {[string, number]} [from] */
const motif = (id, label, spark, horizon, odyssey, from = S0) => {
  /** @type {Partial<Record<'SPARK' | 'HORIZON' | 'ODYSSEY', Version>>} */
  const tiers = {};
  const first = PACKAGE_ORDER.indexOf(from[0]);
  [spark, horizon, odyssey].forEach((version, i) => {
    if (!version || i < first) return;
    const pkg = PACKAGE_ORDER[i];
    tiers[pkg] = { ...version, minDrones: LADDER[pkg][i === first ? from[1] : 0] };
  });
  return { id, label, tiers, minDrones: LADDER[from[0]][from[1]] };
};
const v = (build, caption) => ({ build, caption });
/**
 * Ausschnitt aus einer echten FlyingStars-Show (scenes/showclip.js, Marc 02.12.2026) in 3D und 3D+, ab so vielen Drohnen, wie
 * die Show Spuren hat (Frühlingsshow 300, Bokkenrijders 600). Die Drohnen spielen ihre Originalspuren, kein Nachbau.
 * 3D+ schwenkt die Bühne dabei langsam, damit die Tiefe sichtbar wird (jedes Paket hat seine eigene Fassung).
 */
const showClip = (id, label, caption, clips, min, { horizon = '', odyssey = 'swing' } = {}) => ab(motif(id, label, null, v(`showclip:${clips}${horizon ? `:${horizon}` : ''}`, caption), v(`showclip:${clips}:${odyssey}`, caption), ['HORIZON', 0]), { HORIZON: min, ODYSSEY: min });
/** Katalogmotiv, das ab so vielen Drohnen, wie die Show Spuren hat, als Ausschnitt aus einer echten Show spielt (clipOr). */
const withShowClip = (m, clip, opts = { HORIZON: '', ODYSSEY: 'swing' }) => ({ ...m, tiers: Object.fromEntries(Object.entries(m.tiers).map(([pkg, ver]) => [pkg, pkg in opts ? { ...ver, build: `clipOr:${clip}${opts[pkg] ? `|${opts[pkg]}` : ''}:${ver.build}` } : ver])) });

// Alle Anlässe nutzen dieselben Stufen. Einzelne Freischaltungen sind
// möglich, damit identische Motive beim Anlasswechsel erreichbar bleiben.
const HUNDREDS = (from) => Array.from({ length: (DRONE_RANGES.ODYSSEY.max - from) / 100 + 1 }, (_, i) => from + i * 100);
export const STAGES = { SPARK: [100, 150, 200, 300], HORIZON: [200, 250, ...HUNDREDS(300)], ODYSSEY: [300, ...HUNDREDS(400)] };
/** Kleinste Stufe ab n (über der letzten: n selbst, der Wächter meldet das). */
const stage = (pkg, n) => STAGES[pkg].find((s) => s >= n) ?? n;
/** Schwelle einer Katalogfassung: die gezählte Punktzahl (min), auf die Stufe der Art gebündelt. */
function catalogAb(key, pkg, min, first) {
  if (pkg === 'SPARK') return SPARK_AB.get(key) ?? stage(pkg, Math.max(min, 100));
  return stage(pkg, first ? Math.max(min, DRONE_RANGES[pkg].min) : DRONE_RANGES[pkg].min);
}
/** Runde 10: Schwelle einzelner Fassungen in einem Anlass anheben, z. B. ab(m, { SPARK: 150 }) (nie senken). */
function ab(m, at) {
  const tiers = { ...m.tiers };
  for (const [pkg, n] of Object.entries(at)) if (tiers[pkg]) tiers[pkg] = { ...tiers[pkg], minDrones: Math.max(tiers[pkg].minDrones ?? 0, n) };
  return { ...m, tiers, minDrones: Math.min(...Object.values(tiers).map((x) => x.minDrones ?? 0)) };
}

/**
 * Runde 24 (Marc, 05.11.2026: „die meisten Shows … in der 100- bis 150-Drohnen-Range … sehr viel Variation auch schon in
 * der Spark-Range“): Motive aus dem FlyingStars-Katalog (catalog-motifs.json, scripts/import-catalog.mjs). Die Mindestzahl
 * kommt aus den gezählten Punkten der kleinsten Variante (auf Zehner aufgerundet), nicht aus der Katalogbeschriftung und
 * nicht aus der Freischalt-Leiter: Ein Motiv mit 72 Punkten spielt ab 100, eins mit 113 ab 120, eins mit 153 ab 160.
 * Jedes Paket ab dem ersten passenden hat eine eigene Fassung (scenes/catalog.js): SPARK die Formation, HORIZON als
 * Körper, ODYSSEY Licht zeichnet die Form, dann wird sie zum Körper.
 */
const catalogMin = (key) => { const m = catalog.motifs[key]; if (!m) throw new Error(`Katalogmotiv ${key} fehlt`); return Math.ceil(m.variants[0].points / DRONE_STEP) * DRONE_STEP; };
const catalogName = (key, locale) => catalog.motifs[key].name[locale] ?? catalog.motifs[key].name.de;
/** Eine Fassung aus dem Katalog; der Bauname trägt Anlass und Paket, weil jede Fassung ihren eigenen Namen braucht. */
const catalogText = (key, locale, name) => (catalog.texts[key][locale] ?? catalog.texts[key].de).replace('{name}', name);
/** Bildunterschrift: flache Formationen bleiben in HORIZON eine Formation (kein „Körper in 3D“), ODYSSEY zeichnet sie mit Licht. */
const captionKey = (key, pkg, flat) => (pkg === 'ODYSSEY' ? 'story' : pkg === 'HORIZON' && !flat ? 'body' : catalog.motifs[key].source === 'show' ? 'captionShow' : 'caption');
const cv = (key, pkg, occasion, t, locale, flat = false) => v(`catalog:${key}:${pkg}:${occasion}`, catalogText(captionKey(key, pkg, flat), locale, catalogName(key, locale)));
/** Ein Motiv nur aus dem Katalog, in jedem Paket ab der Drohnenzahl seiner kleinsten Variante. */
function catalogMotif(key, occasion, t, locale, id = key) {
  // Runde 25b (Marc, 08.11.2026: HORIZON „mit einigen aus SPARK auffüllen, solange klar bleibt, dass viele Motive bei
  // HORIZON komplexer und 3D sind“): flache Formationen spielen wieder in jedem Paket, aber ohne zweite Ebene und in
  // HORIZON/ODYSSEY hinter den 3D-Motiven (buildSequence in show-scenes.js)
  const min = catalogMin(key), flat = catalog.motifs[key].dimension !== '3D';
  const first = PACKAGE_ORDER.findIndex((p) => min <= DRONE_RANGES[p].max);
  if (first < 0) throw new Error(`Katalogmotiv ${key} passt in kein Paket (${min} Drohnen)`);
  /** @type {Partial<Record<'SPARK' | 'HORIZON' | 'ODYSSEY', Version>>} */
  const tiers = {};
  PACKAGE_ORDER.forEach((pkg, i) => { if (i >= first) tiers[pkg] = { ...cv(key, pkg, occasion, t, locale, flat), minDrones: catalogAb(key, pkg, min, i === first) }; });
  return { id, label: catalogName(key, locale), tiers, minDrones: tiers[PACKAGE_ORDER[first]].minDrones, catalog: key, flat };
}
/** Motiv ohne die Fassung eines Pakets (z. B. weil eine Story desselben Anlasses das Bild dort schon zeigt). */
function withoutTier(m, pkg, coveredBy) {
  const { [pkg]: _drop, ...tiers } = m.tiers;
  return { ...m, tiers, coveredBy };
}
/** Ein eigenes Motiv bekommt die Katalogformation als SPARK-Fassung; es spielt ab deren Mindestzahl. */
function withCatalogSpark(m, key, occasion, t, locale) {
  const min = catalogAb(key, 'SPARK', catalogMin(key), true);
  return { ...m, tiers: { ...m.tiers, SPARK: { ...cv(key, 'SPARK', occasion, t, locale), minDrones: min } }, minDrones: min, catalog: key };
}

/**
 * 15.12.2026 (Moritz/Flo: kein eigener Logo-Modus mehr; Marc: „die Logos einfach im Reiter Unternehmen unterbringen
 * entsprechend ihrer Drohnenanzahl … die paar Gemeinde-Logos bei Gemeinden“): echte Logos aus FlyingStars-Shows als Motive.
 * Punkte, Farben und Bewegung (PUMA-Sprung) kommen aus public/media/logo-modus/showcase-logos.json (scenes/show-logos.js);
 * hier stehen nur Name und Punktzahl, damit die Motivliste die Datei nicht mitlädt. Wächter: show-logos.test.mjs prüft
 * beides gegen die Datei. Jedes Logo spielt ab seiner Punktzahl (auf die Stufe gebündelt wie Katalogmotive) in jeder Art.
 */
// Runde 10b: dritter Wert = Slug der Referenz (/referenzen/<slug>/), der Hinweis auf der Bühne verlinkt dorthin; ohne
// Referenz kein Link. FCK AFD (Kein Bock auf Nazis) und der Bokkenrijders-Schriftzug (Frame 757 s, 551 Punkte) laufen
// unter Konzerte & Festivals.
// 16.12.2026: Der Referenz-Slug steht redaktionell in motifs-registry.json (`referenceSlug` am Motiv logo-<id>); hier bleiben
// Name und gezählte Punkte der Showdatei (technisch, Wächter show-logos.test.mjs).
const SHOW_LOGO_BASE = {
  amazon: ['Amazon', 100], puma: ['PUMA', 96], sparkasse: ['Sparkasse', 102], eon: ['E.ON', 200],
  spotify: ['Spotify', 139], edeka: ['EDEKA', 250], nfl: ['NFL Berlin Game', 294],
  fckoeln: ['1. FC Köln', 300], nieheim: ['Stadt Nieheim', 144], eisenhuettenstadt: ['Eisenhüttenstadt', 250],
  fckafd: ['FCK AFD', 210], bokkenrijders: ['Bokkenrijders', 551],
};
const DATA = { registry: motifsRegistry, playlists: configuratorPlaylists };
const logoRef = (id) => DATA.registry.motifs.find((m) => m.id === `logo-${id}`)?.referenceSlug ?? undefined;
/** @type {Record<string, [string, number] | [string, number, string]>} */
export const SHOW_LOGOS = Object.fromEntries(Object.entries(SHOW_LOGO_BASE).map(([id, [label, n]]) => {
  const ref = logoRef(id);
  return [id, ref ? [label, n, ref] : [label, n]];
}));
/** Formular-Anlass je Konfigurator-Anlass (configurator-playlists.json `formOccasion`; vorher CONFIGURATOR_FORM_MAP in occasions.mjs). */
export const CONFIGURATOR_FORM_MAP = Object.fromEntries(DATA.playlists.playlists.map((p) => [p.id, p.formOccasion]));
export function formOccasionFor(id) {
  const value = CONFIGURATOR_FORM_MAP[id];
  if (!value || !FORM_OCCASION_IDS.includes(value)) throw Error('Unbekannter Konfiguratoranlass: ' + id);
  return value;
}
function showLogo(id, t) {
  const [label, n, ref] = SHOW_LOGOS[id], min = Math.ceil(n / DRONE_STEP) * DRONE_STEP;
  const first = PACKAGE_ORDER.findIndex((p) => min <= DRONE_RANGES[p].max);
  /** @type {Partial<Record<'SPARK' | 'HORIZON' | 'ODYSSEY', Version>>} */
  const tiers = {};
  PACKAGE_ORDER.forEach((pkg, i) => {
    if (i >= first) tiers[pkg] = { build: `showlogo:${id}`, ref, caption: t('showConfigurator.realLogoCaption', { name: label }), minDrones: stage(pkg, i === first ? Math.max(min, DRONE_RANGES[pkg].min) : DRONE_RANGES[pkg].min) };
  });
  return { id: `logo-${id}`, label, tiers, minDrones: tiers[PACKAGE_ORDER[first]].minDrones, realLogo: id };
}

/** Sprossen der Leiter in Reihenfolge (alle Pakete), z. B. [100, 150, 200, 250, 300, 450]. */
export const UNLOCK = Object.values(LADDER).flat().sort((a, b) => a - b);
/** Spielt dieses Motiv im Paket bei dieser Drohnenzahl? (Mindestzahl an der Fassung des Pakets) */
export const playable = (m, pkg, drones) => Boolean(m.tiers[pkg]) && (m.tiers[pkg].minDrones ?? 0) <= drones;
/** Paket, dessen Bereich die Drohnenzahl enthält (wie packageForDrones in show-packages.ts, hier ohne TS-Import im Skript). */
const pkgOf = (drones) => PACKAGE_ORDER.find((p) => drones <= DRONE_RANGES[p].max) ?? PACKAGE_ORDER[PACKAGE_ORDER.length - 1];
/** Alle Drohnenzahlen, auf denen etwas frei wird, und die erste davon, auf der ein Motiv überhaupt spielt. */
export const RUNGS = [...new Set(Object.values(STAGES).flat())].sort((a, b) => a - b);
export const unlockedFrom = (m) => RUNGS.find((n) => playable(m, pkgOf(n), n)) ?? Infinity;
/** Ab welcher Drohnenzahl über `drones` hinaus das Motiv spielt (auf dem ganzen Regler); null, wenn es schon spielt. */
// Runde 5 (Show-Art): mit `tier` gilt die Fassung der gewählten Art der Show (2D = SPARK, 3D = HORIZON, Storytelling =
// ODYSSEY) über den ganzen Regler, unabhängig vom früheren Drohnenbereich des Pakets.
export function unlockAt(m, drones, tier) {
  if (tier) { const at = m.tiers[tier]?.minDrones; return at !== undefined && at > drones ? at : null; }
  if (playable(m, pkgOf(drones), drones)) return null;
  const at = PACKAGE_ORDER.filter((p) => m.tiers[p]).map((p) => Math.max(m.tiers[p].minDrones ?? 0, DRONE_RANGES[p].min)).filter((c) => c > drones && pkgOf(c) && c <= DRONE_RANGES[pkgOf(c)].max);
  return at.length ? Math.min(...at) : null;
}

/**
 * Motiv-Builder (technisch). Jede Motiv-ID hat genau einen Builder: Fassungen je Paket, Freischaltschwellen, Showclips,
 * Abdeckungen (coveredBy) und Sonderfassungen bleiben hier im Code. Welche Motive ein Anlass in welcher Reihenfolge spielt,
 * steht seit 16.12.2026 redaktionell in src/content/configurator-playlists.json; Name, Freigabe und Mindestzahl eines
 * Motivs in src/content/motifs-registry.json (Schemas in src/schemas/, Abgleich: scripts/sync-motifs-registry.mjs).
 * Katalogmotive (catalog-motifs.json) und echte Logos (SHOW_LOGOS) ohne eigenen Eintrag laufen über die Standard-Builder
 * in buildMotif(). `o` ist der Anlass, in dem das Motiv gerade spielt (Bauname der Katalogfassung, Sonderregeln).
 */
function motifBuilders(t, locale) {
  // Eine Fassung hat in allen Anlässen dieselbe Untergrenze. Die Obergrenze
  // der leuchtenden Punkte bestimmt unabhängig davon der jeweilige Builder.
  const tunnel = v('heartTunnel', t('showConfigurator.aTunnelOfHeartsLightFlowingThrough'));
  const wings = v('wingedHeart', t('showConfigurator.wingedHeart.caption'));
  const fromCount = (n, m) => ab(m, { HORIZON: n, ODYSSEY: n });
  const shared = {
    sternenkuppel: fromCount(400, motif('sternenkuppel', t('showConfigurator.sternenkuppel.label'), null, v('starDome3d', t('showConfigurator.sternenkuppel.caption3d')), v('starDomeStory', t('showConfigurator.sternenkuppel.captionStory')), ['HORIZON', 0])),
    weltenuhr: fromCount(800, motif('weltenuhr', t('showConfigurator.weltenuhr.label'), null, v('celestialClockwork3d', t('showConfigurator.weltenuhr.caption3d')), v('celestialClockworkStory', t('showConfigurator.weltenuhr.captionStory')), ['HORIZON', 0])),
    phoenix: fromCount(600, motif('phoenix', t('showConfigurator.phoenix.label'), null, v('phoenix3d', t('showConfigurator.phoenix.caption3d')), v('phoenixStory', t('showConfigurator.phoenix.captionStory')), ['HORIZON', 0])),
    schloss: fromCount(600, motif('schloss', t('showConfigurator.schloss.label'), null, v('castle3d', t('showConfigurator.schloss.caption3d')), v('castleStory', t('showConfigurator.schloss.captionStory')), ['HORIZON', 0])),
    kompassgross: fromCount(500, motif('kompassgross', t('showConfigurator.kompassgross.label'), null, v('compassRose3d', t('showConfigurator.kompassgross.caption3d')), v('compassRoseStory', t('showConfigurator.kompassgross.captionStory')), ['HORIZON', 0])),
    zeppelin: fromCount(600, motif('zeppelin', t('showConfigurator.zeppelin.label'), null, v('zeppelin3d', t('showConfigurator.zeppelin.caption3d')), v('zeppelinStory', t('showConfigurator.zeppelin.captionStory')), ['HORIZON', 0])),
    dampflok: fromCount(600, motif('dampflok', t('showConfigurator.dampflok.label'), null, v('steamTrain3d', t('showConfigurator.dampflok.caption3d')), v('steamTrainStory', t('showConfigurator.dampflok.captionStory')), ['HORIZON', 0])),
    astronaut: fromCount(600, motif('astronaut', t('showConfigurator.astronaut.label'), null, v('astronaut3d', t('showConfigurator.astronaut.caption3d')), v('astronautStory', t('showConfigurator.astronaut.captionStory')), ['HORIZON', 0])),
    erde: fromCount(600, motif('erde', t('showConfigurator.erde.label'), null, v('earthGlobe3d', t('showConfigurator.erde.caption3d')), v('earthGlobeStory', t('showConfigurator.erde.captionStory')), ['HORIZON', 0])),
    lichtwelle: ab(motif('lichtwelle', t('showConfigurator.lichtwelle.label'), null, null, v('lightWave', t('showConfigurator.lichtwelle.caption')), O0), { ODYSSEY: WAVE_COUNT }),
    metropole: fromCount(600, motif('metropole', t('showConfigurator.metropole.label'), null, v('harborMetropolis3d', t('showConfigurator.metropole.caption3d')), v('harborMetropolisStory', t('showConfigurator.metropole.captionStory')), ['HORIZON', 0])),
  };
  return {
    schnee: () => motif('schnee', t('showConfigurator.lightTree'), v('snow2d', t('showConfigurator.aSnowflakeTurns')), v('snowTreeStarStory', t('showConfigurator.aSnowflakeBecomesATreeOfLightsItsStarGrowsBig')), v('snowTreeStarStory', t('showConfigurator.aSnowflakeBecomesATreeOfLightsItsStarGrowsBig'))),
    spiralbaum: () => ab(motif('spiralbaum', t('showConfigurator.spiralbaum.label'), null, v('spiralTreePlus3d', t('showConfigurator.spiralbaum.caption3d')), v('spiralTreePlusStory', t('showConfigurator.spiralbaum.captionStory')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    sternenkuppel: () => shared.sternenkuppel,
    adventskranz: () => ab(motif('adventskranz', t('showConfigurator.adventskranz.label'), v('adventskranz2d', t('showConfigurator.adventskranz.caption2d')), v('adventskranz3d', t('showConfigurator.adventskranz.caption3d')), v('adventskranzStory', t('showConfigurator.adventskranz.captionStory'))), { SPARK: 150, HORIZON: 200, ODYSSEY: 300 }),
    schlitten: () => ab(motif('schlitten', t('showConfigurator.schlitten.label'), null, v('sleigh3d', t('showConfigurator.schlitten.caption3d')), v('sleighStory', t('showConfigurator.schlitten.captionStory')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    rentiersprung: () => ab(motif('rentiersprung', t('showConfigurator.rentiersprung.label'), null, v('reindeerLeap3d', t('showConfigurator.rentiersprung.caption3d')), v('reindeerLeapStory', t('showConfigurator.rentiersprung.captionStory')), ['HORIZON', 0]), { HORIZON: 600, ODYSSEY: 600 }),
    weihnachtsmann: () => ab(motif('weihnachtsmann', t('showConfigurator.weihnachtsmann.label'), null, null, v('santaWave', t('showConfigurator.santa.wave')), O0), { ODYSSEY: SANTA_COUNT }),
    schloss: () => shared.schloss,
    polarlicht: () => ab(motif('polarlicht', t('showConfigurator.polarlicht.label'), null, v('aurora3d', t('showConfigurator.polarlicht.caption3d')), v('auroraStory', t('showConfigurator.polarlicht.captionStory')), ['HORIZON', 0]), { HORIZON: 600, ODYSSEY: 600 }),
    eislaeufer: () => ab(motif('eislaeufer', t('showConfigurator.eislaeufer.label'), null, v('skaters3d', t('showConfigurator.eislaeufer.caption3d')), v('skatersStory', t('showConfigurator.eislaeufer.captionStory')), ['HORIZON', 0]), { HORIZON: 250, ODYSSEY: 300 }),
    uhr: () => motif('uhr', t('showConfigurator.clock'), v('clock', t('showConfigurator.theHandsRunToTwelve')), v('clock3d', t('showConfigurator.3dWatchTheHandsAreRunning')), v('clockStory', t('showConfigurator.midnightSparksSwirlOutAndWriteTheNewYear'))),
    countdown: () => ab(motif('countdown', t('showConfigurator.countdown.label'), null, v('countdown3d', t('showConfigurator.countdown.caption3d')), v('countdownStory', t('showConfigurator.countdown.captionStory')), ['HORIZON', 0]), { HORIZON: 300, ODYSSEY: 300 }),
    weltenuhr: () => shared.weltenuhr,
    weinglas: () => ab(motif('weinglas', t('showConfigurator.weinglas.label'), null, v('wineGlass3d', t('showConfigurator.weinglas.caption3d')), v('wineGlassStory', t('showConfigurator.weinglas.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    marktplatz: () => ab(motif('marktplatz', t('showConfigurator.marktplatz.label'), null, v('marketSquare3d', t('showConfigurator.marktplatz.caption3d')), v('marketSquareStory', t('showConfigurator.marktplatz.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    riesenradgross: () => ab(motif('riesenradgross', t('showConfigurator.riesenradgross.label'), null, v('ferrisWheel3d', t('showConfigurator.riesenradgross.caption3d')), v('ferrisWheelStory', t('showConfigurator.riesenradgross.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    metropole: () => shared.metropole,
    lichtwelle: () => shared.lichtwelle,
    stern: (o) => (o === 'silvester' ? withoutTier(withoutTier(catalogMotif('stern', o, t, locale), 'ODYSSEY', 'schnee'), 'HORIZON', 'schnee') : catalogMotif('stern', o, t, locale)), // Winter: Schnee zeigt den Stern in 3D/3D+
    galaxie: (o) => withShowClip(catalogMotif('galaxie', o, t, locale), 'fs-galaxie'),
    feuerwerk: () => motif('feuerwerk', t('showConfigurator.fireworks'), v('fireworkSpark', t('showConfigurator.fireworkStarsLightUpOneAfterTheOther')), v('fireworkHorizon', t('showConfigurator.fireworksOfLightStarsBloomAndBurn')), v('fireworkStory', t('showConfigurator.aTrailOfLightRisesStarsBloomInWaves'))),
    sekt: () => motif('sekt', t('showConfigurator.champagneCork'), null, v('champagne3d', t('showConfigurator.aChampagneBottleIn3dBubblesRiseInTheLight')), v('champagneStory', t('showConfigurator.aChampagneBottleTheCorkPopsAndFliesInAn')), H1),
    finale: () => motif('finale', t('showConfigurator.finale'), null, null, v('fireworkFinale', t('showConfigurator.finaleAllStarsAtOnceThenGoldenRainFalls')), O1),
    klee: () => motif('klee', t('showConfigurator.clover'), v('clover2d', t('showConfigurator.aLuckyCloverTurns')), v('clover3d', t('showConfigurator.theLuckyCloverIn3d')), v('cloverStory', t('showConfigurator.threeLeavesBecomeFourHappinessForTheNewYear'))),
    logo: () => motif('logo', 'Logo', v('clipOr:fs-logo:clipOr:fe-logo:logo', t('showConfigurator.exampleLogoWithLightSkating')), v('qrLogoStory', t('showConfigurator.qrLogoStoryCaption')), v('qrLogoStory', t('showConfigurator.qrLogoStoryCaption'))),
    qr: () => withoutTier(withoutTier(ab(motif('qr', 'QR-Code', v('qr2d', t('showConfigurator.qrCodeWithScanMe')), v('qrHorizon', t('showConfigurator.aLightBeamScansTheQrCodeBuildsUp')), v('qrLogoStory', t('showConfigurator.qrLogoStoryCaption'))), { SPARK: 150 }), 'ODYSSEY', 'logo'), 'HORIZON', 'logo'),
    rakete: () => motif('rakete', t('showConfigurator.rocket'), v('rocket', t('showConfigurator.rocketStagesSeparate')), v('rocketStory', t('showConfigurator.rocketBecomesSatellite')), v('rocketStory', t('showConfigurator.rocketBecomesSatellite'))),
    satellit: () => ab(motif('satellit', t('showConfigurator.satellite'), null, v('satellite3d', t('showConfigurator.satellite3dCaption')), v('satelliteStory', t('showConfigurator.satelliteStoryCaption')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    kompassgross: () => shared.kompassgross,
    roboter: (o) => ((m) => ({ ...m, tiers: { ...m.tiers, ODYSSEY: { ...m.tiers.ODYSSEY, build: 'robotGripperStory' } } }))(catalogMotif('roboter', o, t, locale)),
    robotergreifer: () => withoutTier(ab(motif('robotergreifer', t('showConfigurator.robotArm'), null, v('robotArm3d', t('showConfigurator.robotArm3dCaption')), v('robotArmStory', t('showConfigurator.robotArmStoryCaption')), ['HORIZON', 0]), { HORIZON: 400 }), 'ODYSSEY', 'roboter'),
    foerderband: () => ab(motif('foerderband', t('showConfigurator.conveyor'), null, v('conveyor3d', t('showConfigurator.conveyor3dCaption')), v('conveyorStory', t('showConfigurator.conveyorStoryCaption')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    idee: () => motif('idee', t('showConfigurator.lightBulb'), v('bulb2d', t('showConfigurator.aLightBulbTheIdea')), v('bulbStory', t('showConfigurator.aLightBulbFormsAroundAFilamentAndShines')), v('bulbStory', t('showConfigurator.aLightBulbFormsAroundAFilamentAndShines'))),
    drehzahl: (o) => ((m) => ({ ...m, tiers: { ...m.tiers, HORIZON: { ...m.tiers.HORIZON, build: 'tachoCarStory', caption: t('showConfigurator.tachoCarStoryCaption') }, ODYSSEY: { ...m.tiers.ODYSSEY, build: 'tachoCarStory', caption: t('showConfigurator.tachoCarStoryCaption') } } }))(catalogMotif('drehzahl', o, t, locale)),
    sportwagen: (o) => withoutTier(withoutTier(catalogMotif('sportwagen', o, t, locale), 'ODYSSEY', 'drehzahl'), 'HORIZON', 'drehzahl'),
    rennstrecke: () => ab(motif('rennstrecke', t('showConfigurator.rennstrecke.label'), null, v('sportsCarTrack3d', t('showConfigurator.rennstrecke.caption3d')), v('sportsCarTrackStory', t('showConfigurator.rennstrecke.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    zeppelin: () => shared.zeppelin,
    dampflok: () => shared.dampflok,
    astronaut: () => shared.astronaut,
    erde: () => shared.erde,
    phoenix: () => shared.phoenix,
    flugzeug: (o) => ab(catalogMotif('flugzeug', o, t, locale), { HORIZON: 250 }),
    spirale: (o) => withCatalogSpark(motif('spirale', t('showConfigurator.spiral'), v('spiral2d', t('showConfigurator.aSpiralLightRunningInwards')), v('spiral3d', t('showConfigurator.aSpiralIn3dLightRisesTheWindings')), v('spiralStory', t('showConfigurator.theSpiralBecomesTheTorusThatRotatesByItself')), S1), 'spirale', o, t, locale),
    wappen: () => motif('wappen', t('showConfigurator.arms'), v('shield', t('showConfigurator.coatOfArmsWithStarAndFlyingFlag')), v('shieldStory', t('showConfigurator.fromTheStarInTheCoatOfArmsBecomesYour')), v('shieldStory', t('showConfigurator.fromTheStarInTheCoatOfArmsBecomesYour'))),
    fussball: () => motif('fussball', t('showConfigurator.football'), v('kick2d', t('showConfigurator.aPlayerTheBallRotatesOverHisFoot')), v('kickHorizon', t('showConfigurator.thePlayerShootsTheBallSpinsThroughTheAir')), v('kickStory', t('showConfigurator.aPlayerScoresTheBallBecomesYourNumber')), S1),
    fussball3d: () => ab(motif('fussball3d', t('showConfigurator.fussball3d.label'), null, v('soccerBall3d', t('showConfigurator.fussball3d.caption3d')), v('soccerBallStory', t('showConfigurator.fussball3d.captionStory')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    radfahrer: () => ab(motif('radfahrer', t('showConfigurator.radfahrer.label'), null, v('cyclist3d', t('showConfigurator.radfahrer.caption3d')), v('cyclistStory', t('showConfigurator.radfahrer.captionStory')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    jubeltorte: (o) => ((m) => ({ ...m, label: t('showConfigurator.jubeltorte.label'), tiers: { ...m.tiers, HORIZON: { ...m.tiers.HORIZON, build: 'cakeNumberStory', caption: t('showConfigurator.jubeltorte.captionStory') }, ODYSSEY: { ...m.tiers.ODYSSEY, build: 'cakeNumberStory', caption: t('showConfigurator.jubeltorte.captionStory') } } }))(catalogMotif('torte', o, t, locale, 'jubeltorte')),
    firmensitz: () => ab(motif('firmensitz', t('showConfigurator.headquarters'), null, v('headquarters3d', t('showConfigurator.headquarters3dCaption')), v('headquartersStory', t('showConfigurator.headquartersStoryCaption')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    wahrzeichen: () => motif('wahrzeichen', t('showConfigurator.landmarks'), v('fernsehturm2d', t('showConfigurator.exampleBerlinTvTowerWithWarningLight')), v('fernsehturm3d', t('showConfigurator.wahrzeichen.fernsehturm3d')), v('fernsehturmPlus', t('showConfigurator.wahrzeichen.fernsehturmPlus'))),
    werkhalle: () => ab(motif('werkhalle', t('showConfigurator.factoryCampus'), null, v('factoryCampus3d', t('showConfigurator.factoryCampus3dCaption')), v('factoryCampusStory', t('showConfigurator.factoryCampusStoryCaption')), ['HORIZON', 0]), { HORIZON: 700, ODYSSEY: 700 }),
    vogelflug: () => showClip('vogelflug', t('showConfigurator.showclip.birds'), t('showConfigurator.showclip.birdsCaption'), 'st-vogelflug', 800),
    handschlag: (o) => withShowClip( withShowClip(catalogMotif('handschlag', o, t, locale), 'ahk-handschlag-100', { SPARK: 'speed=2.5' }), 'ahk-handschlag', { SPARK: 'speed=2.5' }, ),
    pokal: () => motif('pokal', t('showConfigurator.cup'), v('trophy2d', t('showConfigurator.aCupAboveItSparklingStars')), v('trophyStory', t('showConfigurator.theCupGrowsYourNumberRisesOut')), v('trophyStory', t('showConfigurator.theCupGrowsYourNumberRisesOut'))),
    sprung: () => motif('sprung', t('showConfigurator.head'), null, v('diveHorizon', t('showConfigurator.theJumperDipsInTheWaterMovesInRings')), v('diveStory', t('showConfigurator.divingBoardTakeOffSplashRipplesSpread')), H1),
    medaille: () => motif('medaille', t('showConfigurator.medal'), null, null, v('medalStory', t('showConfigurator.theRipplesBecomeYourNumberOnAMedalRibbon')), O1),
    fernsehturm: () => motif('fernsehturm', t('showConfigurator.wahrzeichen.fernsehturm'), v('fernsehturm2d', t('showConfigurator.wahrzeichen.fernsehturm2d')), v('fernsehturm3d', t('showConfigurator.wahrzeichen.fernsehturm3d')), v('fernsehturmPlus', t('showConfigurator.wahrzeichen.fernsehturmPlus'))),
    brandenburgertor: () => motif('brandenburgertor', t('showConfigurator.wahrzeichen.tor'), v('tor2d', t('showConfigurator.wahrzeichen.tor2d')), v('tor3d', t('showConfigurator.wahrzeichen.tor3d')), v('torPlus', t('showConfigurator.wahrzeichen.torPlus'))),
    koelnerdom: () => motif('koelnerdom', t('showConfigurator.wahrzeichen.dom'), v('dom2d', t('showConfigurator.wahrzeichen.dom2d')), v('dom3d', t('showConfigurator.wahrzeichen.dom3d')), v('domPlus', t('showConfigurator.wahrzeichen.domPlus'))),
    elbphilharmonie: () => motif('elbphilharmonie', t('showConfigurator.wahrzeichen.elphi'), v('elphi2d', t('showConfigurator.wahrzeichen.elphi2d')), v('elphi3d', t('showConfigurator.wahrzeichen.elphi3d')), v('elphiPlus', t('showConfigurator.wahrzeichen.elphiPlus'))),
    rheinturm: () => motif('rheinturm', t('showConfigurator.wahrzeichen.rheinturm'), v('rheinturm2d', t('showConfigurator.wahrzeichen.rheinturm2d')), v('rheinturm3d', t('showConfigurator.wahrzeichen.rheinturm3d')), v('rheinturmPlus', t('showConfigurator.wahrzeichen.rheinturmPlus'))),
    schwebebahn: () => motif('schwebebahn', t('showConfigurator.wahrzeichen.schwebebahn'), v('schwebebahn2d', t('showConfigurator.wahrzeichen.schwebebahn2d')), v('schwebebahnPlus', t('showConfigurator.wahrzeichen.schwebebahnPlus')), v('schwebebahnPlus', t('showConfigurator.wahrzeichen.schwebebahnPlus'))),
    jahreszahl: () => motif('jahreszahl', t('showConfigurator.wahrzeichen.jahre'), v('jahre2d', t('showConfigurator.wahrzeichen.jahre2d')), v('jahre3d', t('showConfigurator.wahrzeichen.jahre3d')), v('jahrePlus', t('showConfigurator.wahrzeichen.jahrePlus'))),
    bremerschluessel: () => motif('bremerschluessel', t('showConfigurator.wahrzeichen.schluessel'), v('schluessel2d', t('showConfigurator.wahrzeichen.schluessel2d')), v('schluessel3d', t('showConfigurator.wahrzeichen.schluessel3d')), v('schluesselPlus', t('showConfigurator.wahrzeichen.schluesselPlus'))),
    frankfurtskyline: () => ab(motif('frankfurtskyline', t('showConfigurator.wahrzeichen.skyline'), v('skyline2d', t('showConfigurator.wahrzeichen.skyline2d')), v('skyline3d', t('showConfigurator.wahrzeichen.skyline3d')), v('skylinePlus', t('showConfigurator.wahrzeichen.skylinePlus'))), { SPARK: 150 }),
    siegessaeule: () => ab(motif('siegessaeule', t('showConfigurator.wahrzeichen.siegessaeule'), v('siegessaeule2d', t('showConfigurator.wahrzeichen.siegessaeule2d')), v('siegessaeule3d', t('showConfigurator.wahrzeichen.siegessaeule3d')), v('siegessaeulePlus', t('showConfigurator.wahrzeichen.siegessaeulePlus'))), { SPARK: 150 }),
    deutschlandfahne: () => ab(motif('deutschlandfahne', t('showConfigurator.deutschlandfahne.label'), null, v('germanyFlag3d', t('showConfigurator.deutschlandfahne.caption3d')), v('germanyFlagStory', t('showConfigurator.deutschlandfahne.captionStory')), ['HORIZON', 0]), { HORIZON: 300, ODYSSEY: 300 }),
    eufahne: () => ab(motif('eufahne', t('showConfigurator.eufahne.label'), null, v('euFlag3d', t('showConfigurator.eufahne.caption3d')), v('euFlagStory', t('showConfigurator.eufahne.captionStory')), ['HORIZON', 0]), { HORIZON: 300, ODYSSEY: 300 }),
    riesenrad: () => motif('riesenrad', t('showConfigurator.ferrisWheel'), v('wheel2d', t('showConfigurator.aFerrisWheelTurnsItsGondolasHangStill')), v('wheelStory', t('showConfigurator.aFerrisWheelTakesShapeAndTurnsAStarBlooms')), v('wheelStory', t('showConfigurator.aFerrisWheelTakesShapeAndTurnsAStarBlooms'))),
    schallfeld: () => ab(motif('schallfeld', t('showConfigurator.soundField'), null, v('soundField3d', t('showConfigurator.soundField3dCaption')), v('soundFieldStory', t('showConfigurator.soundFieldStoryCaption')), ['HORIZON', 0]), { HORIZON: 600, ODYSSEY: 600 }),
    equalizer: () => motif('equalizer', t('showConfigurator.showclip.equalizer'), v('equalizer2d', t('showConfigurator.showclip.equalizer2d')), v('equalizer3d', t('showConfigurator.showclip.equalizer3d')), v('equalizerStory', t('showConfigurator.showclip.equalizerStory'))),
    reise: () => motif('reise', t('showConfigurator.travel'), v('compass2d', t('showConfigurator.aCompassTheNeedleSeeksTheNorth')), v('compass3d', t('showConfigurator.theCompassIn3dTheNeedleSwingsIn')), v('travelStory', t('showConfigurator.theCityBecomesAMapPinsLightUpAndA'))),
    flieger: () => motif('flieger', t('showConfigurator.paperPlane'), null, null, v('planeStory', t('showConfigurator.aPaperPlaneFollowsTheRouteAndCirclesTheCompass')), O1),
    kolibri: () => ab(motif('kolibri', t('showConfigurator.kolibrium'), v('hummingbird2d', t('showConfigurator.aHummingbirdTheWingsSwirlInTheLight')), v('clipOr:fs-kolibri|hover:hummingbird3d', t('showConfigurator.aHummingbirdIn3dThatBeatsWings')), v('hummingbirdStory', t('showConfigurator.aHummingbirdFliesToFlowerDrinksAndAscends'))), { SPARK: 150 }),
    biene: (o) => ab(catalogMotif('biene', o, t, locale), { SPARK: 150 }),
    hund: (o) => ab(catalogMotif('hund', o, t, locale), { SPARK: 150 }),
    drache: () => motif('drache', t('showConfigurator.dragon'), null, v('clipOr:fs-drache:dragonRise', t('showConfigurator.showclip.dragonCaption')), v('dragonHead', t('showConfigurator.dragonHeadCaption')), ['HORIZON', 0]),
    dinosaurier: () => showClip('dinosaurier', t('showConfigurator.showclip.dino'), t('showConfigurator.showclip.dinoCaption'), 'fs-dino', 300),
    eulenaugen: () => showClip('eulenaugen', t('showConfigurator.showclip.owl'), t('showConfigurator.showclip.owlCaption'), 'fs-eulenaugen', 300),
    quallen: () => showClip('quallen', t('showConfigurator.showclip.jellyfish'), t('showConfigurator.showclip.jellyfishCaption'), 'fs-quallen', 300),
    delfin: () => ab(motif('delfin', t('showConfigurator.dolphin'), v('dolphin2d', t('showConfigurator.aDolphinOverAWave')), v('dolphin3d', t('showConfigurator.aDolphinJumpsOutOfTheWaterIn3d')), v('dolphinStory', t('showConfigurator.wavesOneDolphinJumpsDivesInTwoDolphinsJumpIn'))), { SPARK: 150, HORIZON: 250 }),
    tintenfisch: () => ab(motif('tintenfisch', t('showConfigurator.octopus'), null, v('octopus3d', t('showConfigurator.octopus3dCaption')), v('octopusStory', t('showConfigurator.octopusStoryCaption')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    walfontaene: () => showClip('walfontaene', t('showConfigurator.showclip.whale'), t('showConfigurator.showclip.whaleCaption'), 'st-wal', 800),
    delfinqualle: () => showClip('delfinqualle', t('showConfigurator.showclip.dolphinJelly'), t('showConfigurator.showclip.dolphinJellyCaption'), 'st-delfin-qualle', 800),
    ring: () => motif('ring', t('showConfigurator.rings'), v('weddingRings2d', t('showConfigurator.twoWeddingRingsTheStoneSparkles')), v('ringsLink', t('showConfigurator.twoWeddingRingsIntertwineIn3dAndBecomeASolitaire')), v('ringsLink', t('showConfigurator.twoWeddingRingsIntertwineIn3dAndBecomeASolitaire'))),
    antrag: () => motif('antrag', t('showConfigurator.proposal'), null, v('ringStory', t('showConfigurator.aRingBoxOpensTheRingFindsTheRingFinger')), v('ringStory', t('showConfigurator.aRingBoxOpensTheRingFindsTheRingFinger')), H1),
    erstertanz: () => ab(motif('erstertanz', t('showConfigurator.firstDance'), null, v('firstDance3d', t('showConfigurator.firstDance3dCaption')), v('firstDanceStory', t('showConfigurator.firstDanceStoryCaption')), ['HORIZON', 0]), { HORIZON: 300, ODYSSEY: 300 }),
    spalier: () => ab(motif('spalier', t('showConfigurator.spalier'), null, v('spalier3d', t('showConfigurator.spalier3dCaption')), v('spalierStory', t('showConfigurator.spalierStoryCaption')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    tanzpavillon: () => ab(motif('tanzpavillon', t('showConfigurator.tanzpavillon.label'), null, v('pavilionWaltz3d', t('showConfigurator.tanzpavillon.caption3d')), v('pavilionWaltzStory', t('showConfigurator.tanzpavillon.captionStory')), ['HORIZON', 0]), { HORIZON: 600, ODYSSEY: 600 }),
    pralinen: () => ab(motif('pralinen', t('showConfigurator.pralinen'), null, v('pralinen3d', t('showConfigurator.pralinen3dCaption')), v('pralinenStory', t('showConfigurator.pralinenStoryCaption')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    'herz-szene': () => motif('herz-szene', t(EIGENE_3DPLUS_SZENE['herz']), null, tunnel, tunnel, ['HORIZON', 0]),
    herz: () => withoutTier(motif('herz', t('showConfigurator.heart'), v('heart2d', t('showConfigurator.aHeartLightTravelsAlongItsOutline')), tunnel, v('heartsStory', t('showConfigurator.cupidSArrowStrikesA3dHeartTwoHeartsOrbit'))), 'HORIZON', 'herz-szene'),
    initialen: () => ({ ...motif('initialen', catalogName('initialen', locale), { build: 'textSPARK', caption: t('showConfigurator.aHeartWithYourInitials'), value: 'A & T', style: 'initials', occasion: 'hochzeit' }, null, null), flat: true }),
    fluegelherz: () => motif('fluegelherz', t('showConfigurator.wingedHeart.label'), null, wings, wings, ['HORIZON', 0]),
    glaeser: (o) => withCatalogSpark(motif('glaeser', t('showConfigurator.sparklingGlasses'), v('flutes2d', t('showConfigurator.twoChampagneGlassesClinkLightGlidesAcrossTheGlass')), v('flutesStory', t('showConfigurator.theGlassesStrikeThePearlsRiseAsHeart')), v('flutesStory', t('showConfigurator.theGlassesStrikeThePearlsRiseAsHeart'))), 'anstossen', o, t, locale),
    falter: (o) => withCatalogSpark(motif('falter', t('showConfigurator.butterfly'), v('butterfly2d', t('showConfigurator.aButterflyTheWingsShimmering')), v('butterfly3d', t('showConfigurator.aButterflyIn3dStrikesWithItsWings')), v('butterflyStory', t('showConfigurator.a3dButterflyLandsOnAFlowerTheFlowerBecomes')), S1), 'schmetterling', o, t, locale),
    lotus: () => ab(motif('lotus', t('showConfigurator.lotusFlowers'), null, v('lotus3d', t('showConfigurator.twoLotusFlowersIn3dRotateIntoEachOther')), v('lotusStory', t('showConfigurator.twoBudsBloomRotateIntoEachOtherAndBecomeA')), H1), { HORIZON: 400, ODYSSEY: 400 }),
    noten: () => motif('noten', t('packageDetails.music'), v('notes2d', t('showConfigurator.twoNotesWeighInTime')), v('harpStory', t('showConfigurator.theStringsSoundNTheNotesFlyNOfThem')), v('harpStory', t('showConfigurator.theStringsSoundNTheNotesFlyNOfThem'))),
    orgel: () => ab(motif('orgel', t('showConfigurator.organ'), null, v('organ3d', t('showConfigurator.organ3dCaption')), v('organStory', t('showConfigurator.organStoryCaption')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    bassgitarre: () => ab(motif('bassgitarre', t('showConfigurator.bassgitarre.label'), null, v('bassGuitar3d', t('showConfigurator.bassgitarre.caption3d')), v('bassGuitarStory', t('showConfigurator.bassgitarre.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    buch: () => motif('buch', t('showConfigurator.book'), v('book2d', t('showConfigurator.anOpenBookLightFlipsThePages')), v('bookStory', t('showConfigurator.theBookOpensAPenWritesTheLinesRise')), v('bookStory', t('showConfigurator.theBookOpensAPenWritesTheLinesRise'))),
    vorhang: () => motif('vorhang', t('showConfigurator.curtain'), v('curtain', t('showConfigurator.theCurtainMovesInTheAirDraft')), v('curtainStory', t('showConfigurator.curtainOnGoldRainFallsAStarRises')), v('curtainStory', t('showConfigurator.curtainOnGoldRainFallsAStarRises'))),
    ledwand: () => showClip('ledwand', t('showConfigurator.showclip.ledWall'), t('showConfigurator.showclip.ledWallCaption'), 'fs-led-wand', 300),
    tigeraugen: () => showClip('tigeraugen', t('showConfigurator.showclip.tiger'), t('showConfigurator.showclip.tigerCaption'), 'fs-tigeraugen', 300),
    portraets: () => showClip('portraets', t('showConfigurator.showclip.portraits'), t('showConfigurator.showclip.portraitsCaption'), 'fs-portraet-blitz+fs-portraet-bart', 300, { horizon: 'swing,sweep', odyssey: 'turn,sweep' }),
    toepferscheibe: () => ab(motif('toepferscheibe', t('showConfigurator.potteryWheel'), null, v('potteryWheel3d', t('showConfigurator.potteryWheel3dCaption')), v('potteryWheelStory', t('showConfigurator.potteryWheelStoryCaption')), ['HORIZON', 0]), { HORIZON: 300, ODYSSEY: 300 }),
    maske: () => motif('maske', t('showConfigurator.masks'), v('masks', t('showConfigurator.theatreMasksComedyAndTragedyWeighThemselves')), v('maskStory', t('showConfigurator.comedyAndTragedyJoinToFormTheTheatreSymbol')), v('maskStory', t('showConfigurator.comedyAndTragedyJoinToFormTheTheatreSymbol'))),
    welle: (o) => ab(catalogMotif('welle', o, t, locale), { SPARK: 200 }),
    tanz: () => motif('tanz', t('showConfigurator.dance'), v('dancer2d', t('showConfigurator.aDancerHerRockSwings')), v('dancer3d', t('showConfigurator.theDancerTurnsIn3dTheRockFlies')), v('dancerStory', t('showConfigurator.theDancerTurnsTheSkirtBecomesTheFlowerTheFlower')), H1),
    reiter: () => showClip('reiter', t('showConfigurator.showclip.rider'), t('showConfigurator.showclip.riderCaption'), 'bk-reiter', 600),
    flammen: () => showClip('flammen', t('showConfigurator.showclip.flames'), t('showConfigurator.showclip.flamesCaption'), 'bk-flammen', 600),
    mondsichel: () => showClip('mondsichel', t('showConfigurator.showclip.moon'), t('showConfigurator.showclip.moonCaption'), 'bk-mond', 600),
    totenkopf: () => showClip('totenkopf', t('showConfigurator.showclip.skull'), t('showConfigurator.showclip.skullCaption'), 'bk-totenkopf', 600),
    teufel: () => ab(motif('teufel', 'Bokkenrijders', null, v('showclip:bk-teufel', t('showScenes.theDevilFromOurBokkenrijdersShow')), v('bokkenrijdersStory', t('showConfigurator.bokkenrijdersStoryCaption')), ['HORIZON', 0]), { HORIZON: 600, ODYSSEY: 600 }),
  };
}
/** Builder einer Motiv-ID: eigener Eintrag, sonst echtes Logo (logo-<id>), sonst Katalogmotiv mit gleichem Schlüssel. */
function buildMotif(builders, id, occasion, t, locale) {
  if (Object.hasOwn(builders, id)) return builders[id](occasion);
  if (id.startsWith('logo-') && Object.hasOwn(SHOW_LOGO_BASE, id.slice(5))) return showLogo(id.slice(5), t);
  if (Object.hasOwn(catalog.motifs, id)) return catalogMotif(id, occasion, t, locale);
  throw new Error(`Motiv ${id} hat keinen Builder (show-configurator.js, catalog-motifs.json oder SHOW_LOGOS)`);
}
/** Alle Motiv-IDs, für die es einen Builder gibt (Abgleich der Registry, scripts/sync-motifs-registry.mjs). */
export function builderMotifIds() {
  const t = createTranslator('de');
  return [...new Set([...Object.keys(motifBuilders(t, 'de')), ...Object.keys(SHOW_LOGO_BASE).map((id) => `logo-${id}`), ...Object.keys(catalog.motifs)])];
}

/** Schwelle aller Fassungen anheben (nie senken); unverändert, wenn keine Fassung darunter liegt. */
function raise(m, n) {
  if (!n || !Object.values(m.tiers).some((x) => (x.minDrones ?? 0) < n)) return m;
  return ab(m, Object.fromEntries(Object.keys(m.tiers).map((pkg) => [pkg, n])));
}
/**
 * Redaktionelle Angaben an ein technisch gebautes Motiv legen: Name und Bildunterschrift (je Sprache, leer = Standardtext),
 * Mindestzahl (hebt nur an), Referenz-Link echter Logos, ausgeschlossene Arten des Eintrags.
 */
function editorial(m, entry, item, locale) {
  let out = m;
  const name = entry.name?.[locale];
  if (name) out = { ...out, label: name };
  const caption = entry.caption?.[locale];
  if (caption) out = { ...out, tiers: Object.fromEntries(Object.entries(out.tiers).map(([pkg, x]) => [pkg, { ...x, caption }])) };
  if (out.realLogo) out = { ...out, tiers: Object.fromEntries(Object.entries(out.tiers).map(([pkg, x]) => [pkg, { ...x, ref: entry.referenceSlug ?? undefined }])) };
  for (const pkg of item.excludeTiers ?? []) if (out.tiers[pkg]) out = withoutTier(out, pkg, out.coveredBy);
  return raise(raise(out, entry.minDrones ?? 0), item.minDronesOverride ?? 0);
}
/** Eigene Namen der Themen quer über die Anlässe (CONFIGURATOR_OWN_LABEL); statische Schlüssel für den UI-Wächter. */
const OWN_LABELS = { silvester: (t) => t('showConfigurator.winterAndNewYear'), jubilaeum: (t) => t('showConfigurator.jubilee') };

/**
 * Anlässe des Konfigurators als Projektion: Abfolge (configurator-playlists.json) × Motiv-Registry (motifs-registry.json)
 * × technische Builder. Ausgeschaltete Einträge und Motive fehlen einfach; die Freischalt-Logik (playable, unlockAt) liest
 * nur das Ergebnis. Wächter: scripts/motifs-configurator-parity.test.mjs, scripts/show-unlock.test.mjs.
 * Runde 11 (Marc, 1.11.2026): Die Anlässe stehen in derselben Ordnung wie die Anlass-Karten der Startseite; `season` wie an
 * den Karten (bySeason unten). 12.12.2026 (Marc: gleiche Dinge gleich benennen): Abfolgen mit genau einem Gegenstück tragen
 * den Namen ihres Anlasses aus occasions.json; nur die Themen quer über die Anlässe (CONFIGURATOR_OWN_LABEL) eigene.
 * @param {string} locale
 * @param {{ registry: { motifs: any[] }, playlists: { playlists: any[] } }} [data]
 */
export function projectOccasions(locale, data = DATA) {
  const t = createTranslator(locale), builders = motifBuilders(t, locale);
  const registry = new Map(data.registry.motifs.map((m) => [m.id, m]));
  return data.playlists.playlists.map((p) => {
    const label = CONFIGURATOR_OWN_LABEL.has(p.id) ? OWN_LABELS[p.id](t) : occasionLabel(p.formOccasion, locale);
    const motifs = p.items.flatMap((item) => {
      const entry = registry.get(item.motifId);
      if (!item.enabled || !entry?.enabled) return [];
      return byStufe(editorial(buildMotif(builders, item.motifId, p.id, t, locale), entry, item, locale), t);
    });
    return { id: p.id, label, ...(p.season ? { season: [...p.season] } : {}), motifs, anlass: p.formOccasion };
  });
}
const occasionsFor = (locale) => projectOccasions(locale);


/**
 * Runde 9 (Marc 20.11.2026: „bei 3D … wirklich einfache Elemente, und dann die komplexen 3D-Elemente eher bei 3D Plus“):
 * Stufe jeder 3D-Fassung aus scenes/catalog-3d/stufen.js (Formklasse → '3D' | '3D+', Einstufung des 3D-Agenten).
 * - Stufe 3D+: keine HORIZON-Fassung, das Motiv spielt nur in 3D+ (ODYSSEY).
 * - Katalogmotiv ohne echte 3D-Fassung (weder im Register noch als räumliche Katalogformation): nur in 2D, keine flache
 *   Ersatzfassung in 3D oder 3D+.
 * - eigene Motive: Stufe aus STUFE_EIGEN; reine Geschichten (nur ODYSSEY, z. B. das Finale) bleiben, wie sie sind.
 * Wächter: src/scripts/show-art-motifs.test.mjs.
 */
export function stufeOf(m) {
  if ('flat' in m) return stufeKatalog(m.catalog) ?? STUFE_FORMATION[m.catalog];
  return STUFE_EIGEN[m.of ?? m.id]?.[0];
}
/**
 * Runde 9 (b): 3D+-Motive, deren einzelne 3D-Szene sonst nirgends mehr liefe, weil in 3D+ nur die Geschichte spielt. Sie
 * stehen in 3D+ als eigenes Motiv direkt vor der Geschichte (nicht in 3D), mit eigenem Namen (akomo-Entwürfe). Fußball und
 * Kopfsprung: neu gebaut in scenes/catalog-3d/sport.js. Jedes neue 3D+-Motiv mit eigener 3D-Szene gehört hier hinein
 * (Wächter: src/scripts/show-art-motifs.test.mjs).
 */
const EIGENE_3DPLUS_SZENE = {
  fussball: 'showConfigurator.motif.shot', sprung: 'showConfigurator.motif.jump',
  kolibri: 'showConfigurator.motif.kolibriScene', delfin: 'showConfigurator.motif.delfinScene',
  falter: 'showConfigurator.motif.falterScene', lotus: 'showConfigurator.motif.lotusScene', riesenrad: 'showConfigurator.motif.riesenradScene',
  tanz: 'showConfigurator.motif.tanzScene', herz: 'showConfigurator.motif.herzScene', vorhang: 'showConfigurator.motif.vorhangScene',
  feuerwerk: 'showConfigurator.motif.feuerwerkScene',
};
function byStufe(m, t) {
  const stufe = stufeOf(m), tiers = { ...m.tiers };
  // 12.12.2026 (Marc): Ohne 3D/3D+-Trennung im Konfigurator spielen auch Figuren, Tiere, Fahrzeuge und Szenen (Stufe '3D+')
  // schon ab 200 Drohnen in HORIZON; nur flache Katalogmotive ohne 3D-Fassung bleiben ausschließlich in 2D (SPARK).
  if (!stufe && 'flat' in m) { delete tiers.HORIZON; delete tiers.ODYSSEY; }
  const left = PACKAGE_ORDER.filter((p) => tiers[p]);
  if (!left.length) return [];
  const flat = 'flat' in m ? { flat: !stufe } : {};
  return [{ ...m, ...flat, tiers, stufe: stufe ?? null, minDrones: Math.min(...left.map((p) => tiers[p].minDrones ?? 0)) }];
}

/**
 * Runde 9 (c): Art der Show für einen Direktlink auf ein Motiv (?motiv=…&art=…). Spielt das Motiv in der verlinkten Art
 * nicht, gilt die nächste Art, in der es spielt, zuerst die größeren (3D → 3D+), dann die kleineren (3D → 2D); null, wenn
 * es in keiner spielt. Der Konfigurator sagt den Wechsel mit dem kurzen Hinweis unter dem Regler.
 */
export function artForMotif(m, art) {
  if (m.tiers[ART_TIER[art]]) return art;
  const i = SHOW_ARTS.indexOf(art), order = [...SHOW_ARTS.slice(i + 1), ...SHOW_ARTS.slice(0, i).reverse()];
  return order.find((a) => m.tiers[ART_TIER[a]]) ?? null;
}
/** Anlass eines Motivs für einen Direktlink ohne ?anlass: der erste Anlass, der es führt. */
export const occasionOfMotif = (occasions, id) => occasions.find((o) => o.motifs.some((m) => m.id === id)) ?? null;
export const OCCASIONS = occasionsFor(defaultLocale);
export const getConfiguratorContent = (locale = defaultLocale) => ({ STEPS: stepsFor(locale), OCCASIONS: occasionsFor(locale) });

/**
 * Saisonale Ordnung wie bei den Anlass-Karten der Startseite (Occasions.astro): Einträge, deren `season` den Monat
 * enthält, rücken in ihrer bisherigen Reihenfolge nach vorn, alle anderen folgen unverändert. Stabil und ohne Seiteneffekt.
 * @template {{ season?: readonly number[] }} T
 * @param {readonly T[]} list
 * @param {number} [month] 1–12, Standard: der aktuelle Monat
 * @returns {T[]}
 */
export function bySeason(list, month = new Date().getMonth() + 1) {
  const now = (x) => Boolean(x.season?.includes(month));
  return [...list.filter(now), ...list.filter((x) => !now(x))];
}
