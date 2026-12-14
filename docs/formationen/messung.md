# Messung der Motivfassungen und Freischaltungen

> Diese Messung zeigt den Ausgangsstand. Die damaligen Freischaltungen und vorläufigen Prioritäten sind inzwischen überholt. [Aktueller Stand und nächste Auswahl](auswahl-naechste-runde.md)

14. Dezember 2026 · numerischer Ausgangsstand, Messung abgeschlossen um 10:49:54 Uhr (Mac-Ortszeit). Keine Laufzeitänderung und keine Gestaltung freigegeben.

**Standgrenze:** Während dieser Arbeit liefen andere lokale Änderungen. Unter anderem wurden `scenes/index.js` und `scenes/alt-ehe.js` um 10:51:49 sowie `gross/tintenfisch.js` um 10:50:20 geändert, also nach dieser Messung. Die folgenden Zahlen beschreiben den beim Import vorhandenen Ausgangsstand, nicht den späteren Implementierungsstand. Die priorisierten Kandidaten müssen nach dessen Abschluss erneut gezielt gemessen werden. Das Inventar ist ausdrücklich kein Abnahmetest der parallel entstandenen Änderungen.

175 unterschiedliche Motiv-IDs wurden vollständig aus dem Konfigurator ermittelt. Die 498 Fassungs-/Schwellenzeilen wurden direkt mit `prepareScene(version, n)` gebaut; alle 1566 dokumentierten Stichproben waren ohne Ausnahme baubar. **17 Motive haben in derselben Show-Art verschiedene Einstiegsschwellen je Anlass (30 Motiv-/Art-Kombinationen).** Bei Phönix, Sternenkuppel und Weltenuhr liegt ein Teil der Schwellen über der Zahl der überhaupt leuchtenden Drohnen. Mehr Budget erzeugt dort kein größeres Motiv.

## Was gemessen wurde

Quelle sind [Konfigurator](../../src/content/show-configurator.js), [Szenenauflösung](../../src/scripts/scenes/index.js) und die von dort tatsächlich gewählten Builder. SPARK = 2D, HORIZON = 3D, ODYSSEY = Storytelling. Eine technisch baubare Fassung unter ihrer Freischaltung ist keine gestalterisch freigegebene kleine Fassung.

Je Bild wurden alle Punkte bei t = 0 / 1,3 / 4,1 Sekunden mit der echten `live()`-Funktion ausgewertet. „Hell“ heißt Alpha > 0,2. Angegeben ist die höchste gleichzeitig helle Zahl über diese Zeiten und alle Bilder einer Szene; es ist keine Summe über Story-Akte. Dunkle Reserve zählt nicht mit. Animationen können zwischen den Stichproben weitere Maxima haben. Bei animierten Originalclips ist das eine Stichprobe der übergebenen Zeit, keine vollständige Auswertung sämtlicher Showframes.

Das Inventar zeigt die kleinste konfigurierte Schwelle jeder Fassung, die Zahl +100 (höchstens 1200) und das aktuelle Reglermaximum 1200. Die drei Schwerpunktmotive wurden zusätzlich bei 300 / 400 / 600 / 800 / 1000 / 1200 geprüft. Der erste Lauf enthielt 1500 als technischen Belastungspunkt; 1500 ist derzeit keine wählbare Konfiguration. Gleiche Builder und Budgets wurden im Prozess wiederverwendet; benutzerspezifische Textwerte und ganze Stories wurden getrennt behandelt.

„Überlagerung“ ist ein enger Warnindikator: frontal projizierte Punkte werden in Rasterzellen mit 0,5 % der größten Bildausdehnung gerundet. Der Prozentsatz zählt die mehrfach belegten Zellen (Maximum über Zeiten und Akte). Er misst weder Drohnensicherheit noch die Lesbarkeit aus jeder Blickrichtung. Besonders 3D-Rückseiten und koplanare Story-Anfänge können absichtlich überlagert sein. Kein Browser, keine Aufnahme und keine visuelle Freigabe wurden durchgeführt. Eine komplette Neugestaltung lässt sich allein aus diesen Messwerten nicht als notwendig beweisen.

Ausführung: ein Node-Prozess auf dem Mac mit `ASDF_NODEJS_VERSION=system FLYINGSTARS_UNIT_CONCURRENCY=1 taskpolicy -b node`, ohne Worker oder Browser. Zwei inkrementelle Läufe dauerten zusammen rund 43 Sekunden; die langsamste einzelne Stichprobe dauerte 656 ms. Kein Build und keine Testsuite gestartet.

## Die drei auffälligen Freischaltungen

| Motiv / 3D-Fassung | 300 | 400 | 600 | 800 | 1000 | 1200 | Gesichertes Plateau |
|---|---:|---:|---:|---:|---:|---:|---|
| Phönix | 300 | 400 | 600 | 800 | 800 | 800 | 800 (CAP) |
| Sternenkuppel | 300 | 400 | 520 | 520 | 520 | 520 | 520 (CAP) |
| Weltenuhr | 300 | 400 | 600 | 800 | 1000 | 1000 | 1000 (CAP) |

- **Phönix:** Launch verlangt 1000, Jubiläum/Hochzeit/Kultur 800. Beide Budgetgrößen zeichnen dieselben 800 hellen Punkte. Vorschlag: 800 einheitlich; kein neues Modell nötig, um diese Inkonsistenz zu beseitigen. Bei 600 entstehen bereits 600 Punkte, deren Federlesbarkeit gesondert geprüft werden müsste.
- **Sternenkuppel:** Silvester 400, Hochzeit 600, Kultur 800, Launch 1200. Ab 520 bleibt die Geometrie auf 520 Lichtern. Bei 1200 stehen 680 Drohnen dunkel in Reserve. Vorschlag: 400 als gemeinsame kleine Fassung prüfen, 600 als gemeinsame volle Fassung; die 1200-Sperre hat keine geometrische Begründung. 400 ist eine vorhandene Konfiguratorfreigabe, keine neu erfundene Untergrenze.
- **Weltenuhr:** Hochzeit 800, vier Anlässe 1000, Launch 1200. Bei 1200 leuchten weiterhin 1000 Punkte. Vorschlag: vorhandene 800er-Fassung als gemeinsame kleine Variante prüfen, 1000 als volle Variante; 1200 ist keine zusätzliche Detailstufe.

