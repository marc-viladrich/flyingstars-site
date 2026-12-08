# Editor auf Hetzner: Subdomain-Ordner mit `.htaccess`-Proxy

Stand 08.12.2026 abends: **eingerichtet und läuft** (Editor-Paket 0.4.0). Es fehlt nur das Zertifikat für
`editor.flyingstars.art`; bis dahin leitet HTTP auf HTTPS um, und HTTPS liefert das `*.your-server.de`-Zertifikat.
Dieser Weg ersetzt die konsoleH-Node-App aus `docs/deployment.md`: Die Node-App bräuchte `editor.flyingstars.art`
als eigene Domain im Paket; hier ist `editor` eine normale konsoleH-**Subdomain** von `flyingstars.art` (keine
Zusatzdomain, keine Zusatzkosten).

```text
Browser ─HTTPS→ Hetzner-Frontproxy (TLS, X-Forwarded-Proto) → Apache, Subdomain editor → public_html/_editor/.htaccess
        ─[P]→ http://127.0.0.1:38542  (node editor/server.mjs, gestartet und überwacht von editor-ensure.sh)
```

Voraussetzung: Editor-Paket ab **0.4.0** (`astro-frontend-editor`). Bis 0.3.1 lehnt der Editor die Anfragen
ab, weil Apache `Host` auf `127.0.0.1:<port>` umschreibt (`ProxyPreserveHost` ist in `.htaccess` nicht
erlaubt). Ab 0.4.0 gilt bei Verbindungen von `AFE_TRUSTED_PROXIES` der letzte Eintrag von `X-Forwarded-Host`
(Apache hängt den echten Host an), `X-Forwarded-Proto` muss `https` sein, wenn er kommt, und mit
`AFE_PROXY_SECRET` zählen diese Köpfe nur, wenn Apache den geheimen Kopf mitschickt. Die Paket-Doku dazu:
`node_modules/astro-frontend-editor/docs/authentication.md`, Abschnitt „Hinter einem Reverse-Proxy“.

## Stand bis zum Launch (wichtig)

`main` hat noch Paket 0.3.1. Damit der Editor schon jetzt mit 0.4.0 läuft, steht der Host-Klon auf
**`release/launch-2026-12`**: `content/draft` wurde am 08.12. auf `origin/release/launch-2026-12` gesetzt (vorher
gleich `origin/main`, keine eigenen Commits), danach `npm ci --omit=dev`. Der lokale Ref `main` blieb `origin/main`.
Folgen und Sicherungen:

- **Entwürfe** pusht der Editor nach `content/draft` auf GitHub (Fast-forward vom alten Stand `ce63f4ee`; beim
  ersten Start am 08.12. auf `822e38f8` geprüft). Kein Workflow reagiert auf diesen Branch.
- **Freigeben ist bis zum Launch wirkungslos, zweifach:** (1) `editor.env` setzt `AFE_PUBLIC_WEBROOT` auf den
  privaten Ordner `~/flyingstars/prelaunch-public/current`; `_site/current` (Nachweis-Build `f94e39be`) fasst der
  Editor nicht an. Der Editor aktiviert dort beim Start den Build des lokalen `main` (`5b8cd54b`). (2) Der Push
  nach `main` scheitert am Branch-Schutz (unten). Ein Freigabeversuch würde vorher die 368 Release-Commits auf
  `origin/main` rebasen und bauen; ergebnislos, aber unnötig. Bitte bis zum Launch nicht freigeben.
- **Code-Updates des Release-Branches** kommen nicht automatisch (der Produktions-Deploy aus `tick.sh` ist aus).
  Von Hand: `cd ~/flyingstars/site && git fetch origin release/launch-2026-12 && git rebase
  origin/release/launch-2026-12 && npm ci --omit=dev && sh ~/flyingstars/bin/editor-ensure.sh --restart`
  (nur bei sauberem Klon; ein Rebase mit gespeicherten Entwürfen ersetzt danach `content/draft` per Lease).

**Zum Launch**, nach dem Merge von `release/launch-2026-12` nach `main` (als Merge-Commit, nicht Squash: sonst
kann der Rebase des Host-Entwurfs auf `main` die Release-Commits nicht als enthalten erkennen): Branch-Schutz umstellen (unten), in
`~/.config/flyingstars/editor.env` die Zeile `AFE_PUBLIC_WEBROOT=…/prelaunch-public/current` löschen, dann
`touch ~/flyingstars/config/production-auto-deploy` (der nächste `tick.sh` rebasiert den Entwurf auf `main`, baut,
schaltet `_site/current` um und startet den Editor über `DEPLOY_RESTART_CMD` neu). Danach
`~/flyingstars/prelaunch-public` löschen.

