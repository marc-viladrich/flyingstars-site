# Lichtwechsel im Erzählteil der Referenzen

Stand 16. Dezember 2026. Die Auswahl eines Textabschnitts startete bisher am Anfang des Showclips. Bei #Böllerciao beginnt der Clip zur Durchführung mit 21 Sekunden Wolke in der Originalspur. Die alte Überblendung, das Erzähltempo und die nachlaufende Kamera verlängerten die Wartezeit zusätzlich.

Der Erzählteil springt jetzt in die erste vom Decoder erkannte Standzeit. Bewegungen innerhalb heller Passagen und mehrteilige Szenen bleiben erhalten. Vor der nächsten Wolke wechselt die Einstellung. Die diagonale Lichtwelle aus dem Highlight-Reel läuft in der Geschichte mit der 1,8-fachen Dauer, also je 333 ms zum Aus- und Einschalten. Nur am dunklen Schnitt wechselt der Bildausschnitt. Der erste Abschnitt braucht lediglich die Einschaltwelle. Bei reduzierter Bewegung oder globaler Pause erscheint das Zielbild direkt.

## Messung

Vorher war der Quellstand `e0b3ebb4` aktiv. Für beide Durchgänge lud Playwright die lokal gebauten Referenzseiten mit den jeweiligen Player-Quellmodulen und zwei Messpunkten im Browser. Die Messung läuft in Echtzeit mit `performance.now()`. Die Tabelle enthält je Browser und Größe einen vollständigen Durchlauf pro Seite von oben nach unten. Die Schritte wurden einzeln in die Bildschirmmitte gescrollt. Der nächste Schritt folgte, sobald das vorige Motiv stand.

- **Start** ist der Aufruf von `go` für den gewählten Erzählabschnitt, vor dem Laden des Clips. Das Laden der Seite und die Initialisierung vor der ersten Auswahl zählen nicht mit.
- **Ziel** ist das erste gezeichnete Bild der Zielszene in einer vom Decoder ermittelten Standzeit, ohne Positionsmischung mit der vorherigen Szene. Die ausgegebene Lichtsumme muss mindestens 90 % des ungefilterten Zielbilds erreichen. Gemessen wird je Spur der größte RGB-Kanal mal Alpha, begrenzt auf den Sollwert der Spur. Damit kann eine zu helle Drohne eine fehlende nicht ausgleichen.
- Für explizite Standbilder gilt das gewählte Bild. Bei der Statia-Flagge muss auch die im Clip hinterlegte Aufblendung abgeschlossen sein. Beim durchgehend bewegten Reiter der Bokkenrijders zählt die helle Bewegungsphase.
- Die acht deutschen Referenzen enthalten sämtliche 25 Szenenzuordnungen. Die englischen und niederländischen Fassungen wurden an den gebauten Seiten auf identische Showdateien und Szenenfolgen abgeglichen. Die Laufzeiten wurden nur auf Deutsch erhoben.
- Lokaler Test mit Playwright 1.63.0, Chromium 153.0.8010.12 und WebKit 26.6 auf dem Mac mit niedriger Prozesspriorität, ohne Netzwerkdrosselung. Die Systemlast schwankte. Der bisherige Player ließ pro Bild höchstens 50 ms auf seiner Animationsuhr verstreichen. Bei niedriger Bildrate dauerte der Anflug deshalb deutlich länger. Die Lichtwelle nutzt die verstrichene Echtzeit. Es handelt sich um Einzelwerte aus dem Renderer, keine Messung der Displaylatenz oder Garantie für langsame Netze.

## Vorher → nachher in Millisekunden

100 von 100 Messungen liegen nach dem Umbau bei höchstens einer Sekunde. Der längste gemessene Wechsel dauert 732 ms. Desktop entspricht 1440 × 900 und Mobil 390 × 844 CSS-Pixeln.

