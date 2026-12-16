# Chopper-Spielszene: geriggte Figuren (Runde 7, 13.12.2026)

Die Szene „Kinder und Hunde willkommen“ auf der Hochzeitsseite (`scene: chopper-play`, `Chopper.astro`, 709 Drohnen).

Marc: „wenn möglich ein ähnliches Rigging wie beim Rentier, auf ein ganz neues Level heben“. Die Szene ist eine eigene
Zeichnung (Chopper ist der Bürohund) und stammt nicht aus FlyingStars-Katalog- oder Showdaten. Sie wurde deshalb an Ort und
Stelle ersetzt. Der Vorher-Stand liegt in der Git-Historie (`d7c79c2e`).

## Methode (`src/scripts/effects/rig2d.js`)

Das Phönix-/Rentier-Paradigma für den flachen Swarm-Renderer:

1. **Volumen**: Ellipsen, konische Kapseln und geglättete Umrissflächen (`blob`) als Signed Distance. Sie sind je Gruppe
   glatt vereinigt (smooth union), sodass Hals, Schultern, Brust und Läufe ohne Nähte ineinander übergehen.
2. **Konturlinien**: Die Silhouette ist die Nulllinie des Felds (Marching Squares im Schmalband). Ebenen verdecken die Linien
   darunter: Haare liegen über dem Kopf, das Kippohr über dem Hund, die Mützenkuppel sitzt nahtlos oben auf dem
   Schädel (ohne Quernaht über der Stirn), Arme, abgewandte Läufe und Rute liegen hinter dem Rumpf. Binnenlinien wie Kragen,
   Kleidfalten, Strähne, Bund, Brustgeschirr, freundliches Lächeln und Schulter-/Keulenbogen leuchten mit 0,45 bis 0,75. Nur die
   Augen haben einen hellen Kern (`sw.wt` je Drohne). Alle Bahnen haben gleichen Abstand (`allot`).
3. **Skelett mit Linear Blend Skinning**: Jede Drohne hängt mit weichen Gewichten an bis zu drei Knochen.
   - **Kinder**: Wurzel, Becken, Brust, Kopf, Haarspitzen bzw. Wirbel, Rock, Ober- und Unterarm. Die Beine sind
     Streckknochen vom Becken zum stehenden Fuß (`reach`).
   - **Chopper**: Boden (zum Stauchen), Wurzel, Hüfte, Brust, Hals, Kopf, Ohr in zwei Gliedern, Rute in drei Gliedern und
     vier Läufe in zwei Gliedern.

## Bewegung (`chopper-moods.js`, `playScene`)

Der Ablauf bleibt: Das Mädchen wirft den Ball, Chopper fängt, bringt den Ball zurück und wendet sich als lebendige Wolke
zum Jungen. Der Junge wirft dann die Frisbee. Neu sind:

- **Kinder**: Sie verlagern ihr Gewicht. Das Becken schiebt und kippt, die Füße bleiben stehen. Sie werfen mit dem ganzen
  Körper, winken mit Ober- und Unterarm, hüpfen beim Fang und jubeln mit beiden Armen. Haare, Rock und Wirbel schwingen nach.
  Der Nachlauf wird aus der eigenen Bewegung zu einem früheren Zeitpunkt berechnet, damit die Schleife nahtlos bleibt.
- **Chopper**: Er duckt sich, der Propeller dreht hoch und er hebt ab. In der Luft paddeln die Läufe und die Ohren wehen nach.
  Er fängt den Ball, sinkt, landet federnd und die Ohren schwingen aus. Die Rute wedelt als Welle über drei Glieder.

## Runde 8 (14.12.2026): eine Quelle für 404, Danke, Team und Hochzeit

Marc: „ja“ auf die Frage, ob der neue geriggte Chopper auch auf 404, Danke-Seite und Team erscheinen soll.
Das Hunde-Rig (`dogRig`, `dogPose`, `putDog`, `chopperColors`, 226 Drohnen) liegt jetzt zentral in
`src/scripts/effects/chopper.js` und wird von `chopper-play.js` und `chopper-moods.js` ohne zweite Nachzeichnung genutzt:

- **404** (`chopperBehaviour`): schwebt hin und her, wendet per Wolke (`retarget(3200)`), reagiert entprellt auf Button-Hover;
  Rumpf, Hals, Kopf, 2-Glied-Ohr, 3-Glied-Rute und alle vier Läufe sind über Gelenkwinkel animiert.
- **Danke und Team** (`happy` in `chopper-moods.js`): nahtlose 5-s-Schleife mit Ducken, 360°-Rückwärtssalto um die
  Figurenmitte, paddelnden Läufen, nachschwingendem Ohr, federnder Landung und 3-Glied-Wedeln.
- **Standbilder und Mail-GIF**: `public/media/chopper/happy.webp` (noscript) und `public/media/mail/chopper.gif`
  (Eingangsbestätigung) sind aus dem neuen Chopper neu erzeugt.

## Chopper nach Fotovorlage (16.12.2026)

Die Fotos IMG_3427 und IMG_3502 zeigen den kompakten Ohrumschlag, den schmalen Fang und das helle Fell.
Die langen Läufe und der Einzug hinter der Brust sind angenähert, weil Chopper auf allen drei Fotos liegt.
Der Greifpunkt folgt weiterhin dem Kopf und dem geöffneten Kiefer. Das Rig behält seine 226 Drohnen.

Für das Team einmal `<ChopperPeek />` einbinden und den Eintrag mit `data-chopper-peek` markieren.
Maus, Tastaturfokus oder Tipp laden die Formation beim ersten Auslösen. Am rechten Rand schaut Chopper
mit angehobener Pfote etwa zur Hälfte herein. Der Rückwärtssalto aus `happyPose` dreht sich direkt
an der Bildschirmkante. Aus der Landung wendet er sich im Sprung und verschwindet nach 2,45 Sekunden
wieder rechts. Die Wende und die verkürzte Zeitachse gehören nur zum Team-Auftritt in `chopper-peek.js`.
Währenddessen und weitere 900 ms bleibt der Auslöser gesperrt. Bewegungspause oder reduzierte Bewegung
verhindern den Start und brechen einen laufenden Auftritt ab.

## Prüfen

```sh
node --test src/scripts/effects/chopper-rig.test.mjs src/scripts/effects/chopper-peek.test.mjs scripts/chopper-play.test.mjs
```

`chopper-rig.test.mjs` prüft:

- höchstens drei Knochen je Drohne
- dass nichts reißt (Nachbarn auf einer Linie dehnen sich über die Schleife höchstens auf das 1,8-Fache)
- die Winkhand bleibt neben dem Kopf und der Winkarm des Mädchens hält klaren Abstand zu den Haaren
- Chopper hebt ab und der Ball sitzt am Maul
- nahtlose Schleife und ruhige Binnenlinien

Das Standbild für noscript (`public/media/chopper/play.webp`) wird bei reduzierter Bewegung aus dem Canvas
(`toDataURL`) aufgenommen.
