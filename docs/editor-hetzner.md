# Editor auf Hetzner: Subdomain-Ordner mit `.htaccess`-Proxy

Stand 08.12.2026. Vorbereitet, **nicht eingerichtet**: Auf dem Host läuft noch kein Editor, unter `public_html`
ist nichts angelegt. Dieser Weg ersetzt die konsoleH-Node-App aus `docs/deployment.md`: Die Node-App bräuchte
`editor.flyingstars.art` als eigene Domain im Paket; hier ist `editor` eine normale konsoleH-**Subdomain** von
`flyingstars.art` (keine Zusatzdomain, keine Zusatzkosten).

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

## Warum der geheime Kopf

Auf dem Webhosting teilen sich viele Kunden einen Server. Jeder von ihnen erreicht `127.0.0.1:38542` und
könnte dort `X-Forwarded-For` frei setzen, um das Login-Limit (fünf Versuche pro Minute und Adresse) zu
umgehen. Mit `AFE_PROXY_SECRET` liest der Editor `X-Forwarded-*` nur, wenn die Anfrage
`X-AFE-Proxy-Secret` mit dem richtigen Wert trägt; den setzt allein unsere `.htaccess` (und überschreibt dabei
jeden Wert aus dem Browser). Andere Prozesse zählen dann als `127.0.0.1` und kommen mit einem gefälschten Host
nicht an der Host-Prüfung vorbei. Passwort (ab 15 Zeichen) und TOTP gelten ohnehin.

## Dateien und Pfade

```text
/usr/www/users/gbg9jya/_editor/.htaccess             Docroot der Subdomain editor (nur diese Datei)
/usr/home/gbg9jya/flyingstars/site                    Host-Klon (AFE_SITE_ROOT, wie Deploy)
/usr/home/gbg9jya/flyingstars/state                   AFE_STATE_DIR (Konten, Builds, Übersetzungsspeicher), außerhalb des Webroots
/usr/home/gbg9jya/flyingstars/bin/editor-ensure.sh    Start, Watchdog, Neustart
/usr/home/gbg9jya/.config/flyingstars/editor.env      Editor-Variablen inkl. Geheimnis (600)
/usr/home/gbg9jya/flyingstars/run/editor.pid          PID des laufenden Editors
/usr/home/gbg9jya/flyingstars/logs/editor.log         Ausgabe des Editors (Rotation bei 5 MB)
```

`deploy-config.sh` (von `setup-host.sh`) liefert schon `AFE_SITE_ROOT`, `AFE_STATE_DIR`,
`AFE_PUBLIC_WEBROOT=/usr/www/users/gbg9jya/_site/current`, `AFE_CANONICAL_ORIGIN`,
`AFE_EDITOR_ORIGIN=https://editor.flyingstars.art`, `AFE_GIT_REMOTE=origin` und Node 26 im `PATH`; sie enthält
keine Geheimnisse. Die Editor-eigenen Werte kommen in `editor.env`.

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
- Der Port `38542` ist frei gewählt. Vor dem ersten Start prüfen, dass niemand darauf lauscht:
  `curl -s -m 2 http://127.0.0.1:38542/ ; echo $?` → `7` (keine Verbindung). Sonst Port in `editor.env` und
  `.htaccess` gemeinsam ändern.

## `~/.config/flyingstars/editor.env`

```sh
# FlyingStars-Editor (Proxy-Weg). Rechte 600. Geladen von ~/flyingstars/bin/editor-ensure.sh nach deploy-config.sh.
export AFE_PORT=38542
export AFE_HOST=127.0.0.1
export AFE_TRUSTED_PROXIES=127.0.0.1,::1
export AFE_PROXY_SECRET=...        # einmalig: openssl rand -hex 32 (derselbe Wert steht in _editor/.htaccess)
export AFE_PREVIEW=static          # Vorschau per astro build je Änderung, kein zweiter Dauerprozess
export AFE_AUTH=on
# Optional, wie bisher: export AFE_DEEPL_API_KEY=...  (Übersetzungsvorschläge)
```

