# FlyingStars – Designsprache

Stand 31.10.2026 (Feedbackrunde 6: näher an den Vercel-Prototyp), Himmel ergänzt am 15.11.2026, davor abgeleitet aus vier Bewertungsrunden der Designsprache-Probe (`/poc/designsprache/`, Branch `feat/designsprache-poc`; alle PoC-Seiten am 04.11.2026 gelöscht, Stand in der Git-Historie). Grundlage ist der erste Prototyp (Branch `fix/minimal-fonts`); die Elevation „Lichtpunkt“ ist als Designrichtung verworfen, ihre Inhalte und Fakten bleiben gültig. Belege und Bewertungsverlauf: Kundenordner `freelance/clients/flyingstars/17-designsprache-poc-2026-10-30/README.md`.

## Was die Marke trägt (nicht verhandelbar)

Persönlichkeit, Kreativität und Innovation sind laut Fragebogen und Moritz' Notizen das Alleinstellungsmerkmal: „weniger ernst, genauso professionell“. Diese Elemente bleiben und werden auf neue Seiten übertragen, nicht zurückgenommen:

- **Lichtpunkte und Formationen** als Bildsprache: Drohnen-Formationen (2D, sparsam 3D), Bilder, die zu Lichtpunkten werden, Chopper.
- **Der Logoverlauf** amber `#ff9e29` → orchid `#db64e8` → cyan `#33edf2` (`--grad`) gezielt: einzelne Wörter in Headlines, Verlaufsränder (hervorgehobenes Paket, Preisversprechen), Linien (Zeitstrahl, Fortschritt), „Kein Müll.“.
- **Das warme Orange** aus dem Logo (`--accent`, `#f5a73c`) ist die Akzentfarbe für Texte und Icons: Kicker, Links, Kartenkicker, Icons. Marc, 31.10.: „Mir fehlt ein Schuss Farbe, den hatten wir durch die Eyebrow-Headings.“
- **Space Grotesk** als Display-Schrift (mit durchgestrichener Null), Inter für Fließtext.
- **Bewegung**: lebendige Wolke, Lichtlauf, Vorhang-Reveals, Laufband. Ruhig und magisch, nie hektisch.
- **Der Himmel** (seit 15.11.2026 fest): ein Schwarm aus 300 Drohnen begleitet den Besuch, Punktübergänge zwischen den Sectionfarben, Verlaufsworte, die beim Hineinscrollen an Schriftstärke gewinnen. Regeln im Abschnitt „Himmel“.

## Grundlagen

**Farben** (dunkler Grund `--ground #0f0d0c`):
- Headlines `--head #ede6da` (warm, knapp unter Weiß)
- Fließtext `--muted #a89c8b` (7,2:1)
- Metatexte `--faint #968b7b` (5,4:1)
- Abstand Headline zu Text mindestens wie im Prototyp
- `--grad` für Text und Linien, `--grad-soft` (135°, in oklab, mit Fallback) für kleine Flächen wie Nummernkreise, damit keine Bänder sichtbar sind

**Schrift:**
- Space Grotesk aus `public/fonts/space-grotesk-0.woff2` (Version 2.000, mit `zero`), auf der ganzen Seite `font-feature-settings: 'zero'`
- Keine weiteren Ziffern-Varianten, kein Stilset, keine weiteren Webfonts (der Font-Wächter in `tests/network-allowlist.spec.ts` erlaubt genau Inter und Space Grotesk)
- Die Gewichtsachse (300–700) trägt genau einen Effekt: die Schriftstärke der Verlaufsworte (Abschnitt „Himmel“). Kein Schein (text-shadow, Glow) an Überschriften; der dunkle drop-shadow der Hero-H1 über Video ist Lesbarkeit, kein Schein
- Pixelschriften sind geprüft und verworfen (Schrift-Labor, Runde 3, 13.11.2026: Geist Pixel und eine Ableitung mit weichen Ecken); Space Grotesk bleibt
- Hervorhebung = Verlauf auf einzelnen Begriffen (`.grad`)

**Section-Köpfe (alle Seiten):** eine Komponente, `src/components/SectionHead.astro`
- Kicker in Orange (Space Grotesk, Versalien, gesperrt) über der Headline, wie im Vercel-Prototyp. Jede Section bekommt einen (`kicker` im YAML), außer den CTA-Kästen (Marc 01.11.: „unnötig“)
- Headline einspaltig, kein Fülltext rechts daneben
- Ein Satz darunter nur, wenn er eine Information trägt, die sonst fehlt

**Zeilenumbruch:** Keine einzelnen Wörter in der letzten Zeile (Marc, 01./02.11.2026), in zwei Stufen:
- CSS: Überschriften (`h1`–`h6`) und kurze Werte/Namen (Faktenwerte, Team-Namen, Adresszeilen) `text-wrap: balance`; aller übrige Text erbt `text-wrap: pretty` vom `body`. Absätze und Listenpunkte bekommen kein `balance` (Runde 7, siehe „Lesebreite“)
- HTML: `src/middleware.ts` verbindet beim Ausliefern in `p`, `li`, `figcaption`, `blockquote` die letzten zwei Wörter mit `&nbsp;` (`src/lib/no-orphans.ts`, Test `scripts/no-orphans.test.mjs`). Nicht in Überschriften und `dt`/`dd` (große Schrift oder schmale Spalten), nicht bei langen Wortpaaren, nicht bei `<br>`. Ausnahme pro Element: `data-orphans="keep"`

**Lesebreite (Runde 7, Marc, 13.12.2026):** Absätze und Listenpunkte bekommen ihre Breite über `max-width` in `ch`, nie über `text-wrap: balance`. `balance` macht jeden Block so schmal wie seinen Text; in Spalten nebeneinander wirken die Blöcke dann ungleich breit und ungleich weit auseinander (Preisversprechen, Nachhaltigkeits-Punkte). Je Stelle eine von drei Antworten:
- **Spalte nach Inhalt** (`max-content`, `auto`, `justify-self`, zentrierte Zellen): eine feste Lesebreite in `ch` macht die Blöcke gleich breit. Beispiele: Zusagen im Abschluss-Kasten `width: 28ch` mittig in der Spalte (`CtaBox.astro`), Nachhaltigkeits-Punkte `36ch` (`.eco-pillars`), Notizen in `EngagementSky.astro` `40ch`.
- **Gleich breite Zellen, Karten, Rasterfelder** (`1fr`, Karte mit Rahmen): kein `max-width`, die Zelle ist die Lesebreite. Abstand zur Nachbarspalte trägt der Eintrag (`padding`/`gap`), nicht der Text. Beispiele: Zeitstrahl `.ruler` (Text ohne Grenze, Eintrag `padding-right: var(--space-9)`), Icon-Raster `.ic`, Faktenzellen `.cell`, Tempo-Fakten, Preiszeile `.lp-unit`.
- **Einzelner Textblock in breiter Fläche** (Lead, Section-Kopf, Fließtext, Text neben Bild): `max-width` in `ch` als Lesebreite (`.lead` 48ch, `.sec-head > p` 52ch, `.prose` 70ch). Überschriften behalten zusätzlich `balance` und ihr `ch`-Maß.
Hurenkinder verhindern `pretty` und das `&nbsp;` der Middleware (siehe „Zeilenumbruch“), nicht `balance`. Wächter: `npm run audit:layout` (orphan), `tests/pricing.spec.ts` (Preisversprechen gleich breit, höchstens drei Zeilen).

**Inhaltsbreite:** `--content-max: 1792px` (= 1920 − 2 × 64). Horizontaler Innenabstand jeder Section, der Navigation und des Footers ist `var(--gutter)`, nie `var(--pad)`: Ab 1920 px Fensterbreite wächst der Inhalt nicht weiter, Hintergrundflächen von Sections laufen vollflächig.
- ALLES Sichtbare endet an der Content-Breite (Marc, 02.11.2026): Text, Bilder, Karussells, Galerien, Laufbänder, Spielfeld und „Nächstes Projekt“ auf den Referenzen. Scrollbereiche schneiden an der Content-Kante ab und blenden dort weich aus, statt bis zum Fensterrand zu laufen
- Einzige Ausnahme: das Showreel rechts in den Seitenköpfen (Startseite, Referenzen), es läuft bis an den rechten Fensterrand. Dazu die Konfigurator-Bühne auf dem Handy (klebt oben über die volle Breite). Beide tragen `data-bleed`
- Achtung: `--gutter` rechnet mit 100 % des Elements, an dem es verwendet wird. In Kindern einer Section (z. B. negativer Rand) ergibt es einen anderen Wert als an der Section selbst
- Prüfung: `npm run audit:layout [url]` (`scripts/layout-audit.mjs`) meldet Inhalt außerhalb der Content-Breite, Hurenkinder, leere Überschriften und seitliches Scrollen über alle Seiten bei 390/1440/1920 px, mit `--widths=` und `--browser=webkit` erweiterbar

**Links:** `.link` in Orange mit orangefarbener Unterlinie, Linie nur so breit wie der Text (`width: fit-content`), nie über die ganze Spalte.

