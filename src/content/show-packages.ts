/** Prototype prices from FlyingStars' supplied Vercel reference, 24 September 2026.
 * Net, excluding travel. Customer approval is required before production release.
 */
import packageData from './show-packages.json' with {type:'json'};
export type ShowPackage = Exclude<keyof typeof packageData, 'services'>;
import {PACKAGE_NAMES as packageNames} from './package-identity.mjs';
import previewPolicy from './preview-policy.json' with {type:'json'};
import SHOW_EXTRAS from './show-extras.json' with {type:'json'};
export const PACKAGE_NAMES = packageNames as ShowPackage[];
export const SHOW_PACKAGES = Object.fromEntries(PACKAGE_NAMES.map(name=>[name,{...packageData[name],max:packageData[name].max??Infinity}])) as Record<ShowPackage,{base:number;max:number;price:number;step:number;add:number;color:number[];labelKey:string;orb:string}>;
// Source provenance travels with this computed view of the canonical JSON, never with displayed text.
Object.defineProperty(SHOW_PACKAGES,Symbol.for('afe.source'),{value:{owner:{collection:'showPackages',id:'configuration'},part:'data',path:[]}});
export function priceFor(name: ShowPackage, drones: number): number | null {
  const p = SHOW_PACKAGES[name];
  return drones > p.max ? null : p.price + Math.max(0, Math.ceil((drones - p.base) / p.step)) * p.add;
}
export function recommendPackage(drones: number): ShowPackage {
  return PACKAGE_NAMES.find((name,i)=>drones<=SHOW_PACKAGES[name].max&&(i===PACKAGE_NAMES.length-1||drones<SHOW_PACKAGES[PACKAGE_NAMES[i+1]].base)) ?? PACKAGE_NAMES.at(-1)!;
}

/**
 * Drohnenzahl als dritte Achse des Show-Konfigurators (zwölfte Fassung, Marc 30.10.2026): Paket und Drohnenzahl
 * bestimmen den Preis. Jedes Paket hat einen eigenen Bereich; überschreitet der Regler die Grenze eines Pakets, wechselt
 * das Paket automatisch. So kostet HORIZON nie mehr als ODYSSEY.
 * Dreizehnte Fassung (Marc, 30.10.2026: „springt ständig hin und her“): Die Bereiche schließen lückenlos aneinander an.
 * Vorher lag zwischen SPARK (bis 150) und HORIZON (ab 200) eine Lücke, und der Regler wurde beim Ziehen in Bewegungs-
 * richtung über die Lücke gesetzt. Stand der Zeiger in der Lücke, sprang der Wert bei jedem Mausereignis zwischen 150
 * und 200 hin und her. Jetzt gehört jede Zehnerstufe genau einem Paket, der Regler wird nie umgesetzt.
 * SPARK reicht dafür bis 190. Die Einstiegspreise und der Aufpreis bis 150 Drohnen bleiben wie in der Referenz; für
 * 160–190 gilt ein eigener Aufpreis (SPARK_EXTRA), damit SPARK mit 190 Drohnen günstiger bleibt als HORIZON mit 200.
 * PLATZHALTER: Bereichsgrenzen und Aufpreise sind noch nicht mit FlyingStars geklärt.
 */
// Marc, 12.11.2026: ODYSSEY reicht in der Vorschau bis 1000 Drohnen.
// Preise folgen weiterhin dem bestehenden ODYSSEY-Aufpreis; die Policy bleibt vorläufig.
export const DRONE_RANGES_PLACEHOLDER = previewPolicy.placeholder;
export const DRONE_STEP = previewPolicy.step;
export const DRONE_RANGES = previewPolicy.ranges;
export const SPARK_EXTRA = previewPolicy.extension;
export const DRONES_MIN = DRONE_RANGES.SPARK.min;
export const DRONES_MAX = DRONE_RANGES.ODYSSEY.max;

/** Paket, dessen Bereich die Drohnenzahl enthält (außerhalb des Gesamtbereichs: das nächstgelegene). */
export function packageForDrones(drones: number): ShowPackage {
  let best: ShowPackage = 'SPARK', gap = Infinity;
  for (const name of PACKAGE_NAMES) {
    const { min, max } = DRONE_RANGES[name], d = drones < min ? min - drones : drones > max ? drones - max : 0;
    if (d < gap) { gap = d; best = name; }
  }
  return best;
}

