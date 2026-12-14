# Referenzshows im Konfigurator und in den Fallstudien

Stand 14. Dezember 2026. Alle zwölf Fallstudien mit Drohnenspuren zeigen im Kopf ein Highlight-Reel. Die scrollgesteuerten Geschichten behalten ihre bisherige Kamera und Uhr.

## Zwölf Highlight-Reels und lange Fassungen

Die [Auswahl](../../src/content/show-reels.mjs) steuert den Kopf und die lokale Vorschau. Die lange, beschleunigte Showfolge mit allen Motivkarten steht unter der Geschichte bei `#show`. Beide Player teilen sich Spuren und Decoder. Die erste Datei der kurzen Fassung wird vorgeladen, die lange Fassung startet erst in der Nähe ihres Abschnitts.

Beim NFL-Spiel endet der Flug nach Deutschland bei Quellsekunde 23,5. Essen bleibt 12,28 Sekunden lang. Die [Lichtsteuerung](../../src/scripts/show-essen-reel.mjs) lässt die Drohnen auf ihren Bahnen fliegen. Das Auge erhält 2,7 Sekunden für Blick, Blinzeln und Zerfall. Die [Hochzeitsfassungen](../../src/scripts/show-wedding-reel.mjs) leiten Herz und Pfeil aus der fertigen Kontur ab. Datum und Frage leuchten in versetzten Bögen auf. Diese Eingriffe gelten nur im kurzen Schnitt.

Der neue Schnitt verwendet bei jedem Wechsel [eine diagonale Lichtwelle](../../src/scripts/show-reel-sweep.mjs). Jede Drohne dimmt über 95 Millisekunden. Der Start versetzt sich über das Bild um bis zu 90 Millisekunden. Beide Wellen schließen am Schnitt ohne zusätzliche Pause aneinander an. In Duisburg fällt der flackernde Innenhafen nur im kurzen Schnitt weg. Das Field Goal kommt aus dem zweiten Teil der letzten NFL-Szene. Die Karte behält den Titel der ursprünglichen Szene.

Die [Vorschau](../../tools/showfolge-takt/reels/bauen.mjs) nutzt die bestehenden FSB-v2-Spuren aus dem [Packer](../../scripts/showdaten-pack-v2.py). Sie prüft beim Erzeugen die Brotli-Dateien gegen die FSB-Dateien. Die neuen Schnittlisten benötigen keine weitere verlustbehaftete Kodierung. Für die Offline-Datei werden die geprüften Daten mit gzip verpackt, da lokal die HTTP-Dekompression entfällt. Die Website verwendet Worker, bedarfsweises Nachladen und Brotli-Auslieferung.

```sh
taskpolicy -b node tools/showfolge-takt/reels/bauen.mjs ../FlyingStars-Reels.html
FLYINGSTARS_UNIT_CONCURRENCY=1 taskpolicy -b node --test --test-concurrency=1 tools/showfolge-takt/reels/reels.test.mjs src/scripts/show-{essen,wedding}-reel.test.mjs
```

## Einstellungen prüfen

In der jeweiligen `showfolge.json` gruppiert `teaser.frames` zusammengehörende Szenen in einem gemeinsamen Rahmen. Wo die Show ohne Schnitt weiterläuft, wechselt die Kamera während der letzten Wolke. Wo das Original eine Lücke hat, endet die Kamerafahrt mit der Überblendung. Das verhindert, dass die Kamera dem bereits lesbaren Motiv weiter nachfährt.

Ein Eintrag unter `teaser.cuts` beschreibt einen zusammenhängenden Abschnitt als `[Endzeit in der Quelldatei, Dauer bei einfacher Wiedergabe, Art]`. Die Art ist standardmäßig Bewegung. `dark` kennzeichnet die Wolke. Eine Dauer von `stand` übernimmt die reguläre Standzeit von 1,5 Sekunden oder den Wert der Szene. Ohne Eintrag gilt die automatische Erkennung. Die echte Wiedergabe glättet Tempowechsel. Dadurch können einzelne Abschnitte etwas länger dauern.

