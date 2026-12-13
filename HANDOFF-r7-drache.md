# Übergabe Paket 8 · drache (Runde 7, 13.12.2026)

Branch `hetzner/r7-drache`, Ausgangsstand `d7c79c2e`. Umzug von hatch-vps auf den Mac (Lead, hatch-vps überlastet).

## Auftrag

Marc: „Die Feueranimation ist nett, aber nur der Kopf sieht viel zu lame aus; Drone Show Gallery hat genug Inspiration,
besonders für Köpfe.“ Den Drachenkopf (`dragonHead`, 3D+ ab 300, Festival) nach dem Phönix-/Rentier-Paradigma neu bauen:
modellierte Hülle, Konturlinien, Rigging (Kiefer, Kopf heben/senken, Barteln wehen), Lichtpunkt im Auge; Feuer behalten.

## Recherche (Ergebnis und Grenzen)

Quellen: Berichte über die Drachen-Shows Sky Elements/Damoda (Blue Ridge, Texas, 28.09.2026, 10.183 Drohnen, Guinness-Rekord,
feuerspeiender Drache), Dubai „Night of the Dragon“ (1.497 Drohnen), chinesische Neujahrsshows 2024 (Nanning 2.000,
Chengdu, Shenzhen 1.500), Singapur Marina Bay. Die Bilder selbst konnte ich von hier nicht ansehen, nur die Berichte; die
Merkmalsliste unten stützt sich auf diese Berichte und mein Wissen über solche Formationen, nicht auf eine Bildanalyse.

Was Drachenköpfe in echten Shows stark macht und hier umgesetzt ist:
- **Plastische Form statt Umriss**: Linien laufen über die Wölbungen (Schnauze, Brauenwulst, Wangen, Schädel).
- **Wuchtiger Brauenwulst über einem leuchtenden Auge**: das Auge ist der Blickfang (Jade-Ring plus heller Lichtpunkt, der
  einzige weiße Kern).
- **Hörner, die sich in der Tiefe öffnen**: Doppelkontur; ab 400 ein zweites Paar, ab 600 ein Spross.
- **Offenes Maul mit Fangzähnen** oben und unten; der Kiefer bewegt sich wirklich (eigener Knochen); ab 400 eine gespaltene Zunge.
- **Barteln**: Ranken von der Nüster nach vorn oben, die Spitze rollt sich ein (Loong-Motiv), sie wehen.
- **Flammenmähne und Zackenkamm** im Nacken; ab 400 Wangenstacheln, ab 600 Kinnbart, Schuppenbögen auf Nase und Hals.
- **Tiefe durch Schichtung**: Mähne und zweites Hornpaar hinter dem Schädel, die abgewandte Seite leiser (nach `lift()`).

## Designentscheidungen

- Neues Modul `src/scripts/scenes/catalog-3d/drachenkopf.js`. `drache.js` importiert und re-exportiert es (Szenen-API,
  Bauname `dragonHead`, Captions, vier Akte, `frame: 'feuer'` und die Gruppen `kopf`/`feuer` sind unverändert). Der
  aufsteigende 3D-Drache (`dragonRise`) bleibt unangetastet; `festival.js` ist nicht geändert.
- Anatomie als SDF-Smooth-Union (Schädel, Hinterhaupt, Schnauze, Nasenkuppe, Brauenwülste, Wangen, Hals; Unterkiefer mit
  Kieferwinkel und Kinn als eigenes Feld). Konturlinien per Strahl von einer Achse (wie beim Rentier), Drohnen per
  Poisson-Verteilung (wie beim Phönix, Vorrang: Auge, Zähne, Silhouette vor den Binnenlinien).
- Skelett Hals → Schädel → Kiefer (2D-Drehungen, weiche Gewichte): beim Luftholen hebt sich der Kopf, der Hals biegt sich
  mit, der Kiefer öffnet sich (JAW0 0,3 → JAW1 0,68 rad).
- **Feuerdrohnen sind jetzt nur die Flammenmähne** (25–29 % der Drohnen). Die Barteln bleiben im Feuerakt am Kopf. Das
  Feuer (`fireModel`) ist aus der vorigen Fassung übernommen; einzige Änderung: Funken lösen sich ab dem Funkenflug von
  der wogenden Flamme (sonst meldet show-finte ein Ausholen).
- **Drohnenobergrenze 480 → 700** (`scenes/index.js`, eigene Zeile `[700, "dragonHead"]` direkt unter der 480er-Zeile).
  Begründung: Bei 700 trägt der Kopf Hornspross, Schuppenbögen und Kinnbart und wird feiner (kleinere Lichtpunkte), das
  liegt auf Höhe von Rentier (700) und Phönix (800). Detailstufen: 300–399, 400–599, ab 600.