/** Wählbare Drohnenzahl: auf Schritt gerundet und im Gesamtbereich. Seit der dreizehnten Fassung gibt es keine Lücke
 * mehr; `from` bleibt für Aufrufer erhalten und ändert nichts. */
export function snapDrones(drones: number, _from = drones): number {
  return Math.min(DRONES_MAX, Math.max(DRONES_MIN, Math.round(drones / DRONE_STEP) * DRONE_STEP));
}

/** Drohnenzahl im Bereich eines Pakets, möglichst nah an der bisherigen (Klick auf einen Paketknopf). */
export const clampToPackage = (name: ShowPackage, drones: number) => Math.min(DRONE_RANGES[name].max, Math.max(DRONE_RANGES[name].min, drones));

/** Preis für Paket und Drohnenzahl im Konfigurator (Formel wie priceFor, dazu SPARK_EXTRA; Aufpreise sind Platzhalter). */
export function configuratorPrice(drones: number): number {
  const name = packageForDrones(drones), p = SHOW_PACKAGES[name];
  if (name === SPARK_EXTRA.package && drones > SPARK_EXTRA.from) return (priceFor(name, SPARK_EXTRA.from) as number) + Math.ceil((drones - SPARK_EXTRA.from) / DRONE_STEP) * SPARK_EXTRA.add;
  return p.price + Math.max(0, Math.ceil((drones - p.base) / p.step)) * p.add;
}

/**
 * Preis einer freien Konfiguration („Eure Show“, bis Runde 9 „Individuelles Paket“, Moritz' Preistext 17.11.2026). Der Konfigurator kennt keine
 * Paketwahl mehr; die Pakete sind feste Beispiele mit Festpreis (SHOW_PACKAGES[name].price). Frei gerechnet wird bis 190
 * Drohnen wie bisher (SPARK-Aufpreis, ab 150 die Vorschau-Erweiterung), ab 200 Drohnen mit dem HORIZON-Aufpreis ohne
 * Obergrenze. Das trifft Moritz' Zahlen: 100 = 7.900, 200 = 15.900, 300 = 25.700, 500 = 45.300, 1000 = 94.300 € („hoher
 * fünfstelliger Bereich“). ODYSSEY mit 300 Drohnen (34.900 €) ist ein Festpaket mit Mehrleistung, kein Stück dieser Kurve.
 * Weiterhin vorläufig wie die Vorschaupolicy (Aufpreise in Stufen: ab 200 je angefangene 50 Drohnen).
 */
export function individualPrice(drones: number): number {
  const n = snapDrones(drones), horizon = SHOW_PACKAGES.HORIZON;
  if (n < horizon.base) return configuratorPrice(Math.min(n, DRONE_RANGES.SPARK.max));
  return horizon.price + Math.max(0, Math.ceil((n - horizon.base) / horizon.step)) * horizon.add;
}

/** Joint build invariant: the preview remains independent, but its prices must stay valid for the current commercial facts. */
export function assertPreviewPricing(): void {
  if (priceFor(SPARK_EXTRA.package as ShowPackage, SPARK_EXTRA.from) === null)
    throw new Error('Die Vorschau-Erweiterung beginnt außerhalb der kommerziellen Paketgrenze. Vorschaupolicy getrennt prüfen.');
  let previous = -Infinity;
  for (let drones = DRONES_MIN; drones <= DRONES_MAX; drones += DRONE_STEP) {
    const price = configuratorPrice(drones);
    if (!Number.isFinite(price) || price < previous)
      throw new Error(`Vorschaupreis bei ${drones} Drohnen ist ungültig oder fällt unter die vorige Stufe. Vorschaupolicy getrennt prüfen.`);
    previous = price;
  }
}