Die Kommentare/Einstufungen sind zusätzlich überholt: Weltenuhr nennt im Builder „ab 1500“, in der Einstufung „ab 800“; Sternenkuppel „ab 400“, Phönix „ab 800“. Die aktive Freischaltung liegt im Konfigurator. Diese Stellen sollten künftig dieselbe fachliche Vorgabe verwenden.

## Vollständiger Vergleich der abweichenden Einstiegsschwellen

Nur Unterschiede **innerhalb derselben Art** zählen hier; ein regulärer 2D-Einstieg 100 gegenüber Storytelling 300 ist keine Inkonsistenz. Katalog-Baunamen enthalten den Anlass als Suffix, aber `prepareCatalogScene` liest nur Motiv und Tier; das Suffix bewirkt keine andere Geometrie.

| Motiv | Art | Anlass → Schwelle |
|---|---|---|
| Sternenkuppel (`sternenkuppel`) | 3D | silvester: 400; launch: 1200; hochzeit: 600; kultur: 800 |
| Sternenkuppel (`sternenkuppel`) | Story | silvester: 400; launch: 1200; hochzeit: 600; kultur: 800 |
| Märchenschloss (`schloss`) | 3D | silvester: 600; hochzeit: 600; festival: 800 |
| Märchenschloss (`schloss`) | Story | silvester: 600; hochzeit: 600; festival: 800 |
| Weltenuhr (`weltenuhr`) | 3D | silvester: 1000; jubilaeum: 1000; festival: 1000; kultur: 1000; launch: 1200; hochzeit: 800 |
| Weltenuhr (`weltenuhr`) | Story | silvester: 1000; jubilaeum: 1000; festival: 1000; kultur: 1000; launch: 1200; hochzeit: 800 |
| Sektflasche (`sektflasche`) | 2D | silvester: 100; jubilaeum: 150; hochzeit: 150 |
| Sektflasche (`sektflasche`) | 3D | silvester: 200; jubilaeum: 250; hochzeit: 250 |
| Stern (`stern`) | 2D | silvester: 100; launch: 150; jubilaeum: 100; festival: 100; kultur: 150 |
| Stern (`stern`) | 3D | launch: 250; jubilaeum: 200; festival: 200; kultur: 250 |
| Glocke mit Schleife (`glocke`) | 2D | silvester: 100; hochzeit: 150 |
| Glocke mit Schleife (`glocke`) | 3D | silvester: 200; hochzeit: 250 |
| Anstoßende Gläser (`anstossen`) | 2D | silvester: 100; jubilaeum: 150; kultur: 150 |
| Anstoßende Gläser (`anstossen`) | 3D | silvester: 200; jubilaeum: 250; kultur: 250 |
| Cocktailglas (`cocktail`) | 2D | silvester: 150; festival: 100 |
| Cocktailglas (`cocktail`) | 3D | silvester: 250; festival: 200 |
| Konfetti-Kanone (`konfetti`) | 3D | silvester: 250; jubilaeum: 200 |
| Großer Kompass (`kompassgross`) | 3D | launch: 500; jubilaeum: 500; festival: 600 |
| Großer Kompass (`kompassgross`) | Story | launch: 500; jubilaeum: 500; festival: 600 |
| Zeppelin (`zeppelin`) | 3D | launch: 600; jubilaeum: 800; festival: 800 |
| Zeppelin (`zeppelin`) | Story | launch: 600; jubilaeum: 800; festival: 800 |
| Dampflok (`dampflok`) | 3D | launch: 600; jubilaeum: 700; festival: 800 |
| Dampflok (`dampflok`) | Story | launch: 600; jubilaeum: 700; festival: 800 |
| Astronaut (`astronaut`) | 3D | launch: 800; kultur: 800; jubilaeum: 700 |
| Astronaut (`astronaut`) | Story | launch: 800; kultur: 800; jubilaeum: 700 |
| Phönix (`phoenix`) | 3D | launch: 1000; jubilaeum: 800; hochzeit: 800; kultur: 800 |
| Phönix (`phoenix`) | Story | launch: 1000; jubilaeum: 800; hochzeit: 800; kultur: 800 |
| Umgedrehte Pyramide (`pyramide`) | 2D | launch: 200; jubilaeum: 150; kultur: 150 |
| Mikrofon (`mikrofon`) | 3D | launch: 250; festival: 250; kultur: 200 |
| Sonne (`sonne`) | 3D | festival: 250; kultur: 200 |

## Priorität: bestehende Gestaltung verfeinern

