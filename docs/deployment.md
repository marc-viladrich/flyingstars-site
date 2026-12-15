# Deployment auf Hetzner Webhosting L

Site, Editor, Tests und Deploy-Hooks liegen in einem Repository. Apache liefert nur die statische öffentliche Ausgabe aus. Eine private Node-App auf einer eigenen Subdomain betreibt den Editor. SSH und Node 26 LTS oder Node 24 (ab 24.15, wegen `node:sqlite` für die Konten) reichen; Root, Docker und eine Datenbank sind nicht vorgesehen.

```text
Entwickler → PR → CI → main → Deploy-Hook → Host
Redaktion → Hochladen → main → Deploy-Hook → Host (ohne CI)
                          ↳ Smoke-Test → Astro-Build → Webroot → Editor-Neustart

Redaktion → Speichern → content/draft → asynchroner Push nach GitHub
                     → Freigeben → fetch/rebase → main → Build → Webroot
```

## Git und Freigabe

GitHub `main` enthält den verbindlichen Code und die freigegebenen Inhalte. Der Host-Klon steht auf `content/draft`. Speichern erzeugt einen lokalen Commit und stößt einen Push an. Ein Remoteausfall verhindert keinen Save; die Queue versucht es erneut, mit wachsendem Abstand bis maximal 60 Sekunden. Nach einem Neustart nimmt sie die noch vorhandenen Git-Commits wieder auf. `/editor/api/state` liefert `sync.enabled`, `pending`, `lastError` und `lastPushedAt`. Die Zeitangabe gilt für den laufenden Prozess.

`AFE_GIT_REMOTE`, bisher `FLYINGSTARS_GIT_REMOTE`, benennt den Remote, an den der Editor Inhalte pusht; auf dem Host `AFE_GIT_REMOTE=origin` in der Node-App-Konfiguration setzen. Ohne die Variable ist Sync aus (bewusst: eine Entwicklerkopie mit fremdem `origin` bekommt nie versehentlich Inhalts-Pushes); `off` schaltet ihn ausdrücklich ab. Es gibt einen schreibenden Host. Fremde Commits auf dem entfernten Entwurfsbranch verlangen eine manuelle Zusammenführung. Nach einem Rebase darf die Queue den alten Entwurf nur mit einem exakt geprüften `--force-with-lease` ersetzen. `main` wird immer ohne Force-Push vorgeschoben.

Freigeben prüft den zuvor angesehenen Draft- und main-Stand, holt den Remote und rebasiert bei Bedarf auf `origin/main`. Ein Rebase läuft in einem isolierten Worktree. Bei Konflikt bleibt der Editor-Klon unverändert und die API antwortet mit HTTP 409 und einer deutschen Erklärung. Der gesamte Entwurf wird freigegeben, keine einzelne Seite.

Der Publisher baut den Kandidaten bereits vor dem Push auf main. Diese bewusste Abweichung von einer reinen Push-dann-Build-Reihenfolge erhält die bisherige Zusage: Ein Buildfehler veröffentlicht keinen neuen main-Stand. Nach erfolgreichem Build folgen Push, lokaler main-Ref und Aktivierung. Scheitert nur die Aktivierung nach dem Push, kann dieselbe Freigabe erneut ausgeführt werden.

## Gemeinsame CI und Host-Hook

`ci.yml` läuft bei PRs (Branch-Schutz verlangt den Check `gates`) und auf Abruf (Actions → CI → Run workflow), nicht bei Pushes auf main. Inhalte aus dem Editor gehen ohne diesen Lauf online. Der Editor baut jeden Stand schon beim Speichern lokal; scheitert der Build im Deploy, bleibt der bisherige Stand online.

**Pflicht-Check `gates` (seit 08.12.2026 minimal, Marc: „wirklich einfach nur das Minimalste“).** Er führt nur `npm ci`, `astro check` und den Offline-Build (`FLYINGSTARS_OFFLINE_MEDIA=1`) aus. Danach folgt `scripts/smoke-routes.mjs` über den gebauten Output:
- Jede Route aus der Sitemap (DE/EN/NL) liefert über einen lokalen statischen Server 200.
- Der sichtbare Text jeder Route ist zu mindestens 90 % gleich derselben Route im Build der PR-Basis. Gemessen wird mit dem Dice-Koeffizienten über Wortpaare.
- Die Basis wird im selben Lauf gebaut, in einem Worktree `../base`.
- Neue und entfallene Routen sowie alle Routen unter der Schwelle stehen in der Job-Zusammenfassung. Neue und entfallene Routen lassen den Check nicht scheitern.
- Scheitert der Build der Basis selbst, läuft der Check ohne Textvergleich und vermerkt das.

Lokal: `node scripts/smoke-routes.mjs --head dist --base <anderer-build>/dist`.

**Große Änderung gewollt:** Am PR das Label `grosse-aenderung` setzen. Der Check startet dann ohne Textvergleich neu; der 200-Check bleibt.

**Nur auf Abruf und nicht blockierend** (Actions → CI → Run workflow) laufen die bisherigen Suites unverändert:
- `npm run ci` mit allen Editor- und Site-Unit-Tests
- Produktions-Build mit Artefakt-Guards
- Links, Lighthouse und Consent
- die fünf Playwright-Lanes

Die Node-Version kommt aus `.nvmrc`. Der E2E-Test ruft `npm run ci` in einer Testkopie auf; nur dieser äußere Pipeline-Test wird im inneren Lauf ausgelassen, um Rekursion zu verhindern.

### Editor-Paket und laufende Updates

Der Editor ist ein eigenes, privates Repository (`marc-viladrich/astro-frontend-editor`). Ein Tag `vX.Y.Z` dort veröffentlicht das Paket nach grünen Tests auf GitHub Packages. Diese Seite installiert es per Alias (`astro-frontend-editor` → `@marc-viladrich/astro-frontend-editor`); Code-Importe bleiben unverändert.

Lesen darf das Paket ein klassisches GitHub-Token mit nur `read:packages`. Es liegt an drei Stellen: als Actions-Secret und als Dependabot-Secret `PACKAGES_READ_TOKEN` dieses Repos sowie in `~/.npmrc` auf jedem Rechner und Host, der `npm ci` ausführt. Das Skript `scripts/connect-site.sh <owner/repo>` im Editor-Repo setzt alle drei in einem Schritt.