/**
 * Art der Show (Runde 5, Marc 18.11.2026: „will ich eine 2D-Show, eine 3D-Show oder eine 3D-Show mit Storytelling? Das
 * sind die Main-Aspekte. Drohnenanzahl und welche Art von Show“). Die zweite Hauptgröße neben der Drohnenzahl; Paketnamen
 * erscheinen dabei nicht. Hergeleitet aus Moritz' Preistext (17.11.2026):
 * - 2D: SPARK ist eine „individuelle 2D-Storyline“ mit 100 Drohnen zu 7.900 €. Der Preis je Drohnenzahl (FAQ: 100 = 7.900,
 *   300 = 25.700, 500 = 45.300 €, „ab“) ist der Preis der einfachsten Show, also 2D: individualPrice.
 * - 3D: HORIZON ist die erste Show mit 3D-Elementen, 200 Drohnen zu 15.900 € – genau der Preis je Drohnenzahl bei 200. 3D
 *   kostet also keinen eigenen Aufpreis; unter 200 Drohnen kennt der Text kein 3D, darum beginnt 3D bei 200.
 * - Storytelling: ODYSSEY ist die erste Show mit dramaturgischer Kurve, 300 Drohnen zu 34.900 €, 9.200 € über dem Preis je
 *   Drohnenzahl (25.700 €). Das erklärt die Lücke zwischen ODYSSEY und „300 Drohnen ab 25.700 €“. Über 300 Drohnen nennt
 *   Moritz' Text keinen Preis; es gilt der ODYSSEY-Aufpreis aus FlyingStars' Vercel-Referenz (show-packages.json: +9.900 €
 *   je angefangene 100 Drohnen, damals schon Grundlage des Konfigurators). OFFEN: mit Moritz klären (docs/show-konfigurator.md).
 * Musik: 2D mit GEMA-freier oder bei Anmeldung lizenzierter Musik (SPARK), ab 3D synchron zu eurer Wunschmusik (HORIZON);
 * beides inklusive („Immer dabei: Musik“), kein Upgrade.
 * Damit gilt: jedes feste Paket kostet genau so viel wie dieselbe Show-Art mit derselben Drohnenzahl im individuellen Paket.
 */
export type ShowArt = '2d' | '3d' | 'story';
export const SHOW_ARTS: ShowArt[] = ['2d', '3d', 'story'];
/** Fassung der Motive in der Vorschau je Show-Art (die Engine kennt sie unter den Paketnamen). */
export const ART_TIER: Record<ShowArt, ShowPackage> = { '2d': 'SPARK', '3d': 'HORIZON', story: 'ODYSSEY' };
/** Show-Art eines festen Pakets (Startpunkt aus einer Paketkarte). */
export const artOfPackage = (name: ShowPackage): ShowArt => SHOW_ARTS.find((a) => ART_TIER[a] === name) ?? '2d';
/** Kleinste Drohnenzahl einer Show-Art: 2D 100, 3D 200, Storytelling 300 (wie die Pakete, die sie einführen). */
export const artMin = (art: ShowArt): number => SHOW_PACKAGES[ART_TIER[art]].base;
/**
 * Runde 7 (Marc, 19.11.2026: „sobald man ein gewisses Threshold erreicht, sagen wir ab 400 Drohnen, ist es automatisch
 * immer 3D“): flache Bilder zeigen ab einer gewissen Dichte mehr Drohnen nicht mehr, die Linien sind dann schon dicht
 * (scenes/catalog-resample.js, DENSE_SPACING). 2D reicht darum höchstens bis unter TWO_D_LIMIT.
 */
export const TWO_D_LIMIT = 400;
/** Show-Art bei dieser Drohnenzahl: 2D wird ab TWO_D_LIMIT zu 3D, alle anderen bleiben. */
export const artForDrones = (art: ShowArt, drones: number): ShowArt => (art === '2d' && drones >= TWO_D_LIMIT ? '3d' : art);
/** Preis einer individuellen Show dieser Art mit dieser Drohnenzahl (netto, zzgl. Anfahrt, ohne Upgrades). */
export function showArtPrice(art: ShowArt, drones: number): number {
  const n = Math.max(snapDrones(drones), artMin(art));
  if (art === 'story') return priceFor('ODYSSEY', n) as number;
  return individualPrice(n);
}

/** Ist Foto & Video bei dieser Art schon im Preis? Bei 3D+ ja (ODYSSEY, show-extras.json `film.includedIn`; Formular
 * Runde 7, Marc 03.12.2026: „bei 3D+ ist Foto & Video im Paket enthalten, keine +900 € aufschlagen“). */
export const filmIncluded = (art: ShowArt | undefined): boolean => !!art && (SHOW_EXTRAS.film.includedIn as string[]).includes(ART_TIER[art]);

/** Extras mit festem Aufpreis in der Reihenfolge der Auswahl: Foto & Video (außer bei 3D+, dort inklusive) und die Schweiz
 * (Formular Runde 7, Marc 03.12.2026: es gilt der Betrag der Paketdetails, show-extras.json `schweiz.price`, Qualifier
 * „surcharge“ = Aufpreis, statt „nach Anfrage“). */
