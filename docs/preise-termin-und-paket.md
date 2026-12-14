# Termin und Paket im Anfrageformular

Stand 14. Dezember 2026 für die Preview. Die Basis von 7.100 € für 100 Drohnen ist vorläufig. Jede weitere Drohne kostet 79 €. Der Designaufpreis gehört zum rabattfähigen Showpreis. Anfahrt und Extras sind separat.

## Termin

Der Saisonaufschlag entfällt auch an Silvester. Außerhalb des Formulars bewerben wir nur die Frühbuchung. Die Frist richtet sich nach dem Buchungstag in Berlin. Fehlt im Zielmonat der entsprechende Tag, zählt dessen letzter Tag.

| 100 Drohnen, Freie Hand | Fr–So | Mo–Do |
| --- | ---: | ---: |
| Unter sechs Monaten | 7.100 € | 6.745 € |
| Ab sechs Monaten | 6.390 € | 6.035 € |

Die Prozentpunkte addieren sich. Ohne Datum gilt der volle Basispreis. Die Preisquelle ist `src/content/price-model.json`. Nach einer Änderung erzeugt `node scripts/contact-php-data.mjs` die Daten für das Formular-Backend. Die Tests vergleichen Kalendergrenzen und Centbeträge zwischen JavaScript und PHP.

## Paketwechsel

Der Zähler und das Feld `feedbackschleifen` enthalten ausschließlich bestellte Zusatzrunden. Das Paket deckt zunächst 2, 3 bzw. mindestens 4 Runden ab. Ein Wechsel zu mehr Inklusivrunden reduziert die Zusatzbestellung. Ein Wechsel zurück löst keine Bestellung aus. Die Auswahl merkt sich, welche Paketstufe schon angerechnet wurde, bis der Zähler bewusst verändert wird.

Beispiel mit zwei zusätzlichen Runden für Freie Hand. Bei Gemeinsam bleibt eine übrig. Nach einem Wechsel zu Bis ins Detail sind beide abgedeckt und das Formular sendet keine Zusatzrunde. Ab Gemeinsam bleiben Grundstücksfreigabe und komplexe Luftfahrtgenehmigung als angefragte Leistungen erhalten und kosten gemäß `includedFrom` nichts extra.
