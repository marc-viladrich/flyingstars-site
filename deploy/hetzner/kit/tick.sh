#!/bin/sh
# Pull-Deploy auf dem Hetzner-Host: gleicht Produktion und Branch-Previews mit dem öffentlichen GitHub-Repository ab.
# GitHub hat keinen Schreibzugang zum Host. Gestartet wird dieses Skript vom Deploy-Hook (_hook/deploy.php, nach
# einem signierten Signal aus Actions), vom konsoleH-Cronjob (Rückfallweg) oder von Hand:
#   sh ~/flyingstars/deploy-kit/tick.sh            abgleichen (alle Ziele)
#   sh ~/flyingstars/deploy-kit/tick.sh --retry    zuvor gescheiterte Stände erneut versuchen
# Was gebaut wird, entscheidet allein der Stand auf GitHub (git ls-remote), nie die Anfrage, die den Lauf auslöst.
#
# Produktion (Branch main): nur wenn ~/flyingstars/config/production-auto-deploy existiert. Gebaut wird in einer
#   eigenen sauberen Arbeitskopie ~/flyingstars/production/work (blobless Klon von origin/main, nie der Host-Klon des
#   Editors), dann per activate-release.mjs neben _site/current kopiert und atomar umgeschaltet; scheitert etwas, bleibt
#   der alte Release online. Ziel ist, was _site/current gerade zeigt (current.release-<sha>-…). Editor-Entwürfe,
#   Rebase-Konflikte oder ein scheiternder Editor-Smoke-Test halten einen Produktionsstand damit nicht mehr auf.
# Editor-Abgleich: danach, getrennt und ohne Einfluss auf den Produktionsstatus, editor/deploy/host-update.mjs im
#   Host-Klon (Entwurf rebasen, Kandidat prüfen, Editor neu starten). Sein Build geht in einen eigenen Schatten-
#   Webroot (~/flyingstars/editor-sync/webroot), nie nach _site/current. Fehler stehen im Log und in status.json
#   (Ziel editor-sync); ein gescheiterter Abgleich wird erst für einen neuen Produktionsstand (oder --retry) wiederholt.
# Previews: Branches nach den Mustern unten (Liste wie preview-hetzner.yml). Gebaut wird nacheinander in
#   einer eigenen Arbeitskopie ~/flyingstars/previews/work (blobless Klon, nicht der Host-Klon des Editors), dann
#   per rsync --link-dest nach _previews/.r/… und per preview-host.sh umgeschaltet. Previews, deren Branch es auf
#   GitHub nicht mehr gibt, werden entfernt. Branches ohne deploy/hetzner/kit (ältere Stände) werden übersprungen.
# Astro-Builds (Produktion, Previews, Editor-Abgleich) laufen über eine gemeinsame Sperre ~/flyingstars/run/astro-build.lock
#   nacheinander (1,4–1,8 GB RAM je Build) und teilen den Bild-Cache FLYINGSTARS_IMAGE_CACHE_DIR
#   (Standard ~/flyingstars/cache/astro-images). FLYINGSTARS_REPO darf eine HTTPS- oder SSH-Adresse sein
#   (z. B. git@github-flyingstars-site:marc-viladrich/flyingstars-site.git mit Deploy-Key-Alias in ~/.ssh/config).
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
canonical_origin=${AFE_CANONICAL_ORIGIN:-https://flyingstars.art}
run=$base/run logs=$base/logs work=$base/previews/work prod_work=$base/production/work
editor_webroot=$base/editor-sync/webroot build_lock=$run/astro-build.lock
FLYINGSTARS_IMAGE_CACHE_DIR=${FLYINGSTARS_IMAGE_CACHE_DIR:-$base/cache/astro-images}
export FLYINGSTARS_IMAGE_CACHE_DIR
log=$logs/tick.log
retry=0
case "${1:-}" in --retry) retry=1 ;; '') ;; *) echo "Aufruf: tick.sh [--retry]" >&2; exit 2 ;; esac
mkdir -p "$run/state" "$logs" "$base/previews" "$base/production" "$FLYINGSTARS_IMAGE_CACHE_DIR"