## Git: Deploy-Key des Hosts

- Schlüssel `~/.ssh/flyingstars-site-deploy` (ed25519, auf dem Host erzeugt, verlässt ihn nie), als GitHub-Deploy-Key
  „hetzner-editor-host“ mit Schreibrecht nur für `marc-viladrich/flyingstars-site` (ID 172539850).
- `~/.ssh/config`: `Host github-flyingstars-site` → `github.com`, `IdentitiesOnly yes`, `StrictHostKeyChecking yes`,
  `UserKnownHostsFile ~/.ssh/known_hosts_github` (Schlüssel aus `gh api meta`, ED25519
  `SHA256:+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU`).
- Im Host-Klon nur die **Push**-URL: `git remote set-url --push origin
  git@github-flyingstars-site:marc-viladrich/flyingstars-site.git`. Fetch bleibt HTTPS (öffentliches Repo), und
  `remote-setup.sh` prüft `git remote get-url origin` weiter gegen die HTTPS-Adresse.

**Branch-Schutz von `main` blockiert die Freigabe.** `main` hat einen klassischen Schutz mit „Require a pull
request“ (0 Reviews), Pflicht-Check `gates` (strict) und `enforce_admins: false`. Ausnahmen davon gelten nur für
Admins; ein Deploy-Key ist nie Admin und kann im klassischen Schutz nicht als Ausnahme eingetragen werden. Ein
Push des Editors nach `main` wird also abgelehnt (bis zum Launch erwünscht). Nötige Änderung zum Launch: den
klassischen Schutz durch ein **Ruleset** für `main` ersetzen, mit denselben Regeln (Pull Request mit 0 Reviews und
Pflicht-Auflösung von Kommentaren, Status-Check `gates` strict, Force-Push und Löschen gesperrt) und der
Bypass-Liste **„Repository admin“ (always)** und **„Deploy keys“ (always)**; danach den klassischen Schutz löschen.
Per API etwa:

```sh
gh api -X POST repos/marc-viladrich/flyingstars-site/rulesets --input - <<'EOF'
{"name":"main","target":"branch","enforcement":"active",
 "conditions":{"ref_name":{"include":["refs/heads/main"],"exclude":[]}},
 "bypass_actors":[{"actor_id":5,"actor_type":"RepositoryRole","bypass_mode":"always"},
                  {"actor_type":"DeployKey","bypass_mode":"always"}],
 "rules":[{"type":"deletion"},{"type":"non_fast_forward"},
  {"type":"pull_request","parameters":{"required_approving_review_count":0,"dismiss_stale_reviews_on_push":true,
    "require_code_owner_review":false,"require_last_push_approval":false,"required_review_thread_resolution":true}},
  {"type":"required_status_checks","parameters":{"strict_required_status_checks_policy":true,
    "required_status_checks":[{"context":"gates","integration_id":15368}]}}]}
EOF
gh api -X DELETE repos/marc-viladrich/flyingstars-site/branches/main/protection
```

Nicht vor dem Merge umstellen: Sonst schiebt ein Klick auf „Freigeben“ den ganzen Release-Branch am PR vorbei
nach `main`.

## Warum der geheime Kopf

Auf dem Webhosting teilen sich viele Kunden einen Server. Jeder von ihnen erreicht `127.0.0.1:38542` und
könnte dort `X-Forwarded-For` frei setzen, um das Login-Limit (fünf Versuche pro Minute und Adresse) zu
umgehen. Mit `AFE_PROXY_SECRET` liest der Editor `X-Forwarded-*` nur, wenn die Anfrage
`X-AFE-Proxy-Secret` mit dem richtigen Wert trägt; den setzt allein unsere `.htaccess` (und überschreibt dabei
jeden Wert aus dem Browser). Andere Prozesse zählen dann alle als `127.0.0.1` und teilen sich dieses Limit.
Die Anmeldeseite selbst erreichen sie trotzdem, wenn sie `Host: editor.flyingstars.art` direkt setzen (gemessen:
200); das ist kein Fehler, das Geheimnis schützt nur die Client-Adresse. Passwort (ab 15 Zeichen) und TOTP gelten
ohnehin.