type FixedExtra = { id: 'film' | 'schweiz'; amount: number };
function fixedExtras(art: ShowArt | undefined, extras: readonly string[]): FixedExtra[] {
  return extras.flatMap((id): FixedExtra[] => (id === 'film' && !filmIncluded(art) ? [{ id: 'film', amount: SHOW_EXTRAS.film.price.amount }]
    : id === 'schweiz' ? [{ id: 'schweiz', amount: SHOW_EXTRAS.schweiz.price.amount }] : []));
}

/** Richtwert einer Show mit Extras (Foto & Video und die Schweiz kommen dazu, Indoor hebt auf den Indoor-Einstieg; übrige
 * Upgrades nach Aufwand): Preisbox des Konfigurators, vorbelegtes Budget im Anfrageformular und die Mails (02.12., Marc). */
export function showBudget(art: ShowArt, drones: number, extras: readonly string[] = []): number {
  const price = showArtPrice(art, drones) + fixedExtras(art, extras).reduce((sum, x) => sum + x.amount, 0);
  return extras.includes('indoor') ? Math.max(price, SHOW_EXTRAS.indoor.price.amount) : price;
}

/** Was die Extras zum Richtwert von showBudget beitragen, für die Zeilen unter dem Richtpreis im Anfrageformular (Runde 6,
 * Marc 03.12.2026): feste Beträge (Foto & Video, Schweiz), schon Enthaltenes (Foto & Video bei 3D+), Einstieg (Indoor hebt
 * auf mindestens diesen Betrag), alle übrigen nach Aufwand, in der gewählten Reihenfolge. Dieselben Zahlen wie showBudget,
 * damit Satz und Betrag nie auseinanderlaufen. */
export function extrasBreakdown(extras: readonly string[], art?: ShowArt): { fixed: { id: 'film' | 'schweiz'; amount: number }[]; included: 'film'[]; floor: { id: 'indoor'; amount: number } | null; effort: string[] } {
  return {
    fixed: fixedExtras(art, extras),
    included: extras.includes('film') && filmIncluded(art) ? ['film'] : [],
    floor: extras.includes('indoor') ? { id: 'indoor', amount: SHOW_EXTRAS.indoor.price.amount } : null,
    effort: extras.filter((id) => id !== 'film' && id !== 'indoor' && id !== 'schweiz'),
  };
}

/**
 * Aufpreis je Stufe für die Paketkarten der Preisseite (Formular Runde 7, Marc 03.12.2026: „wieder die Angabe pro Stufe
 * einblenden“; Formulierung der früheren Fassung bis 17.11.2026 „+900 € je 10 Drohnen, bis 150 Drohnen“, addOnLine in
 * package-details.ts). Abgeleitet aus droneStops/showArtPrice der Art des Pakets, nicht aus der Tabelle: erste Stufe über
 * der Einstiegszahl, und wie weit derselbe Aufpreis gilt (`upTo`, nur wenn er vor dem Ende des Reglers wechselt).
 */
export function addOnStep(art: ShowArt): { add: number; step: number; upTo: number | null } {
  const list = droneStops(art), price = (n: number) => showArtPrice(art, n);
  const step = list[1] - list[0], add = price(list[1]) - price(list[0]);
  let i = 1;
  while (i + 1 < list.length && list[i + 1] - list[i] === step && price(list[i + 1]) - price(list[i]) === add) i++;
  return { add, step, upTo: i + 1 < list.length ? list[i] : null };
}

/**
 * Runde 9 (Marc 20.11.2026: „warum ein Jump von 200 auf 210 Drohnen so einen großen Unterschied macht … dass wir dann
 * auch nur genau diese Schritte ermöglichen“): die einstellbaren Drohnenzahlen je Art der Show sind genau die Preisstufen
 * von showArtPrice. Eine Stufe ist die größte Drohnenzahl eines Preises: 210 bis 250 Drohnen kosten dasselbe, also gilt
 * 250. Damit ergibt sich (Stand der Preislogik oben): 2D bis 190 alle 10 Drohnen (SPARK-Aufpreis), ab 200 je 50
 * (HORIZON-Aufpreis); 3D ab 200 je 50; 3D+ ab 300 je 100 (ODYSSEY-Aufpreis). Ändert sich die Preislogik, folgen die
 * Stufen von selbst. Wächter: src/scripts/drone-stops.test.mjs.
 */