# Branches mit Preview (wie bisher preview-hetzner.yml). case-Muster: * passt auch über /.
preview_branch() {
  case "$1" in
    release/*|hetzner/*|preview/*) return 0 ;;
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

# Gemeinsame Build-Sperre (fd 8): wartet bis zu einer Stunde. flock -u gibt die Sperre ausdrücklich frei, auch falls
# ein Kindprozess (z. B. der vom Editor-Neustart gestartete Editor) den Deskriptor geerbt hat.
with_build_lock() { # befehl…
  exec 8>>"$build_lock"
  if ! flock -w "${FLYINGSTARS_BUILD_LOCK_WAIT:-3600}" 8; then exec 8>&-; say "FEHLER: Build-Sperre $build_lock nicht frei geworden"; return 1; fi
  if "$@"; then rc=0; else rc=$?; fi
  flock -u 8; exec 8>&-
  return $rc
}

# Blobless Arbeitskopie ohne Checkout; origin folgt FLYINGSTARS_REPO (auch nach einem Wechsel HTTPS ↔ SSH).
work_clone() { # <ordner>
  if [ ! -d "$1/.git" ]; then
    rm -rf "$1.tmp" && git clone --quiet --no-tags --filter=blob:none --no-checkout "$repo" "$1.tmp" && mv "$1.tmp" "$1" || return 1
  fi
  [ "$(git -C "$1" remote get-url origin)" = "$repo" ] || git -C "$1" remote set-url origin "$repo"
}
checkout_clean() { # <ordner> <commit>
  git -C "$1" checkout --quiet --force --detach "$2" && git -C "$1" clean -qffdx -e /node_modules
}
# npm ci nur bei geändertem Lockfile (Merker je Arbeitskopie). <umgebung> ist preview_env oder production_env.
install_deps() { # <ordner> <merker> <umgebung>
  lock=$(sha256sum "$1/package-lock.json" | cut -c1-64)
  [ -d "$1/node_modules" ] && [ "$(cat "$2" 2>/dev/null)" = "$lock" ] && return 0
  rm -f "$2"
  (cd "$1" && "$3" timeout 600 npm ci --omit=dev --no-audit --no-fund --loglevel=error) >> "$log" 2>&1 || return 1
  printf '%s\n' "$lock" > "$2"
}

should_build() { # <ziel> <sha> <aktueller sha>
  [ "$2" = "$3" ] && return 1
  [ "$(cat "$run/state/$1.skipped" 2>/dev/null)" = "$2" ] && return 1
  if [ "$retry" = 0 ] && [ "$(cat "$run/state/$1.failed" 2>/dev/null)" = "$2" ]; then return 1; fi
  return 0
}

# --- Produktion -------------------------------------------------------------------------------------------------
# Öffentlicher Build wie der Editor ihn für main erzeugt (flyingstars-adapter.mjs buildEnvironment): kanonischer
# Origin, Tracking-IDs aus deploy-config.sh, keine AFE_*-Variablen.
production_env() {
  env -i PATH="$PATH" HOME="$HOME" LANG="${LANG:-C.UTF-8}" TMPDIR="${TMPDIR:-/tmp}" \
    SITE_URL="$canonical_origin" MEDIA_HOST="${MEDIA_HOST:-}" PUBLIC_FORM_ENDPOINT="${PUBLIC_FORM_ENDPOINT:-}" \
    PUBLIC_GA_ID="${PUBLIC_GA_ID:-}" PUBLIC_GOOGLE_ADS_ID="${PUBLIC_GOOGLE_ADS_ID:-}" \
    PUBLIC_GOOGLE_ADS_LABEL="${PUBLIC_GOOGLE_ADS_LABEL:-}" PUBLIC_GTM_ID="${PUBLIC_GTM_ID:-}" \
    ASTRO_TELEMETRY_DISABLED=1 FLYINGSTARS_IMAGE_CACHE_DIR="$FLYINGSTARS_IMAGE_CACHE_DIR" "$@"
}
current_production() { readlink "$webroot/_site/current" 2>/dev/null | sed -n 's#.*current\.release-\([0-9a-f]\{40\}\)-.*#\1#p'; }
build_production() { # Ergebnis in $prod_work/dist, gebauter Commit in $built (main kann seit ls-remote weiter sein)
  work_clone "$prod_work" || return 1
  git -C "$prod_work" fetch --quiet --no-tags origin "+refs/heads/$production_branch:refs/fs/production" || return 1
  built=$(git -C "$prod_work" rev-parse refs/fs/production) || return 1
  checkout_clean "$prod_work" "$built" || return 1
  # Nur für Tests (scripts/hetzner-pull-deploy.test.mjs): eigener Build-Befehl statt npm ci + astro build.
  if [ -n "${FLYINGSTARS_PRODUCTION_BUILD:-}" ]; then
    (cd "$prod_work" && sh -c "$FLYINGSTARS_PRODUCTION_BUILD") >> "$log" 2>&1 || return 1
  else
    install_deps "$prod_work" "$base/production/lock.sha256" production_env || return 1
    (cd "$prod_work" && production_env timeout 1500 ./node_modules/.bin/astro build) >> "$log" 2>&1 || return 1
  fi
  [ -f "$prod_work/dist/index.html" ] && [ -f "$prod_work/dist/.htaccess" ]
}
production() { # <sha von main>
  [ -f "$base/config/production-auto-deploy" ] || return 0
  current=$(current_production)
  if should_build production "$1" "$current"; then
    start=$(date +%s) built=
    say "Produktion: $production_branch $1 (aktiv: ${current:-keiner}) in sauberer Arbeitskopie bauen"
    printf '%s\n' "$production_branch" > "$run/state/production.branch"
    if with_build_lock build_production &&
       node "$kit/activate-release.mjs" "$prod_work/dist" "$webroot/_site/current" "$built" >> "$log" 2>&1; then
      record production ok "$built"; say "Produktion aktiv: $built ($(( $(date +%s) - start )) s)"
    else
      record production failed "$1" "Build oder Umschalten fehlgeschlagen (Log $log)"; say "FEHLER Produktion $1, alter Release bleibt aktiv"
    fi
  fi
  editor_sync
}

# --- Editor-Abgleich (best effort, nach der Aktivierung) --------------------------------------------------------
host_update() { # <sha>; Build in den Schatten-Webroot, nie nach _site/current
  if [ -n "${FLYINGSTARS_HOST_UPDATE:-}" ]; then # nur für Tests
    (cd "$site" && DEPLOY_EXPECTED_MAIN=$1 sh -c "$FLYINGSTARS_HOST_UPDATE") >> "$log" 2>&1; return
  fi
  mkdir -p "$editor_webroot"
  if (cd "$site" && DEPLOY_EXPECTED_MAIN=$1 AFE_PUBLISHED_BRANCH=$production_branch AFE_PUBLIC_WEBROOT="$editor_webroot/current" \
      timeout 1500 node editor/deploy/host-update.mjs 8>&- 9>&-) >> "$log" 2>&1; then rc=0; else rc=$?; fi
  # Nur der jeweils letzte Schatten-Stand wird gebraucht (153 MB je Release).
  keep=$(readlink "$editor_webroot/current" 2>/dev/null || true)
  for old in "$editor_webroot"/current.release-* "$editor_webroot"/current.previous*; do
    [ -e "$old" ] || [ -L "$old" ] || continue
    [ "$old" = "$keep" ] || rm -rf "$old"
  done
  return $rc
}
editor_sync() {
  [ -d "$site/.git" ] || return 0
  live=$(current_production)
  # Nur für Stände, die tick.sh selbst aktiviert hat (Code-Deploys). Veröffentlicht der Editor Inhalte, aktiviert er
  # den Stand selbst und läuft schon darauf; ein Abgleich hieße dort nur ein unnötiger Editor-Neustart je Freigabe.
  [ -n "$live" ] && [ "$(cat "$run/state/production.ok" 2>/dev/null)" = "$live" ] || return 0
  should_build editor-sync "$live" "$(cat "$run/state/editor-sync.ok" 2>/dev/null)" || return 0
  say "Editor-Abgleich: host-update.mjs für $live (Produktion ist bereits aktiv und bleibt es)"
  if with_build_lock host_update "$live"; then
    record editor-sync ok "$live"; say "Editor-Abgleich fertig: $live"
  else
    record editor-sync failed "$live" "host-update.mjs fehlgeschlagen (Log $log)"
    say "WARNUNG Editor-Abgleich $live fehlgeschlagen (Entwurf/Smoke/Neustart); Produktion unverändert"
  fi
}

# --- Previews ---------------------------------------------------------------------------------------------------
preview_env() { # minimale Umgebung für npm/astro (keine AFE_*-Variablen des Editors; Previews ohne Tracking-IDs, damit Testaufrufe nicht in GA4/Ads landen)
  env -i PATH="$PATH" HOME="$HOME" LANG="${LANG:-C.UTF-8}" TMPDIR="${TMPDIR:-/tmp}" \
    SITE_URL="$preview_origin" MEDIA_HOST="${MEDIA_HOST:-}" PUBLIC_FORM_ENDPOINT="${PUBLIC_FORM_ENDPOINT:-}" \
    PUBLIC_GA_ID= PUBLIC_GOOGLE_ADS_ID= PUBLIC_GOOGLE_ADS_LABEL= PUBLIC_GTM_ID= \
    ASTRO_TELEMETRY_DISABLED=1 FLYINGSTARS_IMAGE_CACHE_DIR="$FLYINGSTARS_IMAGE_CACHE_DIR" "$@"
}
build_preview() { # <branch> <sha> <slug>; Ergebnis in $work/dist, gebauter Commit in $built (Branch kann weiter sein)
  work_clone "$work" || return 1
  git -C "$work" fetch --quiet --no-tags origin "+refs/heads/$1:refs/fs/$3" || return 1
  built=$(git -C "$work" rev-parse "refs/fs/$3") || return 1
  # Nur Branches, die die Hetzner-Auslieferung schon enthalten (wie bisher: Previews greifen erst mit dem Kit).
  git -C "$work" cat-file -e "$built:deploy/hetzner/kit/preview-host.sh" 2>/dev/null || return 2
  checkout_clean "$work" "$built" || return 1
  # Nur für Tests (scripts/hetzner-pull-deploy.test.mjs): eigener Build-Befehl statt npm ci + astro build.
  if [ -n "${FLYINGSTARS_PREVIEW_BUILD:-}" ]; then
    (cd "$work" && sh -c "$FLYINGSTARS_PREVIEW_BUILD") >> "$log" 2>&1 || return 1
    [ -f "$work/dist/index.html" ] && [ -f "$work/dist/.htaccess" ]; return
  fi
  install_deps "$work" "$base/previews/lock.sha256" preview_env || return 1
  (cd "$work" && preview_env timeout 1200 ./node_modules/.bin/astro build) >> "$log" 2>&1 || return 1
  [ -f "$work/dist/index.html" ] && [ -f "$work/dist/.htaccess" ]
}
deploy_preview() { # <branch> <sha> <slug>
  start=$(date +%s)
  say "Preview $3: $1 $2 holen und bauen"
  if with_build_lock build_preview "$1" "$2" "$3"; then rc=0; else rc=$?; fi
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

# Abgelaufene Share-Momentaufnahmen unter _previews/_shares/ aufräumen (Metadaten in _shares/.meta/<sha256>.json).
prune_expired_shares() {
  shares_root="$previews_root/_shares"
  [ -d "$shares_root/.meta" ] || return 0
  pruned=$(node - "$shares_root" <<'NODE' 2>>"$log" || true
const fs=require('fs'),path=require('path');
const [sharesRoot]=process.argv.slice(2);
let realRoot,metaDir;
try {
  realRoot=fs.realpathSync(sharesRoot);
  metaDir=fs.realpathSync(path.join(realRoot,'.meta'));
} catch {process.exit(0);}
if(metaDir!==path.join(realRoot,'.meta'))process.exit(0);
const now=Date.now();
for(const name of fs.readdirSync(metaDir)){
  if(!/^[a-f0-9]{64}\.json$/.test(name))continue;
  const hash=name.slice(0,64),metaPath=path.join(metaDir,name);
  try {
    const st=fs.lstatSync(metaPath);
    if(!st.isFile()||st.isSymbolicLink())continue;
    const meta=JSON.parse(fs.readFileSync(metaPath,'utf8'));
    if(!meta||typeof meta!=='object'||typeof meta.expiresAt!=='string'||!meta.expiresAt.trim())continue;
    const expiresMs=Date.parse(meta.expiresAt);
    if(!Number.isFinite(expiresMs)||expiresMs>now)continue;
    const snapDir=path.join(realRoot,hash);
    if(path.dirname(snapDir)!==realRoot)continue;
    fs.rmSync(snapDir,{recursive:true,force:true});
    fs.rmSync(metaPath,{force:true});
    console.log(`Share entfernt (abgelaufen): ${hash.slice(0,12)}`);
  } catch (err) {
    console.error(`Share-Aufräumen ${name}: ${err&&err.message?err.message:err}`);
  }
}
NODE
  )
  if [ -n "$pruned" ]; then
    printf '%s\n' "$pruned" | while IFS= read -r line; do [ -n "$line" ] && say "$line"; done
  fi
}

pass() {
  prune_expired_shares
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
  sh "$base/bin/editor-ensure.sh" 8>&- 9>&- >/dev/null 2>&1 || say "editor-ensure.sh fehlgeschlagen (Log $logs/editor.log)"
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