Anlegen (einmalig per SSH, nachdem die Subdomain existiert): `editor.env` mit dem Block oben schreiben, die
`.htaccess` mit dem Block aus dem vorigen Abschnitt nach `/usr/www/users/gbg9jya/_editor/.htaccess` (beide mit
`cat > … <<'EOF'`, also ohne Shell-Ersetzung, sonst gehen `$1` und `%{…}` verloren). Dann dasselbe Geheimnis in
beide Dateien, ohne es auszugeben:

```sh
umask 077; s=$(openssl rand -hex 32)
sed -i "s/^export AFE_PROXY_SECRET=.*/export AFE_PROXY_SECRET=$s/" ~/.config/flyingstars/editor.env
sed -i "s/@SECRET@/$s/" /usr/www/users/gbg9jya/_editor/.htaccess; unset s
chmod 600 ~/.config/flyingstars/editor.env; chmod 640 /usr/www/users/gbg9jya/_editor/.htaccess
```

Rechte der `.htaccess`: Apache liest als anderer Benutzer. Ob `640` mit Hetzners Gruppenzuordnung reicht, beim
Einrichten prüfen (`chmod 640`, dann `curl … /editor/login` → 200; bei 403/500 zurück auf `644`). Mit `644` ist
das Geheimnis für andere Kunden lesbar, sofern sie in den Ordner dürfen (`ls -ld /usr/www/users/gbg9jya`); dann
schützt es nur noch gegen Prozesse ohne Dateizugriff.

`AFE_EDITOR_ORIGIN`, `AFE_SITE_ROOT`, `AFE_STATE_DIR`, `AFE_PUBLIC_WEBROOT`, `AFE_CANONICAL_ORIGIN` und
`AFE_GIT_REMOTE` kommen aus `deploy-config.sh`. Mit gesetztem `AFE_PUBLIC_WEBROOT` startet der Editor keinen
zweiten (öffentlichen) Server; Freigaben landen über den atomaren Symlinkwechsel in `_site/current`.

## `~/flyingstars/bin/editor-ensure.sh`

Ein Befehl für drei Aufrufer: Watchdog (regelmäßig, ohne Argument), Deploy (`--restart` als
`DEPLOY_RESTART_CMD`) und Hand (`--status`, `--stop`). Er kehrt immer schnell zurück und wartet nie auf einen
fertig gestarteten Editor; Deploy und Editor teilen sich den Repository-Lock, ein wartender Neustart liefe sonst
in einen Lock-Timeout (`docs/deployment.md`). Rechte 700.

