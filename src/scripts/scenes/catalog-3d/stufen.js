// Runde 9 (Marc, 20.11.2026: „der Unterschied zwischen 3D und 3D plus ist noch nicht krass genug … bei 3D … einfache
// 3D-Elemente, also wirklich einfache Elemente, und dann die komplexen 3D-Elemente eher bei 3D Plus“): Einstufung jeder
// 3D-Fassung in eine Show-Art. Die Stufe folgt allein aus der Formklasse, damit die Regel bei jedem neuen Motiv gilt:
//
//   3D  (einfach): ein Gegenstand aus wenigen Grundkörpern (Kugel, Rotationskörper, Ring, Scheibe) oder ein Zeichen;
//                  Bewegung ist Drehung, Licht oder EIN einfacher Teil (Nadel, Zahnräder, Korken).
//   3D+ (komplex): Figuren und Tiere mit Gliedern oder Flügeln, Fahrzeuge mit Rädern und Rotoren, Pflanzen mit vielen
//                  Blättern, Szenen aus mehreren Dingen (Turm mit Meer, Kanone mit Luftschlangen), volumetrische
//                  Effekte und erzählte Abläufe.
//
// Wächter: scripts/catalog-3d.test.mjs (jede 3D-Fassung hat eine Klasse, jede Klasse eine Stufe). Angewendet wird die
// Stufe im Konfigurator (src/content/show-configurator.js, Konfigurator-Agent): Motive der Stufe 3D+ spielen nur in
// Storytelling (ODYSSEY), nicht in 3D (HORIZON).

/** Formklasse → Show-Art. */
export const STUFE_DER_KLASSE = {
  zeichen: '3D', koerper: '3D', gegenstand: '3D', technik: '3D',
  figur: '3D+', tier: '3D+', pflanze: '3D+', fahrzeug: '3D+', szene: '3D+', effekt: '3D+',
};

