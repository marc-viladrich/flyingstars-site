# Termin und Paket im Anfrageformular

Stand 14. Dezember 2026, 17 Uhr (FlyingStars über Moritz): 7.900 € für 100 Drohnen sind der Basispreis und zugleich der niedrigste Preis. Jede weitere Drohne kostet 79 €. Es gibt nur noch einen Rabatt, den Frühbuchungsrabatt, und der gilt erst ab 150 Drohnen. Statt Rabatten in der Nebensaison gibt es Aufpreise in der Hochsaison. Der Designaufpreis und der Saisonaufpreis gehören zum rabattfähigen Showpreis. Anfahrt und Extras sind separat.

## Termin

| Termin | Aufpreis |
| --- | ---: |
| November bis März | 0 € |
| April bis Oktober, Montag bis Donnerstag | 400 € |
| April bis Oktober, Freitag bis Sonntag | 800 € |
| Silvester | 800 € |

Die Aufpreise (`dates.weekday`, `dates.peak`) stammen aus Moritz' Fassung vom 14.12.2026 (Commit `9c019f3a`) und sind **vorläufig**: FlyingStars hat die Beträge noch nicht bestätigt.

Frühbuchungsrabatt: 10 % bei Buchung mindestens sechs Monate im Voraus, für Shows ab 150 Drohnen (`discounts.early.minDrones`). Er gilt auf Basis, Drohnen, Design und Saisonaufpreis. Die Frist richtet sich nach dem Buchungstag in Berlin. Fehlt im Zielmonat der entsprechende Tag, zählt dessen letzter Tag.

| 100 Drohnen, Freie Hand | Unter sechs Monaten | Ab sechs Monaten |
| --- | ---: | ---: |
| November bis März | 7.900 € | 7.900 € |
| April bis Oktober, Mo–Do | 8.300 € | 8.300 € |
| April bis Oktober, Fr–So und Silvester | 8.700 € | 8.700 € |

| 200 Drohnen, Freie Hand | Unter sechs Monaten | Ab sechs Monaten |
| --- | ---: | ---: |
| November bis März | 15.800 € | 14.220 € |
| April bis Oktober, Mo–Do | 16.200 € | 14.580 € |
| April bis Oktober, Fr–So und Silvester | 16.600 € | 14.940 € |

Ohne Datum gilt der volle Basispreis ohne Aufpreis (Ab-Preis, `fromPrice`). Außerhalb des Formulars nennen wir nur „ab 7.900 €“ und den Frühbuchungsrabatt mit seiner Bedingung (Platzhalter `{{price.discount.early}}` und `{{price.discount.earlyMinDrones}}`). Saisonaufpreise bewirbt die Site nicht; einzig die FAQ „Was kostet eine Drohnenshow?“ sagt in einem Satz, dass Termine von April bis Oktober etwas mehr kosten.

