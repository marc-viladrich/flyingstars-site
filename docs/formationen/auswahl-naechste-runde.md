# Zwanzig Formationen im Vergleich

Stand 14. Dezember 2026. **Zehn Änderungen sind freigegeben.** Für die übrigen zehn Motive gilt wieder die bisherige Fassung. Die Nummern entsprechen der Reihenfolge im lokalen Katalogvergleich.

Das [Inventar](messung.md#inventar-aller-175-motive) umfasst 175 Motiv-IDs, 498 Kombinationen aus Fassung und Schwelle und 1.566 Stichproben. Die Zahlen stammen vom Mac vor den Korrekturen. Drei Sol-Prüfungen auf hatch-vps haben die Ursachen und die Auswahl eingegrenzt. Der synchronisierte Quellstand war älter. Für die Gegenprüfung lagen die Messung und das aktualisierte Register separat vor. Eine frontale Überlagerung kann zur räumlichen Form gehören. Die Stichproben ersetzen keine Sichtung jedes Bewegungsablaufs.

## Was sich in der Wiedergabe geändert hat

| Nr. | Motiv | Änderung |
|---:|---|---|
| 1 | [Zahnräder](../../src/scripts/scenes/gear-train.js) | Beide Fassungen nutzen dieselben Achsen und Zahnphasen. Die kleinen Räder greifen auch während der Drehung ineinander. |
| 3 | [Eisläuferpaar](../../src/scripts/scenes/gross/eislaeufer.js) | Ab 250 drehen die beiden eine Pirouette. Ab 300 zeichnen sie ein Herz aus 60 Punkten. Die übrigen 240 bilden die beiden Figuren. Die äußere Bande entfällt. Bei 420 ist das Motiv vollständig besetzt. Ab 900 gehen einige Punkte in Schal und Kleid. |
| 6 | [Glocken](../../src/scripts/scenes/catalog-3d/dinge.js) | Die Klöppel schwingen nach. Der Rand leuchtet beim Anschlag auf. |
| 7 | [Bassgitarre](../../src/scripts/scenes/gross/bassgitarre.js) | Die Auslenkung nach dem Anschlag ist auf das 2,7-Fache erhöht. Die Saiten schwingen einzeln und klingen wieder aus. |
| 9 | [Wappen](../../src/scripts/show-shapes.js) | Die Felder sitzen nur vorne. Die Zahl hat mehr Freiraum zwischen Rand und Krone. |
| 10 | [Buch](../../src/scripts/scenes/kultur.js) | Beim Öffnen werden die Seiten sichtbar. Die Feder hebt sich aus dem Ständer und setzt auf der Zeile an. |
| 13 | [Fledermäuse](../../src/scripts/scenes/catalog-3d/aktionen.js) | Drei versetzte Flugbahnen mit getrennten Schulter- und Handflügeln. |
| 14 | [Golfer](../../src/scripts/scenes/catalog-3d/aktionen.js) | Der Spieler verlagert sein Gewicht, holt aus, trifft den Ball und schwingt durch. |
| 15 | [Bagger](../../src/scripts/scenes/catalog-3d/aktionen.js) | Die Schaufel nimmt Erde auf. Der Oberwagen schwenkt und die Ladung fällt heraus. |
| 20 | [Siegessäule](../../src/scripts/scenes/catalog-3d/wahrzeichen.js) | Ab 150 die Zeichnung, ab 200 das bisherige räumliche Modell und ab 300 die offene Säulenhalle mit ausgearbeiteter Viktoria. |

Fledermäuse, Golfer und Bagger sind bei 100 bis 190 Drohnen weiterhin die 2D-Zeichnungen aus dem Katalog. In der [2D-Fassung der Fledermäuse](../../src/scripts/scenes/catalog-actions.js) schlagen Arm- und Handflügel mit leichtem Nachlauf. Jedes Tier hat seinen eigenen Rhythmus. Ab 200 spielen die animierten 3D-Fassungen mit höchstens 480 sichtbaren Punkten.

## Bisherige Fassungen

Für Satellit, Countdown, Weinglas, Theatermasken, Porträts, AHK-Handschlag, Kuh und UFO, Kleeblatt und Uhr wurden die Änderungen aus dem Vergleich zurückgenommen. Die 2D-Zeichnung „Kuh und UFO“ steht jetzt bei 150 zur Verfügung. Ihre 153 Katalogpunkte hätten die Freigabe auf 200 verschoben, jenseits der letzten 2D-Stufe bei 190. Beim Lichterbaum gab es keine Änderung.

Die Tests für [Stufen und Bewegungen](../../src/scripts/scenes/catalog-aktion.test.mjs), [Punktbudgets und Gelenke](../../src/scripts/scenes/detail-motion.test.mjs) und [Konturen](../../src/scripts/scenes/contour-readability.test.mjs) laufen mit `node --test --test-concurrency=1 src/scripts/scenes/{catalog-aktion,detail-motion,contour-readability}.test.mjs`. Der [Eisläufer-Test](../../scripts/eislaeufer.test.mjs) prüft beide Einstiegsstufen, Abstände und Bewegungen. Das nach hinten gestreckte Spielbein hebt den hinteren Saum mit an. Dadurch geraten die Punkte am rechten Oberschenkel und am Kleid beim Gleiten nicht mehr zu dicht zusammen.

## Hochzeitsmotive und PUMA

Herztunnel und Flügelherz haben ab 200 jeweils einen eigenen Platz im Ablauf. Bei Amor stehen alle Herzlinien bis zum Treffer fest und wachsen einmal gemeinsam um 2,2 Prozent. Der Falter landet am Lotus, trinkt und hebt ab. Aus den Blütenlinien entsteht das Herz. In der Hochzeitsszene fängt wieder der ursprüngliche Dackel Chopper mit seinem Propeller die Würfe der neu animierten Kinder. Die Kinder gehen zum Wurf in die Knie und reagieren auf Ball und Frisbee. Chopper öffnet beim Sprung den Unterkiefer und die vier Punkte seines Lächelns zeichnen eine rosa Zunge. Beim Ball schließt er das Maul weniger weit als beim Griff an den Rand der Frisbee. Die [Tests zu beiden Würfen](../../src/scripts/effects/family-play.test.mjs) prüfen Anflug, Griff und Loslassen.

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