/** Formklasse und Begründung je Katalogmotiv mit 3D-Fassung (Register in index.js). */
export const KLASSE_KATALOG = {
  fledermaeuse: ['tier', 'Drei Fledermäuse mit einzeln gefalteten Handflügeln fliegen eine Kurve'],
  golfer: ['figur', 'Golfer verlagert sein Gewicht, schlägt ab und blickt dem Ball nach'],
  bagger: ['fahrzeug', 'Kettenbagger mit Ausleger, Stiel und kippbarer Schaufel'],
  kuhufo: ['szene', 'Eine fliegende Untertasse hebt die Kuh im Lichtkegel an'],
  stern: ['zeichen', 'ein Stern mit Graten, dreht sich'],
  sonne: ['zeichen', 'Kugelkern mit Strahlenkrone, die Krone dreht sich'],
  galaxie: ['zeichen', 'zwei Spiralarme in einer geneigten Scheibe, starre Drehung'],
  diskokugel: ['koerper', 'eine Kugel an der Schnur, Meridiane drehen sich'],
  basketball: ['koerper', 'eine Kugel, Nähte drehen sich'],
  smiley: ['koerper', 'eine Kugel mit Gesicht, nickt'],
  ballons: ['koerper', 'fünf Kugeln an Schnüren, schweben'],
  zuckerstange: ['gegenstand', 'eine Röhre mit Streifen, Licht läuft'],
  sektflasche: ['gegenstand', 'ein Rotationskörper, der Korken wippt'],
  bierkrug: ['gegenstand', 'ein Rotationskörper mit Henkel, Bläschen'],
  cocktail: ['gegenstand', 'Kelch mit Schirmchen, das Schirmchen dreht sich'],
  mikrofon: ['gegenstand', 'Gitterkugel mit Griff, das Gitter dreht sich'],
  geburtstag: ['gegenstand', 'drei Stockwerke als Rotationskörper, Flamme'],
  glocke: ['gegenstand', 'zwei Rotationskörper, schwingen'],
  eheringe: ['gegenstand', 'zwei verschlungene Ringe, Glanz'],
  anstossen: ['gegenstand', 'zwei Gläser als Rotationskörper, stoßen an (Marc 20.11.: „Anstoßen kann ruhig in 3D rein“)'],
  zahnraeder: ['technik', 'drei Scheiben, die sich gegeneinander drehen'],
  drehzahl: ['technik', 'ein Zylinder mit Skala, die Nadel dreht hoch'],
  batterie: ['technik', 'ein liegender Zylinder, Ladebalken leuchten nacheinander'],
  doppelherz: ['zeichen', 'zwei ineinander verschlungene Herzen'],
  unendlich: ['zeichen', 'eine Röhre als räumliche Schleife, Licht läuft'],
  peace: ['zeichen', 'Ring und drei Striche als Röhren, schwenkt'],
  anker: ['gegenstand', 'Schaft, Ring, Arme und quer stehender Stock, pendelt'],
  torte: ['gegenstand', 'drei Stockwerke als Rotationskörper, Herzen obenauf'],
  lebkuchen: ['figur', 'Figur mit Armen und Beinen, winkt'],
  schneemann: ['figur', 'Figur aus drei Kugeln mit Hut, Armen und Nase, lüftet den Hut'],
  roboter: ['figur', 'Figur mit Greifarmen, Zangen und Rollen'],
  hund: ['tier', 'Tier mit vier voll konturierten Läufen, beweglichem Unterkiefer, Schlappohren, Rute und rotem Ball im Fangsprung (Skelett mit Skinning, Runde 8)'],
  biene: ['tier', 'Tier mit vier Flügeln und Fühlern'],
  taube: ['tier', 'Tier mit Flügelschlag und Ölzweig'],
  marienkaefer: ['tier', 'Tier mit sechs Beinen im Laufrhythmus'],
  schmetterling: ['tier', 'Tier mit vier Flügeln, Adern und Fühlern'],
  sparschwein: ['tier', 'Tier mit Beinen, Rüssel, Schwanz und schwebender Münze'],
  lotusblume: ['pflanze', 'acht bis zwölf Blütenblätter in zwei Kränzen, Blatt auf dem Wasser (Marc 20.11.: 3D+ bestätigt)'],
  sportwagen: ['fahrzeug', 'Karosserie mit Fenstern, vier Rädern, Lichtern'],
  hubschrauber: ['fahrzeug', 'Rumpf, Ausleger, Kufen, Haupt- und Heckrotor'],
  flugzeug: ['fahrzeug', 'Rumpf, Tragflächen, Leitwerk, Triebwerke, Fensterreihe'],
  lkw: ['fahrzeug', 'Laderaum, Führerhaus, drei Achsen, Lichter'],
  feuerwehr: ['fahrzeug', 'Aufbau, Führerhaus, Drehleiter, Blaulicht, Räder'],
  leuchtturm: ['szene', 'Turm, Galerie, Laterne, Felsen, Meer und kreisende Lichtkegel'],
  konfetti: ['szene', 'Kanone auf Rädern mit fliegenden Luftschlangen'],
};

/**
 * Vorschlag für die eigenen Motive des Konfigurators (nicht im Register, Bauweise in scenes/*): Motiv-ID → [Stufe,
 * Begründung]. Gilt für deren HORIZON-Fassung; eingestuft nach Bildunterschrift und docs/katalog-3d.md.
 */