| Rang | Motiv / Mechanismus | Messbefund | Konkreter nächster Schritt |
|---:|---|---|---|
| 1 | Gemeinsame Freischaltung | 17 Motive, 30 Motiv-/Art-Kombinationen mit Anlassabweichung | Eine gemeinsame Schwelle je tatsächlicher Fassung ableiten. Danach vollständig über alle Anlässe prüfen. Mindestzahl für Lesbarkeit, optimale Leuchtzahl und Gesamtbudget getrennt halten. |
| 2 | Uhr | 200 → 200 hell; 300 → 300; 1200 → 360. Frontaler Rasterkonflikt 10,5 / 45,3 / 13,1 %. | Zeiger, Ziffernblatt und Tiefe getrennt verteilen; besonders 300 prüfen. Ein höherer Cap wäre keine Lösung. |
| 3 | Schnee / Weihnachtsbaum | Bei 1200 höchstens 340 hell; die Story hat 33,8 % Rasterkonflikte. | Die tatsächlich kollidierenden Akte trennen und negative Zwischenräume vergrößern. Die helle Zahl bereits gedeckelt lassen. |
| 4 | Noten / Harfe | Story bei 1200 auf 360 begrenzt, Rasterkonflikte 19,7 %. | Saiten und Rückseiten in der Hauptansicht entzerren; die kleine 200er-Fassung als Vergleich erhalten. |
| 5 | Fernsehturm, Rheinturm, Wahrzeichen | 1200 → höchstens 446 bzw. 469 helle Punkte; Konflikte rund 19 %. | Rückseitenlinien auf Lesbarkeit prüfen, Konturen gewichten, keine zusätzlichen Punkte auffüllen. |
| 6 | Werkhalle | Story wächst 700 → 800 → 1000; Konflikte steigen 9,3 → 11,3 → 17,1 %. | Kleine Fassung 700 erhalten, zusätzliche Budgets nur für echte neue Gebäudeteile nutzen; Dachraster und Tiefenlagen entzerren. |
| 7 | Rakete | Story bei 200 / 300 / 1200: 184 / 276 / 721 hell; Konflikte 4,9 / 10,1 / 19,3 %. | Flamme, Rauch und Rumpf nach Akten prüfen; aktive Zahl pro Teil begrenzen. Nicht einfach Gesamtbudget in jede Kontur stecken. |

## Priorität: Kandidaten für einen vollständigen Neuansatz

Diese Reihenfolge ist eine Entscheidungsvorlage. Ohne Sichtprüfung ist „komplett neu bauen“ eine Option, kein gesicherter Befund. Zuerst eine kleine und eine volle Fassung nebeneinander beurteilen.

| Rang | Kandidat | Warum ein Neuansatz sinnvoll sein könnte | Schlanker Versuch vor dem Neubau |
|---:|---|---|---|
| 1 | 3D-Kleeblatt | Bereits 200 Lichter ergeben 51,5 % Rasterkonflikte; bei 280 bleiben 50 %. Das spricht für systematisch deckungsgleiche Vorder-/Rückseiten statt nutzbarer Tiefe. | 200er-Fassung leicht drehen bzw. Rückseiten neu anordnen. Bleibt die Form flach und doppelt, ein zusammenhängendes räumliches Blattmodell statt mehr Punktlagen bauen. |
| 2 | Countdown | Bei 300 nur 1,3 %, bei 400 schon 36,5 %, bei voller 620er-Fassung 50 % Konflikte. Der Cap allein beseitigt die strukturelle Überlagerung nicht. | Ziffern und Tiefenlagen bei 400 gezielt trennen. Falls die Zahlen dann nicht eindeutig bleiben: ein klarer Ziffernaufbau mit eigener späterer Erweiterung. |
| 3 | Siegessäule | 23,5 % Konflikte bei 200, 38,1 % bei 480. Das Problem beginnt bereits in der kleinen Fassung. | Hauptsilhouette, Säule und Figur separat verteilen. Falls die Figur weiterhin im Schaft verschwindet: Silhouettenmodell mit wenigen klaren Tiefenlinien neu aufbauen. |

**Entscheidung für Marc:** Zuerst die Freischaltlogik vereinheitlichen und die drei Neuansatz-Kandidaten klein/groß prüfen. Phönix, Sternenkuppel und Weltenuhr brauchen zur Korrektur ihrer Sperren keinen vollständigen Neubau. Neue Details sollten erkennbar neue Teile schaffen; darüber hinaus ist dunkle Reserve das richtige Verhalten. Eine identische aktive Zahl darf nicht als neue Motivstufe angekündigt werden.

## Inventar aller 175 Motive

Eine Zeile pro Motiv-ID; alle vorhandenen Arten sind erfasst. Zellenformat: **Budget→höchste helle Zahl**. Verschiedene Startschwellen derselben Art bleiben separat sichtbar. `–` heißt: keine Fassung dieser Art. Der zusätzliche Prüfschritt +100 ist teils eine technische Zwischenzahl und keine eigene angekündigte Freischaltstufe. Gleiche Zahlen zwischen zwei Stichproben belegen ein beobachtetes Plateau an diesen Punkten; nur bei den drei Schwerpunktmotiven wurde die genaue CAP zusätzlich im Builder geprüft.

Bei 2D bedeutet eine auf 100/150 eingefrorene aktive Zahl oberhalb des Einstiegs nicht automatisch einen Defekt: kleine Linienfassungen sollen durch mehr Budget nicht dichter werden. Ebenso sind niedrige Lichtzahlen in Story-Akten mit Abblenden oder sichtbaren Ausschnitten beabsichtigt möglich. Die Vollständigkeit des Inventars ist numerisch, keine visuelle Qualitätsfreigabe.