## Dateien und Pfade

```text
/usr/www/users/gbg9jya/_editor/.htaccess              Docroot der Subdomain editor (nur diese Datei), 604, Gruppe users
/usr/home/gbg9jya/flyingstars/site                    Host-Klon (AFE_SITE_ROOT), bis zum Launch auf release/launch-2026-12
/usr/home/gbg9jya/flyingstars/state                   AFE_STATE_DIR (Konten in runtime-private/, Builds, Übersetzungsspeicher)
/usr/home/gbg9jya/flyingstars/prelaunch-public/       Ziel von Freigaben bis zum Launch (danach löschen)
/usr/home/gbg9jya/flyingstars/bin/editor-ensure.sh    Start, Watchdog, Neustart (aus deploy/hetzner/kit/, 700)
/usr/home/gbg9jya/.config/flyingstars/editor.env      Editor-Variablen inkl. Geheimnis (600)
/usr/home/gbg9jya/.ssh/flyingstars-site-deploy        Deploy-Key (600), dazu ~/.ssh/config und known_hosts_github
/usr/home/gbg9jya/flyingstars/run/editor.pid          PID des laufenden Editors
/usr/home/gbg9jya/flyingstars/logs/editor.log         Ausgabe des Editors (Rotation bei 5 MB)
```

`deploy-config.sh` (von `setup-host.sh`) liefert `AFE_SITE_ROOT`, `AFE_STATE_DIR`,
`AFE_PUBLIC_WEBROOT=/usr/www/users/gbg9jya/_site/current`, `AFE_CANONICAL_ORIGIN`,
`AFE_EDITOR_ORIGIN=https://editor.flyingstars.art`, `AFE_GIT_REMOTE=origin`, Node 26 im `PATH` und seit
08.12.2026 `DEPLOY_RESTART_CMD="sh $HOME/flyingstars/bin/editor-ensure.sh --restart"` (vorige Fassung:
`~/flyingstars/backup/deploy-config.sh.2026-12-08-vor-editor`); sie enthält keine Geheimnisse. Die Editor-eigenen
Werte kommen in `editor.env`, das danach geladen wird und Vorrang hat.

## `.htaccess` für `public_html/_editor`

Wortgleich mit dem getesteten Block der Paket-Doku (0.4.0, `test/runtime/reverse-proxy.test.mjs` startet damit
einen echten Apache 2.4), Origin und Port eingesetzt. `@SECRET@` ersetzt das Einrichten (unten).

```apache
# Editor-Subdomain: jede Anfrage geht an den Editor auf 127.0.0.1, aus diesem Ordner wird nichts ausgeliefert.
Options -Indexes
DirectoryIndex disabled
<FilesMatch "\.(php|phtml|phar|cgi|pl)$">
  Require all denied
</FilesMatch>
Header always set X-Robots-Tag "noindex, nofollow"
RewriteEngine On
# Let's-Encrypt-Dateivalidierung des Hosters (Datei im Ordner, Abruf über HTTP) läuft nicht durch den Editor.
RewriteRule ^\.well-known/acme-challenge/ - [L]
# Nur HTTPS weiterleiten. Umleiten nur, wenn weder Apache noch ein Frontproxy HTTPS meldet (keine Schleife).
RewriteCond %{HTTPS} !=on
RewriteCond %{HTTP:X-Forwarded-Proto} !=https
RewriteRule ^ https://editor.flyingstars.art%{REQUEST_URI} [R=301,L,NE]
# Weist die Anfrage als vom Proxy kommend aus; überschreibt einen Wert des Browsers (AFE_PROXY_SECRET).
RequestHeader set X-AFE-Proxy-Secret "@SECRET@"
RewriteRule ^(.*)$ http://127.0.0.1:38542/$1 [P,L]
```

Anmerkungen:

- Der Front-Controller in `public_html/.htaccess` wirkt nur für `flyingstars.art|www` und setzt keine Header;
  `_editor/.htaccess` hat eigene Rewrite-Regeln und ersetzt damit die geerbten. Über `flyingstars.art/_editor/`
  ist der Ordner nicht erreichbar (der Front-Controller schreibt alles nach `_site/current` um → 404).
- Der Proxy hält Sitzungen nicht fest und puffert die NDJSON-Fortschrittsmeldungen beim Freigeben eventuell; das
  stört nur die Fortschrittsanzeige, nicht das Ergebnis. Lange Läufe (Freigabe mit Build ca. 10–40 s) liegen unter
  den üblichen Proxy-Timeouts von 60 s; bei Zeitüberschreitung den Fall im Log prüfen.