export const STUFE_EIGEN = {
  // 02.12.2026: Ausschnitte aus echten FlyingStars-Shows (scenes/showclip.js), in 3D und 3D+ ab 300 bzw. 600
  equalizer: ['3D', 'ein Raster, die Balken springen im Takt'],
  dinosaurier: ['3D', 'Originalspuren der Frühlingsshow'],
  eulenaugen: ['3D', 'Lichtbild aus der Frühlingsshow'],
  quallen: ['3D', 'Originalspuren der Frühlingsshow'],
  ledwand: ['3D', 'LED-Raster aus der Frühlingsshow'],
  tigeraugen: ['3D', 'Lichtbild aus der Frühlingsshow'],
  portraets: ['3D', 'LED-Porträts aus der Frühlingsshow'],
  reiter: ['3D', 'Originalspuren der Bokkenrijders-Show'],
  flammen: ['3D', 'Originalspuren der Bokkenrijders-Show'],
  mondsichel: ['3D', 'Originalspuren der Bokkenrijders-Show'],
  teufel: ['3D', 'Teufelskopf aus der Bokkenrijders-Show (3D+: Maske und Totenkopf)'],
  uhr: ['3D', 'Zifferblatt als Körper, die Zeiger laufen'],
  schnee: ['3D', 'Lichterbaum als Spirale'],
  sekt: ['3D', 'eine Flasche, Perlen steigen'],
  klee: ['3D', 'ein Zeichen'],
  rakete: ['3D', 'ein Rotationskörper, startet, die Stufen trennen sich (Katalog Nr. 148)'],
  logo: ['3D', 'Logo mit Lichtschimmer (präzise Logos gehören zu 3D)'],
  idee: ['3D', 'Glühbirne als Rotationskörper'],
  qr: ['3D', 'ein Zeichen, das sich aufbaut'],
  spirale: ['3D', 'eine Spirale'],
  wappen: ['3D', 'ein Schild mit Zahl, die Fahne weht'],
  wahrzeichen: ['3D', 'ein Rotationskörper (Turm)'],
  pokal: ['3D', 'ein Rotationskörper'],
  reise: ['3D', 'ein Kompass, die Nadel schwingt'],
  ring: ['3D', 'ein Ring mit Stein'],
  glaeser: ['3D', 'zwei Gläser stoßen an, Perlen steigen (wie anstossen; Marc 20.11.: Anstoßen gehört in 3D)'],
  buch: ['3D', 'ein Buch, eine Seite wendet sich'],
  maske: ['3D', 'zwei Masken als Flächen'],
  noten: ['3D', 'Harfe, Licht zupft die Saiten'],
  feuerwerk: ['3D+', 'volumetrischer Effekt (blühende Sterne im Raum)'],
  fluegelherz: ['3D+', 'Geflügeltes Herz mit einzeln bewegten Federn'],
  'herz-szene': ['3D+', 'Fünf Herzen mit Lichtlauf in die Tiefe'],
  herz: ['3D+', 'Amors Pfeil und ein Schwanenpaar'],
  vorhang: ['3D+', 'erzählter Ablauf (Vorhang öffnet, Stern löst sich)'],
  fussball: ['3D+', 'Figur mit Gliedern (Schuss)'],
  sprung: ['3D+', 'Figur mit Gliedern und Wasser'],
  tanz: ['3D+', 'Figur mit fliegendem Rock'],
  kolibri: ['3D+', 'Tier mit Flügelschlag'],
  delfin: ['3D+', 'Tier mit Wasser'],
  drache: ['3D', 'Runde 10b (Marc 20.11.): in 3D ein aufsteigender Drache als Körper, in 3D+ der Azteken-Kopf (scenes/catalog-3d/drache.js)'],
  falter: ['3D+', 'Tier mit Flügelschlag'],
  lotus: ['3D+', 'zwei Blüten mit vielen Blättern (Marc 20.11.: 3D+ bestätigt)'],
  riesenrad: ['3D+', 'Szene: Rad mit Gondeln, Speichen, Gestell (Marc 20.11.: 3D+ bestätigt)'],
  // Runde 10, Agent W (Wahrzeichen und Jahreszahl fürs Stadtfest, scenes/catalog-3d/wahrzeichen.js): die 3D-Fassung ist je
  // schlicht (Stufe 3D), die aufwendigere spielt als ODYSSEY-Fassung in 3D+ (docs/katalog-wahrzeichen.md)
  fernsehturm: ['3D', 'Rotationskörper mit Kugel, Licht läuft um die Kugel'],
  rheinturm: ['3D', 'Rotationskörper mit Kanzel, die Lichtzeituhr leuchtet'],
  brandenburgertor: ['3D', 'Säulenhalle als Körper, Licht gleitet'],
  koelnerdom: ['3D', 'Fassade mit zwei Turmhelmen als Körper, Licht steigt'],
  elbphilharmonie: ['3D', 'Sockel und Glasbau mit Wellenkrone, Licht gleitet'],
  schwebebahn: ['3D', 'Gerüst und Wagen aus Grundkörpern, der Wagen steht (fährt erst in 3D+, dann durch beide Stützen)'],
  jahreszahl: ['3D', 'ein Zeichen mit tanzendem Konfetti'],
  bremerschluessel: ['3D', 'ein flacher Gegenstand, dreht sich um den Schaft wie im Schloss'],
  frankfurtskyline: ['3D', 'Silhouette mit Dächern in der Tiefe, Licht gleitet'],
  siegessaeule: ['3D', 'Säule als Rotationskörper auf Sockelquadern, Gold glänzt'],
  adventskranz: ['3D', 'liegender Kranz mit vier Kerzen, 2D ab 150, 3D ab 200, 3D+ ab 300 (in 3D+ zündet eine Lichtspur die Kerzen an)'],
  schlitten: ['3D', 'Schlitten aus Kufen, Seitenwänden und Bank über zwei Kämmen, ab 400 (in 3D+ hebt er ab und wendet, Lichtbahnen)'],
  polarlicht: ['3D', 'gestaffelte Lichtvorhänge über einem Fjord mit Spiegelung, ab 600 (in 3D+ entfalten, wandern, Lichtsturm)'],
  countdown: ['3D', 'Ziffern 3, 2, 1, 0 als Körper im Sekundenring, ab 300 (in 3D+ drehen sie sich durch die Tiefe, Feuerwerk bei 0)'],
  // Runde 11 (große Motive, scenes/gross/): je eine eigene 3D- und 3D+-Fassung wie beim Drachen
  satellit: ['3D', 'Kasten mit Schüssel und klappbaren Solarflügeln, ab 700 (in 3D+ über der Erde mit Lichtimpuls)'],
  tintenfisch: ['3D', 'Mantel und acht Arme, die sich einrollen, ab 400 (in 3D+ mit Rückstoß)'],
  erstertanz: ['3D', 'zwei gegliederte Figuren im Walzer, Kleid mit Nachlauf, ab 500 (in 3D+ Ankunft, Walzer, Dip, Lichter)'],
  pralinen: ['3D', 'offene Herzschachtel, Fächer mit vier Pralinenformen, Deckel lehnt daneben, ab 400 (in 3D+ Deckel hebt sich, Lichtreihe, Pralinen steigen ins Deckelherz)'],
  spalier: ['3D', 'Tunnel aus Rosenbögen mit durchbrochenen Spalierseiten und Blütenpaaren über einem Lichterweg, ab 500 (in 3D+ Blüten öffnen sich paarweise, Lichter führen zur Mitte und werden zwei Ringe)'],
  firmensitz: ['3D', 'Turm aus Etagenringen mit Säulen und Fenstern, Leuchtschrift auf dem Dach, ab 700 (in 3D+ wächst er Etage für Etage, der Kran wird zur Schrift)'],
  robotergreifer: ['3D', 'Knickarm mit Gelenkzylindern und Greiferbacken, ab 800 (in 3D+ greift, richtet aus und setzt ein Modul ein)'],
  foerderband: ['3D', 'Band um zwei Rollen mit Roboterarm, ab 400 (in 3D+ setzt der Arm ein Produkt zusammen, es zerlegt sich in der Luft und fügt sich wieder zusammen)'],
  eislaeufer: ['3D', 'zwei gegliederte Figuren in der Paarpirouette, Kufenspuren als Licht, ab 700 (in 3D+ ziehen ihre Spuren ein Herz)'],
  marktplatz: ['3D', 'Häuserzeile, Brunnen und Laternen als Platzmodell, ab 700 (in 3D+ steigt ein Lichtkreis und öffnet sich zum Stern)'],
  radfahrer: ['3D', 'Fahrer auf dem Rennrad, Kurbel und Speichen drehen, ab 500 (in 3D+ durch den Zielbogen, Arme hoch)'],
  toepferscheibe: ['3D', 'Vase aus Querschnittringen auf der drehenden Scheibe, zwei Hände formen die Wand, ab 300 (in 3D+ wächst sie aus dem Klumpen und wird glasiert)'],
  orgel: ['3D', 'Prospekt aus drei Pfeifenregistern in Türmen, Zimbelstern, ab 500 (in 3D+ steigt ein Akkord aus dem Spieltisch, im vollen Werk steigen Klangbögen)'],
  schallfeld: ['3D', 'zwei Lautsprecher mit schwingenden Membranen, dazwischen ein Wellenfeld aus Linien, ab 600 (in 3D+ erst einer, dann beide, Drop)'],
  werkhalle: ['3D', 'alte Sheddach-Halle mit Schornstein und vier Neubauten um einen Platz, ab 700 (in 3D+ wird der Rauch ein Lichtstrom, der Haus für Haus baut)'],
  // 12.12.2026: echte Bokkenrijders-Referenz (Totenkopf mit Zylinder) + Antrag ab 250 + 16 High-Drone-Step-Ups (400–1.500 Drohnen)
  antrag: ['3D', 'Ringschatulle öffnet sich, der Ring fliegt an den Ringfinger, ab 250'],
  totenkopf: ['3D', 'Originalspuren des Totenkopfs mit Zylinder aus der Bokkenrijders-Show'],
  spiralbaum: ['3D', 'mehrschichtiger Spiral-Weihnachtsbaum mit Lichtbändern und 3D-Stern, ab 400'],
  sternenkuppel: ['3D', 'dreifache goldene Armillarsphäre um einen 3D-Stern, ab 400'],
  kompassgross: ['3D', 'kardanisch aufgehängter 3D-Kompass mit achtzackiger Windrose, ab 500'],
  deutschlandfahne: ['3D', 'Deutschland als lockere Lichtpunktfläche in Schwarz-Rot-Gold, weht wie eine Fahne, ab 400'],
  eufahne: ['3D', 'Europafahne: zwölf goldene Punkt-Sterne im Kreis auf schwach blauem Feld, ab 500'],
  weinglas: ['3D', '3D-Weinglas mit schwappender Welle und Tropfenkrone, ab 500'],
  rentiersprung: ['3D', 'Rentier mit Geschirr und Weihnachtsschlitten, ab 600'],
  tanzpavillon: ['3D', 'achteckiger Hochzeitspavillon mit Lichtergirlanden und Walzerpaar, ab 600'],
  rennstrecke: ['3D', 'GT-Sportwagen im Kurven-Drift mit Fahrtwindbändern, ab 500'],
  zeppelin: ['3D', 'geodätischer 3D-Zeppelin mit Gondel und Propellern, ab 600'],
  dampflok: ['3D', 'Kupfer-Dampflok mit gekoppelten Rädern über einem Viadukt, ab 600'],
  phoenix: ['3D', 'aufsteigender 3D-Phönix mit Flügelschlag und Glut-Schweif, ab 600'],
  bassgitarre: ['3D', '3D-Bassgitarre mit schwingenden Saiten und Schallwellen, ab 500'],
  fussball3d: ['3D', '3D-Fußball aus Fünf- und Sechsecken im Stadion-Lichtring, ab 400'],
  metropole: ['3D', 'dreidimensionale Hafen-Skyline mit Schrägseilbrücke und Spiegelung, ab 1000'],
  weltenuhr: ['3D', 'astronomische 3D-Weltenuhr mit ineinandergreifenden Zahnrädern, ab 800'],
  // 12.12.2026: SkyStage-inspirierte 500+-Showstopper + echte geriggte Statia-Day-Showclips (702 Drohnen)
  schloss: ['3D', '3D-Märchenschloss mit schlanken Türmen, goldenem Tor und Sternenglanz, ab 600'],
  astronaut: ['3D', 'schwereloser 3D-Astronaut mit goldenem Visier über dem Horizont, ab 600'],
  riesenradgross: ['3D', 'großes 3D-Riesenrad mit Doppelring und zwölf aufrechten Gondeln, ab 500'],
  erde: ['3D', 'rotierende 3D-Erdkugel mit Kontinenten und leuchtenden Umlaufbahnen, ab 800'],
  walfontaene: ['3D', 'Originalspuren des Wals mit Fontäne aus der Statia-Day-Show, ab 800'],
  delfinqualle: ['3D', 'Originalspuren von Delfin und Quallen aus der Statia-Day-Show, ab 800'],
  vogelflug: ['3D', 'Originalspuren des Vogelflugs aus der Statia-Day-Show, ab 800'],
};

/** Katalogformationen, die schon im Katalog räumlich sind (kein Register-Eintrag, sie drehen sich als Formation). */
export const STUFE_FORMATION = { kugel: '3D', atom: '3D', pyramide: '3D', moebius: '3D', wasserball: '3D', welle: '3D', hexenkessel: '3D' };

/** Stufe eines Katalogmotivs mit 3D-Fassung ('3D' | '3D+'), undefined ohne Fassung. */
export const stufeKatalog = (key) => (KLASSE_KATALOG[key] ? STUFE_DER_KLASSE[KLASSE_KATALOG[key][0]] : undefined);
