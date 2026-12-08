#!/bin/sh
# Branch-Previews auf dem Host. Aufruf aus preview-hetzner.yml per `ssh … 'sh -s -- <befehl> …' < preview-host.sh`
# oder auf dem Host als `sh ~/flyingstars/deploy-kit/preview-host.sh <befehl> …`.
#   prepare  <slug>                          → gibt INCOMING=<ordner> und LINKDEST=<ordner> (je Zeile) aus
#   activate <slug> <incoming> <branch> <sha> [pr]  → schaltet <slug> atomar auf den hochgeladenen Ordner
#   remove   <slug>                          → entfernt die Preview samt Release-Ordner
#   index                                    → schreibt die Übersicht _previews/index.html neu
# Fasst nur Dateien unter _previews/ an.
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
html() { printf '%s' "$1" | sed -e 's/&/\&amp;/g' -e 's/</\&lt;/g' -e 's/>/\&gt;/g' -e 's/"/\&quot;/g'; }

write_index() {
  tmp=$(mktemp "$root/.index.XXXXXX")
  {
    printf '%s\n' '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' \
      '<meta name="robots" content="noindex,nofollow"><title>FlyingStars · Previews</title>' \
      '<style>body{font:16px/1.5 system-ui,sans-serif;max-width:46rem;margin:3rem auto;padding:0 1rem;color:#111;background:#fff}a{color:#0645ad}li{margin:.6rem 0}small{color:#555}</style></head><body>' \
      '<h1>FlyingStars · Previews</h1><p>Ein Link setzt ein Cookie für diesen Browser; danach zeigt die ganze Domain diesen Branch. <a href="__branch/">Auswahl zurücksetzen</a>.</p><ul>'
    found=0
    for meta in "$root"/.meta/*.txt; do
      [ -f "$meta" ] || continue
      slug=$(basename "$meta" .txt)
      [ -n "$(current_release "$slug")" ] || continue
      found=1
      branch=$(sed -n 's/^branch=//p' "$meta"); sha=$(sed -n 's/^sha=//p' "$meta" | cut -c1-7)
      date=$(sed -n 's/^date=//p' "$meta"); pr=$(sed -n 's/^pr=//p' "$meta")
      printf '<li><a href="__branch/%s/">%s</a> <small>%s · %s%s</small></li>\n' "$slug" "$(html "$branch")" "$sha" "$(html "$date")" "${pr:+ · PR #$pr}"
    done
    [ "$found" = 1 ] || printf '%s\n' '<li>Keine Previews vorhanden.</li>'
    printf '%s\n' '</ul></body></html>'
  } > "$tmp"
  chmod 644 "$tmp" && mv -f "$tmp" "$root/index.html"
}

command=${1:-}
case "$command" in
  prepare)
    check_slug "$2"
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
    write_index
    echo "Preview aktiv: $2 → $(basename "$incoming")" ;;
  remove)
    check_slug "$2"
    previous=$(current_release "$2")
    rm -f "$root/$2" "$root/.meta/$2.txt"
    [ -n "$previous" ] && rm -rf "$previous"
    write_index
    echo "Preview entfernt: $2" ;;
  index) write_index ;;
  *) echo "Befehl: prepare|activate|remove|index" >&2; exit 2 ;;
esac
