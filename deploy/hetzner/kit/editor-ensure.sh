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
pidfile=$run/editor.pid log=$logs/editor.log
host=${AFE_EDITOR_ORIGIN#https://}
grace=180   # Sekunden, die ein frisch gestarteter Editor zum Hochfahren hat (Initial-Build)
mkdir -p "$run" "$logs"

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
  # Freigaben landen im Webroot, Apache liest dort als "other".
  umask 022
  # Eigene Sitzung, damit der Editor Cron, tick.sh und SSH-Abmeldungen überlebt. 9>&-: der Editor darf die
  # Sperre dieses Skripts nicht erben, sonst gäbe jeder spätere Aufruf auf (Watchdog) oder liefe in den Timeout.
  nohup setsid node editor/server.mjs >> "$log" 2>&1 < /dev/null 9>&- &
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