Dependabot (`.github/dependabot.yml`) schlägt montags gebündelte Minor- und Patch-Updates vor, Actions monatlich, neue Editor-Versionen ebenfalls. Jeder dieser PRs läuft durch `ci.yml`; gemergt wird von Hand. Node selbst aktualisiert Dependabot nicht: `.nvmrc` (26) gibt die Hauptversion vor; CI nimmt die aktuelle 26.x, der Host die vorinstallierte (`/usr/local/nodejs/26`, am 08.12.2026 v26.14.0).

`deploy-hetzner.yml` startet bei jedem Push auf main oder manuell, ohne vorgeschaltete CI, sobald die Repository-Variable `HETZNER_DEPLOY=on` gesetzt ist, und sendet nur ein signiertes Signal an den Host. GitHub hat seit 08.12.2026 keinen Zugang zum Host mehr: Der Host holt `main` selbst aus dem öffentlichen Repository und baut (Pull-Deploy, Abschnitt „Hetzner-Host“). Deployments werden auf dem Host durch `flock` in `tick.sh` und durch den Dateilock des Editors serialisiert.

`editor/deploy/host-update.mjs` holt GitHub, prüft einen sauberen Host-Klon und bereitet den Rebase isoliert vor. Bei geändertem Lockfile installiert er in der isolierten Arbeitskopie `npm ci --omit=dev`; sonst nutzt er die vorhandenen Dependencies. Astro, Sitemap, YAML, Zod, marked und sharp sind Runtime-Dependencies, damit der Host selbst bauen kann. Der neue Editor wird mit `node --check` (Launcher `editor/server.mjs` des Kandidaten) und einer echten Handler-Anfrage ohne Socket (`editor/deploy/handler-smoke.mjs` des Kandidaten, die das Editor-Paket aus dessen `node_modules` lädt) geprüft. Der Smoke-Test liest dabei den rebasierten Entwurf (HEAD des Kandidaten, über einen kurzlebigen Branch `flyingstars-smoke-*`), nicht `refs/heads/content/draft`: Sonst trifft neuer Code auf alten Inhalt, und jeder Deploy mit einem neuen Pflichtfeld samt Daten scheitert (auf Hetzner am 08.12.2026 beobachtet, `indoorDroneWeightMaxGrams`). Die Ablauflogik selbst liegt im Paket (`hostUpdate` aus `astro-frontend-editor/runtime`); `editor/deploy/host-update.mjs` übergibt nur Adapter, Kompatibilitätsnamen und diese Prüfschritte. Erst ein erfolgreicher öffentlicher Build für origin/main bewegt den Host-Klon und aktiviert die Ausgabe. Danach führt der Hook `DEPLOY_RESTART_CMD` aus. Ein fehlgeschlagener Build oder Rebase verändert weder den Klon noch den aktiven Public-Release.

Save, Publish und Deploy teilen sich `.git/flyingstars-operation.lock`. Der Push hält diesen Lock nur für kurze lokale Snapshots, niemals während einer Netzwerkanfrage. Nach einem hart abgebrochenen Prozess kann ein Lock zurückbleiben. Seine PID prüfen und ihn erst entfernen, wenn der Besitzer sicher nicht mehr läuft. Ein Neustartbefehl muss den Neustart anstoßen und zurückkehren; wartet er auf einen neuen Editor-Save, entsteht ein Lock-Timeout.

## Pfade und öffentliche Aktivierung

Die vollständige Variablen- und CLI-Tabelle mit Defaults steht in [Runtime-Optionen](runtime-options.md). Die neuen `AFE_*`-Namen haben Vorrang; alle bisherigen `FLYINGSTARS_*`, `EDITOR_*`, `RELAUNCH_*`, `PORT` und `SITE_URL` bleiben als deprecated Aliase verfügbar, soweit ein neuer Name existiert.

| Einstellung | Bisheriger Alias | Bedeutung |
|---|---|---|
| `AFE_SITE_ROOT` | keiner | Site-Klon; ohne Angabe das Arbeitsverzeichnis |
| `AFE_STATE_DIR` | `FLYINGSTARS_STATE_DIR` | Privater Ordner außerhalb des Klons und jedes Webroots |
| `AFE_PUBLIC_WEBROOT` | `FLYINGSTARS_PUBLIC_WEBROOT` | Apache-Verzeichnis der öffentlichen Domain |
| `AFE_EDITOR_ORIGIN` | `EDITOR_ORIGIN` | HTTPS-Origin der privaten Editor-Subdomain, ohne Pfad |
| `AFE_CANONICAL_ORIGIN` | `SITE_URL` | Origin der öffentlichen Site für Canonical und Sitemap |
| `AFE_PORT` | `PORT`, `RELAUNCH_PORT` | Listener-Port gemäß konsoleH-Konfiguration |
| `AFE_GIT_REMOTE` | `FLYINGSTARS_GIT_REMOTE` | Expliziter Remote für Inhalts-Pushes |
| `AFE_DRAFT_BRANCH` / `AFE_PUBLISHED_BRANCH` | keine | `content/draft` / `main` |
| `AFE_UPLOAD_REMOTE` / `AFE_LIVE_URL` | keine | Entwicklerrechner: lokal freigeben, dann von Hand hochladen (siehe unten) |
| `AFE_AUTH` / `AFE_ACCOUNTS` | `EDITOR_AUTH` / `EDITOR_ACCOUNTS` | Anmeldung und private Kontodatei |
| `AFE_PREVIEW=static` | – | Vorschau ohne zusätzlichen Dauerprozess: jeder Entwurf wird einmal gebaut (auf dem Mac 2,1 s und 468 MB Spitze, auf dem Hetzner-Host 7–10 s und **1,4–1,8 GB** Spitzen-RSS je Build, gemessen 08.12.2026; danach kein Prozess). `AFE_PREVIEW=0` schaltet sie ganz ab |
| `DEPLOY_RESTART_CMD` | unverändert | Auf dem Account geprüfter Neustartbefehl |

Im State-Ordner liegen `runtime/`, `runtime-public/`, `preview/`, `runtime-private/editor-auth.sqlite` mit `editor-auth-secret` und `translation-memory.json`. Konten (`node editor/manage-accounts.mjs backup` schreibt die Datenbankkopie und daneben den Schlüssel als `<datei>.secret`; beide nur gemeinsam aufbewahren und wiederherstellen) und State brauchen eigene private Backups; Git sichert Inhalte und die hochgeladenen Medienbytes, nicht Passwörter oder den Übersetzungsspeicher.