| Referenz | Abschnitt | Chromium Desktop | Chromium Mobil | WebKit Desktop | WebKit Mobil |
|---|---|---:|---:|---:|---:|
| boellerciao | Silvester ohne Böller | 3011 → 540 | 4304 → 508 | 4354 → 364 | 4376 → 293 |
| boellerciao | Die Anfrage | 6098 → 586 | 10497 → 646 | 11316 → 635 | 12689 → 650 |
| boellerciao | Die Vorbereitung | 9955 → 596 | 17753 → 665 | 18100 → 637 | 18195 → 633 |
| boellerciao | Die Durchführung | 15912 → 562 | 25039 → 565 | 26918 → 630 | 27102 → 645 |
| boellerciao | Das Fazit | 3365 → 579 | 4019 → 585 | 3966 → 611 | 3835 → 621 |
| fruehlingsfest-essen | Der Garten wird zur Bühne | 4606 → 491 | 6571 → 291 | 6376 → 300 | 6279 → 302 |
| fruehlingsfest-essen | In unseren Farben | 6696 → 591 | 11357 → 572 | 12598 → 624 | 12443 → 627 |
| fruehlingsshow-triple-z | Ein Drache eröffnet die Show | 2924 → 363 | 5189 → 393 | 5578 → 292 | 5589 → 369 |
| fruehlingsshow-triple-z | Die Drohnen werden zur LED-Wand | 7603 → 583 | 12663 → 579 | 14059 → 634 | 14397 → 644 |
| fruehlingsshow-triple-z | Porträts, gezeichnet mit Helligkeit | 2203 → 565 | 3681 → 666 | 3852 → 636 | 3898 → 603 |
| fruehlingsshow-triple-z | Zum Schluss unser Logo | 2725 → 563 | 3439 → 563 | 3714 → 617 | 3924 → 644 |
| heiratsantrag-hugenpoet | Musik führt zum Antrag. | 2782 → 354 | 3867 → 345 | 4090 → 290 | 4236 → 263 |
| heiratsantrag-hugenpoet | Aus der Schatulle wird ein Ring. | 4260 → 585 | 7001 → 582 | 6962 → 637 | 7093 → 618 |
| heiratsantrag-hugenpoet | Die Frage steht am Himmel. | 5008 → 573 | 7938 → 573 | 8813 → 624 | 8612 → 637 |
| kein-bock-auf-nazis | Open Flair gegen Nazis | 4149 → 497 | 5419 → 732 | 5580 → 300 | 5515 → 405 |
| kein-bock-auf-nazis | Kein Herz für Nazis | 4717 → 568 | 7328 → 573 | 7805 → 637 | 7671 → 637 |
| musikalischer-teaser-bokkenrijders | Reiter, die durch die Luft fliegen | 2509 → 402 | 4074 → 702 | 4174 → 319 | 4440 → 295 |
| musikalischer-teaser-bokkenrijders | Ein QR-Code als Finale | 2163 → 582 | 3656 → 575 | 3930 → 657 | 3960 → 634 |
| musikalischer-teaser-bokkenrijders | Die Drohnen gehören zum Finale | 3281 → 570 | 6540 → 609 | 7048 → 654 | 6898 → 619 |
| musikalischer-teaser-bokkenrijders | Flughafen, Hotel, zwei Autobahnen | 2095 → 586 | 3736 → 656 | 4131 → 630 | 3974 → 630 |
| ruhrorter-hafenfest | Ruhrort feiert den Hafen | 9089 → 458 | 16262 → 494 | 17518 → 295 | 17307 → 300 |
| ruhrorter-hafenfest | Wahrzeichen aus Licht | 3128 → 622 | 4959 → 674 | 5565 → 634 | 5667 → 637 |
| statia-oranjestad | Leben über und unter Wasser | 2800 → 654 | 4071 → 666 | 4299 → 414 | 4111 → 401 |
| statia-oranjestad | 250 Jahre First Salute | 9350 → 575 | 21588 → 574 | 18653 → 637 | 18623 → 621 |
| statia-oranjestad | Die Flagge der Insel | 2860 → 654 | 5233 → 582 | 4675 → 625 | 4669 → 621 |

## Prüfung

Bei allen 32 Seitenaufrufen der Nachhermessung blieben Kameramitte und Maßstab innerhalb der einzelnen Motive konstant. Bei #Böllerciao wurden in beiden Desktop-Browsern die globale Pause über den Schalter und reduzierte Bewegung über die Medienabfrage geprüft. Beim Weiterscrollen erschien das neue Bild ohne Übergang. Der Bildzähler blieb anschließend jeweils 750 ms unverändert.

Der Unit-Test `src/scripts/show-story.test.mjs` liest die Zuordnungen direkt aus den Projektdateien und prüft auch die Folgeteile gegen die echten Showdaten. Er prüft die Richtung der Lichtwelle, den dunklen Schnitt, das Zeitlimit und die unveränderten Punktpositionen. Die bestehenden Reel-Tests prüfen die Lichtwelle im Kopf.

Der lokale Kontaktbogen `test-results/case-formationen.png` zeigt Ausschnitte von Chromium-Seitenscreenshots bei 1440 × 900. Nur für diese Einzelbilder wurde die Browseruhr schrittweise weitergestellt. Die Zeitbeschriftung bezieht sich auf den Beginn der Ausblendung. Die Messwerte oben stammen aus separaten Läufen mit laufender Uhr.