```sh
#!/bin/sh
# FlyingStars-Editor auf dem Hetzner-Webhosting: läuft er nicht oder antwortet dauerhaft nicht, starten.
#   editor-ensure.sh             Watchdog (Cron/tick.sh): starten, falls nötig
#   editor-ensure.sh --restart   nach einem Deploy: beenden und neu starten (kehrt sofort zurück)
#   editor-ensure.sh --stop      beenden
#   editor-ensure.sh --status    Zustand ausgeben (Exit 0 = gesund)
set -eu
: "${HOME:=$(cd ~ && pwd)}"; export HOME
. "$HOME/.config/flyingstars/deploy-config.sh"
. "$HOME/.config/flyingstars/editor.env"
base=${FLYINGSTARS_HOME:-$HOME/flyingstars}
run=$base/run logs=$base/logs
pidfile=$run/editor.pid log=$logs/editor.log
host=${AFE_EDITOR_ORIGIN#https://}
grace=180   # Sekunden, die ein frisch gestarteter Editor zum Hochfahren hat (Initial-Build)
mkdir -p "$run" "$logs"
action=${1:-ensure}
case "$action" in ensure|--restart|--stop|--status) ;; *) echo "Aufruf: editor-ensure.sh [--restart|--stop|--status]" >&2; exit 2 ;; esac

say() { printf '%s [ensure %s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$$" "$*" >> "$log"; }
pid() { p=$(cat "$pidfile" 2>/dev/null || true); [ -n "$p" ] && ps -p "$p" -o args= 2>/dev/null | grep -q 'editor/server\.mjs' && echo "$p"; }
age() { ps -p "$1" -o etimes= 2>/dev/null | tr -d ' '; }
# Antwortet der Editor über denselben Weg wie hinter Apache (Host per X-Forwarded-Host, geheimer Kopf)?
# Der Kopf geht über stdin an curl, damit das Geheimnis nicht in der Prozessliste steht.
healthy() {
  code=$(printf 'X-Forwarded-Host: %s\nX-Forwarded-Proto: https\nX-AFE-Proxy-Secret: %s\n' "$host" "$AFE_PROXY_SECRET" \
    | curl -s -o /dev/null -m 5 -w '%{http_code}' -H @- "http://127.0.0.1:$AFE_PORT/editor/login" || true)
  [ "$code" = 200 ]
}
stop() {
  p=$(pid) || return 0
  say "beende $p"; kill "$p" 2>/dev/null || true
  i=0; while [ $i -lt 20 ] && ps -p "$p" >/dev/null 2>&1; do sleep 0.5; i=$((i + 1)); done
  ps -p "$p" >/dev/null 2>&1 && { say "$p reagiert nicht, KILL"; kill -9 "$p" 2>/dev/null || true; }
  rm -f "$pidfile"
}
start() {
  # Log-Rotation (5 MB, 3 alte Dateien).
  if [ -f "$log" ] && [ "$(wc -c < "$log")" -gt 5242880 ]; then
    for i in 2 1; do [ -f "$log.$i" ] && mv -f "$log.$i" "$log.$((i + 1))"; done; mv -f "$log" "$log.1"
  fi
  cd "$AFE_SITE_ROOT"
  # Eigene Sitzung, damit der Editor Cron, tick.sh und SSH-Abmeldungen überlebt. Kein Server-Neustart: dafür
  # ruft der Watchdog dieses Skript regelmäßig auf.
  nohup setsid node editor/server.mjs >> "$log" 2>&1 < /dev/null &
  echo $! > "$pidfile"
  say "gestartet: $! (Port $AFE_PORT)"
}

# Nur ein Aufruf zur Zeit; ein Watchdog-Lauf während eines Neustarts gibt einfach auf.
exec 9>"$run/editor-ensure.lock"
if [ "$action" = ensure ]; then flock -n 9 || exit 0; else flock -w 30 9; fi

case "$action" in
  --status)
    if p=$(pid); then
      if healthy; then echo "läuft, gesund: PID $p seit $(age "$p") s"; exit 0; fi
      echo "läuft, antwortet nicht: PID $p seit $(age "$p") s"; exit 1
    fi
    echo "läuft nicht"; exit 1 ;;
  --stop) stop ;;
  --restart) stop; start ;;
  ensure)
    if p=$(pid); then
      healthy && exit 0
      a=$(age "$p"); [ "${a:-0}" -lt "$grace" ] && exit 0   # fährt noch hoch
      say "PID $p antwortet seit $a s nicht, Neustart"; stop
    fi
    start ;;
esac
```

Prüfen, was das Skript tut, bevor es als Watchdog läuft: einmal von Hand `sh ~/flyingstars/bin/editor-ensure.sh`,
dann `editor-ensure.sh --status` bis „gesund“ (erster Start baut, rund 10–20 s), danach
`tail -n 50 ~/flyingstars/logs/editor.log`.

### Einbindung (für `tick.sh` und `deploy-config.sh`)

- **Watchdog:** `sh "$HOME/flyingstars/bin/editor-ensure.sh"` bei jedem `tick.sh`-Lauf (am Ende, außerhalb des
  Build-Locks) und zusätzlich über den konsoleH-Cronjob alle 5 Minuten. Das ersetzt `@reboot`: Per `nohup`
  gestartete Prozesse überleben SSH-Abmeldungen, aber keinen Neustart des Servers (`hetzner-faehigkeiten.md`,
  Abschnitt 2); der nächste Watchdog-Lauf startet den Editor dann neu. Ausgabe: keine (alles ins Editor-Log).
- **Nach einem Code-Deploy:** in `deploy-config.sh`
  `export DEPLOY_RESTART_CMD="sh $HOME/flyingstars/bin/editor-ensure.sh --restart"`. `host-update.mjs` ruft
  ihn erst nach erfolgreichem Build und Symlinkwechsel auf; Saves sind währenddessen über den Repository-Lock
  gesperrt, das Beenden unterbricht also keinen Commit.
