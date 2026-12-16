# Chopper: Sprung vor der Wende

Behoben am 31.10.2026 in `src/scripts/effects/swarm.js`.

## Ursache und Entscheidung

`Swarm.frame()` berechnete den Übergangsfortschritt vor dem Aufruf der dynamischen
Formation. Chopper spiegelt während dieses Aufrufs seine Zielpunkte und startet mit
`retarget(3200)` eine neue Wolke. Der Renderer verwendete für diesen Frame trotzdem
den alten, bereits abgeschlossenen Fortschritt. Dadurch erschien die gespiegelte
Formation sofort für einen Frame. Im nächsten Frame sprang sie zurück zur
Ausgangsposition und begann erst dann den Wolkenflug.

Der Fortschritt wird jetzt nach dem dynamischen Aufruf berechnet. Er wird auf
0 bis 1 begrenzt, weil `performance.now()` in `retarget()` etwas später als der
Zeitstempel des laufenden Animationsframes liegen kann. Negative Werte würden
die Ausgangshelligkeit kurz verstärken.

Der Fix gehört in den gemeinsamen Renderer, nicht in Choppers Hover-Entprellung
oder die Flugsteuerung. Wolkenpfad, Wendepause und Tempo bleiben erhalten.

## Schneller Wächter

```sh
npm run test:effects
```

Sieben Tests mit der echten `Swarm.frame()`- und `retarget()`-Implementierung;
nur Browser-Umgebung und Zeichnen sind ersetzt. Abgedeckt sind 30/60/120 fps,
eine unterbrochene Wolke, leicht versetzte Zeitstempel sowie reduzierte und
pausierte Bewegung. Die drei Bildratenfälle wurden vor dem Fix rot ausgeführt.
Der Wächter liegt neben dem Modul und ist auch im regulären `npm test`-Befehl
eingebunden. `test:effects` führt nur diese schnellen Node-Tests aus.

Auf `/gibt-es-nicht/` wurde vor dem Fix bei 438 Drohnen ein Positionssprung von
446,49 CSS-Pixeln im ersten Wendeframe gemessen. Die Diagnose liest die Positionen
unmittelbar vor `retarget()` und beim folgenden `draw()`, ohne die Bewegung zu ändern.
Nach dem Fix: 0 CSS-Pixel Sprung beim Beginn der Wende in beiden Richtungen.
Ein vollständiger Wolkenflug wurde zusätzlich über 193 Frames gemessen;
der größte einzelne Positionsschritt betrug 8,45 CSS-Pixel.

Bei Vite-HMR muss die Browser-Diagnose dieselbe Modul-URL einschließlich
`?t=…` verwenden wie die laufende Komponente. Ein separater Import ohne diesen
Parameter liefert sonst eine andere Klasse und beobachtet die Animation nicht.

`astro check`: 0 Fehler, 0 Warnungen, 210 Hinweise. `astro build`: erfolgreich;
Hinweis auf statischen und dynamischen Import von `shape-core.js` bleibt bestehen.
Keine komplette Browser-Testsuite und keine Aufnahme ausgeführt. Die mitgelieferte
Desktop-Aufnahme war durch macOS-Datenschutz nicht lesbar.

## Zweistufiger Auftritt im Team

In der Fotocollage auf „Über uns“ startet der Eintrag mit Maus oder Tastaturfokus
den Einflug (0,8 s). Auf Touch gelten die Sichtbarkeitsschwellen der Referenzvideos
(90 % zum Start, unter 25 % zum Rückzug). Chopper schwebt bis zu 7,5 s am Rand.
Der Propeller dreht weiter, während die Salto-Uhr ruht. Ohne zweite Geste oder bei
Escape fliegt Chopper auf dem Einflugweg zurück, auch mitten im Einflug.

Die zweite Geste ist eine Mausbewegung auf der Figur, ein Tipp auf Figur oder
Eintrag oder Enter bzw. Leertaste am Eintrag. Chopper gleitet ein Stück nach vorn
und setzt auf (0,85 s). Auf den Salto mit Abfedern (2,1 s) folgt ein Hopser
(0,62 s). Am Scheitel wechselt die komplette Seitenansicht. Der letzte Sprung
nach rechts dauert 0,8 s. Wiederholte Gesten starten die Nummer nicht neu.

Beim Scrollen begrenzt der Abstand zum ersten Inhaltsblock des Folgeabschnitts
den verbleibenden Einflugweg. Wenn der Block ganz links neben die Bühne passt,
zählt seine Unterkante, sonst seine Oberkante. Der Rückzug beginnt ein Drittel
der Bühnenhöhe vor der Grenze. Ein Achtel Bühnenhöhe bleibt als Reserve für
asynchrones Scrollen. Auch bei einem Scrollsprung während des Saltos beendet
der Scroll-Listener die Szene an der Grenze. Auf „Über uns“ bei 390 × 844 und
1440 × 900 prüfen, dass kein Textrechteck der Meilensteine das Canvas schneidet
und die Bühne bei vollständig sichtbarer Überschrift ausgeblendet ist.

Die Außenbahnen des Rigs liefern die Trefferfläche und den CSS-Clip für den
Hintergrundfilter. Die Lichtpunkte liegen auf einem eigenen Canvas davor.
Im iPhone-16-Simulator (iOS 18.5) sprang der Schwerpunkt eines einzelnen
1:1-Sprites auch ohne Filter in ganzen Rasterpixeln. Bei 1,5-facher Auflösung
entsprach das zwei Displaypixeln. Nur die kleine Team-Bühne verwendet deshalb
den präzisen Modus von `Swarm` mit bis zu dreifacher Auflösung und um Viertelpixel
versetzten Farbverläufen. Der Renderer setzt die Sprites selbst auf ganze Pixel.

Zum Prüfen in WebKit die zusammengesetzten Frames über Playwright
`page.screencast` ansehen. Bei `page.screenshot()` fehlte der Hintergrundfilter
sogar im isolierten Versuch ohne Clip. Zusätzlich
`node --test --test-concurrency=1 src/scripts/effects/chopper-peek.test.mjs`
für Phasen, wiederholte Auslösung, Scrollgrenzen, Kontur und Lichtpunkte ausführen.
