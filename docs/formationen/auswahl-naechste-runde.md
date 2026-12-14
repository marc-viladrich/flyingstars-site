# Zwanzig Formationen im Vergleich

Stand 14. Dezember 2026. **19 Motive sind überarbeitet.** Den Lichterbaum haben wir nach der Sichtung beibehalten. Die Nummern entsprechen der Reihenfolge im lokalen Katalogvergleich.

Das [Inventar](messung.md#inventar-aller-175-motive) umfasst 175 Motiv-IDs, 498 Kombinationen aus Fassung und Schwelle und 1.566 Stichproben. Die Zahlen stammen vom Mac vor den Korrekturen. Drei Sol-Prüfungen auf hatch-vps haben die Ursachen und die Auswahl eingegrenzt. Der synchronisierte Quellstand war älter. Für die Gegenprüfung lagen die Messung und das aktualisierte Register separat vor. Eine frontale Überlagerung kann zur räumlichen Form gehören. Die Stichproben ersetzen keine Sichtung jedes Bewegungsablaufs.

## Was sich in der Wiedergabe geändert hat

| Nr. | Motiv | Änderung |
|---:|---|---|
| 1 | [Zahnräder](../../src/scripts/scenes/gear-train.js) | Beide Fassungen nutzen dieselben Achsen und Zahnphasen. Die kleinen Räder greifen auch während der Drehung ineinander. |
| 2 | [Satellit](../../src/scripts/scenes/gross/satellit.js) | Ab 800 kommen Speisehorn und Streben hinzu, ab 900 das vierte Paneel und eine zweite Schüssel. Maximal 760 Punkte leuchten. |
| 3 | [Eisläuferpaar](../../src/scripts/scenes/gross/eislaeufer.js) | Bei der Pirouette bleiben die Hände zusammen. Ab 900 gehen mehr der 620 Lichtpunkte in Schal und Kleid. |
| 4 | [Countdown](../../src/scripts/scenes/gross/countdown.js) | Ab 480 erscheint ein Außenring und ab 600 ein Kranz aus 24 Strahlen. Die Ziffern behalten Platz. |
| 5 | [Weinglas](../../src/scripts/scenes/gross/weinglas.js) | Tropfen lösen sich nacheinander vom Wellenkamm, beschreiben einen Bogen und verblassen beim Fallen. |
| 6 | [Glocken](../../src/scripts/scenes/catalog-3d/dinge.js) | Die Klöppel schwingen nach. Der Rand leuchtet beim Anschlag auf. |
| 7 | [Bassgitarre](../../src/scripts/scenes/gross/bassgitarre.js) | Jede Saite schwingt erst nach ihrem Anschlag und klingt wieder aus. |
| 8 | [Masken](../../src/scripts/show-shapes.js) | Mehr Abstand zwischen den Gesichtern trennt die beiden Ausdrücke. |
| 9 | [Wappen](../../src/scripts/show-shapes.js) | Die Felder sitzen nur vorne. Die Zahl hat mehr Freiraum zwischen Rand und Krone. |
| 10 | [Buch](../../src/scripts/scenes/kultur.js) | Beim Öffnen werden die Seiten sichtbar. Die Feder hebt sich aus dem Ständer und setzt auf der Zeile an. |
| 11 | [Porträts](../../src/scripts/scenes/showclip.js) | Die Originalbilder bleiben frontal. Nach einem Lichtlauf ruht das Bild. |
| 12 | [AHK-Handschlag](../../src/content/show-configurator.js) | In beiden Fassungen läuft Sekunde 4 bis 25 der Aufnahme in 8,4 Modellsekunden. Beide Hände sind ab dem ersten Bild sichtbar. |
| 13 | [Fledermäuse](../../src/scripts/scenes/catalog-3d/aktionen.js) | Drei versetzte Flugbahnen mit getrennten Schulter- und Handflügeln. |
| 14 | [Golfer](../../src/scripts/scenes/catalog-3d/aktionen.js) | Der Spieler verlagert sein Gewicht, holt aus, trifft den Ball und schwingt durch. |
| 15 | [Bagger](../../src/scripts/scenes/catalog-3d/aktionen.js) | Die Schaufel nimmt Erde auf. Der Oberwagen schwenkt und die Ladung fällt heraus. |
| 16 | [Kuh und UFO](../../src/scripts/scenes/catalog-3d/aktionen.js) | Das UFO hält über der Kuh. Der Lichtkegel öffnet sich, dann hebt die Kuh ab. |
| 17 | [Kleeblatt](../../src/scripts/scenes/alt-kleeblatt.js) | Vier gewölbte Blätter lösen die doppelten Frontkonturen auf. |
| 18 | [Uhr](../../src/scripts/scenes/alt-uhr.js) | Das vereinfachte Zifferblatt lässt die Zeiger vor dem Rand frei stehen. |
| 19 | [Lichterbaum](../../src/scripts/scenes/schnee.js) | Unverändert. Bei 340 Punkten bleiben in den vier geprüften Phasen Spirale und Stern getrennt. |
| 20 | [Siegessäule](../../src/scripts/scenes/catalog-3d/wahrzeichen.js) | Die Viktoria hat getrennte Flügel und einen klareren Körper. Der gegliederte Sockel trägt eine schlankere Säule. |

Die [Detailwahl](../../src/scripts/scenes/index.js) erhält die im Konfigurator gewählte Drohnenzahl. Für die Geometrie gilt weiter die jeweilige Obergrenze. Bei den vier neuen Handlungen bleiben die kleinen Katalogzeichnungen erhalten. Die räumlichen Fassungen spielen ab 200 und nutzen höchstens 480 sichtbare Punkte.

## Hochzeitsmotive und PUMA

Herztunnel und Flügelherz haben ab 200 jeweils einen eigenen Platz im Ablauf. Bei Amor stehen alle Herzlinien bis zum Treffer fest und wachsen einmal gemeinsam um 2,2 Prozent. Der Falter landet am Lotus, trinkt und hebt ab. Aus den Blütenlinien entsteht das Herz. Das Kinderspiel nutzt das Hundemodell aus dem Katalog mit Choppers Propeller. Die Kinder gehen zum Wurf in die Knie und reagieren auf Ball und Frisbee.

Die erste Pose des Pumas ist der Stand auf dem Boden. Aus dem Abdruck geht die Katze ohne Zwischenhalt in die 96 Punkte des Logos über. Bei reduzierter Bewegung steht das Logo von Anfang an.

## Frühere Anpassungen

Die 30 abweichenden Freischaltungen bei 17 Motiven sind vereinheitlicht. Der [Test über alle Sprachen und Anlässe](../../src/scripts/scenes/formation-review.test.mjs) prüft auch die dunkle Reserve. Die folgenden Grenzen gelten für die Vorschau. Die Flugplanung eines konkreten Auftrags gehört zu FlyingStars.

| Motiv | Sichtbar ab | Höchstens eingesetzte Punkte |
|---|---:|---:|
| Sternenkuppel | 400 | 520 |
| Phönix | 600 | 800 |
| Weltenuhr | 800 | 1.000 |
| Werkhalle | 700 | 760 |
| Metropole | 600 | 580 |

Die Vorschau endet bei 1.200, die Marke 300 liegt bei 60 Prozent. Größere Anfragen behalten die gewählte Zahl. Zusätzliche Linien beim GT beschreiben eigene Karosserieteile. Der Drehzahlmesser bleibt auf 480 begrenzt, das folgende Fahrzeug auf 820. Die Strecke mit Zielportal nutzt höchstens 1.000.

Im Hochzeitsmotiv „Herz“ folgt die neue 3D-Fassung von Amor ab 300 dem [Katalogbild Nr. 46](https://katalog.flyingstars.art/images/amor-100.jpg) und dem [Clip](https://katalog.flyingstars.art/videos/m-e97725bf78ae62f9.mp4). Die 2D-Zeichnung „Amor“ bleibt erhalten. Die neue Bewegung dauert 7,4 Sekunden auf der Modelluhr. Sie endet vor dem Schwanenpaar. Der [GT aus der Drone Show Gallery](https://droneshow.gallery/model/fast-sports-car-in-motion-1000) diente als Blickwinkel- und Lichtreferenz für die eigenständig gezeichneten Karosserielinien.

Für [Bokkenrijders und ExtraSchicht](referenzschnitt.md) liegen zwei Pilotschnitte vor. Die historischen Prüfungen in den geschützten Ordnern erwarten teils zwei neue Motive pro Stufe, einen modellierten Totenkopf mit Hut bei 400 oder eine ausgeblendete Wortmarke auf 375 Pixeln. Der aktuelle Stand erlaubt einzelne Freischaltungen, nutzt die 600 Originalspuren und zeigt die Wortmarke ab 360 Pixeln.
