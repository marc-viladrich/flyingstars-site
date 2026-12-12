import {formOccasionFor,occasionLabel,CONFIGURATOR_OWN_LABEL} from './occasions.mjs';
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

/**
 * Runde 10 (Marc 20.11.2026: „mindestens 2 freigeschaltete Motive“ bei 3D 250 und 2D 150, „Einige von den 110er/120er
 * Motiven könnten wir auf die 100-Drohnen-Kategorie runterbringen, damit es am Anfang nicht so leer wirkt“): Freischaltungen
 * gibt es nur auf diesen Stufen je Art, keine einzelnen bei 110, 130 oder 170. Jede Stufe, die etwas freischaltet, schaltet
 * mindestens zwei Motive frei (Wächter: scripts/show-unlock.test.mjs, über alle Anlässe und Arten).
 */
// Runde 11 (Marc 20.11.2026: „für ALLE Anlässe für jede 100er Steigerungsstufe mindestens 2 Motive … sonst checkt man den
// Mehrwert von mehr Drohnen nicht“): über den alten Stufen jede volle Hundert bis 1000. 2D endet bei 300, ab 400 wird
// 2D automatisch 3D (TWO_D_LIMIT in show-packages.ts). Große Motive liegen in scenes/gross/ und laden je Motiv nach.
const HUNDREDS = (from) => Array.from({ length: (1500 - from) / 100 + 1 }, (_, i) => from + i * 100);
export const STAGES = { SPARK: [100, 150, 200, 300], HORIZON: [200, 250, ...HUNDREDS(300)], ODYSSEY: [300, ...HUNDREDS(400)] };
/** Kleinste Stufe ab n (über der letzten: n selbst, der Wächter meldet das). */
const stage = (pkg, n) => STAGES[pkg].find((s) => s >= n) ?? n;
/** Schwelle einer Katalogfassung: die gezählte Punktzahl (min), auf die Stufe der Art gebündelt. */
function catalogAb(key, pkg, min, first) {
  if (pkg === 'SPARK') return SPARK_AB.get(key) ?? stage(pkg, Math.max(min, 100));
  return stage(pkg, first ? Math.max(min, DRONE_RANGES[pkg].min) : DRONE_RANGES[pkg].min);
}
/**
 * Runde 10, Nachrunde (Marc: die aufwendigeren 3D-Körper „eher nein“ erst ab 250, sie bleiben bei 200): Kein Katalogmotiv mit
 * 3D-Fassung braucht mehr als 200 Drohnen (das größte, der Wasserball, hat 186 Punkte). 3D 250 schaltet darum in jedem Anlass
 * zwei Zugaben frei: thematisch passende 3D-Motive aus anderen Anlässen, die dort neu sind (in 2D ab 150, in 3D+ ab 300).
 */
const zugabe = (m) => ab(m, { SPARK: 150, HORIZON: 250 });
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

/** Sprossen der Leiter in Reihenfolge (alle Pakete), z. B. [100, 150, 200, 250, 300, 450]. */
export const UNLOCK = Object.values(LADDER).flat().sort((a, b) => a - b);
/** Spielt dieses Motiv im Paket bei dieser Drohnenzahl? (Mindestzahl an der Fassung des Pakets) */
export const playable = (m, pkg, drones) => Boolean(m.tiers[pkg]) && (m.tiers[pkg].minDrones ?? 0) <= drones;
/** Paket, dessen Bereich die Drohnenzahl enthält (wie packageForDrones in show-packages.ts, hier ohne TS-Import im Skript). */
const pkgOf = (drones) => PACKAGE_ORDER.find((p) => drones <= DRONE_RANGES[p].max) ?? PACKAGE_ORDER[PACKAGE_ORDER.length - 1];
/** Ab welcher Drohnenzahl über `drones` hinaus das Motiv spielt (auf dem ganzen Regler); null, wenn es schon spielt. */
// Runde 5 (Show-Art): mit `tier` gilt die Fassung der gewählten Art der Show (2D = SPARK, 3D = HORIZON, Storytelling =
// ODYSSEY) über den ganzen Regler, unabhängig vom früheren Drohnenbereich des Pakets.
export function unlockAt(m, drones, tier) {
  if (tier) { const at = m.tiers[tier]?.minDrones; return at !== undefined && at > drones ? at : null; }
  if (playable(m, pkgOf(drones), drones)) return null;
  const at = PACKAGE_ORDER.filter((p) => m.tiers[p]).map((p) => Math.max(m.tiers[p].minDrones ?? 0, DRONE_RANGES[p].min)).filter((c) => c > drones && pkgOf(c) && c <= DRONE_RANGES[pkgOf(c)].max);
  return at.length ? Math.min(...at) : null;
}

/** Motifs in the order they play; after the last one the sequence starts again. Eleventh version (10 October 2026):
 * five motifs per occasion and a sixth occasion, anchored on FlyingStars' shows and Marc's reference picks
 * (freelance/clients/flyingstars/06-show-animationen-2026-10/anker-runde-2). Motifs are own designs, not copies. */