**Icons:** nur über `src/components/Icon.astro` (Lucide, ISC, https://lucide.dev/icons; ergänzt um `eu`, `whatsapp`, `e-car` = Lucide-Auto mit Blitz, weil `car-front` allein nicht als Elektroauto lesbar ist, und `swiss` = Lucide-Schild mit gefülltem Schweizer Kreuz nach Marcs Vorlage). White Label = `hat-glasses` (Lucides Incognito-Motiv), Freigabe = `thumbs-up`, einfarbig in `--accent` (`class="g"`), kein Verlauf. Keine selbst gezeichneten Icons mehr (Marc, 31.10.2026).

**Icon-Raster:** `.ig` / `.ic` / `.ic-ico` / `.ic-h` in global.css. Offenes Raster ohne Kartenfläche, Linien nur zwischen den Zellen, Icon 36 px in Orange, echte Überschrift, Text. Genutzt von Extras (auswählbar), „Immer inklusive“ (`pricing/Included.astro`) und Steps mit Icons; genau drei Punkte ohne Link bekommen `cols-3` (drei Spalten bis `--mobile`, kein 2 + 1 mit leerer Zelle auf dem Tablet, Über uns „Werte“ seit Runde 14); die Bento-Kacheln der Anlass-Seiten nehmen dieselben Maße. Kein Mono-Label über der Überschrift. Auf dem Handy (Marc, 21.11.2026) stehen Icon und Text jeder Icon-Zelle exakt an der Inhaltskante, ohne seitlichen Innenabstand; eine Zellfläche kommt über `--ic-fill` und läuft als Pseudoelement bis an den Bildschirmrand (Hinweis in „Im Preis enthalten“, gewähltes Extra). Ausnahme (Marc, 21.11.2026, zweite Rückmeldung): Zellen, die am Handy Karten mit sichtbarem Rand bleiben (Bento-Kacheln, `LandingBento.astro`), stehen mit dem Rand an der Inhaltskante und rücken ihren Inhalt um den Karten-Innenabstand ein. Die gleitende Hover-Fläche des Rasters (`.ig::before`) entfällt am Handy und auf Touch-Geräten. Wächter: `tests/icon-inline.spec.ts`.

**Paketfarben:** Paketname überall in seiner Farbe aus `show-packages.ts` (SPARK Orange, HORIZON Lila, ODYSSEY Cyan): Karten, Tabelle, Konfigurator (`--pkg`), Formular-Pills, Handy-Reiter.

**Vergleiche auf dem Handy:** Vergleichstabelle (`ComparisonMatrix.astro`) und Paketkarten nutzen bis 700 px dieselben Reiter: `src/components/MobileTabs.astro` + `[data-mtabs]`/`[data-mtab]` (Regeln „Reiter auf dem Handy“ in global.css), ein Reiter je Technik bzw. Paket, die gewählte Spalte über die volle Breite, der Reiterstreifen klebt unter dem Header, reine Radiogruppe, geht ohne JS. Marc hat das am 21.11.2026 erneut bestätigt, nachdem eine Vereinheitlichung die Reiter durch drei schmale Spalten ersetzt hatte; die schmale Fassung gilt als verworfen.

**Auswahl-Pills (`.chips`):** ein Regelsatz für Formular und Referenzfilter. Hover hebt nur ungewählte Pills hervor; gewählte bleiben beim Zeigen, wie sie sind (sonst weiß auf weiß). Das Eingabefeld liegt 1 px groß unter der Beschriftung, die Beschriftung nimmt den Klick.

**Aufnahme-Rahmen im Startseiten-Hero:** Ecken genau auf der Content-Breite (`--fr-t`, `--fr-b`, `--fr-arm` an `.hero`). „Showreel“ und die Eckdaten rasten innen in den Ecken ein (siehe „Video im Rahmen“).

**Abschluss-Kästen (CTA):** eine Komponente `src/components/CtaBox.astro` für alle (Section-CTA, Anlass-CTA, Preiskarte, Bento, FAQ, Fallstudie, Preisseite): immer Gesichter, Überschrift, genau eine Inhaltsform und genau ein Knopf. Inhalt ist ein Text (`text`) oder in der Listenvariante (`items`: Icon + Zeile) eine Liste, etwa die drei Zusagen des Preisversprechens; beides zugleich oder keins bricht den Build. Das Schema (`closingBox`) erzwingt Überschrift und Text; `npm run audit:layout` meldet Kästen ohne Gesichter, Überschrift oder Inhalt, mit mehr als einer Inhaltsform oder nicht genau einem Link (Marc, 02.11.2026: „empty-looking CTAs darf es niemals geben“).

**Überschriften zeigen einen Nutzen:** keine reinen Etiketten („Für Agenturen.“, „Andere Wege.“, „In Zahlen.“), sondern was Besucher:innen davon haben („Reibungsloser Ablauf von A bis Z.“, „Wenig Vorlauf? Besonderer Ort? Wir finden einen Weg.“). Das Etikett darf im Kicker stehen.

**Magie vor Technik (Marc, 02.11.2026):** Technische Details nie alle auf einmal, aber auch nie in Akkordeons verstecken. Progressive Disclosure heißt Informationsdesign: verdichten und strukturieren (Tabelle mit Zeichen, Zeitstrahl, Icon-Raster), nicht wegklappen.
- Standort/Sicherheit (`LandingSite.astro`) zeigt eine Zone zugleich, keine ist anfangs offen; Zeigen, Fokus oder Tippen auf eine Nummer öffnet ihr Popover. Auf B2C-Seiten (Hochzeit) keine Schutz-Kacheln.
- Standort-Zeichnung seit Runde 4 (Marc, 18.11.2026: „viiiiiiel nicere Darstellung … isometric layer compositions … much more cinematic“) als Explosionsansicht in leichter Schrägperspektive, projiziert zur Build-Zeit in `src/components/landing/site-scene.ts` (SVG, keine Bibliothek). Draußen: Lageplan als Grund, darüber äußerer, innerer Sicherheitsbereich und Flugbereich als gestaffelte Platten, Startfläche auf der Flugplatte, Drohnenlinie am Himmel. Innen: Boden mit Startraster, Antennen und Publikum hinter der Abstandslinie, Flugvolumen als Glasquader, Decke darüber. Beim Eintritt einmal: Ebenen fahren auseinander, Drohnen stehen im Raster, heben als Raster ab und formen das Motiv (Herz innen, Bogen draußen), danach pulsen die Nummern einmal (~3 s, IntersectionObserver, reduzierte Bewegung = Endzustand, danach keine Dauerschleife). Die Start-/Landezone setzt die Drohnen zurück ins Raster. Größe: rechte Spalte `min(50rem, 54%)`, endet an der Content-Kante; ohne Rahmen. Nummern und Maß-Pillen sind HTML über der Zeichnung (feste Größe, lesbar auf jeder Breite), die Maß-Pillen entfallen unter 40em. Die Bildunterschrift steht nur noch für Screenreader (`sr-only`).
- Publikum in der Standort-Zeichnung (Runde 6, Marc: „the crowd … gather around in the Publikumsbereich … jump up very slightly, like an excited crowd“): Personen (draußen Punkte, innen Figuren) stehen beim Eintritt verstreut (nicht auf Häusern, nicht unter höheren Ebenen, Positionen zur Build-Zeit mit festem Zufall), laufen beim Abheben der Drohnen gestaffelt und mit kleinen Hüpfern zur Publikumsfläche und spielen bei jedem Eintritt neu. Danach ab und zu ein einzelner Hüpfer, nur solange die Karte im Bild ist. Zeigen, Fokus oder Tippen auf Zone 5 lässt alle gestaffelt hüpfen; beim Verlassen beendet jede Person ihren laufenden Sprung und landet (Web Animations, nur `transform`). Das Popover der Zone 5 steht links neben der Nummer (bei Platzmangel bis 13rem schmal), damit das Publikum sichtbar bleibt. Reduzierte Bewegung: Publikum steht sofort, kein Hüpfen.
- Zuständigkeiten: Die Tabelle „Wer was übernimmt“ ist seit dem 17.11.2026 nicht mehr auf der Website (Standortkarte kompakt auf allen Seiten, Zonen erklären sich im Popover). Die Aufgaben stehen weiter in `src/content/safety-concept.json` (`responsibilities`) als Quelle für Angebote und eine mögliche Rückkehr.
- Zeiten und Vorlauf als Netzplan-Zeitstrahl (`MetroLine.astro`, über Tempo): Hauptlinie im Logoverlauf mit Stationen, Express als gestrichelte, gedämpfte Abzweigung von der ersten zur letzten Station (Nebenweg, nicht Hauptweg); das Schild ist selbst der Knopf („Express in 1–2 Wochen · bei Bedarf zubuchbar →“), kein zweiter Link daneben (Marc, 02.11.2026). Handy senkrecht.
- Consent: erste Stufe als kleine Karte unten rechts (380 px), nicht modal, ohne Abdunkeln; die optionalen Google-Dienste als zwei Punkte. Nur die Einstellungen sind ein echter Dialog (Marc, 02.11.2026, Details `docs/analytics-consent.md`).

**Formular:** Knöpfe linksbündig, Hauptknopf zuerst. Optionale Angaben im zweiten Schritt als Zeile kleiner „+ Telefon / Firma / Nachricht“-Knöpfe (die Frage nach der Quelle steht seit Runde 5 nur auf der Danke-Seite); ein Klick blendet das Feld ein und setzt den Fokus, vorbelegte Felder sind offen.

**Video auf dem Handy:** Startseiten-Hero und Referenz-Kopf zeigen das Showreel bis 700 px als gerahmtes Bild im Seitenfluss über der Überschrift (kleine Fassung, `data-src-small`), nicht als Hintergrund.

**Redaktionelle Hinweise:** jede Section kann `todo` tragen („Fehlt noch …“); sichtbar nur im lokalen Dev-Server. Kein Build rendert sie, auch nicht die Preview eines Feature-Branches (Marc, 02.11.2026); `scripts/content-gaps.test.mjs` wacht darüber.

**Textlink neben Knopf:** sitzt auf der Mittellinie des Knopfs (`.btn ~ .link`), nicht oben.

**Video im Rahmen (Anlass-Seiten):** läuft es, sitzt „Video anhalten“ unten rechts in der Ecke; angehalten bleibt das Bild des Videos stehen, der Knopf wandert in die Mitte und wird zum großen Play-Knopf ohne Beschriftung. Klick irgendwo aufs Video schaltet um. Rahmen-Ecken: Beschriftungen rasten innen ein, mittig auf Höhe des Schenkelendes, 14 px neben dem senkrechten Schenkel (wie im Vercel-Prototyp, auch im Startseiten-Hero).

**Formationen im Rahmen (Hochzeit, Runde 14):** Statt `video:` kann der Seitenkopf einer Anlass-Seite `show:` tragen (`landingHero.show`, zurzeit nur `hochzeitHero`). Moritz und Marc, 21.11.2026: Das Showreel zeigt Marken und öffentliche Feiern, ein Hochzeits-Showreel gibt es nicht. Der Rahmen bleibt derselbe (Platz, Größe, Ecken, am Handy über der Überschrift), darin fliegen Hochzeitsmotive aus dem Konfigurator mit derselben Engine wie der Teaser (`src/scripts/hero-show.js`, Ablauf `REELS.hochzeitHero` in `show-teaser.js`). Die Folge steigert sich: Motive, die es in beiden Fassungen gibt, stehen erst als flache Formation und fliegen dann in ihre 3D-Fassung (Herz → Herztunnel, Hochzeitstorte, Sektgläser), dazwischen 3D-/3D+-Höhepunkte (Ring an der Hand, erster Tanz, Lichtkugel mit goldenem Herz). Zwischen zwei Motiven die lebendige Wolke, innerhalb eines Motivs ein direkter Flug. Die Ecke links oben, wo sonst „Showreel“ steht, nennt die Art der Show wie die Pills im Konfigurator („2D“, „3D“, „3D+“, ohne Aufnahmepunkt); sie wechselt, wenn das neue Bild sich formt. Kein eigener Pause-Knopf, es gilt die globale Pause in der Kopfzeile (wie beim Teaser). Das Foto bleibt LCP und steht, bis die ersten Drohnen fliegen, bei reduzierter Bewegung und ohne JavaScript. Die Engine lädt erst nach `load` im Leerlauf und in Stufen; außerhalb des Bildes und bei verstecktem Tab zeichnet sie nicht. Keine Eckdaten im Hochzeits-Seitenkopf (Moritz: Fokus auf Emotion). Der Teaser weiter unten zeigt die übrigen Hochzeitsmotive (Initialen, Unendlich-Zeichen, Sektflasche, Blütenspalier), damit die Seite keine Schleife doppelt zeigt. Wächter: `tests/landing-hero-show.spec.ts`.

**Sprache:** du/ihr, nie Sie. Gendern mit Doppelpunkt (Pilot:innen). Keine pauschalen Umweltversprechen (EmpCo). Moritz verantwortet die Texte, Entwürfe sind als solche zu kennzeichnen.

## Einheiten und Typo-Skala

Marc, 03.11.2026: Typografie, Abstände und Layoutlängen verwenden rem, ohne feste `html-font-size`. Die ACSS-artige gemeinsame Skala steht in `:root` von `src/styles/global.css`. Bei 16 px Browser-Grundschrift entsprechen 1 rem genau 16 px; größere Grundeinstellungen skalieren mit. Bestehende em-Werte für Sperrung und einheitenlose Zeilenhöhen bleiben erhalten.

| Token | Wert in rem, bei fluiden Werten `clamp(min, bevorzugt, max)` |
|---|---|
| `--text-xs` | `0.75rem` |
| `--text-label` | `0.8125rem` |
| `--text-sm` | `0.875rem` |
| `--text-control` | `0.9375rem` |
| `--text-base` | `1rem` |
| `--text-copy` | `1.0625rem` |
| `--text-md` | `1.125rem` |
| `--text-lead` | `clamp(1.0625rem, calc(0.03125rem + 1.4vw), 1.1875rem)` |
| `--text-lg` | `clamp(1.1875rem, calc(0.03125rem + 1.5vw), 1.375rem)` |
| `--text-xl` | `clamp(1.3125rem, calc(0.03125rem + 1.7vw), 1.5625rem)` |
| `--text-2xl` | `clamp(1.5rem, calc(0.03125rem + 2.2vw), 2rem)` |
| `--text-3xl` | `clamp(2rem, calc(0.03125rem + 4vw), 3.5rem)` |
| `--text-h1` | `clamp(2.25rem, calc(0.03125rem + 4.6vw), 4rem)` |
| `--text-page` | `clamp(2.5rem, calc(0.03125rem + 5.4vw), 5rem)` |
| `--text-4xl` | `clamp(2.625rem, calc(0.03125rem + 6vw), 5.5rem)` |

14,5 und 13,5 px werden auf `--text-sm` gefaltet, 12,5 auf `--text-label`, 11 und 11,5 auf `--text-xs`. Seltene Schriftgrößen und Abstände bleiben exakt umgerechnete rem-Werte. Die fluiden Tokens bewahren die bisherige vw-Steigung mit höchstens 0,5 px Abweichung bei 16 px Grundschrift; ihr kleiner rem-Anteil allein garantiert keine Verdopplung bei Textzoom. Visueller Textzoom und Reflow brauchen eine eigene Browserprüfung.

Media-Query-Grenzen in CSS, `media` und `sizes` verwenden em, bezogen auf die initiale Browser-Schriftgröße. Längen innerhalb von `sizes` verwenden rem. Video-Quelle und responsives Autoplay teilen `VIDEO_MOBILE_QUERY` mit 43,75 em; der feste API-Parameter `minAutoWidth` bleibt in CSS-Pixeln, responsive Aufrufer verwenden `autoMediaQuery`.

Bewusste px-Ausnahmen sind 1–2 px Hairlines, kleine Schattenkomponenten, unsichtbare 1 px Eingaben/Messpunkte, SVG-Benutzerkoordinaten samt Text im viewBox-Diagramm, Canvas-Schriften und gemessene DOM-/Zeigerkoordinaten. `rootMargin` wird an der API-Grenze aus rem in px aufgelöst. Der Sticky-Anker koppelt Inhalt und konstante Header-Linie exakt: `--nav-h: calc(4.25rem + 1px + env(safe-area-inset-top, 0px))`. Intrinsische HTML-Bildmaße und SVG-viewBox-Werte bleiben unverändert; berechnete Logo-CSS-Maße werden erst bei der Ausgabe durch 16 geteilt.

`scripts/no-px.test.mjs` prüft CSS, Astro-Inline-Styles und JS-/TS-Ausgaben auf neue px-Längen, mit eng begrenzten Ausnahmen. Er schützt außerdem Skala, Header-Formel, Slider-Fill und Video-Breakpoints. Aufruf: `node --test scripts/no-px.test.mjs`, auch aus einem anderen Arbeitsverzeichnis; Teil von `npm run -s test:unit`. Keine Allowlist für ungelöste Layoutwerte.

## Tokens

Marc, 04.11.2026: Was tatsächlich global ist, bekommt einen wiederverwendbaren Token. Besitzer ist `:root` in `src/styles/global.css`; lokale Literale bleiben auf eigenständige Geometrie, einmalige Farbnuancen und technische Protokollwerte begrenzt. Eine Konsolidierung ändert weder berechnete Werte noch Selektoren, Prioritäten oder Bewegungsverhalten. Vorhandene Typo-Skala, `--gutter`, `--section` und komponenteneigene Parameter zuerst verwenden.

| Familie | Verwendung |
|---|---|
| `--rgb-text`, `--rgb-ground`, `--rgb-surface`, `--rgb-amber`, weitere `--rgb-*` | Ein Besitzer je RGB-Kanalsatz; bestehende Vollfarben (`--text`, `--head`, `--ground`, `--accent` usw.) bleiben die öffentliche Schnittstelle. Alpha-Farben als `rgb(var(--rgb-text) / 0.42)`, ohne relative Farben oder neue `color-mix()`-Abhängigkeit. Logo- und Textakzent-Palette bleiben verschieden. |
| `--ink-secondary` (0.78), `--ink-subtle` (0.55), `--ink-half` (0.5), `--ink-bright` (0.85), `--ink-prominent` (0.82) | Wiederverwendete Text-Abstufungen mit denselben Kanälen wie `--text`. |
| `--fill-quiet` (0.025), `--fill-soft` (0.035), `--fill-hover` (0.06), `--fill-active` (0.07) | Helle Flächen auf dunklem Grund. |
| `--line-soft` (0.08), `--line` (0.1), `--line-medium` (0.12), `--line-emphasis` (0.18), `--line-bright` (0.22), `--line-strong` (0.24), `--line-bold` (0.3) | Linien mit unveränderten bisherigen Alpha-Stufen. |
| `--overlay-control`, `--overlay-media`, `--overlay-heavy`, `--overlay-panel`, `--overlay-shade`, `--surface-popover`, `--night-*`, `--line-cyan`, `--fill-cyan`, `--line-orchid`, `--shadow-ink/strong/soft` | Wiederkehrende vollständige Overlay-, Farb- und Schattenrollen; genaue Werte stehen ausschließlich am Tokenbesitzer. Transparente Verlaufsenden behalten ihre ursprünglichen RGB-Kanäle. |
| `--dur-*` | Exakte bisherige Dauern: u. a. `control` 0.2s, `color` 0.25s, `standard` 0.3s, `glide` 0.35s, `underline` 0.4s, `reveal` 0.6s, `reveal-move` 0.7s; eigene Tokens für Verzögerung, Staffelung und lange Schleifen. 40ms wird wertgleich zu `--dur-stagger: 0.04s`. |
| `--ease-*` | Benannte Kurven: `glide`, `reveal`, `curtain`, `enter`, `ruler`, `image`, `scene`, `spring`, `panel`; Standardkurven `default`, `ambient`, `out`, `linear`. Die bestehenden lokalen `--glide`-/`--move`-Parameter verweisen auf diese Tokens. |
| `--space-*` | Exakte Abstandsskala in Viertel-rem-Schritten: `--space-1: 0.25rem`, `--space-4: 1rem`, `--space-6: 1.5rem`; Bindestrich als Dezimaltrenner (`--space-1-5: 0.375rem`). Bruchteile erhalten bestehende Zwischenwerte. Negative Abstände verwenden `calc(-1 * var(--space-…))`. Komponentenbreiten und seltene Typo-Varianten bleiben eigenständige Geometrie; keine Rundung auf einen ähnlichen Skalenwert. |
| `--radius-*`, `--radius`, `--shadow-popover` | Identische Radien und der gemeinsame Dropdown-Schatten. Radiusnummern benennen Sechzehntel-rem (`--radius-8: 0.5rem`), `--radius-round: 50%`, `--radius-pill: 62.4375rem`; `--radius` bleibt 1.25rem. |
| `--reveal-offset`, `--reveal-member-offset` | 0.4em für Text-Reveal, 1.5rem für Team-Reveal. em/rem unterscheiden sich bewusst. Der JS-Vertrag `REVEAL_MARGIN` und der zentrale Bewegungsschalter bleiben unverändert. |

**Responsive Verträge:** `src/styles/media.css` besitzt die semantischen `@custom-media`-Definitionen: `--compact` 40em, `--mobile` 43.75em, `--timeline-stacked` 56.25em, `--nav-collapsed` 62.5em, `--nav-expanded` ab 62.5625em, `--grid-stacked` 68.75em, `--grid-expanded` ab 68.8125em und `--small-facts` 37.5em. Alle Maximalgrenzen sind inklusiv; die bisherigen Min-/Max-Paare werden nicht zu `not` umformuliert. Andere, komponentenspezifische Grenzen bleiben lokal.

Astro/Vite verwendet PostCSS; das bereits transitiv installierte Lightning CSS allein schaltet keine Custom-Media-Verarbeitung ein. `scripts/css-media.mjs` bildet deshalb die benötigte Teilmenge (eindeutiger Name, eine einzelne em-Grenze) als kleinen PostCSS-Plugin auf normale Media Queries ab. `astro.config.mjs` aktiviert ihn für globale und Astro-scoped Styles. Keine neue Abhängigkeit, kein Compilerwechsel, kein natives Custom-Media-Erfordernis in Safari 18. Unbekannte Namen und ungültige Definitionen brechen den Build; die Definitionsdatei ist eine beobachtete Build-Abhängigkeit. JS/HTML-Medienabfragen behalten ihren eigenen API-Vertrag; der Video-Wächter vergleicht die aufgelöste CSS-Grenze mit `VIDEO_MOBILE_QUERY`.

**Wächter und Ausnahmen:** `scripts/css-tokens.test.mjs` verbietet Marken-RGB-/Hex-Kopien in CSS und Astro-Styles sowie wiederholte Dauern und Easing außerhalb des Tokenbesitzers (ms/s werden normalisiert). Die kurze, gezählte SVG-Allowlist umfasst nur die vorhandenen Gradient-Stops, Lichtpunkte und Zonenillustration in `Base.astro`, `References.astro` und `LandingSite.astro`. Canvas-/Paketdaten und Drittbibliotheks-CSS werden nicht umgeschrieben. Einmalige Papier-/Illustrationsfarben bleiben lokal. `0s` ist der sofortige Zustandswechsel; `0.01ms` erhält die End-Ereignisse bei Pause/reduced motion. Diese Protokollkonstanten bleiben auch für den bestehenden Runde-20-Wächter wörtlich stehen.

**Nachweis:** `scripts/css-style-compare.mjs` vergleicht zwei unveränderte statische Builds anhand aller HTML-Dateien des Baseline-Builds, in Chromium und WebKit bei 390/1440 px, normaler und reduzierter Bewegung. Alle Elemente einschließlich `::before`/`::after`, Farben, Hintergründe/Verläufe, Linien, Schatten, Übergänge, Animationen, Deckkraft, Abstände, Radien, Typografie und Geometrie werden exakt verglichen. JS ist für diesen CSS-Vergleich deaktiviert; CSS-Animationen stehen auf demselben Zeitpunkt, Weiterleitungsziele werden separat verglichen. Rohe Unterschiede lassen sich mit `scripts/css-style-equivalence.mjs` durch stabile Nachmessung und Pixelvergleich von Verlaufsnotationen auflösen; aktive Übergänge enden vor der Nachmessung. Ergebnis und bestehende Baseline-Befunde: [CSS-Nachweis](css-tokens-proof/README.md). Layout-Audits laufen zusätzlich mit aktivem JS bei 390/1440/2560 px je Sprache und Engine.

### Abstände der Section-Köpfe (Runde 6, 18.11.2026)

Marc: „We need some way to define einheitliche gaps between headings and body copy … a completely sitewide unified experience, a centrally defined system.“ Vier Rollen, Besitzer `:root` in `global.css`. `SectionHead.astro` setzt die ersten drei für jeden Kopf selbst (Raster mit `row-gap`), in jeder Variante und jeder Einbettung:

| Rolle | Token | Wert | gilt für |
|---|---|---|---|
| Kicker → Überschrift | `--head-gap-kicker` | 0.875rem (14 px) | Kicker im h1/h2/h3 |
| Überschrift → Text, Text → Text | `--head-gap-text` | 1rem (16 px) | Lead-Absätze, Punktelisten und Gesichter im Kopf; erster Absatz eines Fließtexts direkt nach dem Kopf |
| Text → Link/Knöpfe | `--head-gap-cta` | 1.5rem (24 px) | Link- oder Knopfzeile im Kopf (`.actions`, `a.link`, `a.btn` oder ein Absatz, der nur Links enthält) sowie der Link unter Text neben einem Bild |
| Kopf → Werkzeug | `--head-gap-tool` | ab Desktop `clamp(3.5rem, 6.5vw, 6rem)` (56–96 px, ≈ 94 px bei 1440), sonst `--head-gap-content` | Seitenkopf → Werkzeug darunter: Preisseite, Kopf → Konfigurator (Marc, Runde 5/6: dort ausdrücklich mehr Luft). Gesetzt von der Konfigurator-Variante `has-head` (`show-configurator.css`) |
| Kopf → Inhalt | `--head-gap-content` | `clamp(2.25rem, 5vw, 3.5rem)` (36–56 px) | `.sec-head` → Raster/Tabelle/Galerie darunter; in Layouts mit Kopf neben dem Inhalt (Anfrage, FAQ, Sicherheitskarte, Ablauf, Presse, „Im Preis enthalten“) als Zeilenabstand, wenn beides auf schmalen Bildschirmen untereinander rutscht |

**Vertrag am Markup (Audit 18.11.2026, T1):** `SectionHead` trägt `data-section-head` (Variante) und `data-head-next` (Rolle des Abstands zum Block, der dem Kopf folgt: `content` für Standardköpfe, sonst nur gesetzt, wenn die Einbettung einen Block darunter stellt, z. B. TextMedia `text`, Preisseite `tool`). Mit `grouped` stehen Text und Link als ein Block `.head-body` nach der Überschrift, damit ein Layout beide nebeneinanderstellen kann (Nachhaltigkeit breit), ohne Rollen nachzubauen oder Kinder per `:nth-child` zu verteilen. Statisch prüft `scripts/head-gaps.test.mjs` jede Klasse, die ein Aufrufer seinem `SectionHead` mitgibt (aus den Aufrufen abgeleitet, keine Namensliste); im Browser misst `layout-audit.mjs --only=head-gap` jeden `[data-section-head]` einschließlich `contents` und `.head-body` und meldet überlappende Folgeblöcke. Köpfe aus mehreren Teilen (Konfigurator `has-head`: Überschrift, Einleitung, Eckdaten) sind eine Kopfgruppe: die Section nennt mit `data-head-group` ihre Rolle (`tool`), jedes Kopfteil trägt `data-head-part`. Jeder andere Block der Gruppe, dessen nächster darüber endender Nachbar (über alle Spalten, also die Zeile davor) ein Kopfteil ist, beginnt im Abstand dieser Rolle; überlappt das Kopfteil, ist das ein Befund. Die Prüfung kennt keine Konfigurator-Klassen (Audit 2, T1).

**Preisseite (Konfigurator als Seitenanfang):** Der Konfigurator besitzt die Variante `has-head` (Slots `head`, `intro`, `facts`); die Seite liefert nur Inhalte, keine Regeln für sein Raster. Die erste Zeile steht wie auf jeder Seite auf `--hero-top` (`.page-top`), Kopf- und Einleitungsspalte sind oben bündig, darunter folgt das Werkzeug mit `--head-gap-tool`. Endet ein Block, auf den ein eng zugehöriger Abschnitt folgt (Konfigurator → Preisversprechen), nimmt er `--section-tight` (halber Section-Abstand, so hoch wie ein Punktband), der Abschnitt danach setzt nur seinen eigenen Innenabstand; negative Ränder zwischen Sections gibt es nicht, die Farbkante liegt an der Section-Oberkante. Kein `content-visibility` auf der Preisseite: es verschob in WebKit die Sprungziele `#anfrage` und `#preisfragen` (bis 263 px), und ohne es entsteht beim Start bei 4× Drossel kein Long Task (Messung 18.11.2026).

Einbettende Komponenten setzen für ihren Kopf keine eigenen `gap`/`margin`-Werte, sondern nur diese Rollen oder 0 (wenn ein Raster den Abstand schon trägt). Spaltenabstände neben dem Kopf sind keine Kopfrolle und bleiben beim Layout. **Wächter:** `scripts/head-gaps.test.mjs` (statisch, Teil der Unit-Tests) und `node scripts/layout-audit.mjs <url> --only=head-gap,hero-top` (misst jeden sichtbaren Kopf aller Seiten gegen die Tokens, Toleranz 2 px, jede Kopfgruppe gegen ihre Rolle (Preisseite: `--head-gap-tool`) und die erste Zeile gegen `--hero-top`). Farbkanten zwischen Blöcken, auch überlappende, prüft `npm run check:uebergaenge` (`scripts/uebergaenge-paare.test.mjs`).

## Bewegung

**Lebendige Wolke** als Übergang:
- Drohnen fliegen gedimmt auf gekrümmten Bahnen, etwa 10 % funkeln, die Form schaltet beim Ankommen ein
- Statische, leuchtende Zwischenwolken sind verboten

**Kein Einrasten:**
- Übergänge sind an Start und Ziel stetig, also kein Sprung der Position, Punktgröße oder Helligkeit
- Messbar: Verschiebung je Frame ≈ 0 beim Start

**Keine Finten:** keine Ausholbewegung, Gegenbewegung oder Überschwingen. Wächter: `scripts/show-finte.test.mjs`.

**Lichtlauf:**
- Nur zusätzliche Helligkeit, die Form bleibt voll hell
- Startet an der Ankunft vor der Form, blendet weich ein
- Reihenfolge `lightOrder()` (Nächster-Nachbar-Weg, `src/scripts/formation/index.js`), nie die Hilbert-Kurve
- Sparsam: Text, Logos, Linienformen

**Tempo:**
- Übergänge langsam wie in echt (ca. 5 s)
- Logos stehen 5 s, Motive 2 s

**Text als Formation:**
- Immer über FlyingStars' Einstrich-Textplaner (`text-formation.js`, `formwerk`), nie abgetastete Pixelschrift
- Schriftzug „FLYINGSTARS“ mit A ohne Querstrich: Text `'FLYINGSTΛRS'`

**Reduzierte Bewegung und globale Pause** (`html.motion-paused`) werden überall respektiert.

## Himmel

Verbindlich seit 15.11.2026 (Abschluss des Schrift-Labors). Konzept, Bühnenplan und Technik: `docs/himmel.md`. Code: `src/scripts/himmel/`, `src/styles/himmel.css`.

**Maßstab** (Marc, 13.11.2026): „Seamless, tasteful and subtle. Weniger ist mehr.“ Mehr Ideen heißt mehr Vielfalt an verschiedenen Stellen, nicht mehr gleichzeitig an einer.

**Der Schwarm:**
- Ein Schwarm aus 300 Drohnen bildet jedes Bild der Seite. Nichts entsteht, nichts verschwindet. Wechsel folgen den Regeln oben (lebendige Wolke, kein Einrasten, keine Finten)
- Nur echte Formationen: Motive aus dem Katalog (`src/content/catalog-motifs.json`, `public/media/katalog/`), Schrift über `text-formation.js`. Einzige Ausnahme ist die Feuerwerksblüte bei `#warum-drohnen`, parametrisch erzeugt
- Bei `#warum-drohnen` spielt nach der Blüte eine endlos wirkende Show-Folge mit der Engine des Konfigurators: Runde für Runde SPARK (2D, ~100 Drohnen) → HORIZON (3D, dreht sich, ~200) → ODYSSEY (Geschichte, 300), gemischt ohne Wiederholung. Die Eskalation sieht man an Bild und Drohnenzahl, nie an einer Beschriftung (`docs/himmel.md`)
- Zugaben brauchen Luft: Ein Bild steht nur dort, wo es mit 40 px Abstand nichts berührt, was Blicke bindet (`free()`). Ist kein Platz, bleibt die Stelle leer; lieber weglassen. Bei 1440 und 1920 px ansehen
- Keine Beschriftung am Bild: keine Namen, Drohnenzahlen oder Maße
- Funktionale Elemente (Linien, Rahmen, Raster, Icons) werden nie mit Punkten überzogen
- Bewegung startet früh: Der Schwarm fliegt los, sobald die nächste Bühne ins Bild kommt. Niemand wartet vor einer leeren Fläche, besonders am Formular
- Auf schmalen Bildschirmen (unter 900 px) spielt der Schwarm nur an `#warum-drohnen` (eigene Fläche unter dem Text), Preisen und Formular
- Die Seite antwortet: Zeigen auf eine Anlass-Karte oder ein Paket, Eingaben im Formular ändern das Bild; der Mauszeiger verdrängt die Drohnen eines stehenden Bilds, eine Feder holt sie zurück (kein Aufleuchten). Die Zuordnung läuft über stabile Merkmale (Kartenkicker, Link-Ziel, Formularwert), nie über die Position
- Reduzierte Bewegung und Pause: Jede Bühne zeigt ihr Bild, nichts fliegt
- Die Zeichenfläche verankert sich an der Länge des Seitenflusses (`document.body.offsetHeight`), nie an `scrollHeight`: das zählt die eigene Fläche mit. Wurde die Seite beim schnellen Scrollen kürzer, ragte die Fläche sonst bis zu 500 px über den Footer hinaus (Marc, 03.12.2026, in WebKit gemessen 477 px)

**Himmelszeile:** seit Runde 5 (18.11.2026) entfernt (Marc: „bringt erstmal nicht so viel“, der Wechsel von dort zur nächsten Section ruckelte).

**Punktübergänge.** Bei jedem Wechsel der Section-Hintergrundfarbe läuft die farbige Fläche in Punkten über die Kante aus (`public/media/uebergang*.svg`, Generator `tools/himmel/uebergang.mjs`, Regeln in `himmel.css`, Wächter `npm run check:uebergaenge`). Eine neue Fläche mit eigener Hintergrundfarbe kommt in die Liste in `himmel.css`. Gleichfarbige Flächen gehen ohne Linie ineinander über. Farbige Verläufe setzen innerhalb der Fläche ein, damit das Punktband und die Kante dieselbe Grundfarbe haben.

**Schriftstärke der Verlaufsworte** (Runde 7, 19.11.2026; ersetzt den Lichtlauf der H1, Marc: „dieser Glow-Effekt ist einfach not nice at all“): Der markierte Begriff jeder Überschrift (`.grad`) steht zuerst in der dünnsten Stärke der Space Grotesk (300) und wird beim Hineinscrollen einmal in 1,1 s (ease-in-out) in die Stärke seiner Überschrift dicker; die H1 im ersten Bildschirm beginnt beim Laden. Kein Layoutsprung: Space Grotesk ist über die Achse fast gleich breit, den Rest gleicht ein mitlaufender Zeichenabstand aus. Ohne Bewegung (reduced motion, Pause) steht sofort die Endstärke. Kein Schein, kein Einblenden, keine Zerlegung in Buchstaben. Code: `src/scripts/himmel/staerke.ts`, `himmel.css`.

## Komponenten

**Kopfzeile und Links (Runde 20–20c, 04.11.2026):**
- Unterstrich-Effekt: EINE Regel in global.css für alle eigenständigen Textlinks (Hauptnavigation, Footer, Pfeil-Links `.link`, Kartentitel, Team-Namen, Kontaktwege, Brotkrumen; sonst Klasse `.hover-line`). Linie im Logoverlauf, zeichnet sich in 0,4 s von links ein und zieht sich nach rechts zurück, auf derselben Höhe, ohne Versatz und ohne Einblenden. Der aktuelle Menüpunkt behält sie. Grundregel in `:where()`, sonst schlägt ihre Spezifität die Auslöser. Links im Fließtext behalten ihre feste Unterstreichung. Kartentitel: WebKit balanciert Text in einem Inline-Element nicht, deshalb `joinLastWords` im Titel.
- Ganze Karte klickbar (Runde 7, Marc 15.12.2026: „jede Karte mit genau einem Hauptziel … komplett klickbar“): `.clickable-parent` an der Karte, `.card-main` am Hauptlink, `.focus-parent` legt den Tastatur-Fokusrahmen innen an die Karte statt an den Link, `<CardZones />` im Hauptlink bringt den Lichtschein, der dem Zeiger folgt (reines CSS: 3 × 3 Hover-Felder, `:has()` + `@property`, nur Maus/Trackpad, bei reduzierter Bewegung ruhig in der Mitte). Regeln und Verwenderliste im Block „Ganze Karte klickbar“ in global.css. Nicht für Karten mit mehreren gleichwertigen Zielen oder Formularelementen (Paketkarten der Preisseite, Konfigurator, Formular).
- Gleitende Box in Auswahllisten (`.glide-list` + `li.glide-mark`): Standard ist Anchor Positioning (Marc bevorzugt es), Ersatz ohne Anchor-Unterstützung (Safari bis 18) ist der Index-Mechanismus des Konfigurators (`--gi` über `:has()`, transform um Zeilenhöhen). Die Box ist ein echtes Element, weil WebKit an Pseudo-Elementen Übergänge abbricht, sobald `:has()` sie neu berechnet.
- „Anlässe“ und die Sprachwahl öffnen gleich: beim Zeigen und per Fokus (auch Tippen), reines CSS, schließen mit 0,12 s Verzögerung. Die Sprachliste sitzt absolut unter dem Knopf; das frühere Popover mit Anchor Positioning landete in Safari 18 neben dem Knopf.
- Bewegung: ein Schalter. `html.motion-paused` (Pause-Knopf, Startwert aus prefers-reduced-motion, gesetzt vor dem ersten Bild) und prefers-reduced-motion lassen alle CSS-Übergänge und -Animationen sofort enden. Hover-Zustände bleiben sichtbar, nichts bewegt sich. JS-Effekte folgen motion-policy.ts.
- Social-Logos (Footer, WhatsApp): `src/components/brand-icons.ts`, Bootstrap Icons (MIT) bzw. Marcs WhatsApp-SVG, über `<Icon name="…">`.
- Wächter: `scripts/round20-guards.test.mjs`.

**Kontaktdaten:** `src/content/contact.json` besitzt Nummern, E-Mail, Links und beide Anschriften. `CONTACT` in `src/components/people.ts` bleibt die gemeinsame Leseschnittstelle für `contactDetails` (/kontakt/), `ContactWays` und Footer; Anschriften stehen zeilenweise wie auf einem Umschlag. Danke projiziert explizite Kontaktreferenzen. Der Literale-Wächter erlaubt die operative Quelle sowie eigenständige Rechtsfassungen und den bestehenden PoC; ein separater Driftbericht vergleicht die Rechtsfassungen mit den aktuellen Werten.

**Bilder:**
- Beim Scrollen öffnen sie sich von unten (Vorhang wie im Prototyp, `.pre`-Klasse, Startzustand vor dem ersten Bild setzen)
- Bilder mit Interaktion (Anlass-Karten, Referenzen, Team-Porträts, Gesichter an der Anfrage) werden beim Hovern zu Lichtpunkten: Eine organische Welle läuft direkt über das Foto (0,7 s, zurück 0,45 s), danach glüht es ruhig weiter, beim Verlassen zurück zum Foto (`src/scripts/effects/dotimage.js`). Auslöser ist die ganze Karte (`data-dot-host`), nicht nur das Bild
- Abgetastet wird immer eine Kopie der geladenen Datei ohne `srcset`: bei `srcset` meldet `naturalWidth` die Größe geteilt durch die Pixeldichte, `drawImage` schneidet aber in echten Pixeln aus. Mit `naturalWidth` landete ein vergrößerter Ausschnitt auf der Karte (Bug 31.10.)
- Kein Foto-Zoom gleichzeitig
- Auf Touch-Geräten nur der Reveal

**Kundenlogos:**
- Laufband ohne Hover-Effekt, nur bekannte Marken
- Saubere SVGs mit etwas Luft, sonst Live-PNGs
- Optische Größen: breite Wortmarken flacher, Bildmarken höher
- Assets: `public/brand/logos/`

**Presse:**
- „Unsere Shows waren zu sehen in“ mit Logos, ohne Beitragszeile
- Live nur mit schriftlicher Freigabe, sonst fällt die Zeile automatisch auf Text zurück
- Namentlich belegt sind bisher nur ntv und WAZ

**Qualität und Sicherheit:**
- Betriebsgenehmigung des LBA (Signet)
- Schallschutz-Gutachten vom TÜV Nord (Icon, kein TÜV-Zeichen)
- Haftpflicht bis 1,3 Mio. € (Icon)
- Ökostrom von naturstrom (Logo nur nach Freigabe)
- Icons im Verlauf

**Anfrage:**
- Headline oben bündig mit dem Formular
- Darunter Satz, Gesichter der drei Geschäftsführer:innen, Kontaktwege mit Verlaufs-Icons (E-Mail, Telefon, Videocall, WhatsApp)
- Formular in genau zwei Schritten: Schritt 1 „Deine Show“ (Anlass, Ort, Datum oder „noch offen“, Paket, Idee), Schritt 2 „Du“ (Name, E-Mail, Telefon, Firma, Datenschutzhinweis)
- Formular-Runde 5 (Marc, 03.12.2026), Wächter `src/scripts/contact-show.test.mjs`, `tests/inquiry.spec.ts`:
  - **Art der Show** ist Pflicht und steht als Pills an ihrer alten Stelle: 2D, 3D, 3D+, „Weiß ich noch nicht“, ohne „ab N Drohnen“ (die Mindestzahl steht als Platzhalter im Feld Drohnen). Runde 6 (Marc, 03.12.2026): Die Karten mit Formen aus Runde 5 waren „zu chunky“.
  - **Himmel über dem Formular zeigt die Art:** 2D → Ring (100 Punkte, Orange), 3D → Kugel (200, Lila), 3D+ → Torus (300, Cyan), dieselben Figuren, Farben und Drehungen wie auf den Paketkarten (`src/scripts/orb-shapes.js`, gemeinsam mit `site.ts`; Figur, Punktzahl und Farbe stehen am Feld aus `show-packages.json`). „Weiß ich noch nicht“ → der aztekische Drachenkopf aus dem Konfigurator (`scenes/catalog-3d/drache.js`, erst bei dieser Wahl nachgeladen), im Profil auf 160 Punkte ausgedünnt, weil 300 Punkte auf 130 px zu einem Knäuel verschmelzen. Übergang über die lebendige Wolke, keine Beschriftung, reduzierte Bewegung = stehendes Bild. Die letzte Eingabe bestimmt das Bild (Anlass, Art), Ort und Datum gehen vor, solange sie stehen.
  - **Drohnenzahl, Budget, Richtpreis** erscheinen erst nach der Wahl der Art (ohne JS per `:has()`). Mindestzahl und Richtpreis kommen aus denselben Funktionen wie im Konfigurator (`artMin`, `showBudget`, `dronesAfterArtChange`, `commitDrones` in `show-packages.ts`): Drohnenzahl und Budget stehen als Platzhalter im Feld, nicht als Wert, und werden nicht gesendet, solange niemand etwas einträgt. Ein Budget aus einem Link (Festpreis, Preisbox) bleibt ein Wert und rechnet mit, bis es jemand ändert. Der Richtpreis steht als ganzer Satz unter beiden Feldern („Richtpreis für eine 3D Show mit 200 Drohnen: 15.900 € netto, zzgl. Anfahrt.“) statt als allgemeiner Hinweis. Eine getippte Zahl unter der Mindestzahl der Art wird beim Verlassen des Felds angehoben, mit Satz am Feld; 2D ab 400 wird 3D wie am Regler. Der Endpoint lehnt eine Zahl unter der Mindestzahl der Art ab (`INQUIRY_ART_MIN`).
  - **Extras** im ersten Schritt hinter „+ Extras wie Foto & Video oder Indoor“ (sie ändern den Richtpreis, Schritt 2 ist „Ihr“). `film` heißt überall „Foto & Video“ wie im Konfigurator (`preise.up.film`), nicht „Rohaufnahmen“ und nicht „Aftermovie“: geliefert werden Rohaufnahmen, kein geschnittener Film. Unter dem Richtpreis-Satz je eine Zeile, was die Extras beitragen („Inklusive 900 € für Foto & Video.“, „Indoor-Shows beginnen bei 15.000 €.“, „Nach Aufwand dazu: Behördensupport, Flughafennähe.“; `extrasBreakdown` neben `showBudget` in `show-packages.ts`); an den Pills selbst stehen keine Preise. Vorbelegte Extras sind offen und sichtbar, auch bevor eine Art gewählt ist. Ein eigenes Logo im Formular gibt es weiterhin nur über den Konfigurator.
  - **Datum:** Auf Geräten mit Maus öffnet ein Klick ins Feld oder der Kalender-Knopf einen eigenen Kalender (`date-calendar.ts`, Muster „Date Picker Dialog“ der ARIA Authoring Practices, erst beim Öffnen geladen): Pfeile, Pos1/Ende, Bild auf/ab (mit Umschalt je Jahr), Eingabe wählt, Escape schließt, vergangene Tage gesperrt, Monats- und Wochentagsnamen über `Intl`. Die Tage sind Kreise mit fester Seitenlänge (`.cal-day`, `aspect-ratio: 1`); die Tabellenzelle ist breiter als hoch und trägt nur Gitterrolle und Fokus (Runde 6, vorher Ellipsen). Das native Feld (`type=date`) bleibt Wert, Prüfung, Tastatureingabe und Weg ohne JS.
    **Runde 5 (Marc, 15.12.2026):**
    - *Höhe:* so viele Zeilen wie der Monat Wochen hat (Februar 2027 vier, Mai 2027 sechs), keine Leerzeilen bis sechs mehr. Die Höhe gleitet beim Wechsel (240 ms, `resize` in `date-calendar.ts`, ohne Rollbalken währenddessen); der Kalender ist auf Handy und Desktop ein Popover unter dem Feld, also bleibt der Kopf mit den Pfeilen stehen, nur die Unterkante wandert, und das Formular darunter verschiebt sich nicht. Reduzierte oder pausierte Bewegung: Sprung ohne Gleiten.
    - *Wischen:* waagrecht im Raster = Monat vor/zurück (Schwelle 40 px, Pointer Events, nur Finger/Stift). `.cal-grid` hat `touch-action: pan-y pinch-zoom`, senkrechtes Scrollen und Pinch-Zoom bleiben beim Browser, Doppeltipp-Zoom bleibt aus. Das Raster folgt dem Finger bis 18 px, der neue Monat gleitet aus der Wischrichtung herein; der Tipp am Ende einer Geste wählt keinen Tag.
    - *Kein System-Datumsdialog auf iOS:* Ursache war der zweite Tipp: der Kalender schloss und gab den Fokus ans `type=date`-Feld zurück, und ein fokussiertes Datumsfeld öffnet auf iOS den eigenen Dialog (`preventDefault` auf `click` verhindert das nicht). Jetzt fängt `touchend` auf Feld und Label den Tipp ab (kein Fokus, kein Klick) und schaltet den Kalender; Schließen per Finger oder Maus gibt den Fokus nicht ans Feld zurück, per Tastatur schon. Typ, Wert, Prüfung und Versandformat bleiben unverändert.
    - *Lage:* Desktop mittig zum Feld statt rechtsbündig, Handy mittig im Bildschirm; beides in Fenster (1rem Rand) und Formularfläche geklemmt (`fit`, gesetzt über `--cal-x`/`--cal-w`).
    - *Saison-Aufpreis:* für den gewählten Termin, nur im Monat des Termins: leises Label „Saison-Aufpreis“ und der Betrag als **dieselbe Pill wie der aufsteigende Kassen-Betrag** (Klasse `.price-delta is-up`, Nachjustierung 15.12.2026: Einheitlichkeit). Die Kalender-Pill trägt zusätzlich nur `is-static` (im Fluss, ohne Aufsteigen, auch bei reduzierter Bewegung sichtbar); sie wechselt im selben Moment, in dem über dem Tag die Änderung aufsteigt (+800 € aufsteigend → feste Pill +800 €; Sa → Do: −400 € steigt auf, die Pill zeigt +400 €), (seit Runde 6 mit Neurechnen-Moment, s. u.). Nebensaison: dieselbe Pill mit „+0 €“ (Marc 15.12.2026, statt eines eigenen Satzes). Immer eine eigene Zeile direkt unter dem Raster (Marc 15.12.2026: in den freien Zellen der letzten Wochenzeile war es zu eng); seit Runde 6 linksbündig, Luft oben `--space-4`, unten `--space-2`, und beim Ändern zählt und leuchtet die Pill wie der Preis. Der Kalender wächst um diese Zeile, sobald im Monat des Termins ein Tag gewählt ist, unterhalb des Tipps und gleitend; ein anderer Tag im selben Monat ändert die Höhe nicht. Der Kassen-Betrag über dem Tag bleibt.
    - *Legende:* Zeile 1 die Saison des Monats (Nebensaison als Wort ohne Zeichen, weil sie im Raster unmarkiert ist; April–Oktober die beiden Hochsaison-Stufen; Dezember Nebensaison und Silvester), Zeile 2 der Frühbucher-Punkt „−10 % Frühbucher-Rabatt“, nur in Monaten mit Frühbucher-Tagen. Die Punkte stehen auch unter 150 Drohnen; dann sagt die Legende „… ab 150 Drohnen“ (Werte aus `price-model.json`). Abstand der Legendenzeilen `--space-2` (Marc hatte 0,5rem per DevTools gesetzt). Ohne `tabular-nums`, sonst setzt die Schrift den Bindestrich in Ziffernbreite.
    - *Zeile unter dem Feld:* kein Dauersatz mehr; nur wenn der gewählte Termin die Frühbucher-Frist erfüllt: „−10 % Frühbucher-Rabatt für diesen Termin“ (ab 150 Drohnen, Textfarbe) oder „Ab 150 Drohnen gilt für diesen Termin 10 % Frühbucher-Rabatt.“ (grau), immer mit Info-Icon, nie Orange. Ohne JavaScript steht die Bedingung als Satz in einem `noscript`.
    - Prüfen: `node --test src/scripts/calendar-model.test.mjs` (Zeilen, Lage des Aufpreises, Legende, Zeile unter dem Feld) und in `tests/formular-runde-6.spec.ts` die Gruppe „Kalender“ (Höhe/Gleiten/Lage bei 390 und 1440 px, reduzierte Bewegung, Aufpreis in Juni/Februar/Oktober 2027, Wischen per CDP-Touch, Tippen ohne Feldfokus).
  - **Runde 6 (Marc, 15.12.2026): Schritt für Schritt.** Nach Anlass, Ort und Datum erscheint zuerst nur die Drohnenzahl mit Preis; Design-Mitsprache, Extras und Logo-Anhang gleiten erst auf, wenn eine Zahl festgelegt ist (getippt, gestept, mit Enter bestätigt oder von außen gekommen, nicht der Platzhalter). Dasselbe Muster wie der Bereich darum (`step1-gate.ts`, Klasse `.step1-more`, verschachtelt als `[data-step1-rest]`); die Zustandsregeln binden in `InquiryFormStyles.astro` über Kind-Kombinatoren an den eigenen Bereich, sonst öffnete der äußere den inneren mit. Alles erscheint unter dem Tipp-Punkt, oberhalb bewegt sich nichts; Fokus bleibt im Feld, eine höfliche Ansage meldet den neuen Abschnitt. Der Weiter-Knopf bleibt sichtbar (Drohnenzahl ist keine Pflicht). Unter den Stufen steht der Satz der gewählten Stufe aus der Paketkarte (`preise.tier.<id>.tag`), alle drei in einer Rasterzelle (Höhe der längsten), Hinweisfarbe. Info-Icons in Hinweiszeilen: mittig zur ersten Zeile über `calc((1lh − 1.2em) / 2)`. Saison-Aufpreis im Kalender linksbündig (`--space-4`/`--space-2`), beim Ändern derselbe Neurechnen-Moment wie der Preis (`recalcPulse` + `counter` in `count-to.js`). Spinbutton bei leerem Feld zählt vom Platzhalter (`drones-step.mjs`). Prüfen: `src/scripts/formular-r6.test.mjs`, `tests/formular-runde-6.spec.ts -g "Runde 6b"`; Einzelheiten in `docs/preise-termin-und-paket.md`.
  - **Runde 7 (Marc, 15.12.2026): Kalender.** *Nebensaison* hat jetzt ein Zeichen: gestrichelter Kreis (gestrichelt = „kein Aufschlag“) in der Legende und an jedem wählbaren Nebensaison-Tag, 1 px innen wie die Hochsaison-Kontur, einfarbig in Textfarbe (Deckkraft 0,4, Striche 3,5:1), gezeichnet als `repeating-conic-gradient` mit Ringmaske am `::before` des Tags (gleiche Strichzahl in Chromium und WebKit); gesperrte Tage blass ohne Kreis, der gewählte ohne Kranz. Die Legende zeigt damit jede Stufe mit Zeichen (`stageMark`). *Kalender-Fuß:* unter „Saison-Aufpreis [+800 €]“ die Zeile „Frühbucher-Rabatt [−10 %]“, nur wenn der Rabatt für den Termin gilt (`calendarFoot`); Pill `.price-delta is-static is-down` wie der aufsteigende Rabatt-Betrag, derselbe Neurechnen-Moment. Beide Zeilen in einem zweispaltigen Raster (Label | Pill), Pills auf einer Kante; der Kalender wächst gleitend unterhalb des Tipps. *Zeile unter dem Feld:* der angewandte Rabatt steht dort nicht mehr (doppelt zum Chip am Preis), nur noch der Satz zur 150er-Grenze. Prüfen: `calendar-model.test.mjs`, `contact-show.test.mjs`, `tests/formular-runde-6.spec.ts -g Kalender`; Einzelheiten in `docs/preise-termin-und-paket.md`.
  - **Nach dem Versand** steht bis zur Danke-Seite nur noch die Bestätigung (Haken im Verlauf, „Gleich geht es weiter zur Bestätigung“, Link „Jetzt weiter“, Fortschrittslinie über die Wartezeit von 2,4 s für Himmel-Gruß und Conversion-Meldung). Zurück aus dem Verlauf zeigt wieder das Formular.

**Team:** große Porträts mit Vorhang-Reveal und Lichtpunkt-Hover. Startseite seit Runde 14 als Collage (`layout: collage`, siehe „Startseite: Nachhaltigkeit kompakt, Team als Collage“).

**FAQ:**
- Gruppen: Planung und Ablauf, Ort und Genehmigung, Sicherheit, Wetter und Umwelt, Kosten, Indoor
- Abschluss: „Eure Frage ist nicht dabei?“ mit Anrufen/Schreiben und Foto der drei

**Vergleich** Drohne/Feuerwerk/Laser bleibt farbig, die Drohnen-Spalte ist hervorgehoben.

**Nummerierte Schritte:** kleine Nummer „01“ in Orange über dem Titel wie im Prototyp, keine Verlaufskreise (Marc 31.10.: „over the top“). Kennzahlen-Raster tragen keine Nummern.

**Ablauf auf der Startseite** (`tempo`, `Tempo.astro`): Zeitstrahl in Zahlen statt Prozessschritten, wie schnell es gehen kann (48 h Antwort, Express in 1–2 Wochen, ideal 1–2 Monate, 3 h Aufbau), darunter Kennzahlen.

**Anlass-Karten:** Kicker = Zielgruppe in Orange, Titel = Nutzen. Bei mehr als vier Karten ein Slider: vier sichtbar, der Rest läuft bis an den Fensterrand und blendet aus; Saisonkarten (`season`, z. B. Silvester im November/Dezember) rücken nach vorn. Keine Karte nur zum Auffüllen des Rasters.

**Paket-Kurzfassung (gleiche Karte überall, wo sie erscheint; seit Runde 14, 21.11.2026, zeigen Startseite und Anlass-Seiten keine Paketkarten mehr, nur die Preisseite. Moritz: Fokus auf den Konfigurator; die Preiskarte `landingPrice` mit einem Paket bleibt auf Hochzeit und Indoor. Wächter `scripts/runde14-inhalte.test.mjs`):** Name klein in der Paketfarbe als Kennung, darunter mit Abstand der Preis als größtes Element, dann die Stilzeile. Nach einer Trennlinie die Drohnenzahl als eigene Gruppe in der Paketfarbe („100 bis 150 Drohnen“, „ab 200 Drohnen“, „ab 300 Drohnen“, `dronesLine()` in package-details.ts), mit Abstand darunter 3 Kernpunkte (`PACKAGE_POINTS`, eine Seite kann eigene setzen). HORIZON trägt das Badge „Bestseller“. Hover: die Karte hebt sich, kein Pfeil. Klick wählt das Paket im Formular vor; im Formular ist sonst nichts vorausgewählt.

**CTA-Kästen:** schmal (max. 860 px), zentriert, Verlaufsrand, Gesichter oben bei allem, was zur Anfrage führt (`.promise`). Genau ein Knopf (die Anfrage), keine Zweitknöpfe, kein Kicker (Marc, 01.11.2026). Das Schema von `cta`, `landingCta` und `landingPrice` kennt deshalb kein `secondary` und `cta`/`landingCta` keinen `kicker` mehr.

**Icon-Kacheln** (`landingBento`, Extras, überall): großes Icon (36 px), Überschrift, Text. Keine Zeile neben oder über dem Icon (Marc, 01.11.2026: „überall keine Eyebrow-Heading und größere Icons“). Was früher Zeile + Kennzahl war, steht in der Überschrift („Bis Windstärke 5“, „40 % Anzahlung“). Das Schema der Bento-Kacheln ist `{ icon, title, text }` mit `.strict()`, `label`/`value` brechen den Build. Die kleine Zeile gibt es nur noch auf der Bildkachel (z. B. Kund:innen über dem Foto). Kennzahl-Raster ohne Icon (`metrics`, „In Zahlen“) behalten ihre Beschriftung, dort ist sie die Bedeutung der Zahl.

**Extras (Preisseite):** offenes Raster ohne Kartenfläche, nur Haarlinien zwischen den Zellen. Die ganze Zelle ist klickbar und schaltet ein Kontrollkästchen; gewählt bekommt sie eine leichte Orange-Fläche, ein gefülltes Kästchen mit Leuchten und „In der Anfrage“ (Platz dafür ist immer reserviert, nichts springt). Ab der ersten Auswahl klebt unten eine Leiste mit der Auswahl und „Show mit diesen Extras anfragen“ → `/drohnenshow-preise/?extras=<id>,…#anfrage` (seit 17.11. steht das Formular auf der Preisseite); das Formular blendet dann das Feld „Extras“ ein und belegt es vor (sonst bleibt es verborgen, damit Schritt 1 kurz bleibt). Indoor setzt zusätzlich den Anlass. Der Knopf des Konfigurators nimmt gewählte Extras mit. `src/components/pricing/Extras.astro`, Test `tests/pricing.spec.ts` („Gewählte Extras …“).

**Referenzen mit Video:** Karten mit Showvideo zeigen das Video wie im Prototyp: die erste Karte spielt, sobald sie im Bild ist, die anderen beim Zeigen auf die Karte (Touch: im Bild). Kein Lichtpunkt-Hover auf Videokarten.

**Hero:** Showreel rechts, nach links weich ins Schwarz ausgeblendet (`.hero.side`; `?hero=voll` zeigt die vollflächige Fassung), Showreel läuft stumm im Hintergrund (ab 701 px, nicht bei reduzierter Bewegung, Pause oder Datensparmodus), sonst steht das Standbild. Kein Knopf „Showreel ansehen“ (Marc, 01.11.2026: „brauchen wir nicht“). Die Überschrift hat einen weichen dunklen Schatten (`filter: drop-shadow`, nicht `text-shadow`, das die Verlaufs- und Konturschrift abdunkeln würde), damit sie vor hellen Videostellen lesbar bleibt. Dieselbe Mechanik (Split, Ausblendung, stummes Video, Schatten) hat der Kopf der Referenz-Einzelseiten (`.c-hero`, Marc 01.11.2026); dort ist der Titel kleiner (max. 7rem) und passt in die linke Hälfte. Skript für beide: `src/scripts/hero-reel.ts`. Kicker „Drohnenshows seit 2022 · DE · AT · CH · Benelux“.

**Presse und Qualität:** weiter unten (nach dem Ablauf). Logos von LBA, EASA und naturstrom tragen; TÜV-Gutachten und Haftpflicht stehen klein als Textzeile darunter (`secondary: true`).

**404:** Chopper, der Bürohund, fliegt als Drohnenformation mit Propellermütze (`src/components/Chopper404.astro`). Er wendet per lebendiger Wolke und fliegt nie rückwärts.

**Konfigurator:**
- Details in `docs/show-konfigurator.md`
- Steht direkt oben auf der Preisseite (`ShowConfigurator.astro`, Anker `#konfigurator`); `/show-konfigurator/` leitet dorthin weiter
- Seit Moritz' Preistext (17.11.2026) ohne Paketwahl: „Individuelles Paket“ mit freiem Preis, Paketkarten darunter als feste Startpunkte („X anpassen“) mit Festpreis bis zur ersten Änderung; Regler ohne Paketfarben. Details in `docs/show-konfigurator.md`
- Startseite: minimal interaktiver Teaser (`ConfiguratorTeaser.astro`) statt Text-Banner, damit man sofort sieht, warum der Konfigurator interessant ist
- Logo-Upload und eigener Text gehören dorthin
- Hinweis am Upload: „Lade nur Logos hoch, die du verwenden darfst, zum Beispiel dein eigenes. Die Datei bleibt in deinem Browser: Wir speichern und übertragen sie nicht.“

## Neue Texte in bestehende Komponenten (16.11.2026)

Marc nach dem Umbau auf Moritz' Texte: „Why did you strip out the whole personality of the original design? … mehr Variation im Layout.“ Regeln:
- Moritz liefert Reihenfolge, Überschriften und Wortlaut; das Layout je Abschnitt kommt vom Prototyp. Kein Abschnitt ist ein nackter Textblock oder eine Schrittliste ohne Icon, Zahl oder Bild, wenn eine reichere Komponente passt.
- Rhythmus: keine zwei aufeinanderfolgenden Abschnitte mit demselben Aufbau. `surface: alt | plain` an `steps`, `tempo`, `landingFlow`, `landingBento` steuert die Fläche, damit Moritz' Reihenfolge nicht zwei helle Flächen nebeneinander erzwingt.
- Verlaufsworte: je Seite mehrere Schlagzeilen mit einem `*Begriff*`, nie zwei in einer Zeile. Die Nachhaltigkeits-Section wertet `*…*` je Zeile aus (markierte Zeile im Verlauf, weitere Zeilen als Kontur).
- Optionale Felder dafür: `steps[].icon` (Icon-Raster statt Liste, Text dann optional; bei sieben Punkten füllt `cta` die achte Zelle), `landingTeaser.packages/note/more` (Paketkarten unter dem Konfigurator-Teaser, `[data-pick-paket]` für den Himmel; seit Runde 14 auf keiner Seite genutzt, ohne Pakete steht `more` allein unter dem Teaser), `landingSite.points/cta/quality` (Punkte mit Haken, Zulassungen als Logo-Reihe), `sustainability.image/cta`, `textMedia.headAbove`, `landingBento.items[].subtitle`, `comparison.cta`, `landingPrice.cta`. Section-Köpfe trennen mehrere Absätze an Leerzeilen.

## Bewusst nicht (mehr)

- Drei Titelschnitte (voll/Kontur/Verlauf) als AI-Tell
- Meilensteine als wachsender Schwarm („wirkt cheap“): Meilensteine als ruhige Timeline
- Interaktive 3D-Demos
- Hubot Sans und Geologica
- Lichtlauf (Schein Buchstabe für Buchstabe) über die H1, Runde 7 entfernt: Marc mag den Glow nicht, und die Buchstaben-Spans machten in den Fallstudien jeden zweiten Buchstaben kurz zur Kontur
- Pixelschriften (Geist Pixel, „FS Pixel Weich“), Auftritte an H2, Bedienleiste und URL-Schalter des Schrift-Labors
- Musterschicht aus Punktlinien, Startfeld-Ecken und Wolken hinter Kästen (Schrift-Labor Runde 1: „Tapete“)
- Hover-Lupe mit Drohnen
- Scrollstory nur gezielt: Nachhaltigkeit auf der Nachhaltigkeitsseite, einmal Über uns nach persönlicher Vorstellung und frühem CTA. Auf der Startseite seit Runde 14 (21.11.2026) keine Scrollstory mehr (Moritz: Nachhaltigkeit erwähnen, aber nicht so viel Raum); ihre Figuren leben dort als Drohnen-Bühne weiter
- Rechter Fülltext, Microcopy, die nur wiederholt, was man sieht (Eyebrows sind seit 31.10. wieder Pflicht, siehe Section-Köpfe)
- Verlaufskreise um Schrittnummern, bunte Verlaufs-Icons
- Kundenlogos als Drohnenformation

## Leistung

- Seiten im Build schlank halten: Probe-Seite 362 KB inklusive Bilder, JavaScript im zweistelligen KB-Bereich
- Effekte starten erst kurz vor Sichtbarkeit
- Rechnen im Web Worker (`shape-worker.js`)
- Zeichnen mit vorgerenderten Lichtern
- Pixeldichte 1,5 (Bild-Hover 1×)
- Messwerte: `performance-befund.md` im Kundenordner
- CSS je Route (18.11.2026, Audit P3): Jede Routenart hat eine eigene Datei unter `src/pages/` (`[...slug]` Inhaltsseiten, `[...pricing]`, `[...blog]`, `[...post]`, `[...case]`, `[...notfound]`; Pfade aus `src/i18n/static-paths.ts`), damit Astro je Art ein eigenes CSS-Bündel baut. Nach dem Build behält jede Seite aus den Komponenten-Bündeln nur die Regeln der Komponenten, die sie rendert (`scripts/route-css.mjs`, Integration in `astro.config.mjs`; Regeln mit Astro-Scoping `[data-astro-cid-…]`, deren Attribut im HTML fehlt, können nie greifen). Folge für neue Komponenten: Stile als gescopter `<style>` an der Komponente; `:global`/`is:global` und global.css laden auf jeder Seite der Routenart. Der Zuschnitt schreibt jeden `<link>` auf ein Bündel an seinem eigenen Tag um (Stylesheet und Preload gemeinsam), löscht ein Bündel erst, wenn keine Seite und kein Skript es mehr nennt, und lässt leere benannte `@layer`-Blöcke als `@layer name;` stehen, damit die Ebenenreihenfolge bleibt. Danach prüft er am gebauten Ergebnis, dass jede CSS-Referenz auf eine vorhandene Datei zeigt und das Basis-Stylesheet (global.css, erkannt an `--head-gap-text:`) auf jeder Seite das erste ist; sonst bricht der Build ab (Audit 2, N3; `scripts/route-css.test.mjs`). Ein normaler CSS-Import aus einer Komponente (auch `?inline`) kann Vites Bündelreihenfolge verschieben, darum teilen Komponenten Stile über eine Stilkomponente mit `<style is:global>` (Beispiel `InquiryFormStyles.astro`) oder über `?inline` nur dort, wo der Wächter grün bleibt (Konfigurator).
- Budget für den mobilen Erstaufruf von Start- und Preisseite in `npm run perf:start`: LCP ≤ 2,5 s im Handy-Profil, blockierendes CSS ≤ 165 kB roh / 33 kB Brotli.
- Videos: öffentlich nur die freigegebenen Hero-Renditions aus `src/data/hero-video.json`; Labor-Encodes liegen in `archive/video-lab/` und gehen nicht in den Build.

## Prüfung

- Seiten-Gates `tests/a11y.spec.ts`, `tests/html.spec.ts`, `tests/network-allowlist.spec.ts` grün auf allen Routen (Desktop und Mobil)
- Chromium und WebKit ohne Konsolenfehler und ohne horizontalen Überlauf bei 390 und 1440 px
- `npx astro check` ohne Fehler
- `npm run audit:layout` ohne Befunde (Dev-Server oder `astro preview` als Ziel)
- Zwischenspeicher der Inhalte: `npm run dev` löscht `.astro/data-store.json` bei jedem Start (seit 02.11.2026). Astro erkennt Schemaänderungen nur am Inhalt von `content.config.ts`; ein Server, der YAML mit dem alten Schema eingelesen hat, hinterlässt sonst Einträge, die der nächste Start ungeprüft weiterverwendet (01. und 02.11.2026: leere Kachel-Überschriften, weil `title` vom alten Schema verworfen worden war). Nach einer Schemaänderung bei laufendem Server: Server neu starten

## Touch: kein Doppeltipp-Zoom auf Bedienelementen (Runde 4b, 14.12.2026)

- Marc (iPhone): „Generell sollte bei ALLEN interaktiven Elementen der Double-Tap NICHT zum Zoom führen.“ Safari zoomte bei schnellem
  Tippen auf Kalenderpfeile und die ‹ › der Konfigurator-Bühne; die Pills fielen nicht auf, weil dort selten zweimal auf dieselbe
  Stelle getippt wird. Es gab vorher keine Regel.
- Eine Regel in `global.css` (`:where(a[href], button, input, label, [role=…], [tabindex], td[data-iso], .cal, …) { touch-action:
  manipulation }`): Wischen und Pinch-Zoom bleiben, nur der Doppeltipp-Zoom fällt weg. touch-action wird nicht vererbt, wirkt
  aber über die Vorfahren, ein Tipp auf das SVG im Knopf zählt also mit. Speziellere Werte (`none` an der Szenen-Spur, `pan-y`
  an Leinwänden, `pan-y pinch-zoom` an der Standortkarte) schließen den Doppeltipp-Zoom ebenfalls aus und bleiben.
- Kein `user-scalable=no`/`maximum-scale` im Viewport (Barrierefreiheit).
- Wächter `tests/double-tap-zoom.spec.ts` (Projekte mobile, mobile-webkit): sammelt auf Startseite, Preisseite und Kontakt mit
  offenem Kalender jedes sichtbare interaktive Element (Tags, Rollen, tabindex, alles mit Zeiger-Cursor) und prüft am Element
  und am per `elementFromPoint` getroffenen Ziel, dass bis zum nächsten Scroll-Container ein Wert ≠ auto steht. Neue
  Komponenten sind damit automatisch erfasst.

## Gemeinsame Komponentenbesitzer, Konsolidierung 02.11.2026

- `content/package-details.ts`: stabile Leistungs-IDs in `SERVICES`, daraus Kurzpunkte, Kartengruppen, Immer inklusive und Vergleich. Redaktionelle Fassungen sind Felder derselben Leistung. Preise, Mengen und Farben bleiben in `show-packages.ts`.
- `PackageCard.astro`: einzige Paketkarte, `summary` und `detailed`; `Packages` und `Pricing` sind Adapter. Freie Angebote ohne Paket-ID verwenden `pricing/OfferCard.astro`.
- Guard: `scripts/consolidation.test.mjs` prüft Projektionen in allen Sprachen und den Kartenbesitzer.
- Vergleiche: geltender Vertrag oben unter „Vergleiche auf dem Handy“ (`ComparisonMatrix.astro`, Aufrufer `sections/Comparison.astro` und `Sustainability.astro`, `ComparisonCell.astro` je Zelle). Die Zuständigkeitstabelle ist seit dem 17.11.2026 nicht mehr auf der Website (siehe „Magie vor Technik“); der `responsibility`-Zweig von `ComparisonCell` hat derzeit keinen Aufrufer.
- `scripts/motion-policy.ts` liest globale Pause, reduzierte Bewegung, Sichtbarkeit und Save-Data. `video-controller.ts` besitzt Quellenladen und asynchrone Wiedergabe für `ambient`, `manual`, `hover`. Hero-Reel, LandingHero und ProjectCard setzen nur Startart und Darstellung. Explizites manuelles Play darf reduzierte Bewegung/Save-Data überstimmen, globale Pause und Hintergrund-Tab nie. Einmal gespielte Ambient-Filme behalten ihr Standbild.
- `global.css` behält pro Selektor/Eigenschaft und Media-/Supports-Kontext genau eine wirksame Vorgabe. Frühere, immer überstimmte Deklarationen und nachweislich unbenutzte Karten-, Inklusive-, Timeline-, FAQ-Abschluss-, Referenzfilter- und Sprachwahlregeln entfallen. Responsive Varianten und der `vh`/`svh`-Fallback bleiben ausdrücklich erhalten. CTA ist Grid, die alten Flex-Verteilungsvorgaben entfallen. Rec respektiert reduced motion auch nach der letzten Basisregel.
- `.chips` besitzt Auswahl, Hover und Tastaturfokus für Anfrage, Referenzfilter und Textstile. Varianten setzen nur Größen-/Farbvariablen, Filter ergänzt Scrolling/Zähler. `.native-select` besitzt Pfeil und Optionsliste aller aktiven nativen Selects. Layout und Typografie bleiben beim Formular. Alte `.field`-Inputregeln entfallen, sie dürfen keine Radios oder Checkboxen überformen.
- `FactList.astro` besitzt alle redaktionellen dt/dd-Paare in Metrics, Tempo, Cases, LandingHero/Stories/Spotlight, Nachhaltigkeit und FlightHero. `styles/facts.css` besitzt die benannten Darstellungsvarianten, einschließlich Scrolly und Count-up. Unbekannte Werte werden nicht in Null umgewandelt. Vier Metrics-Zellen haben drei innere Trennlinien.
- `ProcessList.astro` besitzt Listenschiene, Einträge und Nummerierung für Steps, Timeline, LandingFlow und MetroLine. `lib/lists.ts` vergibt Farben über dieselbe Markenpalette für beliebig viele Einträge und erkennt wiederholte Jahre. MetroLine behält Express-Abzweig und Gestaltung. Steps verwendet die tatsächliche Eintragszahl als Spaltenzahl, keine feste Fünferannahme. Story und Punktbild haben getrennte Datenattribute; die Case-Story fragt ausschließlich in `.c-story` ab.
- `ImageFrame.astro` besitzt das Einzelbild mit Leuchtpunkt-Unterlage (DotField + Vorhang + Picture) für Seitenkopf und TextMedia; Aufrufer setzen nur Bildmaß, Ladepriorität und Layoutklasse. `PressItem.astro` besitzt den Presse-Eintrag (Logo nur mit Freigabe, sonst Name; Link oder Text mit Quellen-Notiz) für Pressezeile (`layout="inline"`) und Presseraster (`layout="cell"`) der LogoBar, einschließlich Logo-Filter, Namensschrift und Hover. Die Listen setzen nur Kontextwerte (`--press-max`, `--press-opacity`, `--press-name-size`, `--press-name-tracking`). Einfarbige Fremdlogos (Presse, Qualität und Sicherheit, Footer) sind seit 21.11.2026 echte Dateien statt CSS-Filter: `LocalImage mono` bzw. `mono="knock"` zeigt `/brand/logos/mono/<name>[--knock].svg|png`, beim Build aus dem Original in `public/brand/logos/` abgeleitet (`src/lib/mono-logo.mjs`, Routen `src/pages/brand/logos/mono/`). Grund: Safari 26 wendet `filter: brightness(0) invert(1)` auf Bildern nicht zuverlässig an, auf Marcs iPhone standen die Logos in Originalfarben. `knock` spart helle Flächen aus (ZDF, ntv). Kundenlogos im Laufband liegen schon als weiße Dateien vor. Ein Unit-Test (`scripts/mono-logo.test.mjs`) verbietet Logo-Filter in Komponenten und Stilen.
- CSS-Dauerschleifen (Logo-Laufband, Aufnahmepunkt) tragen `data-loop`; `scripts/css-loop.ts` setzt `data-running` aus Sichtbarkeit und `motion-policy`, die Animation liest `animation-play-state: var(--loop-play, running)`. Test: `tests/css-loops.spec.ts`.
- `SectionHead.astro` rendert alle regulären Section-Köpfe, auch FAQ, Anfrage, TextMedia, Konfigurator und Case-Abschnitte. `default` hat den normalen Section-Abstand, `embedded` behält das Fachlayout, `contents` die bestehende Grid-/Flex-Anordnung, `display` die große Nachhaltigkeitsüberschrift. H1-Hero- und Artikelköpfe bleiben Fachkomponenten. Nachhaltigkeits-Einleitung steht entsprechend der Kopfregel unter der Überschrift.
- `IconFeature.astro` rendert Icon/zulässiges Logo, echte Überschrift und Text für Safeguards, Umweltpfeiler, Qualität, Included, Bento und Extras. Normale Icons sind 36 px, kompakte Belege 18 px. Die Logo-Freigabe bleibt bei LogoBar; Extra-Auswahl und Preis bleiben Slots des Fachadapters.
- `MediaCard.astro` besitzt Medienrahmen, Badge, Metazeile, Titel und Hover-Ziel in ProjectCard, PostCard, LandingStories, Occasions und Referenz-Platzhaltern. `styles/media-card.css` besitzt deren benannte Varianten. Verlinkte Karten verbieten einen zweiten Aktionslink-Slot.
- `MediaFrame.astro` besitzt die vier Aufnahme-Ecken, `content` für FlightHero und `inset` für LandingHero, `none` für Rahmen ohne Ecken. Positionen nutzen Insets und Armlänge; Video-Policy bleibt im Controller.

### Was in global.css bleibt (Audit 2, C2, 18.11.2026)

Komponentenstile stehen an ihrer Komponente: Seitenkopf (`Hero.astro`), Text mit Bild (`TextMedia.astro`), 404 (`Chopper404.astro`), Kontaktwege (`ContactWays.astro`) gescopt; Gesichter (`Faces.astro`) mit `is:global`, weil Steps und CtaBox sie im Kontext mit unveränderter Spezifität anpassen; Anfrageformular (`.inquiry`, `.ask`) in `InquiryFormStyles.astro`, die ContactForm und Thanks einbinden; FAQ, Laufband und Presse in `Faq.astro`, `LogoBar.astro`, `PressItem.astro`. Beim Umzug bleibt die Spezifität gleich oder wird gegen die bisher wirksamen Regeln geprüft (Beispiel: die Kopf-h1 in TextMedia behält die Größe aus TextMedia, ihren Abstand weiter von SectionHead; der nie wirksame Rand für Markdown-h1 entfällt). Nachweis: berechnete Stile aller Elemente auf 15 Seiten bei 390/1024/1440/1920 px in Chromium und WebKit gleich.

Bewusst global bleiben:
- `:root`-Tokens, Typografie, Knöpfe, Links, Fokus, Bewegungsschalter (`html.motion-paused`), `[hidden]`, Reveal und Vorhang: seitenweite Verträge.
- Header, Menü, Footer und Seitenanfang (`.page-top`): Teil des Layouts `Base.astro`, auf jeder Seite.
- Gemeinsame Bausteine mehrerer Komponenten ohne eigenen Besitzer: Icon-Raster `.ig`/`.ic`, Auswahl-Pills `.chips`, `.native-select`, Reiter auf dem Handy `[data-mtabs]`, `.proof`/`.proof .quality` (LogoBar und LandingSite), Paketfarben.
- Abschnitte, die noch als Sammlung in global.css stehen (Anlässe, Datenblatt, Projekte, Vergleich, Ablauf, Pakete, Fallstudien, Nachhaltigkeits-Scrollstory, Team, Zeitstrahl): Umzug je Komponente mit demselben Stilvergleich, nicht als Sammelumbau. Zeitstrahl `.ruler`/`.metro` zieht der Responsiv-Agent nach `ProcessList.astro`/`MetroLine.astro`.
- Himmel (`himmel.css`): Schwarm-Ebene, Punktübergänge und die Schriftstärke der Verlaufsworte sind seitenweit. Der Platz für einzelne Stationen hängt an der Section-ID, weil die ID der Stationsvertrag in `schwarm.ts` ist (`plan()`, in `index.yaml` als „Vertrag mit dem Himmel-Agenten“ dokumentiert); ein zusätzliches Daten-Attribut würde dieselbe Station zweimal pflegen. `scripts/himmel-stationen.test.mjs` prüft, dass jede ID in `himmel.css` eine Station mit passender Bühne ist und in DE/EN/NL existiert.

**Runde 17 (02.11.2026):** Die Vergleichstabelle Drohne/Feuerwerk/Laser zeigt ihre Einordnung („Ja“, „Leise“, „Grenze“) als farbiges Wort ohne Icon; Icons in Tabellen sind kein Muss und verwirrten hier. Jede Paketkarte (Vorschau, große Karte, Landing-Preiskarte) zeigt die Showzeit über `showtimeLine()` in `package-details.ts`. Das Extra heißt „Express-Show in unter zwei Wochen“.

**Runde 18 (02.11.2026):**
- **Seitenanfang:** Jede Seite außer Startseite und Fallstudien beginnt auf derselben Höhe (`--hero-top`, 112–140 px). Vorher addierten sich 110 px Seitenabstand und der Innenabstand der ersten Section. Nur die erste Section trägt den Abstand (`main.page-top`). In Köpfen mit Bild steht der Text oben statt mittig, damit die erste Zeile auch bei 1920/2560 px auf `--hero-top` bleibt. Runde 20f probierte für die Bildköpfe (`LandingHero`) „mittig zum Bild“; Marc nahm das am selben Tag zurück, sie stehen wieder oben. `npm run audit:layout` prüft das als Regel `hero-top`.
- **Kopfzeile am Handy (bis 62,5 em):** weicht beim Runterscrollen aus und kommt beim Hochscrollen zurück, ein Mechanismus für alle Seiten in `src/scripts/site.ts` (`html.nav-away`). Es zählt nur Scrollen aus eigener Eingabe: Wischen, Mausrad oder Scrolltaste beginnen eine Geste, jede weitere Scroll-Bewegung hält sie am Leben, bis 250 ms Ruhe ist (Trägheit gehört dazu), ein Tipp beendet sie (Ankersprünge danach zählen nicht). Kein Zeitfenster und keine Obergrenze je Schritt mehr; die Position wird auf den Scrollbereich begrenzt (Rückfedern am Seitenende). Marc, 21.11.2026: „funktioniert sehr unregelmäßig“, Analyse durch Codex. Wächter: `tests/nav-headroom.spec.ts`.
- **Videos am Handy:** Anlass-Seitenkopf und Startseiten-Showreel haben denselben runden Play/Pause-Knopf ohne Beschriftung unten rechts im Bild (Beschriftung als `aria-label`); am Desktop behält der Anlass-Seitenkopf „Video anhalten“, die Startseite hat dort keinen Knopf.
- **Mobile-Menü:** Die Kopfzeile des Menüs ist die Kopfzeile der Seite (Logo, Sprache, Pause, Schließen, gleicher Innenabstand), beim Öffnen springt nichts. „Anlässe“ ist ein eingeklapptes Dropdown, die Links stehen oben.
- **Tabellen auf dem Handy:** Reiter der Vergleiche und der Kopf der Aufgaben-Tabelle kleben unter dem Header, mit deckendem Streifen in der Section-Farbe (`[data-sticky-strip]`). Ein Reiterwechsel lässt die Scrollposition stehen (seit Runde 19).
- **Reveals:** Alle Reveals lösen bei 3 rem sichtbarer Höhe aus (seit Runde 19: ein halbes rem) (`REVEAL_MARGIN` in `src/scripts/reveal-point.js`). Der scroll-gebundene Vorhang ist raus, weil er den sichtbaren Teil bis etwa 23 % der Bildhöhe verdeckte. Die Staffel zwischen Geschwistern beträgt 40–60 ms.
- **Footer:** „Website-Vorschau“ ist entfernt. Die Datenschutz-Einstellungen sind ein Cookie-Symbol rechts, nur sichtbar, wenn Tracking konfiguriert ist.
- **Texte:** Überall steht „10–25 Min Showzeit“, auch im Konfigurator; dort gab es noch die alte Staffel 10/13/15. Die ODYSSEY-Pill heißt „3D-Storytelling“, unter den Paketen steht „Alle Preise netto zzgl. Anfahrt“, der Kicker der Startseite lautet „Drohnenshows in DE · AT · CH · Benelux“.

**Runde 19 (03.11.2026):**
- **Reiter auf dem Handy:** Ein Wechsel lässt die Seite exakt stehen, damit man dieselbe Zeile schnell zwischen Paketen vergleichen kann. Das Antippen setzt Auswahl und Fokus selbst (`focus({ preventScroll: true })`), weil Chromium sonst beim Fokussieren eines Radios im klebenden Streifen bis zu 370 px springt. Geprüft in Chromium und WebKit.
- **Reveals:** Auslösen bei einem halben rem im Bild (`REVEAL_REM` in `reveal-point.js`, aus der aktuellen Grundschriftgröße gerechnet). Der Vorhang öffnet mit ease-out sofort sichtbar. Auf Touch erscheint das Foto nach 250 ms, falls die Lichtpunkte noch nicht vorbereitet sind (vorher bis 2,5 s leerer Rahmen).
- **Slider:** Pfeile stehen unter jedem horizontalen Slider, auf allen Breiten (`SliderNav.astro`, direkt nach dem Scroll-Container). Saisonkarten rücken nach vorn, danach setzt der Slider auf den Anfang zurück, sonst hielt Scroll-Snap die alte erste Karte fest und Silvester lag links außerhalb.
- **Zonen-Zeichnung (`LandingSite.astro`):** Lageplan wie im Technik-Datenblatt: Straßen, Häuser, Park als ruhiger Grund, Zonen als weich gerundete Flächen in den Datenblatt-Farben (Rot außen, Gelb innen, Grün Flug, Blau Start, Violett Publikum, Drohnen orange). Liste, Nummern und Werte tragen die Zonenfarbe. Die gewählte Zone hat eine laufende Kontur, im Flugbereich funkeln die Drohnen. Zonen lassen sich in der Zeichnung direkt zeigen oder antippen. Zeigen wählt nur bei echter Mausbewegung, sonst wählte die nach dem Zuklappen unter den Zeiger gerutschte Zeile die falsche Zone.
- **Zuständigkeiten:** Jede Aufgabe, die die Kund:innen übernehmen, nennt ein Verb („einholen“, „bereitstellen“, „benennen“). Marken & Werbung hat den Standort-Abschnitt mit Tabelle (`#standort`).
- **Anlässe:** Im Menü stehen Marken & Werbung, Agenturen, Hochzeit, Indoor. „Unternehmen“ mit Link auf die Startseite ist raus (Marc und Moritz, 03.11.2026); die Startseiten-Karte heißt „Marken & Werbung“.
- **Cookie-Entscheidung:** eine kleine Karte unten rechts mit kurzem Text, zwei Schaltern (Besucherstatistik · Google Analytics, Werbeerfolg messen · Google Ads) und dem Link zur Datenschutzerklärung; kein zweiter Einstellungsdialog mehr. „Akzeptieren“ heißt „Auswahl speichern“, sobald ein Schalter umgelegt ist, und speichert dann genau diese Auswahl. Das Cookie-Symbol im Footer öffnet dieselbe Karte mit dem gespeicherten Stand, Escape schließt sie ohne Änderung. Anbieter, Rechtsgrundlage, Speicherdauer und Drittland stehen in der Datenschutzerklärung. `#cc-main` nutzt 1rem statt der 16px der Bibliothek.
- **404:** Knöpfe „Startseite / Referenzen / Preise / Show-Anfrage“, Text ohne ch-Begrenzung, Spalten 1,1 : 0,9, damit die vier Knöpfe in eine Reihe passen.
- **Team-Reveal:** Beobachtete Reveal-Elemente dürfen im Startzustand nicht verschoben sein. Die Team-Karte lag 5 rem tiefer, der Observer maß die verschobene Box und löste erst bei 92 px sichtbarer Höhe aus (in Marcs 400 px hohem Fenster fast ein Viertel). Jetzt bewegen sich nur die Kinder um 1,5 rem, Auslösung bei 9–12 px in Chromium und WebKit. Der Zeitstrahl (`ProcessList`) nutzt ebenfalls `REVEAL_MARGIN` statt eigener 12 %.
- **Startfläche im Lageplan:** laufende Kontur als Rahmen mit Abstand um die gefüllte Fläche.
- Wächter: `scripts/round19-guards.test.mjs`. Offene Punkte vor dem Launch: `docs/pre-launch-checkliste.md`.

## Aktiver Quellgraph nach Etappe A

Frontend-Wurzeln sind Astro-Routen und SectionRenderer. Der Editor startet über `editor/server.mjs` und `flyingstars-adapter.mjs`; `browserFiles` registriert die Browsermodule. Unter `extensions/flyingstars` bleiben Runtime-Kompatibilität sowie die aktiv registrierten Routing-, Preview- und Medienmodule. Die alte Overlay-/Creation-Architektur und unbenutzte Calculator-/Video-Renderer wurden entfernt. Der Pixel-Guard prüft jetzt den aktiven Konfiguratorregler. `scripts/dedupe-a-legacy.test.mjs` prüft lokale Imports und die tatsächliche Browserregistrierung. Öffentlich erreichbare PoC-Routen bleiben erhalten.

## Operativer Kontakt

`src/content/contact.json` besitzt Mail, Festnetz, Mobil, Videocall und beide Anschriften. `contactSchema` validiert dieselbe Datei für Build und Editor. `CONTACT` in `people.ts` bleibt die Leseschnittstelle; Telefon- und WhatsApp-Links entstehen aus den gespeicherten Nummern. Der Datensatz „Kontakt“ ist über den bestehenden Panel-Feldmarker mit leerem Feldpfad in Footer, Kontaktwegen und Kontaktdetails erreichbar. Diese Aufgabe verwendet die bewährte Datensatzansicht; es gibt keine zusätzliche Interaktion oder Parallelablage.

Nur explizite `{{contact.email}}`, `{{contact.phone.label}}`, `{{contact.phone.international}}` (Schreibweise aus Moritz' Texten, „+49 Vorwahl Rufnummer“) und `{{contact.phone.href}}` werden projiziert: im TextMedia-Text, in Seitenbeschreibungen (Base), in Knopfbeschriftungen der Heros (`forPath().fact`) und als Linkziel in jedem `localHref`. Telefonknöpfe der Seiten schreiben deshalb `{ label: "☎︎ {{contact.phone.international}}", href: "{{contact.phone.href}}" }`; `round20-guards` meldet jede direkt geschriebene Nummer außerhalb von Impressum und Datenschutz. UI-Fehler verwenden `{email}`. Impressum und Datenschutz behalten ihre eigenständige Freigabe. `node scripts/check-contact-drift.mjs` meldet Abweichungen; er schreibt keine Rechtsfassung um. Der Mutationsnachweis `editor/contact-record.test.mjs` speichert über NativeStore, baut alle drei Sprachen und prüft Kontaktmarker, Footer, Section, ContactWays, Danke und unveränderte Rechtsdateien.

## Versandzustände der Formulare

Anfrage und Herkunftsfrage (Danke-Seite) teilen einen Vertrag mit `/api/contact` (`functions/api/contact.ts`, Client `src/scripts/form-contract.ts`). Mit `Accept: application/json` antwortet der Endpoint immer JSON: `{ok:true,state:'sent'}` nur nach bestätigtem Versand (bzw. Honeypot), `{ok:true,state:'not-configured'}` ohne Versandkonfiguration, sonst `{ok:false,detail}`. Erfolg zeigen beide Formulare ausschließlich bei `sent`; Netz- und Formatfehler erscheinen als lokalisierter Ersatztext, nie als Browsermeldung.

Die Danke-Seite zeigt immer dasselbe, auch direkt aufgerufen (Marc, 19.11.2026: „im gleichen Stil wie in einem Formular, und dann mit Info absenden“): eine zentrierte Spalte (höchstens 44rem, alles mittig; Marc, 19.11.2026: „1 column, center aligned everything“) mit Kicker, Überschrift, Dank und Eingang (`text` der Seite), Chopper als große Drohnenformation und darunter die Schrittanzeige und die Herkunftsfrage in der Formular-Box mit „Antwort senden“, so breit wie die Spalte. Die Bühne von Chopper überlappt weder Text noch Box, weil sein Salto ihre volle Höhe nutzt. Die Antwort trägt den Bezug `fs-anfrage-ref` aus sessionStorage, wenn das Anfrageformular in dieser Sitzung einen abgelegt hat, sonst geht sie ohne Bezug (die Mail sagt das). Ohne JavaScript leitet ein bestätigter Versand der Anfrage per 303 auf `/danke/` der Sprache weiter (POST/Redirect/GET); der frühere signierte Link entfällt, weil es keinen eigenen Zustand „gesendet“ mehr gibt. Eine bestätigte Herkunftsantwort beantwortet der Endpoint ohne JavaScript selbst mit einer Bestätigungsseite. Fehler und fehlende Konfiguration beantwortet der Endpoint mit einer lesbaren, lokalisierten Seite am Formularziel (Statuscode, Meldung, Weg zurück zum Formular, Kontaktwege). So bleibt die Zurück-Taste bei den Eingaben. Die Herkunftsfrage ist als Ganzes freiwillig, zum Senden braucht sie eine Auswahl (`required`, Gruppenfehler `#quelle-err`). Der Freitext „Wo genau?“ gehört nur zu „Andere“: sichtbar per CSS (`:has`), gesendet nur dann (Skript: `disabled`), und der Endpoint verwirft einen Rest neben einer festen Auswahl, statt die Antwort abzulehnen. Nachweis: `src/scripts/contact.test.mjs`, `scripts/inquiry.test.mjs`, `tests/forms-status.spec.ts`.

## Showzeiten

`show-duration.json` besitzt Outdoor-Spanne, typische Outdoor-Dauer und Indoor-Spanne. Diese sind fachlich verschiedene Werte. Der Datensatz „Showzeiten“ verwendet denselben Zod-Vertrag im Build und Editor; typische Dauer muss innerhalb der Spanne liegen. Das wirkungslose `dur` je Paket entfällt. Karten und Konfigurator verknüpfen ihre Showzeit über native Panel-Feldmarker mit der gemeinsamen Policy. Lokalisierte UI-Satzmuster erhalten numerische Parameter. FAQ und Indoor-Inhalte referenzieren ausschließlich explizite Dauerfakten; FaqAnswer, FactList, ComparisonCell und SEO-Beschreibung projizieren sie ohne Kopie der Zahlen. Die 50–160 Zeichen der Beschreibung werden an der projizierten Ausgabe geprüft. Mutation und textgleicher Default werden von `show-duration.test.mjs`, `duration-record.test.mjs` und dem Buildvergleich belegt.

## Paketidentität und Vorschaupolicy

Die Paket-Keys und ihre Reihenfolge sowie Bezeichnung und Orb-Form gehören zu `show-packages.json`. Schema-Enums, Paketknöpfe, Formular und API projizieren dieselben IDs. Formularlabels verwenden den vorhandenen kleinen Anfangsbuchstaben als Darstellungsregel; PoC-Inhalte bleiben eigenständig.

`preview-policy.json` ist der ausdrücklich getrennte, nicht freigegebene Vorschauvertrag mit Schrittweite, lückenlosen Bereichen und SPARK-Erweiterungsaufschlag. Die kommerzielle SPARK-Grenze 150 und Vorschaugrenze 190 sind verschiedene Werte. Der Editor nennt den Datensatz „Vorschaupolicy · nicht freigegebene Preise“. Sein Freigabefeld ist unveränderlich `true` für vorläufig. Der Drohnenregler öffnet diesen Datensatz über einen Record-Marker. Bestehende Preis-, Übergangs- und Freischalttests prüfen sämtliche wählbaren Stufen. `package-policy-record.test.mjs` prüft gespeicherte Änderungen bis zur dreisprachigen Buildausgabe.

## Extras, Sonderangebote und Preisteile

`show-extras.json` besitzt Film- und Schweizpreis, Indoor-Preis, Drohnenspanne und Mindestdeckenhöhe sowie die Film-Inklusion. `showExtrasSchema` validiert Build und Editor. Der Datensatz „Extras und Sonderangebote“ ist über Preiszeilen und Film-Vergleichszellen erreichbar. Leistungszellen und Karten-Inklusionen projizieren denselben Film-Eintrag. Die vorhandenen redaktionellen Kurz- und Langtexte bleiben im mehrsprachigen UI-Wörterbuch editierbar.

`price.mjs` erzeugt Betrag, Währungsposition und Qualifikator als getrennte Teile. PackageCard, PricingPage, LandingPrice und der Server-/Browser-Konfigurator benutzen dieselbe Formatierung. Der Indoor-Bezug in LandingPrice ersetzt den alten vollständigen Preissatz; freie Sonderfälle haben ausdrücklich getrennte `customPrice`-Teile. Es gibt keine Regex, die den Betrag aus einem übersetzten Satz gewinnt. Die vorhandene Suffix-Schreibweise „900 €“ in Vergleich und Hochzeit ist eine benannte Formatvariante und bleibt auch in EN/NL erhalten. Netto- und Anfahrtsaussagen bleiben in ihren bisherigen Satzmustern; „hier nicht angegeben“ ist keine neue Anfahrtszusage.

Nur ausdrücklich migrierte `{{offer.…}}`-Referenzen werden beim Rendern in den betroffenen Ausgaberollen projiziert. Gespeicherte Texte bleiben Templates. Mengen in Beispielzeichnungen und historische Projektzahlen sind eigenständige Beispiele, keine aktuellen Angebotsgrenzen. Ausgeschriebene kleine Mengen verwenden die Zahlwörter des vorhandenen UI-Wörterbuchs, damit „drei Meter“ textgleich bleibt. `fact-references.test.mjs` prüft alle aktuellen Inhaltsdateien auf auflösbare Referenzen und die migrierten Aussagen auf wieder eingeführte Zahlenkopien. `extras-record.test.mjs` speichert reale Änderungen über den Editor und prüft die gebauten Preis-, FAQ- und Anlass-Ausgaben.

Die Paketbezeichnung wird weiterhin im bestehenden Datensatz „Website-Texte“ gepflegt; `labelKey` ist eine geschützte Referenz und kein zweites Textfeld. Auswahlbeschriftungen wie „Kugel“, „Fester Betrag“ und „Ab ca.“ stammen aus `x-afe.choices`; die Vorschau-Erweiterung führt ihren Paketbezug als eigene Gruppe. Der Build prüft außerdem die gemeinsame Preisfolge über alle Vorschau-Stufen und lehnt eine Erweiterung außerhalb der kommerziellen Grenze ab.

Fakten, die in FAQ-Markdown eingesetzt werden, werden vor dem Markdown-Parser als Text maskiert. Die normalen Astro-Ausgaben bleiben bei ihrer eigenen Text-Escapierung. Der Guard prüft die echte `marked`-Ausgabe mit HTML, Hervorhebung und einem Markdown-Link als UI-Fakt; daraus dürfen keine HTML-Elemente oder Links entstehen.

Projizierte FAQ- und Danke-Texte verwenden im Editor die native Panel-Bearbeitung der Markdown-Quelle. Eine Inline-Bearbeitung des expandierten DOM würde Fakten als Literale zurückspeichern. Die Kontakt-/Dauer-Mutationsprüfungen sichern deshalb zusätzlich den Panel-Vertrag am tatsächlich gebauten Editor-Markup ab. Die Film-Inklusion steuert auch die explizite Paketangabe auf Werbung und den Rohmaterial-Bestandteil der ODYSSEY-Betreuung; frei formulierte Teile dieser Texte bleiben im UI-Wörterbuch.

## Geschäftsfakten

Numerische Geschäftsaussagen mit Geltungsbereich und Stand liegen in `src/content/business-facts.json`, im Editor unter „Geschäftsfakten“. Strukturierte Zahlenfelder können `{fact, display}` referenzieren. Freie Texte bleiben frei; `scripts/check-business-drift.mjs` meldet Abweichungen mit tatsächlichen Feldpfaden. Redaktionelle Platzhalter sind seit Marcs Freigabe vom 04.11. erlaubt. Explizite `{{contact.…}}`, `{{duration.…}}`, `{{offer.…}}` und `{{project.<id>.<field>[.<display>]}}` werden aus ihren Besitzern aufgelöst; unbekannte Platzhalter brechen den Build ab. Versicherungs-Bis-Beträge, historische Bestände und Rundungen sind keine erweiterten Leistungszusagen. Quellen-/Freigabestatus steht am Fakt. Das Drohnengewicht hat zwei Geltungsbereiche: `droneWeightGrams` (rund 300 g, Outdoor-Drohnen von Drotek) und `indoorDroneWeightMaxGrams` (unter 200 g laut Moritz' Indoor-Text, Modell von FlyingStars zu bestätigen); der Driftwächter prüft Indoor-Dokumente und -Sätze gegen den Indoor-Fakt. `{{offer.indoor.priceAmount}}` liefert nur den formatierten Betrag, wenn der Satz selbst einordnet („beginnen bei“).


## Personen, Projektfakten und Anfragevertrag

Name und Porträt liegen unter `src/content/people/`, im Editor als Personen. Teamkarten verwenden `personId`, Blogartikel `authorId`. Rollen, Bios und kontextuelle Alt-Texte bleiben in ihren Sprachdateien. Die zentrale Personenliste verwendet relative JSON-Imports, damit CLI und Builder auch aus fremden Arbeitsverzeichnissen dieselben Dateien lesen.

Historische Showdaten liegen in `src/content/project-facts.json`, im Editor unter Website-Daten → Historische Projektfakten. Strukturierte Ausgaben verwenden `{project, field, display?}`; die Auswahl zeigt Ereignis, Faktenfeld und Ausgabeformat. Übersetzte Kunden-/Ortsnamen stehen beim Fakt. Teaser und spätere Aufführungsserien dürfen eigene Ereignisse sein; ein unbekannter Tag wird nicht als tatsächlicher erster Monatstag ausgegeben. VW-Drohnenzahl und unzugeordnete Ereignisse bleiben offen.

Formular, Referenzfilter und Konfigurator verwenden getrennte Anlass-IDs aus `occasions.mjs` mit ausdrücklichem Mapping. `inquiry.mjs` besitzt den Anfrage-URL-Vertrag und die bisherigen Limits. Native No-JS-Anfragen bleiben möglich; Query-Vorbelegung benötigt auf der statischen Site JavaScript. `i18n/public-routes.mjs` verbindet öffentliche Route, AFE-Adresse und Delivery-Projektion; widersprüchliche Redirects und belegte Inhaltsrouten als Redirect-Quellen sind Fehler.

## Handy: Icon neben der Überschrift, Slider nur waagerecht (21.11.2026)

- **Icon-Zellen** (jede `IconFeature.astro` mit Icon, z. B. Im Preis enthalten, Extras, Anlass-Kacheln, Kontaktwege):
  bis `--compact` steht das Icon (1,75 rem) links neben der Überschrift, Untertitel, Text, Preis und Links darunter über die
  volle Breite. Marc: „on mobile sollten solche Icons in line mit dem Text sein, sonst isses awkward.“ Ausgenommen: Logos statt
  Icons, die kompakte Zeile und die großen Leitkacheln der Anlass-Seiten (eigenes Icon, keine IconFeature). Wächter:
  `tests/icon-inline.spec.ts`.
- **Slider** (Team, Anlässe, Fallstudien-Galerie, Tabellen): jeder waagerechte Scroll-Bereich hat `overflow-y: hidden`.
  Ursache beim Team: Karten außerhalb des Bildes warten noch auf ihr Einblenden und stehen 24 px tiefer; `overflow-x: auto`
  macht die senkrechte Achse automatisch scrollbar, die Reihe ließ sich hochschieben und schnitt Namen ab. Wächter:
  `scripts/slider-axis.test.mjs` (jede Regel mit `overflow-x: auto|scroll` braucht `overflow-y: hidden|clip`).

## Startseite: Nachhaltigkeit kompakt, Team als Collage (Runde 14, 21.11.2026)

Rückmeldung von Moritz, Entscheidung von Marc.

**Nachhaltigkeit (`#nachhaltigkeit`, `type: sustainability`, `show: eco`).** Moritz: Nachhaltigkeit soll erwähnt werden, aber
nicht so viel Raum einnehmen; Scrollstory und die Säule „Gebaut in der EU“ raus (FlyingStars schaut sich auch Drohnen anderer
Hersteller an). Marc: eine kompakte Section.
- Aufbau wie die Indoor-Reihe (`.eco-staged`, ein Mechanismus): links Kicker, Überschrift, Text und „Über die Nachhaltigkeit“,
  rechts die Bühne, darunter über beide Spalten die vier Punkte (`IconFeature`, `sustainability-pillars.json`). Handy: Text,
  Bühne (Querformat 2 : 1), Punkte mit Icon neben der Überschrift.
- Überschrift: jeder Satz eine Zeile, „Kein Müll.“ als Kontur, „Kein Rauch.“ im Verlauf wie bisher, aber in der normalen
  Größe einer Section-Überschrift (das Riesenformat gehörte zur Scrollstory). Gilt für jede Bühnen-Section mit einem Kopf
  aus mehreren Sätzen (`stagedLines` in `Sustainability.astro`).
  Runde 15 (Marc: „deutlich größer … wir brauchen diesen Impact“): auf der Startseite wieder fast im Riesenformat
  (`.eco-head-xl`, bis 7,5 rem, dieselbe benannte Ausnahme in `layout-audit.mjs` head-size); die linke Spalte ist so breit
  wie der Kopf (`max-content`), die Bühne nimmt den Rest und ist höher (bis 40 rem), der Blitz füllt die Höhe (`fill: 0.98`
  in `scenes/eco.js`). Gestapelt 5 : 3 statt 2 : 1.
- Bühne: dieselbe Engine wie die Show-Folge und die Indoor-Reihe (`createFolge(canvas, { variant: "eco" })`, `folge.js`),
  keine eigene Render-Engine. Figuren aus der Scrollstory in `src/scripts/scenes/eco.js`, 120 Drohnen im Logoverlauf von links
  nach rechts, feste Runde: ruhige Schallwelle (3,2 s, Hauptaussage „Kein Knall“), geparkte Flotte in Reihen von schräg oben
  („Kein Müll“, wiederverwendbare Drohnen, eine Lichtwelle läuft durch die Reihen), Blitz (Ökostrom, Licht läuft von oben nach
  unten). Die Null der Scrollstory ist nicht dabei: ohne Zahl daneben liest sie sich als Ring. Die drei Linien der Schallwelle
  schwingen fast phasengleich und kreuzen sich nie (in der Scrollstory lagen an den Kreuzungen zwei Drohnen aufeinander).
- Reduzierte Bewegung und Pause: die Schallwelle steht. Ohne JavaScript entfällt die Bühne, Text und Punkte stehen allein.
- Vierter Punkt statt „Gebaut in der EU“: „Leise Drohnen – Der TÜV NORD bestätigt den Schallschutz unserer Technik.“ Wortlaut
  aus der bisherigen Startseite (Scrollstory-Wert „Kein Knall“), Beleg ist das TÜV-NORD-Gutachten (siehe `todo`). Ökostrom von
  naturstrom steht auf der Startseite schon in der Logo-Reihe unter „Sicherheit“ und als Blitz in der Bühne; ohne diesen Punkt
  wäre der TÜV-Beleg mit der Scrollstory von der Startseite verschwunden. Keine pauschale Umweltaussage (EmpCo).
- `sustainability-pillars.json` ist nur auf der Startseite (DE/EN/NL) eingebunden. „Gebaut in der EU“ und Drotek stehen sonst
  nirgends im Seitentext; `business-facts.json` nennt Drotek im Geltungsbereich der Drohnengewichtsangabe (unverändert).
- Wächter: `scripts/eco-motive.test.mjs`.

**Team (`#ueber`, `type: team`, `layout: collage`).** Moritz: die Teamvorstellung nimmt zu viel Platz, lieber ein Teamfoto
rechts neben dem Text; ein Teamfoto gibt es noch nicht. Marc: die Lösung aus einer frühen Version zurückholen.
- Vorlage: die drei Porträts der Geschäftsführung in der Kontakt-Section (`ContactDetails.astro`, „die mittlere versetzt: wirkt
  wie eine Gruppe statt wie drei Passbilder“, eingeführt auf `feat/designsprache-poc`, Runde 20 vom 04.11.2026).
- Links Kopf, Text, „Ihr kennt uns aus …“ und die beiden Links; rechts Ronja, Florian und Erwin in kleineren Rechtecken (4 : 5):
  die mittlere tiefer und vor den beiden anderen, die äußeren rücken leicht unter sie, darunter die
  Leuchtpunkt-Unterlage (`DotField.astro`) wie bei den Bildleitern. Name klein unter jedem Porträt, rechts rechtsbündig. Rollen
  und Vorstellungen stehen auf „Über uns“. Vorhang-Reveal und Lichtpunkt-Hover wie bei den großen Team-Karten (`.member`,
  `.portrait`). Handy: Collage unter dem Text, ohne Überlappung (sonst verdeckt das mittlere Porträt den Namen links).
- Bilder 480 px breit, `loading="lazy"`, feste Maße, alt-Texte aus `imageAlt` der Person.
- Runde 15 (Marc): Collage größer (bis 56 rem), Namen unten im Bild auf dunklem, weichgezeichnetem Verlauf (`.portrait::before/
  ::after`), sanftes Schweben (wenige px, versetzte Phasen, nur `translate`; aus bei reduzierter Bewegung und globaler Pause).
  Vergleichsvariante ohne Überlappung als Leiter wie auf Werbung (`Gallery.astro`): `?team=leiter`, kein sichtbarer Schalter.
- Seitenköpfe mit Telefon-Knopf (`FlightHero`, `LandingHero`): Lucide-Icon `phone` im Knopf. Porträts am Knopf wurden in
  Runde 15/16 probiert und verworfen (zu voll bzw. passt nicht in den Seitenkopf).
- Alle anderen Team-Sections (Werbung, Hochzeit, Indoor, Über uns) bleiben große Karten.
- Der Himmel findet neben der Collage keinen freien Platz mehr (`free()`); das lachende Gesicht bei `#ueber` entfällt damit,
  es bleibt ein Bild in der Section (siehe `docs/himmel.md`).



**Telefon-Knopf im Seitenkopf (Runde 16, Marc 21.11.2026):** Porträts am Knopf sind verworfen (drei daneben „zu voll“, eins im Knopf „passt so nicht“); es bleibt das Lucide-Icon `phone`. Team-Collage der Startseite: Namen unter dem Bild, fett, auf einem weichen dunklen Hof; kein Verlauf und keine Unschärfe im Foto.