Ist `AFE_PUBLIC_WEBROOT` oder dessen Alias gesetzt, wird jeder vollständige Public-Release in einen Geschwisterordner kopiert und der Webroot-Symlink per Rename gewechselt. `<webroot>.previous` hält die vorige Ausgabe. Beim ersten Wechsel eines bestehenden echten Verzeichnisses wird es in einen Geschwisterordner verschoben und `.previous` darauf verlinkt; dabei ist eine kurze Lücke möglich. Deshalb den Webroot vor dem ersten Produktivstart als Symlink einrichten. Apache-Symlinkrechte müssen am Account geprüft werden. Alte Release-Ordner und Runtime-Artefakte erst bereinigen, wenn sie weder aktiv noch für den Rückweg vorgesehen sind.

Ohne Webroot-Variable bleibt die lokale Simulation. Ohne State-Variable bleibt der Elternordner des Site-Klons die Zustandsablage. Site und State werden aus CLI/Umgebung aufgelöst, nicht aus dem Speicherort eines Runtime-Moduls. Startbefehle aus dem Klon:

```sh
node editor/server.mjs
node editor/manage-accounts.mjs list
node editor/translate-missing.mjs --locale en --dry-run
node editor/hosting-probe.mjs --build "$PWD"
node --test 'editor/*.test.mjs' 'editor/test/*.test.mjs'
```

Für Aufrufe aus einem anderen Verzeichnis `AFE_SITE_ROOT` und `AFE_STATE_DIR` setzen oder dem Server `--site-root /absolut/klon --state-dir /absolut/private-state` übergeben. Vorhandene Weiterleitungen unter `relaunch/*.mjs` funktionieren ebenfalls mit diesen expliziten Angaben. Die Implementierungen und Browserdateien gehören seit PR 11 zum Paket `astro-frontend-editor` (privat auf GitHub Packages als `@marc-viladrich/astro-frontend-editor`, per npm-Alias als `astro-frontend-editor` installiert); unter `editor/` liegen nur noch FlyingStars-Adapter, -Erweiterungen, Launcher und Tests. Ein neuer Paketstand kommt als Versionsänderung samt Lockfile per PR (von Dependabot oder von Hand) und läuft damit durch dieselbe CI.

Der Start verweigert State innerhalb des Klons, State im öffentlichen Webroot und einen öffentlichen Webroot innerhalb des State-Ordners. Klon und Webroot müssen ebenfalls getrennt liegen. Sowohl konfigurierte Pfade als auch Symlink-Ziele werden geprüft, auch wenn die letzten Verzeichnisse noch fehlen. Fehler erscheinen auf Deutsch vor dem Laden von Konten, Site-Modulen oder dem Öffnen eines Listeners.

## Hetzner-Host: Aufbau, Previews, Einrichtung

Stand 08.12.2026. Konto `gbg9jya` auf `www59.your-server.de` (IP 213.133.104.59), SSH nur über **Port 222**. Messungen und Begründungen: Hub-Ordner `freelance/clients/flyingstars/39-hetzner-cicd-2026-12-08/hetzner-faehigkeiten.md`.

### Aufbau

```text
/usr/home/gbg9jya/flyingstars/site          Host-Klon (content/draft), für Apache gesperrt
/usr/home/gbg9jya/flyingstars/state         AFE_STATE_DIR (runtime-public/<hash>/ mit Quelle und Build je Deploy)
/usr/home/gbg9jya/flyingstars/deploy-kit    Kopie von deploy/hetzner/kit (setup-host.sh)
/usr/home/gbg9jya/flyingstars/config        deploy-hook-secret, production-auto-deploy (Schalter), contact.php + contact.preview.php (600)
/usr/home/gbg9jya/flyingstars/run           tick.lock, pending, status.json, state/ (Pull-Deploy)
/usr/home/gbg9jya/flyingstars/previews      work/ (Arbeitskopie für Preview-Builds), astro-cache/
/usr/home/gbg9jya/flyingstars/logs          tick.log (+ .1 … .5)
/usr/home/gbg9jya/.config/flyingstars/deploy-config.sh   Shell-Exports für Deploy und Previews (600)
/usr/home/gbg9jya/.npmrc                    read:packages-Token für das Editor-Paket (600)
/usr/www/users/gbg9jya/.htaccess            Front-Controller, nur flyingstars.art|www
/usr/www/users/gbg9jya/_site/current  ->  current.release-<hash>-<uuid>   AFE_PUBLIC_WEBROOT
/usr/www/users/gbg9jya/_site/current.previous                            Rückweg (Symlink)
/usr/www/users/gbg9jya/_previews/           Docroot von preview.flyingstars.art (Router-.htaccess)
/usr/www/users/gbg9jya/_previews/<slug>  -> .r/<slug>-<zeit>-<pid>/      eine Preview je Branch
/usr/www/users/gbg9jya/_previews/_hook/     deploy.php (Deploy-Hook) + .htaccess, unabhängig von Releases
/usr/www/users/gbg9jya/apps/                intern/katalog/show (Flos Apps), vom Deploy nie berührt
```