Beim Herz der Bokkenrijders zählte der Automat vier Farbphasen als vier Motive. Der neue Schnitt zeigt den Puls in einer Bewegung. Der Wasserball in Duisburg hielt beim Aufbau und zweimal im Farbwechsel. Er wird jetzt einmal fertig gezeigt. Die Lichtuhr des Innenhafens bleibt aktiv. Bei 60 Bildern pro Sekunde ergeben sich zwischen zwei ersten Standbildern etwa 38,8 Sekunden für Bokkenrijders und 45,4 Sekunden für Duisburg. Der erste Durchgang hat zusätzlich den kurzen Vorlauf.

## Bokkenrijders und ExtraSchicht

In den beiden ersten Projekten kommen die Schnittzeiten aus `teaser.reel`. Der Kurzschnitt überspringt das erste, flackernde Wassermotiv in Duisburg. Das Motiv bleibt in der langen Fassung erhalten.

In der langen Fassung läuft der Wind von Showsekunde 368 bis 416 durch. Früher fehlten 393 bis 401 und am Anschluss stand das Bild. Die Spuren stammen aus dem älteren Kundenarchiv. In [BR 114](https://show.flyingstars.art/archiv-05d7a7949c/ansehen.html?id=bokkenrijders-br-114-09228c85) ist dieser Abschnitt dunkel. Für die Schlussmarke sind die 24 Lichtbilder pro Sekunde aus BR 114 maßgeblich. Bei 755,625 s leuchten bereits 21 Punkte über der Messschwelle, bei 755,750 s sind es 202 und bei 756 s alle 551. Die neue Datei enthält auch die dunkle Zeit vor dem ersten Licht. Die gemeinsame Publikumsperspektive bleibt erhalten.

Zum Wiederholen erhält das Exportwerkzeug zuerst den lokalen Archivordner und dann das Verzeichnis mit `ansicht.json` und `show.bin` aus BR 114.

```sh
taskpolicy -b env OPENBLAS_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1 python3 tools/showfolge-takt/bokkenrijders-hero.py "$ARCHIV" "$BR114"
```

## Originale im Konfigurator

Die Blickrichtung ist in den drei flach exportierten Statia-Day-Ausschnitten bereits enthalten. Ein zusätzlicher Schwenk drehte die ganze Ebene. Der Player prüft im dekodierten Clip, ob Tiefendaten vorhanden sind.

Die Teufelsmaske stammt aus der archivierten Formation bei 558,42 Sekunden. Der Totenkopf kommt in der Einzelansicht und in beiden Umbauten aus den 600 Originalspuren bei 80 bis 107,6 Sekunden. Für den Konfigurator dauert der dunkle Abschnitt von Sekunde 94 bis 103 nur zwei Quellsekunden. In dieser Zeit überblenden die Lichter zwischen den beiden Originalzuständen. Die beiden Umbauten wurden für die Vorschau berechnet. Die Einzelspuren und die Fallstudien behalten getrennte Dateien, denn die Fallstudien enthalten nur die Publikumsperspektive ohne räumliche Tiefe.

Wiederholbarer Export mit dem lokalen Archivordner `31-shows-bokkenrijders-fruehling-2026-12-02` als Argument. Der Export braucht NumPy, Pillow und Brotli. Er schreibt nur das Paar `bk-totenkopf.fsb` und `bk-totenkopf.fsb.br`.

```sh
taskpolicy -b env OPENBLAS_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1 python3 tools/showfolge-takt/bokkenrijders-skull.py "$ARCHIV"
FLYINGSTARS_UNIT_CONCURRENCY=1 taskpolicy -b node --test --test-concurrency=1 src/scripts/scenes/show-references.test.mjs src/scripts/show-sequence-direction.test.mjs
taskpolicy -b node tools/showfolge-takt/messen.mjs bokkenrijders extraschicht-duisburg
```

Der frühere Test zum Lüften des Zylinders prüft Indizes des modellierten Ersatzkörpers. Seine Erwartung passt nicht zum Original, das den Kiefer öffnet. Ein zweiter alter Test ruft die 600er-Formation schon bei 400 Drohnen auf. Die neuen Prüfungen vergleichen echte Positionen, Anschlüsse und Lichtstärken.
