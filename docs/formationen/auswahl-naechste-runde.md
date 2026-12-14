# Welche Formationen lohnen eine nächste Runde?

Stand 14. Dezember 2026. **Die folgenden 20 Vorschläge warten auf Marcs Auswahl.** Mein Einstieg wären Zahnräder, Satellit und Eisläuferpaar. Bei allen drei lässt sich der Fehler genau eingrenzen. Für einen neuen Bewegungsablauf würde ich mit den Fledermäusen anfangen. Drei versetzte Flügelschläge verändern die ganze Szene und brauchen wenig zusätzliche Lichter.

Das [Inventar](messung.md#inventar-aller-175-motive) umfasst 175 Motiv-IDs, 498 Kombinationen aus Fassung und Schwelle und 1.566 Stichproben. Die Zahlen stammen vom Mac vor den Korrekturen. Drei Sol-Prüfungen auf hatch-vps haben die Ursachen und die Auswahl eingegrenzt. Der synchronisierte Quellstand war älter. Für die Gegenprüfung lagen die Messung und das aktualisierte Register separat vor. Eine frontale Überlagerung kann zur räumlichen Form gehören. Die Stichproben ersetzen keine Sichtung jedes Bewegungsablaufs.

## Zuerst die Geometrie und die erreichbaren Details prüfen

| Rang | Motiv | Befund und erster Versuch |
|---:|---|---|
| 1 | [Zahnräder](../../src/scripts/scenes/catalog-3d/technik.js) | Der Abstand zwischen mittlerer und kleiner Achse beträgt 0,777. Die Teilkreisradien ergeben zusammen 0,640. Achsen und Zahnphase wie in der 2D-Fassung koppeln und einen vollständigen Eingriff verfolgen. |
| 2 | [Satellit](../../src/scripts/scenes/gross/satellit.js) | Die Vorschau übergibt höchstens 760 Punkte. Die Stufen bei 800 und 900 bleiben unerreichbar. Zuerst Speisehorn und Solarmodule innerhalb des Budgets staffeln. |
| 3 | [Eisläuferpaar](../../src/scripts/scenes/gross/eislaeufer.js) | 620 Punkte erreichen die Detailstufe bei 900 nie. Schal und Kleidfalten aus dem Budget für die Bande gewinnen. Handkontakt in der Pirouette bei 400 und 620 prüfen. |
| 4 | [Countdown](../../src/scripts/scenes/gross/countdown.js) | Der Strahlenkranz ab 800 bleibt bei maximal 620 unsichtbar. Weniger Strahlen und eine lesbare Ziffer bei 600 testen. Die zwei Tiefenebenen erklären viele der frontalen Überlagerungen. |

Die [Obergrenzen](../../src/scripts/scenes/index.js) begrenzen die tatsächlich eingesetzten Lichter vor dem Modellaufruf. Für die Detailwahl kann man das Gesamtbudget getrennt übergeben. Jedes neue Detail muss sich innerhalb der vorhandenen Lichtzahl bewähren.

## Vorhandene Bewegungen und Ausschnitte verfeinern

| Rang | Motiv | Nächster Versuch |
|---:|---|---|
| 5 | [Weinglas](../../src/scripts/scenes/gross/weinglas.js) | Tropfen lösen sich vom Rand, fliegen in unterschiedlich hohen Bögen und sinken wieder ab. Heute bleiben sie an ihren Zielpunkten. |
| 6 | [Glocke mit Schleife](../../src/scripts/scenes/catalog-3d/dinge.js) | Klöppel innen aufhängen, zeitversetzt ausschwingen lassen und den Lichtimpuls auf den Anschlag legen. |
| 7 | [Bassgitarre](../../src/scripts/scenes/gross/bassgitarre.js) | Saiten erst beim jeweiligen Anschlag auslenken und ausklingen lassen. Die heutige doppelte Amplitude von 0,030 übersteigt den Abstand von 0,020 bis 0,028. |
| 8 | [Masken](../../src/scripts/show-shapes.js) | Paar weiter öffnen und verdeckte Gesichtslinien wie in 2D reduzieren. Beide Ausdrücke müssen in der Hauptansicht lesbar bleiben. |
| 9 | [Wappen](../../src/scripts/show-shapes.js) | Nur den Rand räumlich doppeln. Zahl und Felder vorne bei 200 und 360 vergleichen. |
| 10 | [Buch](../../src/scripts/scenes/kultur.js) | Deckel, Blätter und Schrift beim Öffnen zeitlich trennen. Die Feder braucht im letzten Bild freien Raum. |
| 11 | [Porträts](../../src/content/show-configurator.js) | Die sechs Sekunden langen Aufnahmen mit einer ruhigen Lesepause und nur einem Lichtlauf vergleichen. Originalgesichter erhalten. |
| 12 | [AHK-Handschlag](../../src/content/show-configurator.js) | Die 38 Sekunden ergeben bei 2,5-fachem Tempo noch 15,2 Sekunden. Annäherung, Griff und kurze Ruhe als zusammenhängenden Ausschnitt wählen. |

## Vier neue Handlungen

Die kleinen [Katalogzeichnungen](../../src/content/catalog-motifs.json) können als Einstieg erhalten bleiben. Diese vier Vorschläge brauchen getrennt bewegliche Teile.

| Rang | Motiv | Neue Handlung |
|---:|---|---|
| 13 | Drei Fledermäuse | Die vordere kippt in die Kurve. Die beiden anderen folgen zeitversetzt, mit getrenntem Schulter- und Handflügel. |
| 14 | Golfer | Gewicht verlagern, über die Hüfte durchschwingen, Ball beim Kontakt lösen und im Nachschwung eine ruhige Silhouette halten. |
| 15 | Bagger | Ausleger senken, Schaufel einrollen, Oberwagen schwenken und die Ladung als kurze Lichtkaskade ausschütten. |
| 16 | Kuh und UFO | Das UFO bremst über der Kuh. Ein Lichtkegel öffnet sich, dann heben nacheinander Vorder- und Hinterhufe ab. |

## Erst in Bewegung beurteilen

| Rang | Motiv | Offene Gestaltungsfrage |
|---:|---|---|
| 17 | Kleeblatt | Bleiben Vorder- und Rückseite bei leichter Drehung übereinander? Ein Versuch mit vier einzeln gewölbten Blättern reicht als Vergleich. |
| 18 | Uhr | Bei 300 sind die projizierten Abstände enger als bei 200 und 360. Zeiger vor dem Zifferblatt über eine volle Bewegung prüfen. |
| 19 | Lichterbaum | Schneefall, Baum und Stern getrennt ansehen. Erst wenn die Zweige im Schnee verschwinden, den Hintergrund dimmen. |
| 20 | Siegessäule | Bei 200 und 480 prüfen, wie deutlich sich die Viktoria vom Schaft abhebt. Zuerst die Sockellinien vereinfachen. |

## Bereits umgesetzt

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
