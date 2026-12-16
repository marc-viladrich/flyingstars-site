#!/bin/sh
# FlyingStars-Editor auf dem Hetzner-Webhosting: läuft er nicht oder antwortet dauerhaft nicht, starten.
# Installiert von remote-setup.sh nach ~/flyingstars/bin/editor-ensure.sh (docs/editor-hetzner.md).
#   editor-ensure.sh             Watchdog (tick.sh, Cron): starten, falls nötig
#   editor-ensure.sh --restart   nach einem Deploy: beenden und neu starten (kehrt sofort zurück)
#   editor-ensure.sh --stop      beenden
#   editor-ensure.sh --status    Zustand ausgeben (Exit 0 = gesund)
# Ohne ~/.config/flyingstars/editor.env (Editor nicht eingerichtet) tut der Watchdog nichts.
set -eu
: "${HOME:=$(cd ~ && pwd)}"; export HOME
action=${1:-ensure}
case "$action" in ensure|--restart|--stop|--status) ;; *) echo "Aufruf: editor-ensure.sh [--restart|--stop|--status]" >&2; exit 2 ;; esac
env_file=$HOME/.config/flyingstars/editor.env
if [ ! -f "$env_file" ]; then
  [ "$action" = ensure ] && exit 0
  echo "Editor nicht eingerichtet ($env_file fehlt)" >&2; exit 1
fi
. "$HOME/.config/flyingstars/deploy-config.sh"
. "$env_file"
base=${FLYINGSTARS_HOME:-$HOME/flyingstars}
run=$base/run logs=$base/logs
# Gemeinsamer Bild-Cache mit tick.sh (Produktion, Previews); ältere deploy-config.sh ohne diese Zeile bekommen den Standard.
FLYINGSTARS_IMAGE_CACHE_DIR=${FLYINGSTARS_IMAGE_CACHE_DIR:-$base/cache/astro-images}; export FLYINGSTARS_IMAGE_CACHE_DIR
pidfile=$run/editor.pid log=$logs/editor.log
host=${AFE_EDITOR_ORIGIN#https://}
grace=180   # Sekunden, die ein frisch gestarteter Editor zum Hochfahren hat (Initial-Build)
mkdir -p "$run" "$logs"

say() { printf '%s [ensure %s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$$" "$*" >> "$log"; }
# Belegt jemand den Port (Exit 7 = keine Verbindung)?
port_busy() { rc=0; curl -s -o /dev/null -m 3 "http://127.0.0.1:$AFE_PORT/" || rc=$?; [ "$rc" != 7 ]; }
# PID des Editors. Der Deploy-Hook läuft in PHP-FPM; dessen /proc blendet Prozesse aus SSH- und Cron-Sitzungen aus
# (hidepid, gemessen 08.12.2026), kill -0 erreicht sie aber. Unsichtbar gilt die PID aus der Datei, wenn sie lebt
# und der Port belegt ist. Sichtbar muss die Befehlszeile passen. Ohne gültige Datei: laufenden Editor im Klon suchen.
pid() {
  p=$(cat "$pidfile" 2>/dev/null || true)
  if [ -n "$p" ]; then
    args=$(ps -p "$p" -o args= 2>/dev/null || true)
    case "$args" in
      *editor/server.mjs*) echo "$p"; return 0 ;;
      '') if kill -0 "$p" 2>/dev/null && port_busy; then echo "$p"; return 0; fi ;;
    esac
  fi
  for q in $(pgrep -u "$(id -u)" -f '^node editor/server\.mjs' 2>/dev/null || true); do
    [ "$(readlink "/proc/$q/cwd" 2>/dev/null)" = "$(cd "$AFE_SITE_ROOT" && pwd -P)" ] || continue
    echo "$q" > "$pidfile"; say "PID-Datei korrigiert: $q"; echo "$q"; return 0
  done
  return 1
}
# Laufzeit seit dem Start, aus der PID-Datei (ps sieht den Prozess nicht in jedem Kontext).
age() { echo $(( $(date +%s) - $(stat -c %Y "$pidfile" 2>/dev/null || date +%s) )); }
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
  i=0; while [ $i -lt 20 ] && kill -0 "$p" 2>/dev/null; do sleep 0.5; i=$((i + 1)); done
  kill -0 "$p" 2>/dev/null && { say "$p reagiert nicht, KILL"; kill -9 "$p" 2>/dev/null || true; sleep 1; }
  rm -f "$pidfile"
}
start() {
  # Log-Rotation (5 MB, 3 alte Dateien).
  if [ -f "$log" ] && [ "$(wc -c < "$log")" -gt 5242880 ]; then
    for i in 2 1; do [ -f "$log.$i" ] && mv -f "$log.$i" "$log.$((i + 1))"; done; mv -f "$log" "$log.1"
  fi
  # Nie ein zweiter Editor: belegt jemand den Port, den dieser Aufruf nicht als Editor erkennt, nur protokollieren.
  if port_busy; then say "Port $AFE_PORT belegt, kein Start (Editor für diesen Aufruf nicht erkennbar?)"; return 0; fi
  cd "$AFE_SITE_ROOT"
  # Freigaben landen im Webroot, Apache liest dort als "other".
  umask 022
  # Eigene Sitzung, damit der Editor Cron, tick.sh und SSH-Abmeldungen überlebt. 9>&-/8>&-: der Editor darf weder die
  # Sperre dieses Skripts noch die Build-Sperre von tick.sh (astro-build.lock) erben, sonst gäbe jeder spätere Aufruf
  # auf (Watchdog) oder liefe in den Timeout.
  nohup setsid node editor/server.mjs >> "$log" 2>&1 < /dev/null 8>&- 9>&- &
  echo $! > "$pidfile"
  say "gestartet: $! (Port $AFE_PORT)"
}

# Nur ein Aufruf zur Zeit; ein Watchdog-Lauf während eines Neustarts gibt einfach auf.
exec 9>"$run/editor-ensure.lock"
if [ "$action" = ensure ]; then flock -n 9 || exit 0; else flock -w 30 9; fi

case "$action" in
  --status)
    if p=$(pid); then
      if healthy; then echo "läuft, gesund: PID $p seit $(age) s"; exit 0; fi
      echo "läuft, antwortet nicht: PID $p seit $(age) s"; exit 1
    fi
    if healthy; then echo "antwortet gesund, PID unbekannt"; exit 0; fi
    echo "läuft nicht"; exit 1 ;;
  --stop) stop ;;
  --restart) stop; start ;;
  ensure)
    healthy && exit 0
    if p=$(pid); then
      a=$(age); [ "$a" -lt "$grace" ] && exit 0   # fährt noch hoch
      say "PID $p antwortet seit $a s nicht, Neustart"; stop
    fi
    start ;;
esac