`~/public_html` ist ein root-eigener Symlink auf `/usr/www/users/gbg9jya`; die Docroot der Hauptdomain lässt sich nicht auf einen Symlink legen. Deshalb leitet ein **Front-Controller** (`deploy/hetzner/kit/front.htaccess`) jede Anfrage an `flyingstars.art` intern nach `/_site/current/…` um. Er ergänzt den Schrägstrich bei Verzeichnissen selbst, leitet `www` auf die Apex-Domain und lässt `/.well-known/acme-challenge/` und andere Hosts unberührt. `/apps/…` antwortet auf jeder Domain mit Docroot `public_html` (Hauptdomain, `www`) mit 403: Die Apps sind nur über `intern.`, `katalog.` und `show.flyingstars.art` erreichbar. Die Sperre ist ein `<If>`-Block mit `Require all denied`, weil die `.htaccess` der Apps eigene Rewrite-Regeln haben und die des Front-Controllers damit ersetzen; die drei Subdomains sind ausgenommen (Nachweis 08.12.2026: Status und `Location` vorher/nachher gleich). Solange `_site/current/index.html` fehlt, antwortet weiter der Hetzner-Platzhalter `index.htm`. HTTPS erzwingt er erst mit `setup-host.sh --force-https` (nach dem Let's-Encrypt-Zertifikat); die Prüfung nutzt `%{HTTPS}` und zusätzlich `X-Forwarded-Proto`, weil Hetzners Proxy TLS beendet. Header-Direktiven stehen bewusst nicht in dieser Datei, weil Apache sie an alle Unterordner vererbt, auch an `apps/`.

Die Release-`.htaccess` (`public/.htaccess`, erzeugt von `scripts/generate-public-delivery.mjs`) ist hostneutral und gilt für Produktion und Previews:

- keine Host- oder HTTPS-Weiterleitung mehr (liegt im Front-Controller); direkte Aufrufe von `/_site/…` und `/_previews/…` antworten 404,
- Revalidierung: mod_brotli/mod_deflate hängen `-br`/`-gzip` an das ETag komprimierter Antworten und erkennen es bei `If-None-Match` nicht wieder (`*AlterETag` geht nur in der Serverkonfiguration). Ohne Gegenmittel bekam jede Navigation das HTML (`no-cache`) und abgelaufene SVG/JSON/JS als volles 200 statt 304 (Messung 08.12. an der Hetzner-Produktion). `RequestHeader edit "If-None-Match"` bietet zusätzlich das ETag ohne Endung an; Test: `scripts/hetzner-apache-behaviour.test.mjs`,
- Cache-Regeln lesen den öffentlichen Pfad aus `%{THE_REQUEST}`, weil `%{REQUEST_URI}` nach dem internen Umschreiben der Release-Pfad ist; `immutable` für `/_astro/*` mit Hash und für die versionierten Videos, Schriften und die Wörterbücher `/media/i18n/<locale>.<sha256-16>.js` aus `public/_headers`; `X-Content-Type-Options: nosniff` auf allen Antworten wie bei Cloudflare Pages (nach Änderungen an `_headers` den Generator erneut laufen lassen, der Test vergleicht),
- Sprachweiche auf `/` wie `functions/index.ts`: externer Einstieg ohne Cookie `fs-language-switched=1`, ohne eigenen Referer und ohne `Sec-Fetch-Site: same-origin` → 302 auf `/en/` oder `/nl/` (Query bleibt), `private, no-store`. Höchstes `q` gewinnt, bei Gleichstand die frühere Position, nur die Hauptsprache zählt (`nl-BE` → `nl`), `*`, `q=0` und nicht unterstützte Sprachen fallen weg. Ist der erste Eintrag `de`, `en` oder `nl` ohne Gewicht, entscheidet Apache allein (der Normalfall, die Startseite bleibt statisch); andere Kopfzeilen, die `en` oder `nl` nennen, gehen intern an `api/language.php` (dieselbe Regel in PHP, liefert bei `de` die Startseite selbst; direkt aufgerufen 404). Alle Antworten auf `/` tragen `Vary: Accept-Language, Cookie, Referer, Sec-Fetch-Site`. Test: `scripts/hetzner-apache-behaviour.test.mjs` (lokaler Apache + PHP-CLI gegen die Pages Function),
- Legacy-Weiterleitungen mit Fragment (`/show-konfigurator/` → `/drohnenshow-preise/#konfigurator`, auch EN/NL) setzen `[NE]`, eine Query steht vor dem Fragment (`/drohnenshow-preise/?src=review#konfigurator`). Cloudflare lieferte hier Astros Meta-Refresh-Seite, die die Query verwarf; Kampagnenparameter bleiben jetzt erhalten,
- `/api/contact` wird intern auf `api/contact.php` umgeschrieben (kein Redirect, POST bleibt erhalten). PHP 8.4 läuft in Releases und Previews (geprüft mit einer Probedatei),
- `.fsb` wird als `.fsb.br` mit `Content-Encoding: br` ausgeliefert (über einen zweiten internen Sprung durch Front-Controller bzw. Router).

### Produktion

`deploy/hetzner/kit/tick.sh` → `node editor/deploy/host-update.mjs` im Host-Klon: Fetch, isolierter Rebase des Entwurfs, bei geändertem Lockfile `npm ci --omit=dev`, Smoke-Test, `astro build` auf dem Host, Kopie nach `_site/current.release-…`, Symlinkwechsel per rename. `tick.sh` übergibt den per `git ls-remote` gesehenen Hash als `DEPLOY_EXPECTED_MAIN`; ist main bis zum Fetch weitergelaufen, bricht der Lauf ab und der nächste Abgleich holt den neuen Stand. Deployt wird nur, wenn `_site/current` (`current.release-<sha>-…`) nicht schon auf diesem Hash steht. Erster echter Lauf am 08.12.2026: 38 s einschließlich `npm ci`, Release 153 MB. Der Build braucht auf dem Host **1,4–1,8 GB RAM** (nicht 470 MB wie auf dem Mac); SSH-Sitzungen und der PHP-FPM-Pool haben kein Speicherlimit, die konsoleH-Node-App dagegen schon.

`hostUpdate` gibt `astro build` nur `PATH`, `HOME`, `TMPDIR`, `LANG`, `MEDIA_HOST` und `PUBLIC_FORM_ENDPOINT` weiter. Die Consent-Tag-IDs (`PUBLIC_GTM_ID`, im Rückfall ohne GTM `PUBLIC_GA_ID`, `PUBLIC_GOOGLE_ADS_ID`, `PUBLIC_GOOGLE_ADS_LABEL`) stehen deshalb in `deploy-config.sh` und werden über den Adapter-Hook `buildEnvironment` an öffentliche Builds übergeben. Das wirkt, sobald `main` diesen Hook enthält: `host-update.mjs` lädt den Adapter aus dem Arbeitsstand des Klons.

Alte Releases werden nicht automatisch gelöscht: je Deploy bleiben ein Ordner unter `_site/` und einer unter `state/runtime-public/` (nach dem ersten Deploy: Release 153 MB, State 626 MB; Kontingent 100 GB). Aufräumen nur, was weder `current` noch `current.previous` ist.

**Reihenfolge vor `HETZNER_DEPLOY=on`:** Erst muss `main` die neue Release-`.htaccess` enthalten. Die alte leitet hinter dem Front-Controller auf den internen Pfad `https://flyingstars.art/_site/current/…` um. Bis dahin ist `_site/current` der Nachweis-Build von `hetzner/pipeline` (f94e39be), einmalig von Hand mit `AFE_PUBLISHED_BRANCH=hetzner/pipeline` deployt; der Host-Klon steht danach wieder auf `origin/main`.

### Previews

`tick.sh` baut Previews für Branches auf GitHub, die `release/*`, `hetzner/*` oder einem der Branches mit Cloudflare-Vorschauziel entsprechen (Liste `preview_branch` in `tick.sh`) **und** `deploy/hetzner/kit/` enthalten; ältere Stände ohne Kit überspringt er (ihre `.htaccess` funktioniert hinter dem Router nicht), bis ein neuer Commit kommt. Gebaut wird nacheinander in einer eigenen Arbeitskopie `~/flyingstars/previews/work` (blobless Klon, `npm ci --omit=dev` nur bei geändertem Lockfile, Bildcache in `~/flyingstars/previews/astro-cache`) mit `SITE_URL=https://preview.flyingstars.art`, kopiert per `rsync -rlc --link-dest` (gleiche Dateien werden Hardlinks auf den vorigen Stand der Preview und auf die Produktion; Probe 08.12.: 1.632 von 1.894 Dateien verlinkt) und per Symlink umgeschaltet. Ein Preview-Lauf dauert auf dem Host 17–37 s. Gibt es den Branch auf GitHub nicht mehr, entfernt der nächste Abgleich die Preview (auch von Hand angelegte). PRs bekommen keine eigene Preview mehr; ein PR-Branch, der eine braucht, heißt `hetzner/…` oder `release/…`. `preview-hetzner.yml` sendet bei Pushes auf diese Branches, beim Löschen eines Branches (wirkt erst, wenn der Workflow auf `main` liegt) und manuell nur das Signal; die Branchliste im Workflow muss zu `preview_branch` passen, entscheidend ist die auf dem Host.

Aufruf: `https://preview.flyingstars.art/__branch/<slug>/` setzt das Cookie `fsb=<slug>` (7 Tage) und leitet auf `/`. Danach zeigt die ganze Domain diesen Branch, wurzelrelative Links und Weiterleitungen funktionieren ohne Astro-`base`. Deep-Links: `/__branch/<slug>/<pfad>` setzt dasselbe Cookie und leitet auf `/<pfad>` (Query bleibt), etwa `/__branch/release-launch-2026-12-7de04917/kontakt/` → `/kontakt/`. Solche Links funktionieren auch in einem Browser ohne Cookie (Safari, Kundengerät). Ohne gültiges Cookie (keins, `fsb=none` oder ein Branch, den es nicht mehr gibt) zeigt die ganze Domain den **Standard-Branch** (seit 09.12.2026): Symlink `_previews/_standard` auf einen Slug, den `preview-host.sh` bei jedem Umschalten neu setzt, nämlich auf `FLYINGSTARS_PREVIEW_DEFAULT` (Branchname, `deploy-config.sh`) oder sonst den zuletzt aktualisierten `release/*`-Branch. `https://preview.flyingstars.art/` zeigt damit ohne Umweg die Launch-Fassung. Die Übersicht aller Previews liegt unter `/__branches` (mit und ohne Cookie). Nur wenn es keinen Standard gibt, gilt der bisherige Weg: `/` zeigt die Übersicht; jede andere Adresse leitet mit 302 dorthin und nimmt Pfad und Query als `?pfad=/kontakt/` mit (`/en/x/?a=1` → `/?pfad=/en/x/?a%3d1`; Buchstaben, Ziffern und `/-._~` bleiben lesbar). Die Übersicht hängt diesen Pfad per JavaScript an ihre Branch-Links, ein Klick öffnet also direkt die angefragte Seite; ohne JavaScript führen sie auf die Startseite des Branches. Ausgenommen sind nur `/.well-known/acme-challenge/` und `/_hook/`. Ein unbekannter Slug in `/__branch/<slug>/<pfad>` setzt `fsb=none` und leitet auf `/<pfad>`, landet also mit Pfad in der Übersicht; `/__branch/` setzt die Auswahl zurück. Kein offener Redirect: Der Rest nach dem Slug darf nicht mit `/` oder `\` beginnen und kein `\` enthalten (sonst Übersicht ohne Pfad), das Ziel ist also immer ein Pfad auf `preview.flyingstars.art`; die Übersicht übernimmt `pfad` nur, wenn er mit genau einem `/` beginnt und weder `\` noch Steuerzeichen enthält, und baut daraus nur Links der Form `__branch/<slug>/…`, die der Router beim Einstieg noch einmal prüft. Die Kodierung von `pfad` nutzt die mod_rewrite-Flags `B`, `BNE=/-._~` und `NE` (`BNE` gibt es ab Apache 2.4.57, Host: 2.4.71). Geprüft mit einem echten lokalen Apache in `scripts/hetzner-apache-behaviour.test.mjs`, die Übersicht in `scripts/hetzner-preview.test.mjs`. Alle Antworten tragen `X-Robots-Tag: noindex, nofollow`. HTML und Dateien ohne Hash bekommen `Cache-Control: private, no-cache` und `Vary: Cookie`: Ein Branch-Update ersetzt Dateien unter derselben URL, und das Cookie wählt den Inhalt; `no-cache` lässt den Browser jede Antwort per ETag nachfragen (304 oder neuer Inhalt), sie ist also nie veraltet, und anders als `no-store` (bis 08.12.) bleiben 304 und der Back/Forward-Cache möglich. Gleiche ETags in zwei Branches gibt es nur bei per Hardlink geteilten, also identischen Dateien. Ausgenommen ist, was die Release-`.htaccess` als `immutable` markiert (Astro-Dateien mit Inhalts-Hash, versionierte Videos und Schriften aus `public/_headers`); deren Inhalt ist unter derselben URL in jedem Branch gleich. Weiterleitungen und Fehler bleiben `private, no-store`. Mit `no-store` für alles lud jede Navigation auf die Startseite rund 3,2 MB neu (Hero-Video, Schriften, Bilder; Cloudflare-Preview: 65 KB über 304), Messung 08.12. in `hetzner/perf`. Wer eine versionierte Datei ändert, muss die Version im Namen erhöhen, sonst zeigt die Preview (wie die Produktion) den alten Stand. Grenze: ein Browser sieht zur selben Zeit einen Branch.

`<slug>` kommt aus `deploy/hetzner/kit/preview-slug.sh` und ist je Branch eindeutig: Ein Branchname, der schon ein gültiger Slug ist (`a–z0–9-`, höchstens 63 Zeichen), bleibt; jeder andere wird normalisiert (höchstens 54 Zeichen) und bekommt 8 Hex-Zeichen von SHA-256 des vollen Namens (`hetzner/pipeline` → `hetzner-pipeline-092a118a`, `release/launch-2026-12` → `release-launch-2026-12-7de04917`). Der Slug ist auch die Concurrency-Gruppe von Deploy und Entfernen. Auf dem Host laufen alle Befehle von `preview-host.sh` nacheinander (`flock` auf `_previews/.meta/lock`); `prepare` löscht abgebrochene Uploads unter `.r/` (nicht verlinkt, älter als ein Tag), `activate` und `remove` entfernen Previews desselben Branches unter einem älteren Namen.

**Sicherheit:** GitHub hält keinen Schlüssel für den Host. Previews entstehen nur aus Branches dieses Repositorys, also nur durch Personen mit Schreibrecht; Forks spielen keine Rolle, weil der Host nur `refs/heads/*` liest. Preview-Code (auch PHP unter `api/` und alles, was `npm ci`/`astro build` ausführen) läuft unter demselben Hosting-Konto wie Produktion und Apps. Das ist ein bewusster Kompromiss des Webhosting-Tarifs: Wer pushen darf, kann über eine Preview Code auf dem Konto ausführen. Getrennte Konten sind nicht eingerichtet.

### Einrichtung und Pflege des Hosts

`deploy/hetzner/setup-host.sh [ssh-ziel] [--force-https] [--rewrite-config]` überträgt `deploy/hetzner/kit/` und richtet idempotent ein: Klon (HTTPS, das Repository ist öffentlich) auf `content/draft` aus `origin/main`, `npm ci --omit=dev`, State, `deploy-config.sh` (nur wenn sie fehlt), `_site/`, `_previews/` und die drei `.htaccess`-Dateien. Eine fremde `public_html/.htaccess` überschreibt es nicht. `--preview-test` legt den Router zusätzlich unter `flyingstars.art/_pvtest/` an (Probeweg ohne Subdomain), `--remove-preview-test` entfernt ihn wieder.

- **Node** stellt Hetzner über einen Wrapper bereit (`/usr/bin/node` wählt `/usr/local/nodejs/$NODEVERSION`). `deploy-config.sh` setzt Node 26 fest in den `PATH`. Die konsoleH-Node-App läuft als systemd-Dienst mit Socket-Aktivierung: Die Shim übernimmt den **ersten** `listen()` des Prozesses (beim Editor der Editor-Server), `AFE_PORT` ist dort bedeutungslos.
- **`.env`-Falle:** Dieselbe Shim lädt automatisch `.env`, `.env.dev`/`.env.prod` und `ENVFILE_PATH` aus dem Arbeitsverzeichnis. Im Host-Klon darf deshalb keine `.env` liegen (das Setup warnt). SSH-Deploys laden keine `.env`.
- **Token:** `~/.npmrc` mit `read:packages` (gopass `kunden/flyingstars/github/packages-read-token`), nur per Pipe schreiben, nie ausgeben.
- **Pull-Deploy statt SSH aus Actions (seit 08.12.2026):** konsoleH lehnt Optionen wie `command=` oder `no-pty` in `authorized_keys` ab, ein Actions-Schlüssel hätte also vollen Zugriff auf das Konto (Apps, SMTP-Konfiguration). Deshalb gibt es keinen. Ablauf: Workflow → `deploy/hetzner/signal-host.sh` → `POST http://preview.flyingstars.art/_hook/deploy.php` → `tick.sh`.
  - **Hook** `deploy/hetzner/kit/deploy-hook.php`, auf dem Host fest unter `_previews/_hook/deploy.php` (eigener Ordner mit eigener `.htaccess`, unabhängig von jedem Release; das Branch-Cookie wirkt dort nicht). Er nimmt keine Eingaben an: Der Body (`{"ts":<unix>}`) dient nur der HMAC-SHA256-Signatur (`X-Hub-Signature-256`, wie GitHub) und dem Alterstest (±300 s). Geheimnis: `~/flyingstars/config/deploy-hook-secret` (600, von `setup-host.sh` erzeugt) und Actions-Secret `DEPLOY_HOOK_SECRET`. Übertragen ohne Ausgabe: `ssh flyingstars-hetzner 'cat ~/flyingstars/config/deploy-hook-secret' | gh secret set DEPLOY_HOOK_SECRET -R marc-viladrich/flyingstars-site`. Höchstens ein Start je 10 s; ein Signal in dieser Zeit setzt nur `~/flyingstars/run/pending`, das der laufende Abgleich abarbeitet. Ein geleaktes Geheimnis erlaubt also nur, einen Abgleich mit GitHub anzustoßen. Antworten: 202 gestartet, 401 Signatur falsch oder veraltet, 405 kein POST, 503 kein Geheimnis.
  - **URL:** `http://`, weil `preview.flyingstars.art` zwar schon auf Hetzner zeigt, aber noch kein Zertifikat hat (Stand 08.12.2026). Ein Mitlesender könnte ein Signal binnen 300 s wiederholen, was nur einen weiteren Abgleich auslöst. Sobald Let's Encrypt für `preview` installiert ist, die Repository-Variable `DEPLOY_HOOK_URL=https://preview.flyingstars.art/_hook/deploy.php` setzen (ohne Variable gilt die `http`-Adresse).
  - **`tick.sh`** (`~/flyingstars/deploy-kit/tick.sh`): `git ls-remote` des öffentlichen Repositorys, dann Produktion und Previews wie oben, strikt nacheinander (`flock` auf `~/flyingstars/run/tick.lock`). Ein Aufruf, der die Sperre nicht bekommt, hinterlässt `pending`; der laufende Durchgang gleicht danach noch einmal ab. Ein Stand, dessen Build scheiterte, wird erst mit einem neuen Commit erneut versucht (oder `sh ~/flyingstars/deploy-kit/tick.sh --retry`). Ist GitHub nicht erreichbar, ändert der Lauf nichts. Protokoll `~/flyingstars/logs/tick.log` (Rotation bei 2 MB, 5 Generationen), Zustand je Ziel `~/flyingstars/run/state/` und zusammengefasst `~/flyingstars/run/status.json` (außerhalb des Webroots). Das Kit selbst kommt nie aus GitHub auf den Host, nur über `setup-host.sh`.
  - **Produktion ist zweistufig geschaltet:** Der Host deployt `main` nur, wenn `~/flyingstars/config/production-auto-deploy` existiert (`touch` zum Einschalten, `rm` zum Ausschalten). `HETZNER_DEPLOY=on` sorgt nur dafür, dass Pushes auf main sofort signalisieren; ohne die Variable kommt main mit dem nächsten Cron-Lauf, sofern die Datei existiert. Beides erst nach dem Merge von `release/launch-2026-12` nach main einschalten. Manueller Lauf für einen anderen Branch: `FLYINGSTARS_PRODUCTION_BRANCH=<branch>` (setzt `AFE_PUBLISHED_BRANCH`, rebasiert also den Entwurf auf diesen Branch).
  - **Cron als Rückweg:** konsoleH → Cronjob-Manager, alle 5 Minuten, Interpreter `/bin/bash`, Befehl `/usr/home/gbg9jya/flyingstars/deploy-kit/tick.sh` (Hetzner erlaubt mindestens 1 Minute; ein Lauf ohne Änderung dauert etwa 1 s). Fängt verlorene Signale und gelöschte Branches auf, solange der `delete`-Trigger noch nicht auf main liegt. Hetzner beendet laut Doku Cronjobs, die „zu viele Ressourcen“ brauchen; Builds laufen deshalb in der Regel über den Hook (PHP-FPM-Pool ohne Speicherlimit, abgekoppelte Prozesse liefen in der Probe über 7 Minuten weiter).
  - **Grenze:** Wird ein Build hart abgebrochen (FPM-Neustart, Cron-Kill), bleibt der alte Stand online. `host-update.mjs` kann dann `.git/flyingstars-operation.lock` hinterlassen (PID prüfen, siehe oben).
- **Editor-Neustart:** seit 08.12.2026 `DEPLOY_RESTART_CMD="sh $HOME/flyingstars/bin/editor-ensure.sh --restart"` (geprüft: kehrt nach 1 s zurück, neuer Prozess gesund). Der Editor läuft nicht als konsoleH-Node-App, sondern als eigener Prozess hinter einer `.htaccess`-Proxy-Subdomain, siehe [Editor auf Hetzner](editor-hetzner.md).

### Klicks in konsoleH

1. **Public SSH Keys → Edit keyfile:** Seit 08.12.2026 steht dort nur noch Marcs Schlüssel (der Actions-Schlüssel ist entfernt, Sicherung `~/.ssh/authorized_keys.bak-20261208-pull`). Den Keyfile in konsoleH einmal mit genau diesem Inhalt speichern, damit konsoleH den entfernten Schlüssel nicht aus seinem eigenen Stand zurückschreibt.
2. **Subdomain `preview`** mit Ziel `_previews`: angelegt und geprüft (08.12.2026).
3. **DNS am Umstelltag:** `preview` muss wie `@` und `www` auf 213.133.104.59 zeigen (heute löst es noch über IONOS auf 217.160.0.192 auf).
4. **SSL/HTTPS → SSL-Accounts:** Let's Encrypt für `flyingstars.art`, `www`, `preview` (und später `editor`), erst nach der DNS-Umstellung. Danach `deploy/hetzner/setup-host.sh --force-https`. Die Dateivalidierung braucht `/.well-known/acme-challenge/<token>` als einfache Datei aus der jeweiligen Docroot: Front-Controller und Preview-Router lassen diesen Pfad vor allen anderen Regeln durch (ohne Hostprüfung, Branch-Cookie, `_site/current` und HTTPS-Umleitung, auch für `www.preview.flyingstars.art`); auf dem Host am 08.12.2026 mit einer Probedatei geprüft (200 für `preview`, `www.preview`, `flyingstars.art`, `www`). `preview` zeigt schon auf Hetzner, das Zertifikat dafür geht also bereits jetzt; danach `DEPLOY_HOOK_URL` auf `https://` stellen.
5. **Editor:** Domain `editor.flyingstars.art` anlegen und Node.js aktivieren, wie im Hub-Dokument `hetzner-faehigkeiten.md`, Abschnitt „Klicks in konsoleH“, Punkte 1–2 (Arbeitsverzeichnis `flyingstars/site`, Memory Limit mindestens 2048 MB).

## Einmalige Einrichtung durch Marc

1. GitHub-Repository wählen und die lokale Implementierung über einen normalen PR nach main übernehmen. Es wurde hier nichts zu einem echten Remote gepusht. `main` muss direkte Fast-forward-Pushes des redaktionellen Host-Schlüssels erlauben; ein zwingender PR-only-Schutz für diesen Schlüssel verhindert die Editor-Freigabe.
2. GitHub hält keine Zugangsdaten für den Host. Einziges Secret für Hetzner: `DEPLOY_HOOK_SECRET` (siehe Pull-Deploy). Die SSH-Secrets `DEPLOY_HOST`, `DEPLOY_USER`, `DEPLOY_PORT`, `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `DEPLOY_PATH` sind am 08.12.2026 gelöscht.
3. Erledigt 08.12.2026: Deploy-Key „hetzner-editor-host“ mit Schreibrecht, Schlüssel nur auf dem Host, nur als Push-URL des Host-Klons (Details und nötige Änderung am Branch-Schutz in [Editor auf Hetzner](editor-hetzner.md#git-deploy-key-des-hosts)). Fetch und Pull-Deploy brauchen keinen Schlüssel (öffentliches Repository über HTTPS).
4. Seit 08.12.2026 erledigt `deploy/hetzner/setup-host.sh` die Schritte 4, 5 (ohne konsoleH-Node-App) und 7; siehe oben. Node 26 LTS oder weiterhin Node 24 ab 24.15, Git und npm auf dem Account prüfen. `node editor/hosting-probe.mjs --build <klon>` misst die tatsächlichen Rechte und Ressourcen. Für das private Editor-Paket ein Token mit nur `read:packages` in `~/.npmrc` des Accounts (`//npm.pkg.github.com/:_authToken=…`, Rechte 600). Erster Clone außerhalb `public_html`, `npm ci --omit=dev`, `git switch -c content/draft origin/main`. Falls es bereits einen Remote-Entwurf gibt, diesen bewusst als Startstand wählen.
5. Private State-Ablage und öffentlichen Apache-Webroot einrichten. Die öffentliche Domain bleibt eine statische Apache-Domain. Die Editor-Subdomain wird in konsoleH als Node-App mit Arbeitsverzeichnis `<klon>`, Startskript `editor/server.mjs`, HTTPS, Logdatei, Node-Version und geeignetem Speicherlimit eingerichtet. `AFE_AUTH=on`, `AFE_SITE_ROOT`, `AFE_EDITOR_ORIGIN`, `AFE_CANONICAL_ORIGIN`, State-, Webroot- und Portvariablen setzen. Der Proxy muss den öffentlichen Host unverändert weitergeben; erst wenn `editor/hosting-probe.mjs` zeigt, dass er `X-Forwarded-For` setzt, `AFE_TRUSTED_PROXIES` auf seine IP stellen (sonst teilen sich alle Editoren ein Login-Limit). Lauscht der Proxy nicht über Loopback, `AFE_HOST` setzen. Für den Anfang `AFE_PREVIEW=static` (Vorschau ohne zweiten Dauerprozess); `live` erst, wenn das Speicherlimit einen dauerhaften `astro dev` trägt. Die bisherigen Namen bleiben gültig.
6. Mit `node editor/manage-accounts.mjs add marc --name "Marc Viladrich" --email hey@marcviladrich.com` ein Konto im privaten State anlegen (Passwort mindestens 15 Zeichen, wird im Terminal abgefragt). Wer eine alte `editor-accounts.json` mitbringt, führt stattdessen einmal `node editor/manage-accounts.mjs migrate` aus. Beim ersten Login auf HTTPS richtet jede Person eine Authenticator-App ein und sichert ihre zehn Wiederherstellungscodes.
7. Unter `$HOME/.config/flyingstars/deploy-config.sh` mit Modus 600 dieselben öffentlichen Origins, Pfade, Node-PATH, nötige Buildvariablen und `DEPLOY_RESTART_CMD` als Shell-Exports eintragen. `tick.sh` lädt diese private Datei; konsoleH-Umgebungsvariablen werden nicht automatisch an Cron, PHP oder SSH vererbt. Kein `.env` im Klon nötig.
8. Neustart am echten Account prüfen, dann `node editor/deploy/host-update.mjs` und anschließend eine reale Code-PR sowie Save/Freigabe testen. Kandidaten für den Neustart sind ein von Hetzner bestätigter konsoleH-Automationsweg, ein bestätigter Restart-Dateitrigger oder das Beenden des eigenen Node-Prozesses bei belegtem Supervisor-Neustart. Keiner dieser Wege ist hier verifiziert; keinen davon ungeprüft als Produktionsbefehl eintragen.

`deploy-cloudflare-preview.yml` ersetzt das frühere automatische `deploy.yml`. Es läuft ausschließlich per `workflow_dispatch` und bleibt bis zum Launch neben `preview-hetzner.yml` bestehen. Der automatische Produktionsweg ist Hetzner. `agent.yml` und `content-intake.yml` öffnen weiterhin PRs gegen main.

## Nachweis und Rückweg

`node --test editor/test/pipeline-e2e.test.mjs` baut offline ein lokales bare `github.git`, einen Entwicklerklon und einen Host-Klon mit eigenem State. Geprüft werden CI, echte Produktionsinstallation aus dem npm-Cache, Code-Deploy und Neustartmarker, Save-Push, Freigabe bis ins öffentliche HTML, Rebase mit unveröffentlichtem Inhalt, Konflikt mit unverändertem Klon und weiter antwortendem Handler sowie Buildfehler ohne Aktivierung. Gesonderte Sync-Tests prüfen langsame Pushes und Retry. Es wird kein echter Remote verwendet.

`npm run ci` schreibt die Ausgabe der laufenden Prüfungen direkt ins Log. Die Tests haben einschließlich des Offline-Deploytests 45 Minuten Zeit. Die darin gestartete CI-Prüfung hat ohne rekursiven Deploytest 25 Minuten für die Tests. Normale Editor-Fixtures laden nur die fürs Bauen relevanten Medien. Die Offline-CI-Fixture behält zusätzlich die archivierten Videoencodes für den Payload-Guard.

Nicht lokal belegbar sind GitHub-Secrets und tatsächliche Action-Ausführung, TLS/DNS am Account, konsoleH-Proxy und Neustart, Apache-Symlinkrechte, Ressourcenlimit und echte Medienabrufe. Die bisherigen Browser-/Lighthouse-Gates werden im Offline-E2E nicht ausgeführt. `scripts/hetzner-pull-deploy.test.mjs` prüft den Hook (PHP-CLI, läuft überall) und `tick.sh` gegen ein lokales Repository (braucht `flock`, also auf dem Host oder unter Linux ausführen).

Für einen Code-Rollback den problematischen main-Commit durch `git revert` in einem PR zurücknehmen, CI abwarten und Deployment erneut starten. Der Rebase erhält die noch unveröffentlichten Inhalte. Bei inhaltlichem Konflikt zuerst manuell zusammenführen. Für einen sofortigen öffentlichen Rückweg den Webroot unter demselben Repository-Lock atomar auf das Ziel von `<webroot>.previous` zurückschalten; die unveränderlichen Artefakte in `runtime-public/<hash>/site` bleiben verfügbar. Ein öffentlicher Rückweg allein setzt Editorcode und main nicht zurück.

## Entwicklerrechner: lokal freigeben, dann hochladen

Bis der Host steht (und danach für die Entwicklung) läuft der Editor lokal mit `AFE_UPLOAD_REMOTE=github` und `AFE_LIVE_URL=https://flyingstars-site.pages.dev`. „Freigeben“ baut die lokale Veröffentlichung (`http://127.0.0.1:4543/`) und schiebt nur das lokale `main` vor. Ist der freigegebene Stand nicht auf GitHub, bietet der Editor „Hochladen“ an: Er holt `main` von GitHub, lehnt ab, wenn dort Commits liegen, die lokal fehlen (dann `git pull`), und pusht sonst ohne Force. Entwürfe werden in diesem Modus nicht gepusht. `deploy-cloudflare.yml` baut jeden Push auf main und stellt ihn direkt auf Cloudflare Pages (Staging, Produktionsbranch `main`, 1–2 min); `ci.yml` läuft dafür nicht. `deploy-hetzner.yml` bleibt aus, bis die Repository-Variable `HETZNER_DEPLOY=on` gesetzt ist.

GitHub-Schutz für `main`: Admins (Marcs SSH-Schlüssel) dürfen direkt pushen, für PRs ist der Check `gates` Pflicht, Force-Push und Löschen sind gesperrt. Ein Deploy-Key kann diesen klassischen Schutz nicht umgehen; für Editor-Freigaben auf dem Host muss er zum Launch durch ein Ruleset mit Bypass für Deploy-Keys ersetzt werden ([Editor auf Hetzner](editor-hetzner.md#git-deploy-key-des-hosts)).