const stopsOf = new Map<ShowArt, number[]>();
export function droneStops(art: ShowArt): number[] {
  if (!stopsOf.has(art)) {
    const out: number[] = [];
    for (let n = artMin(art); n <= DRONES_MAX; n += DRONE_STEP) if (n + DRONE_STEP > DRONES_MAX || showArtPrice(art, n + DRONE_STEP) !== showArtPrice(art, n)) out.push(n);
    stopsOf.set(art, out);
  }
  return stopsOf.get(art)!;
}
/** Kleinste Stufe ab n (Bedarf von Logo oder Text, Werte von außen): kostet dasselbe wie n, die Zahl fällt nie unter n. */
export const stopAtLeast = (art: ShowArt, n: number): number => droneStops(art).find((s) => s >= n) ?? droneStops(art).at(-1)!;
/** Nächste Stufe zu n (Ziehen am Regler); bei Gleichstand die obere. */
export function stopNearest(art: ShowArt, n: number): number {
  let best = droneStops(art)[0];
  for (const s of droneStops(art)) if (Math.abs(s - n) <= Math.abs(best - n)) best = s;
  return best;
}
/** Nachbarstufe in Richtung dir (+1 / −1) für Pfeiltasten und Bild-Tasten; am Rand bleibt die Zahl. */
export function stopStep(art: ShowArt, n: number, dir: number, steps = 1): number {
  const list = droneStops(art);
  let i = dir > 0 ? list.findIndex((s) => s > n) : list.findLastIndex((s) => s < n);
  if (i < 0) return dir > 0 ? list.at(-1)! : list[0];
  i = Math.max(0, Math.min(list.length - 1, i + (steps - 1) * Math.sign(dir)));
  return list[i];
}

/**
 * Drohnenzahl nach einem Wechsel der Show-Art, genau wie der Konfigurator (Runde 5/9, show-configurator.js): eine größere
 * Art hebt auf ihre Mindestzahl, eine kleinere schlägt ihre Einstiegszahl vor (nie unter `need`, dem Bedarf von Text oder
 * Logo), 2D bleibt unter TWO_D_LIMIT, das Ergebnis liegt auf einer Preisstufe. `note` sagt, welcher Hinweis dazugehört.
 * Seit Runde 5 des Formulars (03.12.2026) rechnet auch das Anfrageformular damit (src/scripts/contact.ts).
 */
export function dronesAfterArtChange(from: ShowArt | undefined, to: ShowArt, drones: number, need = 0): { drones: number; note: 'floor' | 'twoDMax' | null } {
  const down = from !== undefined && SHOW_ARTS.indexOf(to) < SHOW_ARTS.indexOf(from);
  let n = drones, note: 'floor' | 'twoDMax' | null = null;
  if (n < artMin(to)) { n = artMin(to); note = 'floor'; }
  else if (down && n > artMin(to)) { n = stopAtLeast(to, Math.max(artMin(to), need)); note = 'floor'; }
  if (to === '2d' && n >= TWO_D_LIMIT) { n = droneStops('2d').filter((s) => s < TWO_D_LIMIT).at(-1)!; note = 'twoDMax'; }
  return { drones: stopAtLeast(to, n), note };
}

/**
 * Eine eingetippte Drohnenzahl übernehmen (Anfrageformular, Runde 5): unter der Mindestzahl der Art wird sie angehoben,
 * über dem Gesamtbereich gekappt, und 2D wird ab TWO_D_LIMIT zu 3D wie am Regler des Konfigurators (artForDrones).
 * Anders als dort bleibt die Zahl sonst, wie sie getippt wurde (kein Einrasten auf Preisstufen; der Preis ist derselbe).
 */
export function commitDrones(art: ShowArt, drones: number): { art: ShowArt; drones: number; note: 'floor' | 'max' | 'twoDMax' | null } {
  if (drones < artMin(art)) return { art, drones: artMin(art), note: 'floor' };
  if (drones > DRONES_MAX) return { art: artForDrones(art, DRONES_MAX), drones: DRONES_MAX, note: 'max' };
  const next = artForDrones(art, drones);
  return { art: next, drones, note: next !== art ? 'twoDMax' : null };
}