- Wächter `scripts/drache.test.mjs` an die neue Fassung angepasst, die Absicht jeder Prüfung bleibt (Begründungen stehen
  als Kommentar im Test): Stufen 400/600; Tiefe gemessen als ≥ 50 % der Kopfdrohnen > 6 % der Breite neben der Mitte
  (vorher ≥ 30 % > 10 %, an die langen Hörner der alten Fassung gebunden); Hornspitzen ab x = 0,9; Nüster ≥ 2 Drohnen;
  Linienzahl bei 300 ≤ 30 (Mähne zählt nicht, eine Zahnreihe = ein Merkmal); Feuerdrohnen = Mähne, Barteln am Kopf.

## Stand

Fertig und geprüft (hatch-vps):
- `node --test scripts/drache.test.mjs`: 9/9 grün.
- show-counts 7/7, show-clouds 5/5, teaser-range 5/5, himmel-folge-drohnen 4/4, show-geometry 8/8, catalog-3d 6/6: grün.
- show-finte mit `FINTE_ONLY=festival/ODYSSEY/300` und `festival/ODYSSEY/1500`: grün (nach dem Funken-Fix).
- `npm run check`: 0 Fehler. `npm run build`: erfolgreich.
- Browser (astro preview, Port 4608): Chromium 1280×720 bei 300 und 700, WebKit iPhone 13 bei 700; Bilder unter
  `/home/marc/scratch/r7-drache/browser/`.

**Nicht abgeschlossen:**
- **Voller show-finte-Lauf**: wegen Überlast nach 600 s abgebrochen (Node-Test-Timeout, „Promise resolution is still
  pending“), also ohne Ergebnis. Nur die beiden Festival-Grenzfälle oben sind geprüft. Auf dem Mac komplett laufen lassen.
- Playwright-Specs (`tests/show-configurator.spec.ts` desktop + mobile-webkit) nicht gelaufen.
- Kein Feature-Commit mit Bericht: dieser Commit ist WIP auf Ansage des Leads.

## Bekannte Probleme / nächste Schritte

1. Voller show-finte: `node --test scripts/show-finte.test.mjs`. Bei Treffern im Feuerakt: `FINTE_ONLY=festival/ODYSSEY/<n>
   FINTE_DEBUG=speit node --test scripts/show-finte.test.mjs` zeigt die Drohnen.
2. Kaltstart-Bau: auf hatch-vps unter Last 150–300 ms je Detailstufe (Linien + Poisson); die alte Fassung brauchte etwa
   60 ms. Der Wächter „Aufbau schnell genug“ ist grün (bester von drei, gecacht). Wenn es auf dem Mac beim Anlasswechsel
   ruckelt: Linien je Stufe vorberechnen oder `SH` (Kandidatenabstand) auf 0,012 setzen.
3. Bildkritik offen: Beim Drehen zum Publikum (Akt 2) ist der Kinn-/Zahnbereich bei 600–700 noch etwas unruhig, weil sich
   Zähne beider Seiten und die nahe Bartel überlagern. Mögliche Lösung: Zähne der abgewandten Seite dimmen oder ab 600 nur
   die nahe Zahnreihe voll.
4. Ehrliche Einordnung: Die alte Fassung war als Grafik (Profil, großes Auge, sauberes Maul-V) sehr klar lesbar. Die neue
   ist räumlicher und reicher, muss aber bei 300 Drohnen mit wenig Linien auskommen (deshalb ohne Seitenbahnen).
5. `docs/DESIGN.md` (Zeile ~256) nennt noch den „aztekischen Drachenkopf“ im Himmel über dem Formular; der Code nutzt ihn
   dort nicht mehr. Nicht geändert, weil Paket 2 die Datei bearbeitet.
6. Teaser: Der Drache ist in keinem Teaser-Ablauf (`show-teaser.js`), es gab dort also nichts zu prüfen. Der Startseiten-
   Himmel (`himmel/folge.js`) spielt `dragonHead` mit 300 Drohnen; das deckt der Kontaktbogen mit ab.

## Prüfen (Befehle)

```sh
node --test scripts/drache.test.mjs
node --test scripts/show-counts.test.mjs scripts/show-clouds.test.mjs scripts/teaser-range.test.mjs scripts/himmel-folge-drohnen.test.mjs
node --test scripts/show-finte.test.mjs            # voll; Teilmenge: FINTE_ONLY=festival/ODYSSEY/300
npm run check && npm run build
# Konfigurator im Browser: /drohnenshow-preise/?anlass=festival&drohnen=700&motiv=drache#konfigurator
```

Kontaktbögen (Werkzeug: `/home/marc/scratch/r7-drache/tool/frames.mjs` + `render.mjs`, Node, Bühnenprojektion mit `lift()`):
- Vorher: `/home/marc/scratch/r7-drache/before/sheet.png` (12 Zeitpunkte × 300/400/500/1000)
- Nachher: `/home/marc/scratch/r7-drache/after/sheet.png` (12 Zeitpunkte × 300/400/500/600/700/1500)
- Vorher/Nachher groß: `/home/marc/scratch/r7-drache/vorher-nachher.png`
- Iterationen: `/home/marc/scratch/r7-drache/it1` … `it7`
