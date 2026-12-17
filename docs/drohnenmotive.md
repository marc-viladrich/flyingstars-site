# Drohnenmotive und Konfigurator-Anlässe

Stand 16.12.2026. Welche Motive der Konfigurator in welchem Anlass in welcher Reihenfolge spielt, ist redaktionell; wie ein Motiv gebaut wird, bleibt Code.

| Datei | Inhalt | Wer schreibt |
|---|---|---|
| `src/content/configurator-playlists.json` | je Anlass: Formular-Anlass, Saison, Motive in Abspielreihenfolge (`enabled`, `minDronesOverride`, `excludeTiers`) | Editor („Konfigurator-Anlässe“) |
| `src/content/motifs-registry.json` | je Motiv: Freigabe, Name, Bildunterschrift, Mindestzahl, Referenz-Slug; `technical` nur lesbar | Editor („Drohnenmotive“); `technical` und neue Einträge: `scripts/sync-motifs-registry.mjs` |
| `src/content/show-configurator.js` | Builder je Motiv-ID (Fassungen, Showclips, Abdeckungen, Freischalt-Leiter), Projektion `projectOccasions()` | Code |
| `public/media/motive-previews/<id>.svg` | Nachthimmel-Vorschau aus den echten Punkten | `scripts/generate-motif-previews.mjs` |

Der Editor schreibt nie agentengenerierte Dateien (`catalog-motifs.json`, `public/media/katalog/*.json`, `showcase-logos.json`, `.fsb`, Vorschauen).

## Regeln (Zod, `src/schemas/`)

- Jede `motifId` steht in der Registry, keine doppelt in einem Anlass.
- Mindestzahlen heben nur an: `minDrones` und `minDronesOverride` ≥ `technical.minPointsFloor`, in 10er-Schritten.
- Jede Art (2D, 3D, 3D+) behält am Einstieg ihres Drohnenbereichs mindestens ein spielendes Motiv.
- Name und Bildunterschrift leer = Standardtext aus `ui.json`/`catalog-motifs.json`. Eine Bildunterschrift ersetzt die Zeile in allen Arten.
- `referenceSlug` wirkt bei echten Logos (Link „Zur Referenz“ auf der Bühne).

## Neues Motiv

1. Builder in `motifBuilders()` (oder Katalogmotiv/Logo, die laufen über Standard-Builder).
2. `node scripts/sync-motifs-registry.mjs` (legt den Eintrag an, aktualisiert `technical`, lässt Redaktionelles stehen).
3. `node scripts/generate-motif-previews.mjs`.
4. Im Editor einem Anlass zuweisen.

Wächter: `scripts/motifs-configurator-parity.test.mjs` (Parität mit dem Stand vor der Umstellung, Reihenfolge, Umhängen, Ausschalten, Schema-Ablehnungen, Abgleich, Vorschaugrößen).

## Editor-Widget

`editor/extensions/flyingstars/web/motif-picker.mjs` registriert `flyingstars/motif-picker` (Vorschau, Name, „ab N Drohnen“, Art, Suche/Filter nach Art und Anlass). AFE 0.4/0.5 ruft eigene Widgets nur für Medien-Container und Auswahllisten auf; ein einzelnes Motiv-Feld erscheint dort als Auswahl mit der Beschriftung „Name · ab N Drohnen · Art“ aus dem Schema. Sobald AFE Feld-Widgets und Listenzeilen-Zusammenfassungen (`listItemSummary`) unterstützt, greifen `render` und `listItemSummary` ohne Schemaänderung.
