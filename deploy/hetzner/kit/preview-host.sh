#!/bin/sh
# Branch-Previews auf dem Host. Aufruf aus preview-hetzner.yml per `ssh … 'sh -s -- <befehl> …' < preview-host.sh`
# oder auf dem Host als `sh ~/flyingstars/deploy-kit/preview-host.sh <befehl> …`.
#   prepare  <slug>                          → gibt INCOMING=<ordner> und LINKDEST=<ordner> (je Zeile) aus
#   activate <slug> <incoming> <branch> <sha> [pr]  → schaltet <slug> atomar auf den hochgeladenen Ordner
#   remove   <slug> [branch]                 → entfernt die Preview samt Release-Ordner
#   index                                    → schreibt die Übersicht _previews/index.html und den Standard neu
# Standard-Branch (was die Domain ohne Auswahl zeigt): Symlink _previews/_standard auf einen Slug. Gewählt wird
# FLYINGSTARS_PREVIEW_DEFAULT (Branchname, deploy-config.sh), sonst der zuletzt aktualisierte release/*-Branch.
# Fasst nur Dateien unter _previews/ an. Alle Befehle laufen nacheinander (flock auf .meta/lock), auch wenn mehrere
# Workflow-Läufe gleichzeitig ankommen. prepare räumt abgebrochene Uploads auf (nicht verlinkt, älter als 1 Tag);
# activate und remove entfernen auch Previews desselben Branches unter einem älteren Namen (Slug-Schema bis 08.12.2026).
set -eu
umask 002
[ -f "$HOME/.config/flyingstars/deploy-config.sh" ] && . "$HOME/.config/flyingstars/deploy-config.sh"
webroot=${FLYINGSTARS_WEBROOT:-$(cd "$HOME/public_html" && pwd -P)}
root=${FLYINGSTARS_PREVIEWS_ROOT:-$webroot/_previews}
[ -d "$root/.r" ] && [ -d "$root/.meta" ] || { echo "Preview-Ordner fehlt: $root (deploy/hetzner/setup-host.sh ausführen)" >&2; exit 1; }