- Uploads: Medien bis zur Grenze des Adapters (`mediaPolicy.maxBytes`) und Speichern bis 20 MB JSON gehen durch
  Frontproxy und Apache. Ein 413 vom Frontproxy wäre beim ersten großen Bild sichtbar; dann Hetzner fragen.
- Port `38542` war am 08.12. frei (`curl -s -m 2 http://127.0.0.1:38542/` → Exit 7). Bei Änderung Port in
  `editor.env` und `.htaccess` gemeinsam ändern.

**Rechte: `604`, Gruppe `users`** (nicht `640`). Apache liest als `www-data` und ist für unsere Dateien „other“;
`640` gäbe 403/500. Andere Kunden sind in der Gruppe `users`, und für sie gilt die (leere) Gruppenspalte; dazu ist
`/usr/www/users` selbst `d--x--x--- www-data:users`. Das Geheimnis lesen also nur wir und Apache. Geprüft:
`curl -sI http://editor.flyingstars.art/editor/login` → 301 auf `https://…` (die Datei wird gelesen).

## `~/.config/flyingstars/editor.env`

```sh
# FlyingStars-Editor (Proxy-Weg, docs/editor-hetzner.md). Rechte 600.
export AFE_PORT=38542
export AFE_HOST=127.0.0.1
export AFE_TRUSTED_PROXIES=127.0.0.1,::1
export AFE_PROXY_SECRET=...        # derselbe Wert steht in /usr/www/users/gbg9jya/_editor/.htaccess
export AFE_PREVIEW=static          # Vorschau per astro build je Änderung, kein zweiter Dauerprozess
export AFE_AUTH=on
# Bis zum Launch (siehe oben), dann löschen:
export AFE_PUBLIC_WEBROOT=/usr/home/gbg9jya/flyingstars/prelaunch-public/current
# Optional: export AFE_DEEPL_API_KEY=...  (Übersetzungsvorschläge)
```

So angelegt (beide Dateien mit `cat > … <<'EOF'`, also ohne Shell-Ersetzung, sonst gehen `$1` und `%{…}`
verloren), dann dasselbe Geheimnis in beide, ohne es auszugeben:

```sh
umask 077; s=$(openssl rand -hex 32)
sed -i "s/^export AFE_PROXY_SECRET=[^ ]*/export AFE_PROXY_SECRET=$s/" ~/.config/flyingstars/editor.env
sed -i "s/@SECRET@/$s/" /usr/www/users/gbg9jya/_editor/.htaccess; unset s
chmod 600 ~/.config/flyingstars/editor.env
chgrp users /usr/www/users/gbg9jya/_editor/.htaccess; chmod 604 /usr/www/users/gbg9jya/_editor/.htaccess
```

Zum Rotieren dasselbe mit dem alten Wert statt `@SECRET@`, dann `editor-ensure.sh --restart`.

## `editor-ensure.sh` (Start, Watchdog, Neustart)

Quelle: `deploy/hetzner/kit/editor-ensure.sh`; `setup-host.sh` (über `remote-setup.sh`) installiert es nach
`~/flyingstars/bin/editor-ensure.sh` (700). Ein Befehl für drei Aufrufer: Watchdog (`tick.sh`, ohne Argument),
Deploy (`--restart` als `DEPLOY_RESTART_CMD`) und Hand (`--status`, `--stop`). Er kehrt immer schnell zurück und
wartet nie auf einen fertig gestarteten Editor; Deploy und Editor teilen sich den Repository-Lock, ein wartender
Neustart liefe sonst in einen Lock-Timeout (`docs/deployment.md`). Ohne `editor.env` tut der Watchdog nichts.

- Start: `nohup setsid node editor/server.mjs` im Host-Klon, `umask 022` (Freigaben müssen für Apache lesbar
  sein), Ausgabe nach `logs/editor.log`, PID nach `run/editor.pid`.
- Gesund heißt: `GET /editor/login` auf `127.0.0.1:$AFE_PORT` mit `X-Forwarded-Host`, `X-Forwarded-Proto: https`
  und geheimem Kopf (über stdin an curl, nicht in der Prozessliste) antwortet 200. Antwortet ein Prozess länger
  als 180 s nicht, startet der Watchdog ihn neu.
