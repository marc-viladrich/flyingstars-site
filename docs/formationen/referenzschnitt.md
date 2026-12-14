# Referenzshows im Konfigurator und in den Fallstudien

Stand 14. Dezember 2026. Nur die beiden Teaser über den Fallstudien Bokkenrijders und ExtraSchicht Duisburg haben eine Schnittliste. Die scrollgesteuerten Geschichten und die weiteren Fallstudien behalten ihre bisherige Kamera und Uhr.

## Einstellungen prüfen

In der jeweiligen `showfolge.json` gruppiert `teaser.frames` zusammengehörende Szenen in einem gemeinsamen Rahmen. Wo die Show ohne Schnitt weiterläuft, wechselt die Kamera während der letzten Wolke. Wo das Original eine Lücke hat, endet die Kamerafahrt mit der Überblendung. Das verhindert, dass die Kamera dem bereits lesbaren Motiv weiter nachfährt.

Ein Eintrag unter `teaser.cuts` beschreibt einen zusammenhängenden Abschnitt als `[Endzeit in der Quelldatei, Dauer bei einfacher Wiedergabe, Art]`. Die Art ist standardmäßig Bewegung. `dark` kennzeichnet die Wolke. Eine Dauer von `stand` übernimmt die reguläre Standzeit von 1,5 Sekunden oder den Wert der Szene. Ohne Eintrag gilt die automatische Erkennung. Die echte Wiedergabe glättet Tempowechsel. Dadurch können einzelne Abschnitte etwas länger dauern.

Beim Herz der Bokkenrijders zählte der Automat vier Farbphasen als vier Motive. Der neue Schnitt zeigt den Puls in einer Bewegung. Der Wasserball in Duisburg hielt beim Aufbau und zweimal im Farbwechsel. Er wird jetzt einmal fertig gezeigt. Die Lichtuhr des Innenhafens bleibt aktiv. Bei 60 Bildern pro Sekunde ergeben sich zwischen zwei ersten Standbildern etwa 40,2 Sekunden für Bokkenrijders und 45,4 Sekunden für Duisburg. Der erste Durchgang hat zusätzlich den kurzen Vorlauf.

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