check_slug() {
  printf '%s' "$1" | grep -Eq '^[a-z0-9][a-z0-9-]{0,62}$' && [ "$1" != none ] || { echo "Ungültiger Preview-Name: $1" >&2; exit 2; }
}
current_release() { # absoluter Ordner, auf den <slug> zeigt, oder leer
  [ -L "$root/$1" ] || return 0
  target=$(readlink "$root/$1")
  case "$target" in .r/"$1"-*) [ -d "$root/$target" ] && printf '%s\n' "$root/$target" ;; esac
  return 0
}
# Release-Ordner, auf die gerade ein Slug zeigt (je Zeile).
linked_releases() {
  for link in "$root"/*; do
    [ -L "$link" ] || continue
    case "$(readlink "$link")" in .r/*) printf '%s\n' "$root/$(readlink "$link")" ;; esac
  done
}
# Abgebrochene Uploads: Ordner unter .r/, auf die kein Slug zeigt und die seit über einem Tag unverändert sind.
cleanup_incoming() {
  linked=$(linked_releases)
  find "$root/.r" -mindepth 1 -maxdepth 1 -type d -mmin +1440 | while IFS= read -r dir; do
    printf '%s\n' "$linked" | grep -Fqx "$dir" && continue
    case "$dir" in "$root/.r/"?*) rm -rf "$dir" && echo "Abgebrochenen Upload entfernt: $(basename "$dir")" >&2 ;; esac
  done
}
remove_slug() { # <slug>
  previous=$(current_release "$1")
  rm -f "$root/$1" "$root/.meta/$1.txt"
  [ -n "$previous" ] && rm -rf "$previous"
  return 0
}
# Previews desselben Branches unter einem anderen Slug (älteres Namensschema) entfernen.
remove_other_slugs() { # <slug> <branch>
  [ -n "$2" ] || return 0
  for meta in "$root"/.meta/*.txt; do
    [ -f "$meta" ] || continue
    other=$(basename "$meta" .txt)
    [ "$other" != "$1" ] && [ "$(sed -n 's/^branch=//p' "$meta")" = "$2" ] || continue
    printf '%s' "$other" | grep -Eq '^[a-z0-9][a-z0-9-]{0,62}$' || continue
    remove_slug "$other"; echo "Preview unter altem Namen entfernt: $other"
  done
}
html() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g' -e 's/"/\&quot;/g'; }

# Slug des Standard-Branches oder leer.
default_slug() {
  for meta in $(ls -t "$root"/.meta/*.txt 2>/dev/null); do
    slug=$(basename "$meta" .txt)
    [ -n "$(current_release "$slug")" ] || continue
    branch=$(sed -n 's/^branch=//p' "$meta")
    if [ -n "${FLYINGSTARS_PREVIEW_DEFAULT:-}" ]; then [ "$branch" = "$FLYINGSTARS_PREVIEW_DEFAULT" ] || continue
    else case "$branch" in release/*) ;; *) continue ;; esac; fi
    printf '%s\n' "$slug"; return 0
  done
  return 0
}
write_default() {
  standard=$(default_slug)
  if [ -n "$standard" ]; then
    [ "$(readlink "$root/_standard" 2>/dev/null)" = "$standard" ] || ln -sfn "$standard" "$root/_standard"
  else
    rm -f "$root/_standard"
  fi
}

write_index() {
  write_default
  tmp=$(mktemp "$root/.index.XXXXXX")
  {
    printf '%s\n' '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' \
      '<meta name="robots" content="noindex,nofollow"><link rel="icon" href="data:,"><title>FlyingStars · Previews</title>' \
      '<style>body{font:16px/1.5 system-ui,sans-serif;max-width:46rem;margin:3rem auto;padding:0 1rem;color:#111;background:#fff}a{color:#0645ad}li{margin:.6rem 0}small{color:#555}code{word-break:break-all}</style></head><body>' \
      '<h1>FlyingStars · Previews</h1><p>Ein Link setzt ein Cookie für diesen Browser; danach zeigt die ganze Domain diesen Branch. <a href="__branch/">Auswahl zurücksetzen</a>.</p>' \
      "$(if [ -n "$standard" ]; then printf '<p>Ohne Auswahl zeigt die Domain <b>%s</b>.</p>' "$(html "$(sed -n 's/^branch=//p' "$root/.meta/$standard.txt")")"; fi)" \
      '<p id="pfad" hidden>Angefragte Seite: <code></code>. Die Links unten öffnen sie im gewählten Branch.</p><ul>'
    found=0
    for meta in "$root"/.meta/*.txt; do
      [ -f "$meta" ] || continue
      slug=$(basename "$meta" .txt)
      [ -n "$(current_release "$slug")" ] || continue
      found=1
      branch=$(sed -n 's/^branch=//p' "$meta"); sha=$(sed -n 's/^sha=//p' "$meta" | cut -c1-7)
      date=$(sed -n 's/^date=//p' "$meta"); pr=$(sed -n 's/^pr=//p' "$meta")
      printf '<li><a data-branch href="__branch/%s/">%s</a> <small>%s · %s%s</small></li>\n' "$slug" "$(html "$branch")" "$sha" "$(html "$date")" "${pr:+ · PR #$pr}"
    done
    [ "$found" = 1 ] || printf '%s\n' '<li>Keine Previews vorhanden.</li>'
    # ?pfad=/… kommt vom Router (Aufruf ohne gültiges Cookie). Nur relative Pfade mit genau einem führenden /, ohne \
    # und Steuerzeichen; der Router prüft beim Einstieg noch einmal. Ohne JavaScript führen die Links auf die Startseite.
    printf '%s\n' '</ul><script>(function(){var p=new URLSearchParams(location.search).get("pfad");' \
      'if(!p||p==="/"||!/^\/(?![\/\\])[^\\\u0000-\u001f\u007f]*$/.test(p))return;' \
      'var box=document.getElementById("pfad");box.querySelector("code").textContent=p;box.hidden=false;' \
      'document.querySelectorAll("a[data-branch]").forEach(function(a){a.setAttribute("href",a.getAttribute("href").replace(/\/$/,"")+p);});' \
      '})();</script></body></html>'
  } > "$tmp"
  chmod 644 "$tmp" && mv -f "$tmp" "$root/index.html"
}

command=${1:-}
# Ein Befehl zur Zeit: Symlinks, .meta und index.html werden nie von zwei Läufen gleichzeitig geschrieben.
exec 9>>"$root/.meta/lock"
flock -w 300 9 || { echo "Preview-Sperre nicht frei (300 s)" >&2; exit 1; }
case "$command" in
  prepare)
    check_slug "$2"
    cleanup_incoming
    incoming="$root/.r/$2-$(date +%Y%m%d%H%M%S)-$$"
    mkdir "$incoming"
    printf 'INCOMING=%s\n' "$incoming"
    previous=$(current_release "$2"); [ -n "$previous" ] && printf 'LINKDEST=%s/\n' "$previous"
    [ -f "$webroot/_site/current/index.html" ] && printf 'LINKDEST=%s/\n' "$(cd "$webroot/_site/current" && pwd -P)"
    exit 0 ;;
  activate)
    check_slug "$2"
    incoming=$3 branch=$4 sha=$5 pr=${6:-}
    case "$incoming" in "$root/.r/$2-"*) ;; *) echo "Fremder Upload-Ordner: $incoming" >&2; exit 2 ;; esac
    case "$incoming" in */../*|*/..) echo "Ungültiger Upload-Ordner" >&2; exit 2 ;; esac
    [ -f "$incoming/index.html" ] && [ -f "$incoming/.htaccess" ] || { echo "Upload unvollständig (index.html/.htaccess fehlen)" >&2; exit 1; }
    previous=$(current_release "$2")
    ln -sfn ".r/$(basename "$incoming")" "$root/.$2.next"
    mv -fT "$root/.$2.next" "$root/$2"
    printf 'branch=%s\nsha=%s\ndate=%s\npr=%s\n' "$branch" "$sha" "$(date '+%d.%m.%Y %H:%M')" "$pr" > "$root/.meta/$2.txt"
    [ -n "$previous" ] && [ "$previous" != "$incoming" ] && rm -rf "$previous"
    remove_other_slugs "$2" "$branch"
    write_index
    echo "Preview aktiv: $2 → $(basename "$incoming")" ;;
  remove)
    check_slug "$2"
    remove_slug "$2"
    remove_other_slugs "$2" "${3:-}"
    write_index
    echo "Preview entfernt: $2" ;;
  index) write_index ;;
  *) echo "Befehl: prepare|activate|remove|index" >&2; exit 2 ;;
esac