- Abweichungen vom ersten Entwurf: (1) Der Editor erbt die Sperre des Skripts (fd 9) nicht (`9>&-`); sonst hätte
  er sie dauerhaft gehalten, jeder Watchdog-Lauf hätte aufgegeben und `--restart` wäre in den 30-s-Timeout gelaufen.
  (2) Prozesse sind nicht in jedem Kontext sichtbar: Der Deploy-Hook (und damit `tick.sh` und `DEPLOY_RESTART_CMD`
  nach einem Hook-Deploy) läuft in `php84-fpm_gbg9jya.service`, dessen `/proc` (hidepid) Prozesse aus SSH und Cron
  ausblendet, und umgekehrt. `kill` erreicht sie trotzdem. Deshalb prüft der Watchdog zuerst die Gesundheit über
  HTTP, eine unsichtbare PID aus der PID-Datei gilt, wenn sie lebt und der Port belegt ist, die Laufzeit kommt aus
  dem Alter der PID-Datei, und ein Start unterbleibt, solange der Port belegt ist. Der erste Entwurf hatte aus dem
  Hook heraus einen zweiten Editor gestartet (`EADDRINUSE`) und dabei die PID-Datei überschrieben.

**Einbindung:** `tick.sh` ruft `~/flyingstars/bin/editor-ensure.sh` am Ende jedes Laufs auf, außerhalb der
Build-Sperre, und auch dann, wenn ein anderer Lauf die Sperre hält (sonst gäbe es während langer Builds keinen
Watchdog). Damit genügt der `tick.sh`-Cronjob alle 5 Minuten; ein eigener Cronjob für `editor-ensure.sh` ist
nicht nötig. Per `nohup` gestartete Prozesse überleben SSH-Abmeldungen, aber keinen Neustart des Servers
(`hetzner-faehigkeiten.md`, Abschnitt 2); der nächste Cron-Lauf startet den Editor dann neu. Startet ihn der
Deploy-Hook (PHP-FPM), lebt er in dessen cgroup und endet bei einem FPM-Neustart; auch dann hilft der nächste
Cron-Lauf.

## Konten

Paket 0.4.0 kennt keinen Einrichtungslink; Konten legt `manage-accounts.mjs add` mit Passwort an. Für Marc am
08.12.2026: Konto `marc` (Marc Viladrich, hey@marcviladrich.com) mit einem zufälligen Startpasswort (39 Zeichen,
auf dem Host erzeugt, über `AFE_NEW_PASSWORD` übergeben, nie ausgegeben), danach `mustChangePassword = 1` in
`editor-auth.sqlite` gesetzt (wie bei `accounts migrate`). Das Startpasswort liegt in gopass unter
`kunden/flyingstars/editor/marc-initial-password` (per stdin aus dem Host gelesen, Host-Kopie gelöscht). Erste
Anmeldung über HTTPS: Startpasswort → neues Passwort (Pflicht) → Authenticator einrichten →
Wiederherstellungscodes sichern. Das Startpasswort läuft nicht ab, gilt aber nur bis zu diesem ersten Wechsel;
`manage-accounts.mjs list` zeigt bis dahin „Passwortwechsel nötig“. Weitere Konten (Moritz, FlyingStars) auf
dieselbe Weise:

```sh
. ~/.config/flyingstars/deploy-config.sh; . ~/.config/flyingstars/editor.env; cd ~/flyingstars/site
node editor/manage-accounts.mjs add moritz --name "…" --email …   # Passwort verdeckt abgefragt (oder AFE_NEW_PASSWORD)
```

Vor HTTPS kann sich niemand anmelden: Über einen SSH-Tunnel fehlt der geheime Kopf, der Editor sieht
`Host: 127.0.0.1:38542` und antwortet 403 (so gewollt).

## Nachweis (08.12.2026)