| Motiv | 2D | 3D | Storytelling |
|---|---|---|---|
| Lichterbaum (`schnee`) | 100→100, 200→200, 1200→280 | 200→200, 300→300, 1200→340 | 300→300, 400→340, 1200→340 |
| Spiral-Weihnachtsbaum (`spiralbaum`) | – | 400→400, 500→450, 1200→450 | 400→400, 500→450, 1200→450 |
| Sternenkuppel (`sternenkuppel`) | – | 300→300, 400→400, 600→520, 800→520, 1000→520, 1200→520 (silvester)<br>300→300, 400→400, 600→520, 800→520, 1000→520, 1200→520 (launch)<br>300→300, 400→400, 600→520, 800→520, 1000→520, 1200→520 (hochzeit)<br>300→300, 400→400, 600→520, 800→520, 1000→520, 1200→520 (kultur) | 300→300, 400→400, 600→520, 800→520, 1000→520, 1200→520 (silvester)<br>300→300, 400→400, 600→520, 800→520, 1000→520, 1200→520 (launch)<br>300→300, 400→400, 600→520, 800→520, 1000→520, 1200→520 (hochzeit)<br>300→300, 400→400, 600→520, 800→520, 1000→520, 1200→520 (kultur) |
| Adventskranz (`adventskranz`) | 150→150, 250→250, 1200→360 | 200→200, 300→300, 1200→580 | 300→300, 400→400, 1200→580 |
| Schlitten (`schlitten`) | – | 400→400, 500→500, 1200→760 | 400→400, 500→500, 1200→760 |
| Rentiersprung (`rentiersprung`) | – | 600→600, 700→700, 1200→700 | 600→600, 700→700, 1200→700 |
| Märchenschloss (`schloss`) | – | 600→600, 700→660, 1200→660 (silvester/hochzeit)<br>800→660, 900→660, 1200→660 (festival) | 600→600, 700→660, 1200→660 (silvester/hochzeit)<br>800→660, 900→660, 1200→660 (festival) |
| Polarlicht (`polarlicht`) | – | 600→563, 700→659, 1200→856 | 600→517, 700→591, 1200→784 |
| Eisläuferpaar (`eislaeufer`) | – | 400→400, 500→500, 1200→620 | 400→400, 500→500, 1200→620 |
| Uhr (`uhr`) | 100→100, 200→200, 1200→360 | 200→200, 300→300, 1200→360 | 300→300, 400→360, 1200→360 |
| Countdown (`countdown`) | – | 300→300, 400→400, 1200→620 | 300→300, 400→400, 1200→620 |
| Weltenuhr (`weltenuhr`) | – | 300→300, 400→400, 600→600, 800→800, 1000→1000, 1200→1000 (silvester/jubilaeum/festival/kultur)<br>300→300, 400→400, 600→600, 800→800, 1000→1000, 1200→1000 (launch)<br>300→300, 400→400, 600→600, 800→800, 1000→1000, 1200→1000 (hochzeit) | 300→239, 400→319, 600→479, 800→639, 1000→799, 1200→799 (silvester/jubilaeum/festival/kultur)<br>300→239, 400→319, 600→479, 800→639, 1000→799, 1200→799 (launch)<br>300→239, 400→319, 600→479, 800→639, 1000→799, 1200→799 (hochzeit) |
| Sektflasche (`sektflasche`) | 100→100, 200→100, 1200→100 (silvester)<br>150→100, 250→100, 1200→100 (jubilaeum)<br>150→100, 250→100, 1200→100 (hochzeit) | 200→200, 300→300, 1200→480 (silvester)<br>250→250, 350→350, 1200→480 (jubilaeum)<br>250→250, 350→350, 1200→480 (hochzeit) | 300→300, 400→400, 1200→480 (silvester)<br>300→300, 400→400, 1200→480 (jubilaeum)<br>300→300, 400→400, 1200→480 (hochzeit) |
| Weinglas (`weinglas`) | – | 500→500, 600→600, 1200→780 | 500→500, 600→600, 1200→780 |
| Fest auf dem Marktplatz (`marktplatz`) | – | 500→500, 600→600, 1200→900 | 500→500, 600→600, 1200→900 |
| Großes Riesenrad (`riesenradgross`) | – | 500→500, 600→600, 1200→640 | 500→500, 600→600, 1200→640 |
| Skyline & Brücke (`metropole`) | – | 1000→580, 1100→580, 1200→580 | 1000→559, 1100→559, 1200→559 |
| Stern (`stern`) | 100→100, 200→100, 1200→100 (silvester)<br>150→100, 250→100, 1200→100 (launch)<br>100→100, 200→100, 1200→100 (jubilaeum)<br>100→100, 200→100, 1200→100 (festival)<br>150→100, 250→100, 1200→100 (kultur) | 250→250, 350→350, 1200→480 (launch)<br>200→200, 300→300, 1200→480 (jubilaeum)<br>200→200, 300→300, 1200→480 (festival)<br>250→250, 350→350, 1200→480 (kultur) | 300→300, 400→400, 1200→480 (launch)<br>300→300, 400→400, 1200→480 (jubilaeum)<br>300→300, 400→400, 1200→480 (festival)<br>300→300, 400→400, 1200→480 (kultur) |
| Diskokugel (`diskokugel`) | 150→150, 250→168, 1200→168 (silvester)<br>150→150, 250→168, 1200→168 (kultur) | 200→200, 300→300, 1200→480 (silvester)<br>200→200, 300→300, 1200→480 (kultur) | 300→300, 400→400, 1200→480 (silvester)<br>300→300, 400→400, 1200→480 (kultur) |
| Marienkäfer (`marienkaefer`) | 100→100, 200→182, 1200→182 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Galaxie (`galaxie`) | 100→100, 200→100, 1200→100 (silvester)<br>100→100, 200→100, 1200→100 (launch)<br>100→100, 200→100, 1200→100 (kultur) | 200→200, 300→300, 1200→300 (silvester)<br>200→200, 300→300, 1200→300 (launch)<br>200→200, 300→300, 1200→300 (kultur) | 300→300, 400→300, 1200→300 (silvester)<br>300→300, 400→300, 1200→300 (launch)<br>300→300, 400→300, 1200→300 (kultur) |
| Kugel (`kugel`) | 150→150, 250→200, 1200→200 (silvester)<br>150→150, 250→200, 1200→200 (launch)<br>150→150, 250→200, 1200→200 (kultur) | 200→200, 300→200, 1200→200 (silvester)<br>200→200, 300→200, 1200→200 (launch)<br>200→200, 300→200, 1200→200 (kultur) | 300→200, 400→200, 1200→200 (silvester)<br>300→200, 400→200, 1200→200 (launch)<br>300→200, 400→200, 1200→200 (kultur) |
| Atom (`atom`) | 150→150, 250→220, 1200→220 (silvester)<br>150→150, 250→220, 1200→220 (launch)<br>150→150, 250→220, 1200→220 (jubilaeum) | 200→200, 300→220, 1200→220 (silvester)<br>200→200, 300→220, 1200→220 (launch)<br>200→200, 300→220, 1200→220 (jubilaeum) | 300→220, 400→220, 1200→220 (silvester)<br>300→220, 400→220, 1200→220 (launch)<br>300→220, 400→220, 1200→220 (jubilaeum) |
| Glocke mit Schleife (`glocke`) | 100→100, 200→100, 1200→100 (silvester)<br>150→100, 250→100, 1200→100 (hochzeit) | 200→200, 300→300, 1200→480 (silvester)<br>250→250, 350→350, 1200→480 (hochzeit) | 300→300, 400→400, 1200→480 (silvester)<br>300→300, 400→400, 1200→480 (hochzeit) |
| Schneemann (`schneemann`) | 100→100, 200→100, 1200→100 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Lebkuchenmann (`lebkuchen`) | 100→100, 200→133, 1200→133 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Zuckerstange (`zuckerstange`) | 100→100, 200→125, 1200→125 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Anstoßende Gläser (`anstossen`) | 100→100, 200→100, 1200→100 (silvester)<br>150→100, 250→100, 1200→100 (jubilaeum)<br>150→100, 250→100, 1200→100 (kultur) | 200→200, 300→300, 1200→480 (silvester)<br>250→250, 350→350, 1200→480 (jubilaeum)<br>250→250, 350→350, 1200→480 (kultur) | 300→300, 400→400, 1200→480 (silvester)<br>300→300, 400→400, 1200→480 (jubilaeum)<br>300→300, 400→400, 1200→480 (kultur) |
| Cocktailglas (`cocktail`) | 150→100, 250→100, 1200→100 (silvester)<br>100→100, 200→100, 1200→100 (festival) | 250→250, 350→350, 1200→480 (silvester)<br>200→200, 300→300, 1200→480 (festival) | 300→300, 400→400, 1200→480 (silvester)<br>300→300, 400→400, 1200→480 (festival) |
| Feuerwerk (`feuerwerk`) | 100→100, 200→200, 1200→480 | 200→170, 300→255, 1200→412 | 300→179, 400→237, 1200→306 |
| Konfetti-Kanone (`konfetti`) | 100→100, 200→100, 1200→100 (silvester)<br>100→100, 200→100, 1200→100 (jubilaeum) | 250→250, 350→350, 1200→480 (silvester)<br>200→200, 300→300, 1200→480 (jubilaeum) | 300→300, 400→400, 1200→480 (silvester)<br>300→300, 400→400, 1200→480 (jubilaeum) |
| Sektkorken (`sekt`) | – | 250→250, 350→350, 1200→360 | 300→300, 400→360, 1200→360 |
| Finale (`finale`) | – | – | 400→400, 500→480, 1200→480 |
| Kleeblatt (`klee`) | 100→100, 200→200, 1200→280 | 200→200, 300→280, 1200→280 | 300→280, 400→280, 1200→280 |
| Logo (`logo`) | 100→100, 200→198, 1200→255 | 200→200, 300→300, 1200→340 | 300→300, 400→340, 1200→340 |
| QR-Code (`qr`) | 150→150, 250→250, 1200→260 | – | – |
| Rakete (`rakete`) | 100→94, 200→187, 1200→234 | 200→184, 300→276, 1200→721 | 300→276, 400→368, 1200→721 |
| Satellit (`satellit`) | – | 400→400, 500→500, 1200→760 | 400→400, 500→500, 1200→760 |
| Großer Kompass (`kompassgross`) | – | 500→500, 600→600, 1200→600 (launch/jubilaeum)<br>600→600, 700→600, 1200→600 (festival) | 500→500, 600→600, 1200→600 (launch/jubilaeum)<br>600→600, 700→600, 1200→600 (festival) |
| Batterie (`batterie`) | 200→200, 300→207, 1200→207 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Kleiner Roboter (`roboter`) | 100→100, 200→100, 1200→100 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→820 |
| Robotergreifer (`robotergreifer`) | – | 400→400, 500→500, 1200→760 | – |
| Zahnräder (`zahnraeder`) | 100→85, 200→154, 1200→154 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Förderband (`foerderband`) | – | 400→400, 500→500, 1200→1000 | 400→400, 500→500, 1200→1000 |
| Glühbirne (`idee`) | 100→100, 200→200, 1200→360 | 200→200, 300→300, 1200→360 | 300→300, 400→360, 1200→360 |
| Drehzahlmesser (`drehzahl`) | 150→113, 250→113, 1200→113 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Sportwagen (`sportwagen`) | 100→100, 200→100, 1200→100 | – | – |
| GT-Sportwagen (`rennstrecke`) | – | 500→500, 600→600, 1200→700 | 500→500, 600→600, 1200→700 |
| Zeppelin (`zeppelin`) | – | 600→600, 700→680, 1200→680 (launch)<br>800→680, 900→680, 1200→680 (jubilaeum/festival) | 600→600, 700→680, 1200→680 (launch)<br>800→680, 900→680, 1200→680 (jubilaeum/festival) |
| Dampflok (`dampflok`) | – | 600→580, 700→580, 1200→580 (launch)<br>700→580, 800→580, 1200→580 (jubilaeum)<br>800→580, 900→580, 1200→580 (festival) | 600→580, 700→580, 1200→580 (launch)<br>700→580, 800→580, 1200→580 (jubilaeum)<br>800→580, 900→580, 1200→580 (festival) |
| Astronaut (`astronaut`) | – | 800→600, 900→600, 1200→600 (launch/kultur)<br>700→600, 800→600, 1200→600 (jubilaeum) | 800→600, 900→600, 1200→600 (launch/kultur)<br>700→600, 800→600, 1200→600 (jubilaeum) |
| Erdkugel (`erde`) | – | 800→620, 900→620, 1200→620 | 800→620, 900→620, 1200→620 |
| Phönix (`phoenix`) | – | 300→300, 400→400, 600→600, 800→800, 1000→800, 1200→800 (launch)<br>300→300, 400→400, 600→600, 800→800, 1000→800, 1200→800 (jubilaeum/hochzeit/kultur) | 300→300, 400→400, 600→600, 800→800, 1000→800, 1200→800 (launch)<br>300→300, 400→400, 600→600, 800→800, 1000→800, 1200→800 (jubilaeum/hochzeit/kultur) |
| Hubschrauber (`hubschrauber`) | 150→150, 250→150, 1200→150 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Flugzeug (`flugzeug`) | 150→135, 250→135, 1200→135 | 250→250, 350→350, 1200→480 | 300→300, 400→400, 1200→480 |
| Möbius-Schleife (`moebius`) | 100→100, 200→200, 1200→200 (launch)<br>100→100, 200→200, 1200→200 (hochzeit) | 200→200, 300→200, 1200→200 (launch)<br>200→200, 300→200, 1200→200 (hochzeit) | 300→200, 400→200, 1200→200 (launch)<br>300→200, 400→200, 1200→200 (hochzeit) |
| Umgedrehte Pyramide (`pyramide`) | 200→200, 300→200, 1200→200 (launch)<br>150→150, 250→200, 1200→200 (jubilaeum)<br>150→150, 250→200, 1200→200 (kultur) | 200→200, 300→200, 1200→200 (launch)<br>200→200, 300→200, 1200→200 (jubilaeum)<br>200→200, 300→200, 1200→200 (kultur) | 300→200, 400→200, 1200→200 (launch)<br>300→200, 400→200, 1200→200 (jubilaeum)<br>300→200, 400→200, 1200→200 (kultur) |
| Spirale (`spirale`) | 150→150, 250→200, 1200→200 | 200→200, 300→300, 1200→340 | 300→300, 400→340, 1200→340 |
| Mikrofon (`mikrofon`) | 150→149, 250→149, 1200→149 (launch)<br>150→149, 250→149, 1200→149 (festival)<br>150→149, 250→149, 1200→149 (kultur) | 250→250, 350→350, 1200→480 (launch)<br>250→250, 350→350, 1200→480 (festival)<br>200→200, 300→300, 1200→480 (kultur) | 300→300, 400→400, 1200→480 (launch)<br>300→300, 400→400, 1200→480 (festival)<br>300→300, 400→400, 1200→480 (kultur) |
| Wappen (`wappen`) | 100→100, 200→200, 1200→360 | 200→200, 300→300, 1200→360 | 300→300, 400→360, 1200→360 |
| Ballons (`ballons`) | 100→100, 200→100, 1200→100 (jubilaeum)<br>100→100, 200→100, 1200→100 (festival) | 200→200, 300→300, 1200→480 (jubilaeum)<br>200→200, 300→300, 1200→480 (festival) | 300→300, 400→400, 1200→480 (jubilaeum)<br>300→300, 400→400, 1200→480 (festival) |
| Wehende Fahnen (`fahnen`) | 150→117, 250→117, 1200→117 | – | – |
| Fußball (`fussball`) | 150→150, 250→250, 1200→450 | 200→200, 300→300, 1200→450 | 300→300, 400→400, 1200→480 |
| 3D-Fußball (`fussball3d`) | – | 400→400, 500→480, 1200→480 | 400→332, 500→399, 1200→399 |
| Radrennen (`radfahrer`) | – | 400→400, 500→500, 1200→720 | 400→400, 500→500, 1200→720 |
| 30 Jahre (`jubilaeum30`) | 150→150, 250→150, 1200→150 | – | – |
| Geburtstagstorte (`geburtstag`) | 150→137, 250→137, 1200→137 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Torte und Jahreszahl (`jubeltorte`) | 100→100, 200→190, 1200→190 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Golfer (`golfer`) | 100→100, 200→100, 1200→100 | – | – |
| Golfplatz (`golfplatz`) | 100→100, 200→100, 1200→100 | – | – |
| Golfcaddy (`golfcaddy`) | 100→100, 200→100, 1200→100 | – | – |
| Planierraupe (`planierraupe`) | 100→100, 200→100, 1200→100 | – | – |
| Bagger (`bagger`) | 100→100, 200→100, 1200→100 | – | – |
| Lastwagen (`lkw`) | 100→100, 200→100, 1200→100 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Firmensitz (`firmensitz`) | – | 400→400, 500→500, 1200→1000 | 400→400, 500→500, 1200→1000 |
| Feuerwehrauto (`feuerwehr`) | 150→148, 250→148, 1200→148 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Schraubenschlüssel (`schluessel`) | 100→100, 200→100, 1200→100 | – | – |
| Sparschwein (`sparschwein`) | 100→100, 200→100, 1200→100 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Basketball (`basketball`) | 100→100, 200→100, 1200→100 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Lachendes Gesicht (`smiley`) | 100→100, 200→153, 1200→153 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Wahrzeichen (`wahrzeichen`) | 100→100, 200→182, 1200→354 | 200→185, 300→278, 1200→446 | 300→282, 400→377, 1200→453 |
| Werkhalle wird Campus (`werkhalle`) | – | 700→700, 800→800, 1200→1000 | 700→700, 800→800, 1200→1000 |
| Vogelflug (Statia Day) (`vogelflug`) | – | 800→682, 900→682, 1200→682 | 800→682, 900→682, 1200→682 |
| Handschlag (`handschlag`) | 100→100, 200→120, 1200→120 | – | – |
| Pokal (`pokal`) | 100→100, 200→200, 1200→360 | 200→200, 300→300, 1200→360 | 300→300, 400→360, 1200→360 |
| Kopfsprung (`sprung`) | – | 250→250, 350→350, 1200→450 | 300→300, 400→400, 1200→480 |
| Medaille (`medaille`) | – | – | 400→400, 500→480, 1200→480 |
| Fernsehturm (`fernsehturm`) | 100→100, 200→182, 1200→354 | 200→185, 300→278, 1200→446 | 300→282, 400→377, 1200→453 |
| Brandenburger Tor (`brandenburgertor`) | 100→95, 200→200, 1200→519 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Kölner Dom (`koelnerdom`) | 100→99, 200→200, 1200→519 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Elbphilharmonie (`elbphilharmonie`) | 100→99, 200→197, 1200→518 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Rheinturm (`rheinturm`) | 100→99, 200→189, 1200→378 | 200→196, 300→292, 1200→469 | 300→298, 400→397, 1200→470 |
| Schwebebahn (`schwebebahn`) | 100→100, 200→200, 1200→519 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Jahreszahl (`jahreszahl`) | 100→100, 200→200, 1200→360 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Bremer Schlüssel (`bremerschluessel`) | 100→100, 200→200, 1200→516 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Frankfurter Skyline (`frankfurtskyline`) | 150→150, 250→250, 1200→519 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Siegessäule (`siegessaeule`) | 150→150, 250→250, 1200→477 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Deutschland in Schwarz-Rot-Gold (`deutschlandfahne`) | – | 300→161, 400→161, 1200→161 | 300→227, 400→227, 1200→227 |
| Europafahne (`eufahne`) | – | 300→296, 400→296, 1200→296 | 300→132, 400→132, 1200→132 |
| Riesenrad (`riesenrad`) | 100→100, 200→200, 1200→360 | 200→200, 300→300, 1200→360 | 300→300, 400→360, 1200→360 |
| Schallfeld (`schallfeld`) | – | 600→600, 700→700, 1200→1000 | 600→600, 700→700, 1200→1000 |
| Equalizer (`equalizer`) | 100→42, 200→83, 1200→167 | 200→83, 300→120, 1200→167 | 300→120, 400→160, 1200→167 |
| Autoscooter (`autoscooter`) | 100→100, 200→100, 1200→100 | – | – |
| Bierkrug (`bierkrug`) | 100→100, 200→149, 1200→149 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Förderturm (`foerderturm`) | 100→100, 200→100, 1200→100 | – | – |
| Reise (`reise`) | 100→100, 200→200, 1200→360 | 200→200, 300→300, 1200→360 | 300→300, 400→400, 1200→450 |
| Papierflieger (`flieger`) | – | – | 400→223, 500→268, 1200→268 |
| Kind mit Ballons (`kind`) | 150→120, 250→120, 1200→120 | – | – |
| Anker (`anker`) | 150→119, 250→119, 1200→119 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Leuchtturm (`leuchtturm`) | 200→161, 300→161, 1200→161 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Traktor (`traktor`) | 200→179, 300→179, 1200→179 | – | – |
| Berglandschaft (`berge`) | 150→132, 250→132, 1200→132 | – | – |
| Wasserball (`wasserball`) | 200→200, 300→200, 1200→200 | 200→200, 300→200, 1200→200 | 300→200, 400→200, 1200→200 |
| Sonne (`sonne`) | 150→138, 250→138, 1200→138 (festival)<br>150→138, 250→138, 1200→138 (kultur) | 250→250, 350→350, 1200→480 (festival)<br>200→200, 300→300, 1200→480 (kultur) | 300→300, 400→400, 1200→480 (festival)<br>300→300, 400→400, 1200→480 (kultur) |
| Kolibri (`kolibri`) | 150→150, 250→250, 1200→450 | 200→200, 300→272, 1200→272 | 300→300, 400→400, 1200→450 |
| Biene (`biene`) | 150→127, 250→127, 1200→127 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Hund mit Ball (`hund`) | 150→142, 250→142, 1200→142 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Drache (`drache`) | – | 200→200, 300→300, 1200→300 | 300→278, 400→375, 1200→661 |
| Dinosaurier (`dinosaurier`) | – | 300→251, 400→251, 1200→251 | 300→251, 400→251, 1200→251 |
| Eulenaugen (`eulenaugen`) | – | 300→300, 400→300, 1200→300 | 300→300, 400→300, 1200→300 |
| Quallen (`quallen`) | – | 300→273, 400→273, 1200→273 | 300→273, 400→273, 1200→273 |
| Delfin (`delfin`) | 150→150, 250→250, 1200→450 | 250→196, 350→272, 1200→352 | 300→300, 400→400, 1200→450 |
| Tintenfisch (`tintenfisch`) | – | 400→400, 500→500, 1200→680 | 400→400, 500→500, 1200→680 |
| Wal mit Fontäne (Statia Day) (`walfontaene`) | – | 800→702, 900→702, 1200→702 | 800→702, 900→702, 1200→702 |
| Delfin & Quallen (Statia Day) (`delfinqualle`) | – | 800→698, 900→698, 1200→698 | 800→698, 900→698, 1200→698 |
| Elefant (`elefant`) | 150→123, 250→123, 1200→123 | – | – |
| Zwei Hasen (`hasen`) | 150→139, 250→139, 1200→139 | – | – |
| Robbe (`robbe`) | 150→150, 250→150, 1200→150 | – | – |
| Strandliege mit Sonnenschirm (`strandliege`) | 150→150, 250→150, 1200→150 | – | – |
| Palmeninsel (`palme`) | 150→120, 250→120, 1200→120 | – | – |
| Kuh und UFO (`kuhufo`) | 200→153, 300→153, 1200→153 | – | – |
| Ringe (`ring`) | 100→100, 200→200, 1200→280 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Antrag (`antrag`) | – | 250→250, 350→350, 1200→480 | 300→300, 400→400, 1200→480 |
| Erster Tanz (`erstertanz`) | – | 300→300, 400→400, 1200→820 | 300→300, 400→400, 1200→820 |
| Doppelherz (`doppelherz`) | 100→99, 200→137, 1200→137 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Tor (`tor`) | 100→100, 200→100, 1200→100 | – | – |
| Blütenspalier (`spalier`) | – | 500→500, 600→600, 1200→820 | 500→500, 600→600, 1200→820 |
| Hochzeitspavillon (`tanzpavillon`) | – | 600→600, 700→700, 1200→900 | 600→600, 700→700, 1200→900 |
| Verschlungene Eheringe (`eheringe`) | 100→90, 200→90, 1200→90 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Hochzeitstorte (`torte`) | 100→100, 200→190, 1200→190 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Pralinenschachtel (`pralinen`) | – | 400→400, 500→500, 1200→720 | 400→400, 500→500, 1200→720 |
| Herz (`herz`) | 100→100, 200→200, 1200→280 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Herz mit Initialen (`initialen`) | 100→100, 200→200, 1200→272 | – | – |
| Amor (`amor`) | 150→146, 250→146, 1200→146 | – | – |
| Friedenstaube (`taube`) | 100→100, 200→124, 1200→124 (hochzeit)<br>100→100, 200→124, 1200→124 (kultur) | 200→200, 300→300, 1200→480 (hochzeit)<br>200→200, 300→300, 1200→480 (kultur) | 300→300, 400→400, 1200→480 (hochzeit)<br>300→300, 400→400, 1200→480 (kultur) |
| Sektgläser (`glaeser`) | 100→100, 200→100, 1200→100 | 200→200, 300→300, 1200→450 | 300→300, 400→400, 1200→450 |
| Schleifenornament (`schleife`) | 100→100, 200→100, 1200→100 | – | – |
| Zwei Blüten (`blueten`) | 150→120, 250→120, 1200→120 | – | – |
| Blume (`blume`) | 100→100, 200→100, 1200→100 | – | – |
| Blume am Stiel (`blume2`) | 100→99, 200→99, 1200→99 | – | – |
| Lotusblume (`lotusblume`) | 150→150, 250→150, 1200→150 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Unendlich-Zeichen (`unendlich`) | 100→68, 200→68, 1200→68 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Schmetterling (`falter`) | 150→150, 250→200, 1200→200 | 200→200, 300→300, 1200→450 | 300→300, 400→400, 1200→450 |
| Lotusblüten (`lotus`) | – | 400→400, 500→450, 1200→450 | 400→400, 500→450, 1200→450 |
| Musik (`noten`) | 100→100, 200→200, 1200→280 | 200→200, 300→300, 1200→360 | 300→300, 400→360, 1200→360 |
| Orgel (`orgel`) | – | 500→500, 600→600, 1200→900 | 500→500, 600→600, 1200→900 |
| Bassgitarre (`bassgitarre`) | – | 500→500, 600→600, 1200→650 | 500→365, 600→438, 1200→475 |
| Buch (`buch`) | 100→100, 200→200, 1200→360 | 200→200, 300→300, 1200→360 | 300→300, 400→360, 1200→360 |
| Vorhang (`vorhang`) | 100→100, 200→200, 1200→360 | 200→200, 300→300, 1200→360 | 300→300, 400→360, 1200→360 |
| LED-Wand (`ledwand`) | – | 300→280, 400→280, 1200→280 | 300→280, 400→280, 1200→280 |
| Tigeraugen (`tigeraugen`) | – | 300→255, 400→255, 1200→255 | 300→255, 400→255, 1200→255 |
| Porträts (`portraets`) | – | 300→217, 400→217, 1200→217 | 300→217, 400→217, 1200→217 |
| Töpferscheibe (`toepferscheibe`) | – | 300→300, 400→400, 1200→680 | 300→300, 400→400, 1200→680 |
| Superheldin (`heldin`) | 150→147, 250→147, 1200→147 | – | – |
| Peace-Zeichen (`peace`) | 100→100, 200→141, 1200→141 | 200→200, 300→300, 1200→480 | 300→300, 400→400, 1200→480 |
| Drei Fledermäuse (`fledermaeuse`) | 100→100, 200→100, 1200→100 | – | – |
| Hexenkessel (`hexenkessel`) | 200→198, 300→198, 1200→198 | 200→198, 300→198, 1200→198 | 300→200, 400→200, 1200→200 |
| Masken (`maske`) | 100→100, 200→200, 1200→280 | 200→200, 300→300, 1200→360 | 300→300, 400→360, 1200→360 |
| 3D-Welle (`welle`) | 200→200, 300→200, 1200→200 | 200→200, 300→200, 1200→200 | 300→200, 400→200, 1200→200 |
| Tanz (`tanz`) | – | 250→250, 350→350, 1200→450 | 300→300, 400→400, 1200→450 |
| Reiter (`reiter`) | – | 600→164, 700→164, 1200→164 | 600→164, 700→164, 1200→164 |
| Flammen (`flammen`) | – | 600→297, 700→297, 1200→297 | 600→297, 700→297, 1200→297 |
| Mond und Sterne (`mondsichel`) | – | 600→343, 700→343, 1200→343 | 600→343, 700→343, 1200→343 |
| Totenkopf (Bokkenrijders) (`totenkopf`) | – | 600→600, 700→389, 1200→389 | 600→600, 700→389, 1200→389 |
| Bokkenrijders (`teufel`) | – | 600→421, 700→421, 1200→421 | 600→600, 700→600, 1200→600 |

## Dauerhafte Prüfung bei der Umsetzung

Die Korrektur sollte einen kleinen deterministischen Wächter am gemeinsamen Mechanismus erhalten: pro Motivfassung und Show-Art alle Anlässe enumerieren, identische Geometrie gegen abweichende Schwellen prüfen, exakte Caps gegen Freischaltungen abgleichen, dunkle Reserve oberhalb des Caps nachweisen. Eine pauschale Regel „immer alle Drohnen hell“ wäre falsch und würde die Überfüllung wieder einführen. Schwellenänderungen können die bisher erwünschten mindestens zwei neuen Motive je Stufe verändern; dieses Produktziel muss anschließend gegen die tatsächliche Geometrie abgewogen werden. Dieser Messauftrag ändert keine dieser Regeln und fügt keinen Laufzeittest hinzu.