- Der Watchdog startet nichts, solange `editor.env` fehlt (das `.` bricht mit Fehler ab): Bis Marc die Subdomain
  angelegt hat, kann `tick.sh` den Aufruf schon enthalten, wenn er den Fehler ignoriert
  (`[ -f "$HOME/.config/flyingstars/editor.env" ] && sh … || true`).

## Speicher

Gemessen auf dem Host (08.12.2026): Ein `astro build` der Site braucht **1,4–1,8 GB** Spitzen-RSS (meist außerhalb
des V8-Heaps, `--max-old-space-size` hilft kaum). Der Editor selbst liegt deutlich darunter. Mit
`AFE_PREVIEW=static` baut er bei jeder gespeicherten Änderung und beim Freigeben; gleichzeitig können der
Deploy aus `tick.sh` und ein Preview-Build laufen, im ungünstigsten Fall also drei Builds (rund 5 GB). SSH- und
Cron-Prozesse haben auf dem Account kein Speicherlimit (`memory.max=max`, 128 GB im Server), es gibt also keinen
harten Abbruch, aber wir teilen den Server mit anderen Kunden. Deshalb:

- `AFE_PREVIEW=static` lassen (`live` hält zusätzlich einen `astro dev` dauerhaft im Speicher).
- Kein `ulimit -v`: Node reserviert viel virtuellen Adressraum und stürzt damit sofort ab.
- Beobachten: `ps -u gbg9jya -o pid,rss,etime,args | grep -E 'server\.mjs|astro'` während einer Freigabe.
  Wenn dauerhaft mehr als zwei Builds parallel laufen, Previews in `tick.sh` während laufender Editor-Builds
  zurückstellen.

## Paketversion in der Site

Die Site braucht `astro-frontend-editor` ab 0.4.0 (`npm:@marc-viladrich/astro-frontend-editor@0.4.0` samt
Lockfile, eigener Commit). Der Host installiert das Paket mit seinem `read:packages`-Token aus `~/.npmrc`, sobald
`host-update.mjs` den geänderten Lockfile sieht (`npm ci --omit=dev`).

## Was Marc in konsoleH klickt

1. **Subdomain:** flyingstars.art → Subdomains → `editor`, Zielverzeichnis `_editor` (normale Subdomain,
   **kein** Node.js aktivieren, keine Zusatzdomain).
2. **SSL/HTTPS → SSL-Accounts:** Let's Encrypt für `editor.flyingstars.art` (Dateivalidierung; erst wenn DNS auf
   Hetzner zeigt). Die `.htaccess` lässt `/.well-known/acme-challenge/` durch, auch für Verlängerungen.
3. **Cronjob-Manager:** `*/5 * * * *` → `sh /usr/home/gbg9jya/flyingstars/bin/editor-ensure.sh` (falls der
   Watchdog nicht schon über `tick.sh` läuft).

Danach per SSH (Agent oder Marc): `editor.env` und `.htaccess` mit gemeinsamem Geheimnis anlegen (oben),
Konto anlegen (`node editor/manage-accounts.mjs add …`, siehe `docs/deployment.md`), Editor starten und prüfen:

```sh
sh ~/flyingstars/bin/editor-ensure.sh && sleep 20 && sh ~/flyingstars/bin/editor-ensure.sh --status
curl -sI http://editor.flyingstars.art/editor/login | head -3          # 301 → https://editor.flyingstars.art/…
curl -s -o /dev/null -w '%{http_code}\n' https://editor.flyingstars.art/editor/login   # 200
curl -s -o /dev/null -w '%{http_code}\n' -H 'X-Forwarded-Host: editor.flyingstars.art' http://127.0.0.1:38542/editor/login  # 403
```

Dann im Browser `https://editor.flyingstars.art/editor/` öffnen, anmelden, Authenticator einrichten. Antwortet
`https://editor.flyingstars.art/editor/login` mit 403 und `{"error":"Host nicht erlaubt."}`, kommt der geheime
Kopf nicht an (Wert in `.htaccess` und `editor.env` vergleichen, `RequestHeader` erlaubt?); bei
`Protokoll nicht erlaubt (X-Forwarded-Proto: http)` meldet der Frontproxy HTTP, dann die HTTPS-Umleitung prüfen.