```text
editor-ensure.sh --status              läuft, gesund: PID … (Start bis gesund 26 s inkl. Initial-Build, Neustart 1 s)
127.0.0.1:38542 ohne Köpfe             403 {"error":"Host nicht erlaubt."}
  X-Forwarded-Host ohne/falsches Geheimnis   403 Host nicht erlaubt
  Geheimnis + Host + https             200
  Geheimnis + Host + http              403 Protokoll nicht erlaubt (X-Forwarded-Proto: http)
  Geheimnis + fremder X-Forwarded-Host 403
SSH-Tunnel vom Mac ohne Köpfe          403 (wie oben)
http://editor.flyingstars.art/          301 → https://editor.flyingstars.art/ (auch mit gefälschtem X-Forwarded-Proto: https)
http://…/.well-known/acme-challenge/<probe>   200 aus _editor (Probedatei danach gelöscht), fehlende Datei 404
https://editor.flyingstars.art/         Zertifikat *.your-server.de (Let's Encrypt für editor fehlt)
--restart                              kehrt nach 1 s zurück, alter Prozess beendet, neuer nach 1 s gesund
--restart aus PHP-FPM (Hook → tick.sh) beendet den per SSH gestarteten Editor, startet neu; umgekehrt ebenso
Hook → tick.sh bei gesundem Editor     kein Eingriff (keine Logzeile)
kill -9, dann tick.sh                  tick.sh startet den Editor neu (1 s), gesund
content/draft auf GitHub               822e38f8 (Push des Editors über den Deploy-Key beim Start)
scripts/hetzner-pull-deploy.test.mjs + hetzner-preview.test.mjs auf dem Host: 4/4 bestanden
```

## Speicher

Gemessen auf dem Host (08.12.2026): Ein `astro build` der Site braucht **1,4–1,8 GB** Spitzen-RSS (meist außerhalb
des V8-Heaps, `--max-old-space-size` hilft kaum). Der Editor selbst: **130–195 MB RSS** im Leerlauf; beim Start mit
Initial-Build (Entwurf und Vorschau, `AFE_PREVIEW=static`) Spitze **2,4 GB** für Editor und Build zusammen. Eine
Freigabe ist nicht gemessen (bis zum Launch bewusst keine). Mit `AFE_PREVIEW=static` baut der Editor bei jeder
gespeicherten Änderung und beim Freigeben; gleichzeitig können der Deploy aus `tick.sh` und ein Preview-Build
laufen, im ungünstigsten Fall also drei Builds (rund 5–6 GB). SSH- und Cron-Prozesse haben auf dem Account kein
Speicherlimit (`memory.max=max`, 128 GB im Server), es gibt also keinen harten Abbruch, aber wir teilen den
Server mit anderen Kunden. Deshalb:

- `AFE_PREVIEW=static` lassen (`live` hält zusätzlich einen `astro dev` dauerhaft im Speicher).
- Kein `ulimit -v`: Node reserviert viel virtuellen Adressraum und stürzt damit sofort ab.
- Beobachten: `ps -u gbg9jya -o pid,rss,etime,args | grep -E 'server\.mjs|astro'` während einer Freigabe.
  Wenn dauerhaft mehr als zwei Builds parallel laufen, Previews in `tick.sh` während laufender Editor-Builds
  zurückstellen.

## Was Marc noch klickt

1. **SSL/HTTPS → SSL-Accounts:** Let's Encrypt für `editor.flyingstars.art` (Dateivalidierung; DNS zeigt schon auf
   Hetzner, `/.well-known/acme-challenge/` ist geprüft). `www.editor.flyingstars.art` gibt es im DNS nicht
   (NXDOMAIN); verlangt konsoleH die www-Variante mit, vorher bei IONOS `www.editor` → 213.133.104.59 (A) und
   `2a01:4f8:d0a:2766::2` (AAAA) anlegen.
2. **Cronjob-Manager:** `*/5 * * * *`, Interpreter `/bin/bash`, Befehl
   `/usr/home/gbg9jya/flyingstars/deploy-kit/tick.sh` (enthält den Editor-Watchdog), danach die Probe-Crontab
   entfernen (`crontab -r`).
3. Danach im Browser `https://editor.flyingstars.art/editor/` öffnen, mit `marc` und dem Startpasswort aus gopass
   anmelden, Passwort ändern, Authenticator einrichten. Antwortet die Seite mit 403 und
   `{"error":"Host nicht erlaubt."}`, kommt der geheime Kopf nicht an (Wert in `.htaccess` und `editor.env`
   vergleichen); bei `Protokoll nicht erlaubt (X-Forwarded-Proto: http)` meldet der Frontproxy HTTP.

Prüfen nach dem Zertifikat:

```sh
curl -s -o /dev/null -w '%{http_code}\n' https://editor.flyingstars.art/editor/login   # 200
ssh flyingstars-hetzner 'sh ~/flyingstars/bin/editor-ensure.sh --status; tail -n 20 ~/flyingstars/logs/editor.log'
```