// Runde 11 (Marc, 1.11.2026): Die Anlässe stehen in derselben Ordnung wie die Anlass-Karten der Startseite
// (src/content/pages/index.yaml, Section `occasions`): Unternehmen → Launch, gleich danach Jubiläum (auch Unternehmen),
// Städte & Gemeinden → Stadtfest, Hochzeit & Privat → Hochzeit, Festivals & Konzerte → Kultur, Silvester → Winter &
// Silvester. Agenturen und Indoor haben keinen eigenen Anlass. `season` wie an den Karten: In diesen Monaten rückt der
// Anlass nach vorn (bySeason unten). Vorausgewählt ist der erste Anlass dieser Ordnung, ein ?anlass=… gewinnt.
function occasionsFor(locale) { const t = createTranslator(locale);
return  [
  // Reihenfolge der Motive = Ablauf der Show. Die letzte Angabe ist die Sprosse der Freischalt-Leiter (ohne Angabe: SPARK-Einstieg).
  // Runde 24: Katalogmotive (catalogMotif) spielen ab ihrer gezählten Punktzahl; withCatalogSpark ersetzt nur die SPARK-Fassung.
  // Moritz' Preistext (17.11.2026): Winter & Silvester zuerst, „Launch“ heißt „Marketing“ (die ID bleibt für bestehende Links)
  { id: 'silvester', label: t('showConfigurator.winterAndNewYear'), season: [11, 12], motifs: [
    // 12.12.2026 (Marc): Ohne 3D/3D+-Trennung laufen Wink-Animationen und Zerlegen/Zusammensetzen schon ab 200 Drohnen.
    motif('schnee', t('showConfigurator.lightTree'), v('snow2d', t('showConfigurator.aSnowflakeTurns')), v('snowTreeStarStory', t('showConfigurator.aSnowflakeBecomesATreeOfLightsItsStarGrowsBig')), v('snowTreeStarStory', t('showConfigurator.aSnowflakeBecomesATreeOfLightsItsStarGrowsBig'))),
    ab(motif('spiralbaum', t('showConfigurator.spiralbaum.label'), null, v('spiralTreePlus3d', t('showConfigurator.spiralbaum.caption3d')), v('spiralTreePlusStory', t('showConfigurator.spiralbaum.captionStory')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    ab(motif('sternenkuppel', t('showConfigurator.sternenkuppel.label'), null, v('starDome3d', t('showConfigurator.sternenkuppel.caption3d')), v('starDomeStory', t('showConfigurator.sternenkuppel.captionStory')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    ab(motif('adventskranz', t('showConfigurator.adventskranz.label'), v('adventskranz2d', t('showConfigurator.adventskranz.caption2d')), v('adventskranz3d', t('showConfigurator.adventskranz.caption3d')), v('adventskranzStory', t('showConfigurator.adventskranz.captionStory'))), { SPARK: 150, HORIZON: 200, ODYSSEY: 300 }),
    ab(motif('schlitten', t('showConfigurator.schlitten.label'), null, v('sleigh3d', t('showConfigurator.schlitten.caption3d')), v('sleighStory', t('showConfigurator.schlitten.captionStory')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    ab(motif('rentiersprung', t('showConfigurator.rentiersprung.label'), null, v('reindeerLeap3d', t('showConfigurator.rentiersprung.caption3d')), v('reindeerLeapStory', t('showConfigurator.rentiersprung.captionStory')), ['HORIZON', 0]), { HORIZON: 600, ODYSSEY: 600 }),
    ab(motif('schloss', t('showConfigurator.schloss.label'), null, v('castle3d', t('showConfigurator.schloss.caption3d')), v('castleStory', t('showConfigurator.schloss.captionStory')), ['HORIZON', 0]), { HORIZON: 600, ODYSSEY: 600 }),
    ab(motif('polarlicht', t('showConfigurator.polarlicht.label'), null, v('aurora3d', t('showConfigurator.polarlicht.caption3d')), v('auroraStory', t('showConfigurator.polarlicht.captionStory')), ['HORIZON', 0]), { HORIZON: 600, ODYSSEY: 600 }),
    ab(motif('eislaeufer', t('showConfigurator.eislaeufer.label'), null, v('skaters3d', t('showConfigurator.eislaeufer.caption3d')), v('skatersStory', t('showConfigurator.eislaeufer.captionStory')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    motif('uhr', t('showConfigurator.clock'), v('clock', t('showConfigurator.theHandsRunToTwelve')), v('clock3d', t('showConfigurator.3dWatchTheHandsAreRunning')), v('clockStory', t('showConfigurator.midnightSparksSwirlOutAndWriteTheNewYear'))),
    ab(motif('countdown', t('showConfigurator.countdown.label'), null, v('countdown3d', t('showConfigurator.countdown.caption3d')), v('countdownStory', t('showConfigurator.countdown.captionStory')), ['HORIZON', 0]), { HORIZON: 300, ODYSSEY: 300 }),
    ab(motif('weltenuhr', t('showConfigurator.weltenuhr.label'), null, v('celestialClockwork3d', t('showConfigurator.weltenuhr.caption3d')), v('celestialClockworkStory', t('showConfigurator.weltenuhr.captionStory')), ['HORIZON', 0]), { HORIZON: 1000, ODYSSEY: 1000 }),
    catalogMotif('sektflasche', 'silvester', t, locale),
    ab(motif('weinglas', t('showConfigurator.weinglas.label'), null, v('wineGlass3d', t('showConfigurator.weinglas.caption3d')), v('wineGlassStory', t('showConfigurator.weinglas.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    ab(motif('marktplatz', t('showConfigurator.marktplatz.label'), null, v('marketSquare3d', t('showConfigurator.marktplatz.caption3d')), v('marketSquareStory', t('showConfigurator.marktplatz.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    ab(motif('riesenradgross', t('showConfigurator.riesenradgross.label'), null, v('ferrisWheel3d', t('showConfigurator.riesenradgross.caption3d')), v('ferrisWheelStory', t('showConfigurator.riesenradgross.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    ab(motif('metropole', t('showConfigurator.metropole.label'), null, v('harborMetropolis3d', t('showConfigurator.metropole.caption3d')), v('harborMetropolisStory', t('showConfigurator.metropole.captionStory')), ['HORIZON', 0]), { HORIZON: 1000, ODYSSEY: 1000 }),
    withoutTier(withoutTier(catalogMotif('stern', 'silvester', t, locale), 'ODYSSEY', 'schnee'), 'HORIZON', 'schnee'),
    catalogMotif('diskokugel', 'silvester', t, locale),
    catalogMotif('marienkaefer', 'silvester', t, locale),
    withShowClip(catalogMotif('galaxie', 'silvester', t, locale), 'fs-galaxie'),
    catalogMotif('kugel', 'silvester', t, locale),
    catalogMotif('atom', 'silvester', t, locale),
    catalogMotif('glocke', 'silvester', t, locale),
    catalogMotif('schneemann', 'silvester', t, locale),
    catalogMotif('lebkuchen', 'silvester', t, locale),
    catalogMotif('zuckerstange', 'silvester', t, locale),
    catalogMotif('anstossen', 'silvester', t, locale),
    zugabe(catalogMotif('cocktail', 'silvester', t, locale)),
    motif('feuerwerk', t('showConfigurator.fireworks'), v('fireworkSpark', t('showConfigurator.fireworkStarsLightUpOneAfterTheOther')), v('fireworkHorizon', t('showConfigurator.fireworksOfLightStarsBloomAndBurn')), v('fireworkStory', t('showConfigurator.aTrailOfLightRisesStarsBloomInWaves'))),
    ab(catalogMotif('konfetti', 'silvester', t, locale), { HORIZON: 250 }),
    motif('sekt', t('showConfigurator.champagneCork'), null, v('champagne3d', t('showConfigurator.aChampagneBottleIn3dBubblesRiseInTheLight')), v('champagneStory', t('showConfigurator.aChampagneBottleTheCorkPopsAndFliesInAn')), H1),
    motif('finale', t('showConfigurator.finale'), null, null, v('fireworkFinale', t('showConfigurator.finaleAllStarsAtOnceThenGoldenRainFalls')), O1),
    motif('klee', t('showConfigurator.clover'), v('clover2d', t('showConfigurator.aLuckyCloverTurns')), v('clover3d', t('showConfigurator.theLuckyCloverIn3d')), v('cloverStory', t('showConfigurator.threeLeavesBecomeFourHappinessForTheNewYear'))),
  ] },
  { id: 'launch', motifs: [
    motif('logo', 'Logo', v('clipOr:fs-logo:clipOr:fe-logo:logo', t('showConfigurator.exampleLogoWithLightSkating')), v('qrLogoStory', t('showConfigurator.qrLogoStoryCaption')), v('qrLogoStory', t('showConfigurator.qrLogoStoryCaption'))),
    withoutTier(withoutTier(ab(motif('qr', 'QR-Code', v('qr2d', t('showConfigurator.qrCodeWithScanMe')), v('qrHorizon', t('showConfigurator.aLightBeamScansTheQrCodeBuildsUp')), v('qrLogoStory', t('showConfigurator.qrLogoStoryCaption'))), { SPARK: 150 }), 'ODYSSEY', 'logo'), 'HORIZON', 'logo'),
    motif('rakete', t('showConfigurator.rocket'), v('rocket', t('showConfigurator.rocketStagesSeparate')), v('rocketStory', t('showConfigurator.rocketBecomesSatellite')), v('rocketStory', t('showConfigurator.rocketBecomesSatellite'))),
    ab(motif('satellit', t('showConfigurator.satellite'), null, v('satellite3d', t('showConfigurator.satellite3dCaption')), v('satelliteStory', t('showConfigurator.satelliteStoryCaption')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    ab(motif('kompassgross', t('showConfigurator.kompassgross.label'), null, v('compassRose3d', t('showConfigurator.kompassgross.caption3d')), v('compassRoseStory', t('showConfigurator.kompassgross.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    withShowClip(catalogMotif('galaxie', 'launch', t, locale), 'fs-galaxie'),
    catalogMotif('batterie', 'launch', t, locale),
    catalogMotif('atom', 'launch', t, locale),
    ((m) => ({ ...m, tiers: { ...m.tiers, ODYSSEY: { ...m.tiers.ODYSSEY, build: 'robotGripperStory' } } }))(catalogMotif('roboter', 'launch', t, locale)),
    withoutTier(ab(motif('robotergreifer', t('showConfigurator.robotArm'), null, v('robotArm3d', t('showConfigurator.robotArm3dCaption')), v('robotArmStory', t('showConfigurator.robotArmStoryCaption')), ['HORIZON', 0]), { HORIZON: 400 }), 'ODYSSEY', 'roboter'),
    catalogMotif('zahnraeder', 'launch', t, locale),
    ab(motif('foerderband', t('showConfigurator.conveyor'), null, v('conveyor3d', t('showConfigurator.conveyor3dCaption')), v('conveyorStory', t('showConfigurator.conveyorStoryCaption')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    motif('idee', t('showConfigurator.lightBulb'), v('bulb2d', t('showConfigurator.aLightBulbTheIdea')), v('bulbStory', t('showConfigurator.aLightBulbFormsAroundAFilamentAndShines')), v('bulbStory', t('showConfigurator.aLightBulbFormsAroundAFilamentAndShines'))),
    ((m) => ({ ...m, tiers: { ...m.tiers, HORIZON: { ...m.tiers.HORIZON, build: 'tachoCarStory', caption: t('showConfigurator.tachoCarStoryCaption') }, ODYSSEY: { ...m.tiers.ODYSSEY, build: 'tachoCarStory', caption: t('showConfigurator.tachoCarStoryCaption') } } }))(catalogMotif('drehzahl', 'launch', t, locale)),
    withoutTier(withoutTier(catalogMotif('sportwagen', 'launch', t, locale), 'ODYSSEY', 'drehzahl'), 'HORIZON', 'drehzahl'),
    ab(motif('rennstrecke', t('showConfigurator.rennstrecke.label'), null, v('sportsCarTrack3d', t('showConfigurator.rennstrecke.caption3d')), v('sportsCarTrackStory', t('showConfigurator.rennstrecke.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    ab(motif('zeppelin', t('showConfigurator.zeppelin.label'), null, v('zeppelin3d', t('showConfigurator.zeppelin.caption3d')), v('zeppelinStory', t('showConfigurator.zeppelin.captionStory')), ['HORIZON', 0]), { HORIZON: 600, ODYSSEY: 600 }),
    ab(motif('dampflok', t('showConfigurator.dampflok.label'), null, v('steamTrain3d', t('showConfigurator.dampflok.caption3d')), v('steamTrainStory', t('showConfigurator.dampflok.captionStory')), ['HORIZON', 0]), { HORIZON: 600, ODYSSEY: 600 }),
    ab(motif('adler', t('showConfigurator.adler.label'), null, v('eagle3d', t('showConfigurator.adler.caption3d')), v('eagleStory', t('showConfigurator.adler.captionStory')), ['HORIZON', 0]), { HORIZON: 600, ODYSSEY: 600 }),
    ab(motif('astronaut', t('showConfigurator.astronaut.label'), null, v('astronaut3d', t('showConfigurator.astronaut.caption3d')), v('astronautStory', t('showConfigurator.astronaut.captionStory')), ['HORIZON', 0]), { HORIZON: 800, ODYSSEY: 800 }),
    ab(motif('erde', t('showConfigurator.erde.label'), null, v('earthGlobe3d', t('showConfigurator.erde.caption3d')), v('earthGlobeStory', t('showConfigurator.erde.captionStory')), ['HORIZON', 0]), { HORIZON: 800, ODYSSEY: 800 }),
    ab(motif('metropole', t('showConfigurator.metropole.label'), null, v('harborMetropolis3d', t('showConfigurator.metropole.caption3d')), v('harborMetropolisStory', t('showConfigurator.metropole.captionStory')), ['HORIZON', 0]), { HORIZON: 1000, ODYSSEY: 1000 }),
    ab(motif('phoenix', t('showConfigurator.phoenix.label'), null, v('phoenix3d', t('showConfigurator.phoenix.caption3d')), v('phoenixStory', t('showConfigurator.phoenix.captionStory')), ['HORIZON', 0]), { HORIZON: 1000, ODYSSEY: 1000 }),
    ab(motif('weltenuhr', t('showConfigurator.weltenuhr.label'), null, v('celestialClockwork3d', t('showConfigurator.weltenuhr.caption3d')), v('celestialClockworkStory', t('showConfigurator.weltenuhr.captionStory')), ['HORIZON', 0]), { HORIZON: 1200, ODYSSEY: 1200 }),
    ab(motif('sternenkuppel', t('showConfigurator.sternenkuppel.label'), null, v('starDome3d', t('showConfigurator.sternenkuppel.caption3d')), v('starDomeStory', t('showConfigurator.sternenkuppel.captionStory')), ['HORIZON', 0]), { HORIZON: 1200, ODYSSEY: 1200 }),
    catalogMotif('hubschrauber', 'launch', t, locale),
    ab(catalogMotif('flugzeug', 'launch', t, locale), { HORIZON: 250 }),
    catalogMotif('kugel', 'launch', t, locale),
    catalogMotif('moebius', 'launch', t, locale),
    ab(catalogMotif('pyramide', 'launch', t, locale), { SPARK: 200 }),
    withCatalogSpark(motif('spirale', t('showConfigurator.spiral'), v('spiral2d', t('showConfigurator.aSpiralLightRunningInwards')), v('spiral3d', t('showConfigurator.aSpiralIn3dLightRisesTheWindings')), v('spiralStory', t('showConfigurator.theSpiralBecomesTheTorusThatRotatesByItself')), S1), 'spirale', 'launch', t, locale),
    zugabe(catalogMotif('mikrofon', 'launch', t, locale)),
    zugabe(catalogMotif('stern', 'launch', t, locale)),
  ] },
  { id: 'jubilaeum', label: t('showConfigurator.jubilee'), motifs: [
    motif('wappen', t('showConfigurator.arms'), v('shield', t('showConfigurator.coatOfArmsWithStarAndFlyingFlag')), v('shieldStory', t('showConfigurator.fromTheStarInTheCoatOfArmsBecomesYour')), v('shieldStory', t('showConfigurator.fromTheStarInTheCoatOfArmsBecomesYour'))),
    catalogMotif('ballons', 'jubilaeum', t, locale),
    catalogMotif('fahnen', 'jubilaeum', t, locale),
    motif('fussball', t('showConfigurator.football'), v('kick2d', t('showConfigurator.aPlayerTheBallRotatesOverHisFoot')), v('kickHorizon', t('showConfigurator.thePlayerShootsTheBallSpinsThroughTheAir')), v('kickStory', t('showConfigurator.aPlayerScoresTheBallBecomesYourNumber')), S1),
    ab(motif('fussball3d', t('showConfigurator.fussball3d.label'), null, v('soccerBall3d', t('showConfigurator.fussball3d.caption3d')), v('soccerBallStory', t('showConfigurator.fussball3d.captionStory')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    ab(motif('radfahrer', t('showConfigurator.radfahrer.label'), null, v('cyclist3d', t('showConfigurator.radfahrer.caption3d')), v('cyclistStory', t('showConfigurator.radfahrer.captionStory')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    catalogMotif('jubilaeum30', 'jubilaeum', t, locale),
    catalogMotif('geburtstag', 'jubilaeum', t, locale),
    ((m) => ({ ...m, label: t('showConfigurator.jubeltorte.label'), tiers: { ...m.tiers, HORIZON: { ...m.tiers.HORIZON, build: 'cakeNumberStory', caption: t('showConfigurator.jubeltorte.captionStory') }, ODYSSEY: { ...m.tiers.ODYSSEY, build: 'cakeNumberStory', caption: t('showConfigurator.jubeltorte.captionStory') } } }))(catalogMotif('torte', 'jubilaeum', t, locale, 'jubeltorte')),
    catalogMotif('golfer', 'jubilaeum', t, locale),
    catalogMotif('golfplatz', 'jubilaeum', t, locale),
    catalogMotif('golfcaddy', 'jubilaeum', t, locale),
    catalogMotif('planierraupe', 'jubilaeum', t, locale),
    catalogMotif('bagger', 'jubilaeum', t, locale),
    catalogMotif('lkw', 'jubilaeum', t, locale),
    ab(motif('firmensitz', t('showConfigurator.headquarters'), null, v('headquarters3d', t('showConfigurator.headquarters3dCaption')), v('headquartersStory', t('showConfigurator.headquartersStoryCaption')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    catalogMotif('feuerwehr', 'jubilaeum', t, locale),
    catalogMotif('schluessel', 'jubilaeum', t, locale),
    catalogMotif('sparschwein', 'jubilaeum', t, locale),
    catalogMotif('basketball', 'jubilaeum', t, locale),
    catalogMotif('smiley', 'jubilaeum', t, locale),
    motif('wahrzeichen', t('showConfigurator.landmarks'), v('fernsehturm2d', t('showConfigurator.exampleBerlinTvTowerWithWarningLight')), v('fernsehturm3d', t('showConfigurator.wahrzeichen.fernsehturm3d')), v('fernsehturmPlus', t('showConfigurator.wahrzeichen.fernsehturmPlus'))),
    ab(motif('werkhalle', t('showConfigurator.factoryCampus'), null, v('factoryCampus3d', t('showConfigurator.factoryCampus3dCaption')), v('factoryCampusStory', t('showConfigurator.factoryCampusStoryCaption')), ['HORIZON', 0]), { HORIZON: 700, ODYSSEY: 700 }),
    ab(motif('dampflok', t('showConfigurator.dampflok.label'), null, v('steamTrain3d', t('showConfigurator.dampflok.caption3d')), v('steamTrainStory', t('showConfigurator.dampflok.captionStory')), ['HORIZON', 0]), { HORIZON: 700, ODYSSEY: 700 }),
    ab(motif('astronaut', t('showConfigurator.astronaut.label'), null, v('astronaut3d', t('showConfigurator.astronaut.caption3d')), v('astronautStory', t('showConfigurator.astronaut.captionStory')), ['HORIZON', 0]), { HORIZON: 700, ODYSSEY: 700 }),
    ab(motif('weinglas', t('showConfigurator.weinglas.label'), null, v('wineGlass3d', t('showConfigurator.weinglas.caption3d')), v('wineGlassStory', t('showConfigurator.weinglas.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    ab(motif('kompassgross', t('showConfigurator.kompassgross.label'), null, v('compassRose3d', t('showConfigurator.kompassgross.caption3d')), v('compassRoseStory', t('showConfigurator.kompassgross.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    ab(motif('adler', t('showConfigurator.adler.label'), null, v('eagle3d', t('showConfigurator.adler.caption3d')), v('eagleStory', t('showConfigurator.adler.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    ab(motif('zeppelin', t('showConfigurator.zeppelin.label'), null, v('zeppelin3d', t('showConfigurator.zeppelin.caption3d')), v('zeppelinStory', t('showConfigurator.zeppelin.captionStory')), ['HORIZON', 0]), { HORIZON: 800, ODYSSEY: 800 }),
    ab(motif('phoenix', t('showConfigurator.phoenix.label'), null, v('phoenix3d', t('showConfigurator.phoenix.caption3d')), v('phoenixStory', t('showConfigurator.phoenix.captionStory')), ['HORIZON', 0]), { HORIZON: 800, ODYSSEY: 800 }),
    ab(motif('erde', t('showConfigurator.erde.label'), null, v('earthGlobe3d', t('showConfigurator.erde.caption3d')), v('earthGlobeStory', t('showConfigurator.erde.captionStory')), ['HORIZON', 0]), { HORIZON: 800, ODYSSEY: 800 }),
    ab(motif('metropole', t('showConfigurator.metropole.label'), null, v('harborMetropolis3d', t('showConfigurator.metropole.caption3d')), v('harborMetropolisStory', t('showConfigurator.metropole.captionStory')), ['HORIZON', 0]), { HORIZON: 1000, ODYSSEY: 1000 }),
    ab(motif('weltenuhr', t('showConfigurator.weltenuhr.label'), null, v('celestialClockwork3d', t('showConfigurator.weltenuhr.caption3d')), v('celestialClockworkStory', t('showConfigurator.weltenuhr.captionStory')), ['HORIZON', 0]), { HORIZON: 1000, ODYSSEY: 1000 }),
    withShowClip(
      withShowClip(catalogMotif('handschlag', 'jubilaeum', t, locale), 'ahk-handschlag-100', { SPARK: 'speed=2.5' }),
      'ahk-handschlag', { SPARK: 'speed=2.5' },
    ),
    catalogMotif('stern', 'jubilaeum', t, locale),
    catalogMotif('atom', 'jubilaeum', t, locale),
    catalogMotif('pyramide', 'jubilaeum', t, locale),
    motif('pokal', t('showConfigurator.cup'), v('trophy2d', t('showConfigurator.aCupAboveItSparklingStars')), v('trophyStory', t('showConfigurator.theCupGrowsYourNumberRisesOut')), v('trophyStory', t('showConfigurator.theCupGrowsYourNumberRisesOut'))),
    zugabe(catalogMotif('sektflasche', 'jubilaeum', t, locale)),
    zugabe(catalogMotif('anstossen', 'jubilaeum', t, locale)),
    catalogMotif('konfetti', 'jubilaeum', t, locale),
    motif('sprung', t('showConfigurator.head'), null, v('diveHorizon', t('showConfigurator.theJumperDipsInTheWaterMovesInRings')), v('diveStory', t('showConfigurator.divingBoardTakeOffSplashRipplesSpread')), H1),
    motif('medaille', t('showConfigurator.medal'), null, null, v('medalStory', t('showConfigurator.theRipplesBecomeYourNumberOnAMedalRibbon')), O1),
  ] },
  { id: 'festival', motifs: [
    motif('fernsehturm', t('showConfigurator.wahrzeichen.fernsehturm'), v('fernsehturm2d', t('showConfigurator.wahrzeichen.fernsehturm2d')), v('fernsehturm3d', t('showConfigurator.wahrzeichen.fernsehturm3d')), v('fernsehturmPlus', t('showConfigurator.wahrzeichen.fernsehturmPlus'))),
    motif('brandenburgertor', t('showConfigurator.wahrzeichen.tor'), v('tor2d', t('showConfigurator.wahrzeichen.tor2d')), v('tor3d', t('showConfigurator.wahrzeichen.tor3d')), v('torPlus', t('showConfigurator.wahrzeichen.torPlus'))),
    motif('koelnerdom', t('showConfigurator.wahrzeichen.dom'), v('dom2d', t('showConfigurator.wahrzeichen.dom2d')), v('dom3d', t('showConfigurator.wahrzeichen.dom3d')), v('domPlus', t('showConfigurator.wahrzeichen.domPlus'))),
    motif('elbphilharmonie', t('showConfigurator.wahrzeichen.elphi'), v('elphi2d', t('showConfigurator.wahrzeichen.elphi2d')), v('elphi3d', t('showConfigurator.wahrzeichen.elphi3d')), v('elphiPlus', t('showConfigurator.wahrzeichen.elphiPlus'))),
    motif('rheinturm', t('showConfigurator.wahrzeichen.rheinturm'), v('rheinturm2d', t('showConfigurator.wahrzeichen.rheinturm2d')), v('rheinturm3d', t('showConfigurator.wahrzeichen.rheinturm3d')), v('rheinturmPlus', t('showConfigurator.wahrzeichen.rheinturmPlus'))),
    motif('schwebebahn', t('showConfigurator.wahrzeichen.schwebebahn'), v('schwebebahn2d', t('showConfigurator.wahrzeichen.schwebebahn2d')), v('schwebebahnPlus', t('showConfigurator.wahrzeichen.schwebebahnPlus')), v('schwebebahnPlus', t('showConfigurator.wahrzeichen.schwebebahnPlus'))),
    motif('jahreszahl', t('showConfigurator.wahrzeichen.jahre'), v('jahre2d', t('showConfigurator.wahrzeichen.jahre2d')), v('jahre3d', t('showConfigurator.wahrzeichen.jahre3d')), v('jahrePlus', t('showConfigurator.wahrzeichen.jahrePlus'))),
    motif('bremerschluessel', t('showConfigurator.wahrzeichen.schluessel'), v('schluessel2d', t('showConfigurator.wahrzeichen.schluessel2d')), v('schluessel3d', t('showConfigurator.wahrzeichen.schluessel3d')), v('schluesselPlus', t('showConfigurator.wahrzeichen.schluesselPlus'))),
    ab(motif('frankfurtskyline', t('showConfigurator.wahrzeichen.skyline'), v('skyline2d', t('showConfigurator.wahrzeichen.skyline2d')), v('skyline3d', t('showConfigurator.wahrzeichen.skyline3d')), v('skylinePlus', t('showConfigurator.wahrzeichen.skylinePlus'))), { SPARK: 150 }),
    ab(motif('siegessaeule', t('showConfigurator.wahrzeichen.siegessaeule'), v('siegessaeule2d', t('showConfigurator.wahrzeichen.siegessaeule2d')), v('siegessaeule3d', t('showConfigurator.wahrzeichen.siegessaeule3d')), v('siegessaeulePlus', t('showConfigurator.wahrzeichen.siegessaeulePlus'))), { SPARK: 150 }),
    ab(motif('deutschlandfahne', t('showConfigurator.deutschlandfahne.label'), null, v('germanyFlag3d', t('showConfigurator.deutschlandfahne.caption3d')), v('germanyFlagStory', t('showConfigurator.deutschlandfahne.captionStory')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    ab(motif('eufahne', t('showConfigurator.eufahne.label'), null, v('euFlag3d', t('showConfigurator.eufahne.caption3d')), v('euFlagStory', t('showConfigurator.eufahne.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    catalogMotif('ballons', 'festival', t, locale),
    ab(motif('marktplatz', t('showConfigurator.marktplatz.label'), null, v('marketSquare3d', t('showConfigurator.marktplatz.caption3d')), v('marketSquareStory', t('showConfigurator.marktplatz.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    ab(motif('riesenradgross', t('showConfigurator.riesenradgross.label'), null, v('ferrisWheel3d', t('showConfigurator.riesenradgross.caption3d')), v('ferrisWheelStory', t('showConfigurator.riesenradgross.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    ab(motif('metropole', t('showConfigurator.metropole.label'), null, v('harborMetropolis3d', t('showConfigurator.metropole.caption3d')), v('harborMetropolisStory', t('showConfigurator.metropole.captionStory')), ['HORIZON', 0]), { HORIZON: 1000, ODYSSEY: 1000 }),
    ab(motif('weltenuhr', t('showConfigurator.weltenuhr.label'), null, v('celestialClockwork3d', t('showConfigurator.weltenuhr.caption3d')), v('celestialClockworkStory', t('showConfigurator.weltenuhr.captionStory')), ['HORIZON', 0]), { HORIZON: 1000, ODYSSEY: 1000 }),
    motif('riesenrad', t('showConfigurator.ferrisWheel'), v('wheel2d', t('showConfigurator.aFerrisWheelTurnsItsGondolasHangStill')), v('wheelStory', t('showConfigurator.aFerrisWheelTakesShapeAndTurnsAStarBlooms')), v('wheelStory', t('showConfigurator.aFerrisWheelTakesShapeAndTurnsAStarBlooms'))),
    ab(motif('schallfeld', t('showConfigurator.soundField'), null, v('soundField3d', t('showConfigurator.soundField3dCaption')), v('soundFieldStory', t('showConfigurator.soundFieldStoryCaption')), ['HORIZON', 0]), { HORIZON: 600, ODYSSEY: 600 }),
    motif('equalizer', t('showConfigurator.showclip.equalizer'), v('equalizer2d', t('showConfigurator.showclip.equalizer2d')), v('equalizer3d', t('showConfigurator.showclip.equalizer3d')), v('equalizerStory', t('showConfigurator.showclip.equalizerStory'))),
    catalogMotif('autoscooter', 'festival', t, locale),
    catalogMotif('bierkrug', 'festival', t, locale),
    catalogMotif('cocktail', 'festival', t, locale),
    catalogMotif('stern', 'festival', t, locale),
    catalogMotif('foerderturm', 'festival', t, locale),
    motif('reise', t('showConfigurator.travel'), v('compass2d', t('showConfigurator.aCompassTheNeedleSeeksTheNorth')), v('compass3d', t('showConfigurator.theCompassIn3dTheNeedleSwingsIn')), v('travelStory', t('showConfigurator.theCityBecomesAMapPinsLightUpAndA'))),
    ab(motif('kompassgross', t('showConfigurator.kompassgross.label'), null, v('compassRose3d', t('showConfigurator.kompassgross.caption3d')), v('compassRoseStory', t('showConfigurator.kompassgross.captionStory')), ['HORIZON', 0]), { HORIZON: 600, ODYSSEY: 600 }),
    motif('flieger', t('showConfigurator.paperPlane'), null, null, v('planeStory', t('showConfigurator.aPaperPlaneFollowsTheRouteAndCirclesTheCompass')), O1),
    ab(motif('fussball3d', t('showConfigurator.fussball3d.label'), null, v('soccerBall3d', t('showConfigurator.fussball3d.caption3d')), v('soccerBallStory', t('showConfigurator.fussball3d.captionStory')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    ab(motif('radfahrer', t('showConfigurator.radfahrer.label'), null, v('cyclist3d', t('showConfigurator.radfahrer.caption3d')), v('cyclistStory', t('showConfigurator.radfahrer.captionStory')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    ab(motif('zeppelin', t('showConfigurator.zeppelin.label'), null, v('zeppelin3d', t('showConfigurator.zeppelin.caption3d')), v('zeppelinStory', t('showConfigurator.zeppelin.captionStory')), ['HORIZON', 0]), { HORIZON: 800, ODYSSEY: 800 }),
    ab(motif('dampflok', t('showConfigurator.dampflok.label'), null, v('steamTrain3d', t('showConfigurator.dampflok.caption3d')), v('steamTrainStory', t('showConfigurator.dampflok.captionStory')), ['HORIZON', 0]), { HORIZON: 800, ODYSSEY: 800 }),
    ab(motif('schloss', t('showConfigurator.schloss.label'), null, v('castle3d', t('showConfigurator.schloss.caption3d')), v('castleStory', t('showConfigurator.schloss.captionStory')), ['HORIZON', 0]), { HORIZON: 800, ODYSSEY: 800 }),
    ab(motif('adler', t('showConfigurator.adler.label'), null, v('eagle3d', t('showConfigurator.adler.caption3d')), v('eagleStory', t('showConfigurator.adler.captionStory')), ['HORIZON', 0]), { HORIZON: 600, ODYSSEY: 600 }),
    catalogMotif('kind', 'festival', t, locale),
    catalogMotif('anker', 'festival', t, locale),
    catalogMotif('leuchtturm', 'festival', t, locale),
    catalogMotif('traktor', 'festival', t, locale),
    catalogMotif('berge', 'festival', t, locale),
    catalogMotif('wasserball', 'festival', t, locale),
    zugabe(catalogMotif('mikrofon', 'festival', t, locale)),
    zugabe(catalogMotif('sonne', 'festival', t, locale)),
    ab(motif('kolibri', t('showConfigurator.kolibrium'), v('hummingbird2d', t('showConfigurator.aHummingbirdTheWingsSwirlInTheLight')), v('clipOr:fs-kolibri|hover:hummingbird3d', t('showConfigurator.aHummingbirdIn3dThatBeatsWings')), v('hummingbirdStory', t('showConfigurator.aHummingbirdFliesToFlowerDrinksAndAscends'))), { SPARK: 150 }),
    ab(catalogMotif('biene', 'festival', t, locale), { SPARK: 150 }),
    ab(catalogMotif('hund', 'festival', t, locale), { SPARK: 150 }),
    motif('drache', t('showConfigurator.dragon'), null, v('clipOr:fs-drache:dragonRise', t('showConfigurator.showclip.dragonCaption')), v('dragonHead', t('showConfigurator.dragonHeadCaption')), ['HORIZON', 0]),
    showClip('dinosaurier', t('showConfigurator.showclip.dino'), t('showConfigurator.showclip.dinoCaption'), 'fs-dino', 300),
    showClip('eulenaugen', t('showConfigurator.showclip.owl'), t('showConfigurator.showclip.owlCaption'), 'fs-eulenaugen', 300),
    showClip('quallen', t('showConfigurator.showclip.jellyfish'), t('showConfigurator.showclip.jellyfishCaption'), 'fs-quallen', 300),
    ab(motif('delfin', t('showConfigurator.dolphin'), v('dolphin2d', t('showConfigurator.aDolphinOverAWave')), v('dolphin3d', t('showConfigurator.aDolphinJumpsOutOfTheWaterIn3d')), v('dolphinStory', t('showConfigurator.wavesOneDolphinJumpsDivesInTwoDolphinsJumpIn'))), { SPARK: 150, HORIZON: 250 }),
    ab(motif('tintenfisch', t('showConfigurator.octopus'), null, v('octopus3d', t('showConfigurator.octopus3dCaption')), v('octopusStory', t('showConfigurator.octopusStoryCaption')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    ab(motif('buckelwal', t('showConfigurator.buckelwal.label'), null, v('whale3d', t('showConfigurator.buckelwal.caption3d')), v('whaleStory', t('showConfigurator.buckelwal.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    catalogMotif('elefant', 'festival', t, locale),
    catalogMotif('hasen', 'festival', t, locale),
    catalogMotif('robbe', 'festival', t, locale),
    catalogMotif('strandliege', 'festival', t, locale),
    catalogMotif('palme', 'festival', t, locale),
    catalogMotif('kuhufo', 'festival', t, locale),
  ] },
  { id: 'hochzeit', motifs: [
    motif('ring', t('showConfigurator.rings'), v('weddingRings2d', t('showConfigurator.twoWeddingRingsTheStoneSparkles')), v('ringsLink', t('showConfigurator.twoWeddingRingsIntertwineIn3dAndBecomeASolitaire')), v('ringsLink', t('showConfigurator.twoWeddingRingsIntertwineIn3dAndBecomeASolitaire'))),
    motif('antrag', t('showConfigurator.proposal'), null, v('ringStory', t('showConfigurator.aRingBoxOpensTheRingFindsTheRingFinger')), v('ringStory', t('showConfigurator.aRingBoxOpensTheRingFindsTheRingFinger')), H1),
    ab(motif('erstertanz', t('showConfigurator.firstDance'), null, v('firstDance3d', t('showConfigurator.firstDance3dCaption')), v('firstDanceStory', t('showConfigurator.firstDanceStoryCaption')), ['HORIZON', 0]), { HORIZON: 300, ODYSSEY: 300 }),
    catalogMotif('doppelherz', 'hochzeit', t, locale),
    catalogMotif('tor', 'hochzeit', t, locale),
    ab(motif('spalier', t('showConfigurator.spalier'), null, v('spalier3d', t('showConfigurator.spalier3dCaption')), v('spalierStory', t('showConfigurator.spalierStoryCaption')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    ab(motif('riesenradgross', t('showConfigurator.riesenradgross.label'), null, v('ferrisWheel3d', t('showConfigurator.riesenradgross.caption3d')), v('ferrisWheelStory', t('showConfigurator.riesenradgross.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    ab(motif('tanzpavillon', t('showConfigurator.tanzpavillon.label'), null, v('pavilionWaltz3d', t('showConfigurator.tanzpavillon.caption3d')), v('pavilionWaltzStory', t('showConfigurator.tanzpavillon.captionStory')), ['HORIZON', 0]), { HORIZON: 600, ODYSSEY: 600 }),
    ab(motif('schloss', t('showConfigurator.schloss.label'), null, v('castle3d', t('showConfigurator.schloss.caption3d')), v('castleStory', t('showConfigurator.schloss.captionStory')), ['HORIZON', 0]), { HORIZON: 600, ODYSSEY: 600 }),
    ab(motif('sternenkuppel', t('showConfigurator.sternenkuppel.label'), null, v('starDome3d', t('showConfigurator.sternenkuppel.caption3d')), v('starDomeStory', t('showConfigurator.sternenkuppel.captionStory')), ['HORIZON', 0]), { HORIZON: 600, ODYSSEY: 600 }),
    catalogMotif('eheringe', 'hochzeit', t, locale),
    catalogMotif('torte', 'hochzeit', t, locale),
    ab(motif('pralinen', t('showConfigurator.pralinen'), null, v('pralinen3d', t('showConfigurator.pralinen3dCaption')), v('pralinenStory', t('showConfigurator.pralinenStoryCaption')), ['HORIZON', 0]), { HORIZON: 400, ODYSSEY: 400 }),
    motif('herz', t('showConfigurator.heart'), v('heart2d', t('showConfigurator.aHeartLightTravelsAlongItsOutline')), v('heartTunnel', t('showConfigurator.aTunnelOfHeartsLightFlowingThrough')), v('heartsStory', t('showConfigurator.cupidSArrowStrikesA3dHeartTwoHeartsOrbit'))),
    { ...motif('initialen', catalogName('initialen', locale), { build: 'textSPARK', caption: t('showConfigurator.aHeartWithYourInitials'), value: 'A & T', style: 'initials', occasion: 'hochzeit' }, null, null), flat: true },
    catalogMotif('amor', 'hochzeit', t, locale),
    catalogMotif('taube', 'hochzeit', t, locale),
    withCatalogSpark(motif('glaeser', t('showConfigurator.sparklingGlasses'), v('flutes2d', t('showConfigurator.twoChampagneGlassesClinkLightGlidesAcrossTheGlass')), v('flutesStory', t('showConfigurator.theGlassesStrikeThePearlsRiseAsHeart')), v('flutesStory', t('showConfigurator.theGlassesStrikeThePearlsRiseAsHeart'))), 'anstossen', 'hochzeit', t, locale),
    ab(motif('weinglas', t('showConfigurator.weinglas.label'), null, v('wineGlass3d', t('showConfigurator.weinglas.caption3d')), v('wineGlassStory', t('showConfigurator.weinglas.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    ab(motif('phoenix', t('showConfigurator.phoenix.label'), null, v('phoenix3d', t('showConfigurator.phoenix.caption3d')), v('phoenixStory', t('showConfigurator.phoenix.captionStory')), ['HORIZON', 0]), { HORIZON: 800, ODYSSEY: 800 }),
    ab(motif('weltenuhr', t('showConfigurator.weltenuhr.label'), null, v('celestialClockwork3d', t('showConfigurator.weltenuhr.caption3d')), v('celestialClockworkStory', t('showConfigurator.weltenuhr.captionStory')), ['HORIZON', 0]), { HORIZON: 800, ODYSSEY: 800 }),
    catalogMotif('schleife', 'hochzeit', t, locale),
    catalogMotif('blueten', 'hochzeit', t, locale),
    catalogMotif('blume', 'hochzeit', t, locale),
    catalogMotif('blume2', 'hochzeit', t, locale),
    catalogMotif('lotusblume', 'hochzeit', t, locale),
    catalogMotif('unendlich', 'hochzeit', t, locale),
    catalogMotif('moebius', 'hochzeit', t, locale),
    withCatalogSpark(motif('falter', t('showConfigurator.butterfly'), v('butterfly2d', t('showConfigurator.aButterflyTheWingsShimmering')), v('butterfly3d', t('showConfigurator.aButterflyIn3dStrikesWithItsWings')), v('butterflyStory', t('showConfigurator.a3dButterflyLandsOnAFlowerTheFlowerBecomes')), S1), 'schmetterling', 'hochzeit', t, locale),
    zugabe(catalogMotif('glocke', 'hochzeit', t, locale)),
    zugabe(catalogMotif('sektflasche', 'hochzeit', t, locale)),
    ab(motif('lotus', t('showConfigurator.lotusFlowers'), null, v('lotus3d', t('showConfigurator.twoLotusFlowersIn3dRotateIntoEachOther')), v('lotusStory', t('showConfigurator.twoBudsBloomRotateIntoEachOtherAndBecomeA')), H1), { HORIZON: 400, ODYSSEY: 400 }),
  ] },
  { id: 'kultur', motifs: [
    motif('noten', t('packageDetails.music'), v('notes2d', t('showConfigurator.twoNotesWeighInTime')), v('harpStory', t('showConfigurator.theStringsSoundNTheNotesFlyNOfThem')), v('harpStory', t('showConfigurator.theStringsSoundNTheNotesFlyNOfThem'))),
    ab(motif('orgel', t('showConfigurator.organ'), null, v('organ3d', t('showConfigurator.organ3dCaption')), v('organStory', t('showConfigurator.organStoryCaption')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    ab(motif('bassgitarre', t('showConfigurator.bassgitarre.label'), null, v('bassGuitar3d', t('showConfigurator.bassgitarre.caption3d')), v('bassGuitarStory', t('showConfigurator.bassgitarre.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    ab(motif('buckelwal', t('showConfigurator.buckelwal.label'), null, v('whale3d', t('showConfigurator.buckelwal.caption3d')), v('whaleStory', t('showConfigurator.buckelwal.captionStory')), ['HORIZON', 0]), { HORIZON: 500, ODYSSEY: 500 }),
    ab(motif('schallfeld', t('showConfigurator.soundField'), null, v('soundField3d', t('showConfigurator.soundField3dCaption')), v('soundFieldStory', t('showConfigurator.soundFieldStoryCaption')), ['HORIZON', 0]), { HORIZON: 600, ODYSSEY: 600 }),
    motif('equalizer', t('showConfigurator.showclip.equalizer'), v('equalizer2d', t('showConfigurator.showclip.equalizer2d')), v('equalizer3d', t('showConfigurator.showclip.equalizer3d')), v('equalizerStory', t('showConfigurator.showclip.equalizerStory'))),
    motif('buch', t('showConfigurator.book'), v('book2d', t('showConfigurator.anOpenBookLightFlipsThePages')), v('bookStory', t('showConfigurator.theBookOpensAPenWritesTheLinesRise')), v('bookStory', t('showConfigurator.theBookOpensAPenWritesTheLinesRise'))),
    motif('vorhang', t('showConfigurator.curtain'), v('curtain', t('showConfigurator.theCurtainMovesInTheAirDraft')), v('curtainStory', t('showConfigurator.curtainOnGoldRainFallsAStarRises')), v('curtainStory', t('showConfigurator.curtainOnGoldRainFallsAStarRises'))),
    showClip('ledwand', t('showConfigurator.showclip.ledWall'), t('showConfigurator.showclip.ledWallCaption'), 'fs-led-wand', 300),
    showClip('tigeraugen', t('showConfigurator.showclip.tiger'), t('showConfigurator.showclip.tigerCaption'), 'fs-tigeraugen', 300),
    showClip('portraets', t('showConfigurator.showclip.portraits'), t('showConfigurator.showclip.portraitsCaption'), 'fs-portraet-blitz+fs-portraet-bart', 300, { horizon: 'swing,sweep', odyssey: 'turn,sweep' }),
    ab(motif('toepferscheibe', t('showConfigurator.potteryWheel'), null, v('potteryWheel3d', t('showConfigurator.potteryWheel3dCaption')), v('potteryWheelStory', t('showConfigurator.potteryWheelStoryCaption')), ['HORIZON', 0]), { HORIZON: 300, ODYSSEY: 300 }),
    catalogMotif('taube', 'kultur', t, locale),
    withShowClip(catalogMotif('galaxie', 'kultur', t, locale), 'fs-galaxie'),
    catalogMotif('mikrofon', 'kultur', t, locale),
    catalogMotif('diskokugel', 'kultur', t, locale),
    catalogMotif('heldin', 'kultur', t, locale),
    catalogMotif('sonne', 'kultur', t, locale),
    catalogMotif('peace', 'kultur', t, locale),
    catalogMotif('fledermaeuse', 'kultur', t, locale),
    catalogMotif('hexenkessel', 'kultur', t, locale),
    motif('maske', t('showConfigurator.masks'), v('masks', t('showConfigurator.theatreMasksComedyAndTragedyWeighThemselves')), v('maskStory', t('showConfigurator.comedyAndTragedyJoinToFormTheTheatreSymbol')), v('maskStory', t('showConfigurator.comedyAndTragedyJoinToFormTheTheatreSymbol'))),
    ab(catalogMotif('welle', 'kultur', t, locale), { SPARK: 200 }),
    catalogMotif('kugel', 'kultur', t, locale),
    catalogMotif('pyramide', 'kultur', t, locale),
    zugabe(catalogMotif('stern', 'kultur', t, locale)),
    zugabe(catalogMotif('anstossen', 'kultur', t, locale)),
    motif('tanz', t('showConfigurator.dance'), v('dancer2d', t('showConfigurator.aDancerHerRockSwings')), v('dancer3d', t('showConfigurator.theDancerTurnsIn3dTheRockFlies')), v('dancerStory', t('showConfigurator.theDancerTurnsTheSkirtBecomesTheFlowerTheFlower')), H1),
    showClip('reiter', t('showConfigurator.showclip.rider'), t('showConfigurator.showclip.riderCaption'), 'bk-reiter', 600),
    showClip('flammen', t('showConfigurator.showclip.flames'), t('showConfigurator.showclip.flamesCaption'), 'bk-flammen', 600),
    showClip('mondsichel', t('showConfigurator.showclip.moon'), t('showConfigurator.showclip.moonCaption'), 'bk-mond', 600),
    showClip('totenkopf', t('showConfigurator.showclip.skull'), t('showConfigurator.showclip.skullCaption'), 'bk-totenkopf', 600),
    ab(motif('teufel', 'Bokkenrijders', null, v('showclip:bk-teufel', t('showScenes.theDevilFromOurBokkenrijdersShow')), v('bokkenrijdersStory', t('showConfigurator.bokkenrijdersStoryCaption')), ['HORIZON', 0]), { HORIZON: 600, ODYSSEY: 600 }),
    ab(motif('astronaut', t('showConfigurator.astronaut.label'), null, v('astronaut3d', t('showConfigurator.astronaut.caption3d')), v('astronautStory', t('showConfigurator.astronaut.captionStory')), ['HORIZON', 0]), { HORIZON: 700, ODYSSEY: 700 }),
    ab(motif('adler', t('showConfigurator.adler.label'), null, v('eagle3d', t('showConfigurator.adler.caption3d')), v('eagleStory', t('showConfigurator.adler.captionStory')), ['HORIZON', 0]), { HORIZON: 700, ODYSSEY: 700 }),
    ab(motif('phoenix', t('showConfigurator.phoenix.label'), null, v('phoenix3d', t('showConfigurator.phoenix.caption3d')), v('phoenixStory', t('showConfigurator.phoenix.captionStory')), ['HORIZON', 0]), { HORIZON: 800, ODYSSEY: 800 }),
    ab(motif('erde', t('showConfigurator.erde.label'), null, v('earthGlobe3d', t('showConfigurator.erde.caption3d')), v('earthGlobeStory', t('showConfigurator.erde.captionStory')), ['HORIZON', 0]), { HORIZON: 800, ODYSSEY: 800 }),
    ab(motif('sternenkuppel', t('showConfigurator.sternenkuppel.label'), null, v('starDome3d', t('showConfigurator.sternenkuppel.caption3d')), v('starDomeStory', t('showConfigurator.sternenkuppel.captionStory')), ['HORIZON', 0]), { HORIZON: 800, ODYSSEY: 800 }),
    ab(motif('metropole', t('showConfigurator.metropole.label'), null, v('harborMetropolis3d', t('showConfigurator.metropole.caption3d')), v('harborMetropolisStory', t('showConfigurator.metropole.captionStory')), ['HORIZON', 0]), { HORIZON: 1000, ODYSSEY: 1000 }),
    ab(motif('weltenuhr', t('showConfigurator.weltenuhr.label'), null, v('celestialClockwork3d', t('showConfigurator.weltenuhr.caption3d')), v('celestialClockworkStory', t('showConfigurator.weltenuhr.captionStory')), ['HORIZON', 0]), { HORIZON: 1000, ODYSSEY: 1000 }),
  ] },
// 12.12.2026 (Marc: gleiche Dinge gleich benennen): Abfolgen mit genau einem Gegenstück tragen den Namen dieses Anlasses
// aus occasions.json (wie Startseite und Formular); nur die Themen quer über die Anlässe (CONFIGURATOR_OWN_LABEL) eigene.
].map(occasion=>({...occasion,label:CONFIGURATOR_OWN_LABEL.has(occasion.id)?occasion.label:occasionLabel(formOccasionFor(occasion.id),locale),motifs:occasion.motifs.flatMap((m) => byStufe(m, t)),anlass:formOccasionFor(occasion.id)}));
}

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
