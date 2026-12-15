#!/bin/sh
# Pull-Deploy auf dem Hetzner-Host: gleicht Produktion und Branch-Previews mit dem öffentlichen GitHub-Repository ab.
# GitHub hat keinen Schreibzugang zum Host. Gestartet wird dieses Skript vom Deploy-Hook (_hook/deploy.php, nach
# einem signierten Signal aus Actions), vom konsoleH-Cronjob (Rückfallweg) oder von Hand:
#   sh ~/flyingstars/deploy-kit/tick.sh            abgleichen (alle Ziele)
#   sh ~/flyingstars/deploy-kit/tick.sh --retry    zuvor gescheiterte Stände erneut versuchen
# Was gebaut wird, entscheidet allein der Stand auf GitHub (git ls-remote), nie die Anfrage, die den Lauf auslöst.
#
# Produktion (Branch main): nur wenn ~/flyingstars/config/production-auto-deploy existiert. Dann wie bisher
#   editor/deploy/host-update.mjs im Host-Klon (erst bauen, dann atomar _site/current umschalten; scheitert etwas,
#   bleibt der alte Release online). Ziel ist, was _site/current gerade zeigt (current.release-<sha>-…).
# Previews: Branches nach den Mustern unten (Liste wie bisher preview-hetzner.yml). Gebaut wird nacheinander in
#   einer eigenen Arbeitskopie ~/flyingstars/previews/work (blobless Klon, nicht der Host-Klon des Editors), dann
#   per rsync --link-dest nach _previews/.r/… und per preview-host.sh umgeschaltet. Previews, deren Branch es auf
#   GitHub nicht mehr gibt, werden entfernt. Branches ohne deploy/hetzner/kit (ältere Stände) werden übersprungen.
# Ein Stand, dessen Build scheiterte, wird erst mit einem neuen Commit (oder --retry) erneut versucht.
# Editor: am Ende jedes Laufs (auch wenn ein anderer Lauf gerade baut) ~/flyingstars/bin/editor-ensure.sh als Watchdog,
#   außerhalb der Build-Sperre; ohne ~/.config/flyingstars/editor.env passiert nichts (docs/editor-hetzner.md).
# Läufe sind über flock serialisiert. Ein Aufruf, der die Sperre nicht bekommt, hinterlässt eine Markierung; der
# laufende Durchgang macht dann noch einen Abgleich (kein Push geht verloren, auch nicht während eines Builds).
set -eu
umask 002
: "${HOME:=$(cd ~ && pwd)}"
export HOME
[ -f "$HOME/.config/flyingstars/deploy-config.sh" ] && . "$HOME/.config/flyingstars/deploy-config.sh"
base=${FLYINGSTARS_HOME:-$HOME/flyingstars}
kit=$(cd "$(dirname "$0")" && pwd -P)
repo=${FLYINGSTARS_REPO:-https://github.com/marc-viladrich/flyingstars-site.git}
production_branch=${FLYINGSTARS_PRODUCTION_BRANCH:-main}
site=${AFE_SITE_ROOT:-$base/site}
webroot=${FLYINGSTARS_WEBROOT:-$(cd "$HOME/public_html" && pwd -P)}
previews_root=${FLYINGSTARS_PREVIEWS_ROOT:-$webroot/_previews}
preview_origin=${FLYINGSTARS_PREVIEW_ORIGIN:-https://preview.flyingstars.art}
run=$base/run logs=$base/logs work=$base/previews/work
log=$logs/tick.log
retry=0
case "${1:-}" in --retry) retry=1 ;; '') ;; *) echo "Aufruf: tick.sh [--retry]" >&2; exit 2 ;; esac
mkdir -p "$run/state" "$logs" "$base/previews"