Der Kalender im Formular zeigt die Saison, keine Preise (Marc, 14.12.2026): Nebensaison ohne Markierung, „Hochsaison“ (April–Oktober Mo–Do) nur als Kontur, „Hochsaison & Wochenende“ (Fr–So) und „Silvester“ kräftig gefüllt. Die Legende nennt immer die beiden Hochsaison-Stufen, im Dezember zusätzlich Silvester. Nicht wählbare Tage (heute: vergangene und zu kurzfristige; Buchungsdaten gibt es noch nicht) stehen ohne Kreis und blass. Eine Kontur bedeutet im Kalender nur „Hochsaison“: heute ist eine fette, unterstrichene Ziffer, der Tastaturfokus ein heller Ring mit Abstand, der nach dem Öffnen mit Maus oder Finger erst ab der ersten Taste erscheint. Der Kalender bleibt nach der Datumswahl offen, damit man Termine ausprobieren kann; er schließt nur bei einem Klick oder Tipp außerhalb, mit Escape oder über den Kalender-Knopf, nicht beim Scrollen (deshalb `click` statt `pointerdown`). Beim Wechsel des Termins steigt die Änderung des Saisonaufpreises über dem gewählten Tag auf (Kassen-Moment, derselbe `floatDelta` wie bei Extras und Stufen: erste Wahl am Wochenende +800 €, Wochenende → Mo–Do −400 €, in der Nebensaison nichts); einen Wechsel des Frühbucherstatus zeigt das Rabattabzeichen. Frühbucher-Tage tragen einen eigenen Punkt, aber nur ab 150 Drohnen; darunter nennt die Legende „Frühbucherrabatt ab 150 Drohnen“. Den Preis für den gewählten Termin zeigt nur der Betrag im Formular, die Zeile unter dem Datum nennt in einem ruhigen Satz nur, was für den Termin zutrifft („Hochsaison: +800 € · 10 % Frühbucherrabatt eingerechnet“), den Aufpreis in der Hinweisfarbe, nur den Frühbucher-Teil in der Akzentfarbe; ohne Termin steht dort die Frühbucher-Bedingung. Die Mails führen beide als eigene Zeilen. Die Preisquelle ist `src/content/price-model.json`. Nach einer Änderung erzeugt `node scripts/contact-php-data.mjs` die Daten für das Formular-Backend. Die Tests vergleichen Saisongrenzen, die 150er-Grenze und Centbeträge zwischen JavaScript und PHP.

## Paketwechsel

Der Zähler und das Feld `feedbackschleifen` enthalten ausschließlich bestellte Zusatzrunden. Das Paket deckt zunächst 2, 3 bzw. mindestens 4 Runden ab. Ein Wechsel zu mehr Inklusivrunden reduziert die Zusatzbestellung. Ein Wechsel zurück löst keine Bestellung aus. Die Auswahl merkt sich, welche Paketstufe schon angerechnet wurde, bis der Zähler bewusst verändert wird.

Beispiel mit zwei zusätzlichen Runden für Freie Hand. Bei Gemeinsam bleibt eine übrig. Nach einem Wechsel zu Bis ins Detail sind beide abgedeckt und das Formular sendet keine Zusatzrunde. Ab Gemeinsam bleiben Grundstücksfreigabe und komplexe Luftfahrtgenehmigung als angefragte Leistungen erhalten und kosten gemäß `includedFrom` nichts extra.

## Darstellung auf der Preisseite

Die vier Preisbestandteile stehen ohne Icons nebeneinander. Der kurze Upgrade-Hinweis verlinkt auf `#zusaetze`. Die drei Pakete zeigen ihre Leistungen in sechs, sechs und acht Zeilen mit Häkchen. Freie Hand nennt beide Feedbackschritte einzeln. Gemeinsam und Bis ins Detail beziehen die Anzahl für ihren letzten Listenpunkt aus `feedbackLoops`. Vor-Ort-Termin, feste Ansprechperson und Timecode-Sync vor Ort stehen jeweils separat. Der Verlauf der empfohlenen Karte liegt auf der gesamten Rahmenfläche, damit die Unterkante auch bei gebrochenen Kartenhöhen durchgehend bleibt.

Im Logo-Konfigurator unterscheiden sich Herkunft und Motivtyp. Eisenhüttenstadt und Stadt Nieheim stammen aus Shows und sind auch im Städtefilter auffindbar. Die übrigen veröffentlichten Wappen gehören unter „Beispiele · Städte & Länder“. Die Anzeigegruppe bestimmt die Überschrift und Reihenfolge, der Filter nur die Auswahl.

Die Gruppierung und Preise lassen sich mit `node --test --test-concurrency=1 src/scripts/logo-showcase.test.mjs src/scripts/contact-show.test.mjs scripts/price-model.test.mjs` prüfen. Die zugehörigen Darstellungsprüfungen stehen in `tests/pricing.spec.ts` und `tests/show-configurator.spec.ts`.