# Branches mit Preview (wie bisher preview-hetzner.yml). case-Muster: * passt auch über /.
preview_branch() {
  case "$1" in
    release/*|hetzner/*) return 0 ;;
    codex/flyingstars-feedback-quick-wins|experiment/fsb-v2|feat/showfolgen|feat/formular-logo-show) return 0 ;;
  esac
  return 1
}

# Log mit Rotation (2 MB, 5 alte Dateien).
rotate() {
  [ -f "$log" ] || return 0
  [ "$(wc -c < "$log")" -gt 2097152 ] || return 0
  i=5; while [ $i -gt 1 ]; do j=$((i - 1)); [ -f "$log.$j" ] && mv -f "$log.$j" "$log.$i"; i=$j; done
  mv -f "$log" "$log.1"
}
say() { printf '%s [%s] %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$$" "$*" >> "$log"; }

# Zustand je Ziel: $run/state/<ziel>.{ok,failed,error,at}; status.json fasst ihn zusammen (außerhalb des Webroots).
record() { # <ziel> ok|failed <sha> [fehler]
  printf '%s\n' "$3" > "$run/state/$1.$2"
  date '+%Y-%m-%dT%H:%M:%S%z' > "$run/state/$1.at"
  if [ "$2" = ok ]; then rm -f "$run/state/$1.failed" "$run/state/$1.error"
  else printf '%s\n' "${4:-}" > "$run/state/$1.error"; fi
}
write_status() {
  node - "$run/state" "$run/status.json" <<'NODE' 2>>"$log" || say "status.json nicht geschrieben"
const fs=require('fs'),path=require('path');const [dir,out]=process.argv.slice(2);
const read=f=>{try{return fs.readFileSync(path.join(dir,f),'utf8').trim();}catch{return null;}};
const targets={};
for(const f of fs.readdirSync(dir)){const m=/^(.+)\.(ok|failed|skipped|error|at|branch)$/.exec(f);if(!m)continue;(targets[m[1]]??={})[m[2]]=read(f);}
const status={updated:new Date().toISOString(),targets};
fs.writeFileSync(out+'.tmp',JSON.stringify(status,null,2)+'\n');fs.renameSync(out+'.tmp',out);
NODE
}

# Remote-Stand: Zeilen "<sha> <branch>" für alle Branches; leer, wenn ls-remote nicht vollständig durchlief
# (sonst würden Previews fehlender Branches gelöscht).
remote_heads() {
  timeout 60 git ls-remote --heads "$repo" > "$run/heads.tmp" 2>>"$log" || return 0
  sed -n 's#^\([0-9a-f]\{40\}\)\trefs/heads/\(.*\)$#\1 \2#p' "$run/heads.tmp"
}

should_build() { # <ziel> <sha> <aktueller sha>
  [ "$2" = "$3" ] && return 1
  [ "$(cat "$run/state/$1.skipped" 2>/dev/null)" = "$2" ] && return 1
  if [ "$retry" = 0 ] && [ "$(cat "$run/state/$1.failed" 2>/dev/null)" = "$2" ]; then return 1; fi
  return 0
}

# --- Produktion -------------------------------------------------------------------------------------------------
production() { # <sha von main>
  if [ ! -f "$base/config/production-auto-deploy" ]; then return 0; fi
  current=$(readlink "$webroot/_site/current" 2>/dev/null | sed -n 's#.*current\.release-\([0-9a-f]\{40\}\)-.*#\1#p')
  should_build production "$1" "$current" || return 0
  say "Produktion: $production_branch ${1} (aktiv: ${current:-keiner}) → host-update.mjs"
  printf '%s\n' "$production_branch" > "$run/state/production.branch"
  if (cd "$site" && DEPLOY_EXPECTED_MAIN=$1 AFE_PUBLISHED_BRANCH=$production_branch timeout 1500 node editor/deploy/host-update.mjs) >> "$log" 2>&1; then
    record production ok "$1"; say "Produktion aktiv: $1"
  else
    record production failed "$1" "host-update.mjs fehlgeschlagen (Log $log)"; say "FEHLER Produktion $1, alter Release bleibt aktiv"
  fi
}

# --- Previews ---------------------------------------------------------------------------------------------------
preview_env() { # minimale Umgebung für npm/astro (keine AFE_*-Variablen des Editors; Previews ohne Tracking-IDs, damit Testaufrufe nicht in GA4/Ads landen)
  env -i PATH="$PATH" HOME="$HOME" LANG="${LANG:-C.UTF-8}" TMPDIR="${TMPDIR:-/tmp}" \
    SITE_URL="$preview_origin" MEDIA_HOST="${MEDIA_HOST:-}" PUBLIC_FORM_ENDPOINT="${PUBLIC_FORM_ENDPOINT:-}" \
    PUBLIC_GA_ID= PUBLIC_GOOGLE_ADS_ID= PUBLIC_GOOGLE_ADS_LABEL= PUBLIC_GTM_ID= \
    ASTRO_TELEMETRY_DISABLED=1 FLYINGSTARS_IMAGE_CACHE_DIR="$base/previews/astro-cache" "$@"
}
build_preview() { # <branch> <sha> <slug>; Ergebnis in $work/dist, gebauter Commit in $built (Branch kann weiter sein)
  if [ ! -d "$work/.git" ]; then
    rm -rf "$work.tmp" && git clone --quiet --no-tags --filter=blob:none --no-checkout "$repo" "$work.tmp" && mv "$work.tmp" "$work"
  fi
  git -C "$work" fetch --quiet --no-tags origin "+refs/heads/$1:refs/fs/$3" || return 1
  built=$(git -C "$work" rev-parse "refs/fs/$3") || return 1
  # Nur Branches, die die Hetzner-Auslieferung schon enthalten (wie bisher: Previews greifen erst mit dem Kit).
  git -C "$work" cat-file -e "$built:deploy/hetzner/kit/preview-host.sh" 2>/dev/null || return 2
  git -C "$work" checkout --quiet --force --detach "$built" || return 1
  git -C "$work" clean -qffdx -e /node_modules || return 1
  # Nur für Tests (scripts/hetzner-pull-deploy.test.mjs): eigener Build-Befehl statt npm ci + astro build.
  if [ -n "${FLYINGSTARS_PREVIEW_BUILD:-}" ]; then
    (cd "$work" && sh -c "$FLYINGSTARS_PREVIEW_BUILD") >> "$log" 2>&1 || return 1
    [ -f "$work/dist/index.html" ] && [ -f "$work/dist/.htaccess" ]; return
  fi
  lock=$(sha256sum "$work/package-lock.json" | cut -c1-64)
  if [ ! -d "$work/node_modules" ] || [ "$(cat "$base/previews/lock.sha256" 2>/dev/null)" != "$lock" ]; then
    rm -f "$base/previews/lock.sha256"
    (cd "$work" && preview_env timeout 600 npm ci --omit=dev --no-audit --no-fund --loglevel=error) >> "$log" 2>&1 || return 1
    printf '%s\n' "$lock" > "$base/previews/lock.sha256"
  fi
  (cd "$work" && preview_env timeout 1200 ./node_modules/.bin/astro build) >> "$log" 2>&1 || return 1
  [ -f "$work/dist/index.html" ] && [ -f "$work/dist/.htaccess" ]
}
deploy_preview() { # <branch> <sha> <slug>
  start=$(date +%s)
  say "Preview $3: $1 $2 holen und bauen"
  if build_preview "$1" "$2" "$3"; then rc=0; else rc=$?; fi
  if [ "$rc" = 2 ]; then
    printf '%s\n' "$built" > "$run/state/preview-$3.skipped"; say "Preview $3 übersprungen: $1 $built enthält deploy/hetzner/kit noch nicht"; return 0
  elif [ "$rc" != 0 ]; then
    record "preview-$3" failed "$2" "Build fehlgeschlagen (Log $log)"; say "FEHLER Preview $3 ($1 $2), alter Stand bleibt"; return 0
  fi
  rm -f "$run/state/preview-$3.skipped"
  plan=$(sh "$kit/preview-host.sh" prepare "$3" 2>>"$log") || { say "FEHLER prepare $3"; return 0; }
  incoming=$(printf '%s\n' "$plan" | sed -n 's/^INCOMING=//p')
  links=$(printf '%s\n' "$plan" | sed -n 's/^LINKDEST=/--link-dest=/p' | tr '\n' ' ')
  # shellcheck disable=SC2086 # links: Pfade ohne Leerzeichen (vom Host erzeugt)
  if rsync -rlc $links "$work/dist/" "$incoming/" >> "$log" 2>&1 &&
     sh "$kit/preview-host.sh" activate "$3" "$incoming" "$1" "$built" >> "$log" 2>&1; then
    printf '%s\n' "$1" > "$run/state/preview-$3.branch"
    record "preview-$3" ok "$built"; say "Preview $3 aktiv: $built ($(( $(date +%s) - start )) s) $preview_origin/__branch/$3/"
  else
    record "preview-$3" failed "$2" "Hochladen/Umschalten fehlgeschlagen"; say "FEHLER Upload/Umschalten $3"
  fi
}
previews() { # stdin: "<sha> <branch>"
  heads=$1
  printf '%s\n' "$heads" | while read -r sha branch; do
    [ -n "$branch" ] && preview_branch "$branch" || continue
    slug=$(sh "$kit/preview-slug.sh" "$branch")
    current=
    if [ -L "$previews_root/$slug" ] && [ -f "$previews_root/.meta/$slug.txt" ]; then
      current=$(sed -n 's/^sha=//p' "$previews_root/.meta/$slug.txt")
    fi
    should_build "preview-$slug" "$sha" "$current" || continue
    deploy_preview "$branch" "$sha" "$slug"
  done
  # Previews entfernen, deren Branch auf GitHub fehlt (auch von Hand angelegte).
  for meta in "$previews_root"/.meta/*.txt; do
    [ -f "$meta" ] || continue
    slug=$(basename "$meta" .txt); branch=$(sed -n 's/^branch=//p' "$meta")
    [ -n "$branch" ] || continue
    printf '%s\n' "$heads" | awk -v b="$branch" '$2 == b {found=1} END {exit !found}' && continue
    if sh "$kit/preview-host.sh" remove "$slug" "$branch" >> "$log" 2>&1; then
      rm -f "$run/state/preview-$slug".*; say "Preview $slug entfernt (Branch $branch gibt es nicht mehr)"
    fi
  done
}

pass() {
  heads=$(remote_heads)
  if [ -z "$heads" ]; then say "FEHLER: GitHub nicht erreichbar (git ls-remote)"; printf '%s\n' "ls-remote fehlgeschlagen" > "$run/state/github.error"; return 0; fi
  rm -f "$run/state/github.error"
  main_sha=$(printf '%s\n' "$heads" | awk -v b="$production_branch" '$2 == b {print $1}')
  [ -n "$main_sha" ] && production "$main_sha"
  previews "$heads"
  write_status
}

# Watchdog des Editors: kehrt sofort zurück (eigene Sperre), Ausgabe nur ins Editor-Log. Fehler brechen tick.sh nicht ab.
ensure_editor() {
  [ -f "$HOME/.config/flyingstars/editor.env" ] && [ -f "$base/bin/editor-ensure.sh" ] || return 0
  sh "$base/bin/editor-ensure.sh" 9>&- >/dev/null 2>&1 || say "editor-ensure.sh fehlgeschlagen (Log $logs/editor.log)"
}

# Markierung vor dem Sperrversuch, Prüfung nach dem Freigeben: so verpasst kein gleichzeitiger Aufruf einen Abgleich.
touch "$run/pending"
while :; do
  exec 9>>"$run/tick.lock"
  flock -n 9 || { exec 9>&-; ensure_editor; exit 0; }
  rotate
  while [ -e "$run/pending" ]; do rm -f "$run/pending"; pass; done
  flock -u 9; exec 9>&-
  [ -e "$run/pending" ] || break
done
ensure_editor
