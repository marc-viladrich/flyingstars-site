#!/bin/sh
# Einrichtung des FlyingStars-Hosts (Hetzner Webhosting L). Läuft auf dem Host, gestartet von setup-host.sh.
# Idempotent: legt nur Fehlendes an; die .htaccess-Dateien unter _site/, _previews/ und public_html werden
# bei jedem Lauf aus dem Kit neu geschrieben (eine fremde public_html/.htaccess bleibt unangetastet).
# Fasst weder apps/ noch den Hetzner-Platzhalter index.htm an.
set -eu
umask 002
kit=$(cd "$(dirname "$0")" && pwd -P)
force_https=0 preview_test= rewrite_config=0 skip_npm=0 preview_host=preview.flyingstars.art
# HTTPS (öffentlich, Standard) oder SSH mit Deploy-Key-Alias, z. B. --repo git@github-flyingstars-site:marc-viladrich/flyingstars-site.git
# Ohne --repo/FLYINGSTARS_REPO gilt die Adresse aus deploy-config.sh, sonst HTTPS.
repo=${FLYINGSTARS_REPO:-}
while [ $# -gt 0 ]; do
  case "$1" in
    --force-https) force_https=1 ;;
    --no-force-https) force_https=0 ;;
    --preview-test) preview_test=on ;;
    --remove-preview-test) preview_test=off ;;
    --rewrite-config) rewrite_config=1 ;;
    --skip-npm) skip_npm=1 ;;
    --preview-host) preview_host=$2; shift ;;
    --repo) repo=$2; shift ;;
    *) echo "Unbekannte Option: $1" >&2; exit 2 ;;
  esac
  shift
done

base=$HOME/flyingstars
site=$base/site state=$base/state
webroot=$(cd "$HOME/public_html" && pwd -P)
config_dir=$HOME/.config/flyingstars config=$config_dir/deploy-config.sh
marker='# FlyingStars Front-Controller'
[ -n "$repo" ] || [ ! -f "$config" ] || repo=$(sed -n 's/^export FLYINGSTARS_REPO="\(.*\)"$/\1/p' "$config")
repo=${repo:-https://github.com/marc-viladrich/flyingstars-site.git}
say() { printf '%s\n' "$*"; }
# owner/name einer GitHub-Adresse (https://github.com/o/n(.git), git@alias:o/n(.git), ssh://git@alias/o/n(.git)).
repo_path() { printf '%s\n' "$1" | sed -e 's#\.git$##' -e 's#^[a-z+]*://[^/]*/##' -e 's#^[^/:]*@[^:/]*:##' -e 's#^/##'; }

# Schreibt eine Datei nur, wenn sich der Inhalt ändert (atomar per rename, Rechte 644).
install_file() { # <quelle> <ziel>
  if [ -f "$2" ] && cmp -s "$1" "$2"; then say "unverändert: $2"; return; fi
  cp "$1" "$2.new-$$" && chmod 644 "$2.new-$$" && mv -f "$2.new-$$" "$2"
  say "geschrieben: $2"
}
render() { # <vorlage> <ziel> sed-Ausdrücke…
  template=$1 target=$2; shift 2
  tmp=$(mktemp "$base/.render.XXXXXX")
  sed "$@" "$template" > "$tmp"
  if grep -q '@[A-Z][A-Z]*@' "$tmp"; then echo "Platzhalter nicht ersetzt in $template" >&2; rm -f "$tmp"; exit 1; fi
  install_file "$tmp" "$target"; rm -f "$tmp"
}

# 1. Private Ordner außerhalb des Webroots.
mkdir -p "$base/logs" "$base/run" "$base/config" "$base/cache/astro-images" "$state" "$config_dir"
chmod 700 "$state" "$config_dir" "$base/config"

# 2. Host-Klon auf content/draft (Ausgangsstand origin/main; der Deploy-Hook rebasiert ihn).
if [ ! -d "$site/.git" ]; then
  git clone --quiet --no-tags "$repo" "$site"
  say "geklont: $site"
fi
origin=$(git -C "$site" remote get-url origin)
if [ "$origin" != "$repo" ]; then
  # Wechsel HTTPS ↔ SSH für dasselbe Repository: origin umstellen. Ein anderes Repository bleibt ein Abbruch.
  [ "$(repo_path "$origin")" = "$(repo_path "$repo")" ] || { echo "origin von $site ist $origin, nicht $repo" >&2; exit 1; }
  git -C "$site" remote set-url origin "$repo"; say "origin von $site: $origin → $repo"
fi
if ! git -C "$site" rev-parse --verify --quiet refs/heads/content/draft >/dev/null; then
  git -C "$site" fetch --quiet origin main
  git -C "$site" switch --quiet -c content/draft origin/main
  say "content/draft angelegt aus origin/main"
fi
[ -e "$site/.env" ] && say "WARNUNG: $site/.env existiert. Die konsoleH-Node-Shim lädt sie automatisch."

# 3. Abhängigkeiten des Klons (privates Editor-Paket braucht ~/.npmrc mit read:packages-Token).
if [ "$skip_npm" = 0 ] && [ ! -d "$site/node_modules/astro" ]; then
  if [ -f "$HOME/.npmrc" ]; then (cd "$site" && npm ci --omit=dev --no-audit --no-fund --loglevel=error) && say "npm ci --omit=dev fertig"
  else say "ÜBERSPRUNGEN: npm ci (kein ~/.npmrc mit read:packages-Token)"; fi
fi

# 4. Deploy-Konfiguration für tick.sh und preview-host.sh (Shell-Exports, Modus 600).
if [ ! -f "$config" ] || [ "$rewrite_config" = 1 ]; then
  tmp=$(mktemp "$config_dir/.deploy-config.XXXXXX")
  cat > "$tmp" <<CONFIG
# FlyingStars Deploy-Konfiguration. Angelegt von deploy/hetzner/setup-host.sh, danach von Hand gepflegt.
# Geladen von deploy/hetzner/kit/tick.sh (Pull-Deploy) und preview-host.sh. Keine Geheimnisse hier.
export NODEVERSION=26
export PATH="/usr/local/nodejs/26/bin:\$PATH"
export AFE_SITE_ROOT="$site"
export AFE_STATE_DIR="$state"
export AFE_PUBLIC_WEBROOT="$webroot/_site/current"
export AFE_CANONICAL_ORIGIN="https://flyingstars.art"
export AFE_EDITOR_ORIGIN="https://editor.flyingstars.art"
export AFE_GIT_REMOTE=origin
# Quelle für tick.sh (Produktion, Previews) und den Host-Klon: HTTPS oder SSH-Alias (setup-host.sh --repo).
export FLYINGSTARS_REPO="$repo"
# Ein Bild-Cache für alle Astro-Builds auf dem Host (tick.sh, Editor-Abgleich, Editor).
export FLYINGSTARS_IMAGE_CACHE_DIR="$base/cache/astro-images"
export FLYINGSTARS_WEBROOT="$webroot"
export FLYINGSTARS_PREVIEWS_ROOT="$webroot/_previews"
# Öffentliche Tag-IDs wie die GitHub-Variablen (consent-gesteuert im Build).
export PUBLIC_GA_ID="${PUBLIC_GA_ID:-}"
export PUBLIC_GOOGLE_ADS_ID="${PUBLIC_GOOGLE_ADS_ID:-}"
export PUBLIC_GOOGLE_ADS_LABEL="${PUBLIC_GOOGLE_ADS_LABEL:-}"
# Gesetzt: Google Tag Manager statt der drei direkten IDs (GA4/Ads im Container, docs/analytics-consent.md).
export PUBLIC_GTM_ID="${PUBLIC_GTM_ID:-}"
# Editor-Neustart nach einem Code-Deploy (docs/editor-hetzner.md); kehrt sofort zurück. Ohne editor.env ein Fehler,
# der nur protokolliert wird.
export DEPLOY_RESTART_CMD="sh \$HOME/flyingstars/bin/editor-ensure.sh --restart"
CONFIG
  chmod 600 "$tmp" && mv -f "$tmp" "$config"
  say "geschrieben: $config"
fi
configured=$(sed -n 's/^export FLYINGSTARS_REPO="\(.*\)"$/\1/p' "$config")
[ "${configured:-https://github.com/marc-viladrich/flyingstars-site.git}" = "$repo" ] || \
  say "WARNUNG: $config nennt ${configured:-keine Quelle (HTTPS)}, nicht $repo. Mit --rewrite-config neu schreiben, damit tick.sh $repo nutzt."

# 5. Produktion: Release-Ordner und Front-Controller.
mkdir -p "$webroot/_site"
install_file "$kit/site.htaccess" "$webroot/_site/.htaccess"
if [ "$force_https" = 1 ]; then https='' canonical=https://flyingstars.art; else https='# ' canonical=http://flyingstars.art; fi
if [ -f "$webroot/.htaccess" ] && ! head -n 1 "$webroot/.htaccess" | grep -qF "$marker"; then
  echo "public_html/.htaccess existiert und stammt nicht vom Kit. Abbruch, nichts überschrieben." >&2; exit 1
fi
render "$kit/front.htaccess" "$webroot/.htaccess" -e "s|@HTTPS@|$https|" -e "s|@CANONICAL@|$canonical|"

# 6. Previews: Router für preview.flyingstars.art (konsoleH-Subdomain mit Ziel _previews).
mkdir -p "$webroot/_previews/.r" "$webroot/_previews/.meta"
# Geteilte Momentaufnahmen (__share/<token>): Snapshots unter _shares/<sha256>, Metadaten unter _shares/.meta/,
# PHP-Einstieg unter _share/enter.php (direkter Zugriff von außen durch previews.htaccess gesperrt).
(umask 022; mkdir -p "$webroot/_previews/_shares/.meta" "$webroot/_previews/_share")
chmod 755 "$webroot/_previews/_shares" "$webroot/_previews/_shares/.meta" "$webroot/_previews/_share"
install_file "$kit/share-enter.php" "$webroot/_previews/_share/enter.php"
hostre=$(printf '%s' "$preview_host" | sed 's/\./\\\\./g')
render "$kit/previews.htaccess" "$webroot/_previews/.htaccess" \
  -e "s|@HOSTRE@|$hostre|" -e "s|@BASE@|/|g" -e "s|@TARGET@||g" -e "s|@DIR@|$webroot/_previews|g"
[ -f "$webroot/_previews/index.html" ] || sh "$kit/preview-host.sh" index

# 7. Probeweg ohne konsoleH-Subdomain: derselbe Router unter flyingstars.art/_pvtest/.
case "$preview_test" in
  on)
    mkdir -p "$webroot/_pvtest"
    render "$kit/previews.htaccess" "$webroot/_pvtest/.htaccess" \
      -e "s|@HOSTRE@|flyingstars\\\\.art|" -e "s|@BASE@|/_pvtest/|g" -e "s|@TARGET@|/_previews|g" -e "s|@DIR@|$webroot/_previews|g" ;;
  off)
    if [ -d "$webroot/_pvtest" ]; then rm -f "$webroot/_pvtest/.htaccess" && rmdir "$webroot/_pvtest" && say "entfernt: $webroot/_pvtest"; fi ;;
esac

# 8. Pull-Deploy: Abgleichskript, Hook-Geheimnis (nur hier und als GitHub-Secret DEPLOY_HOOK_SECRET) und der feste
#    Hook-Ordner _previews/_hook/ (unabhängig von jedem Release, slug-Namen beginnen nie mit _).
chmod 755 "$kit/tick.sh"
secret=$base/config/deploy-hook-secret
if [ ! -s "$secret" ]; then
  (umask 077; head -c 48 /dev/urandom | base64 | tr -d '\n/+=' > "$secret.new-$$" && mv -f "$secret.new-$$" "$secret")
  say "Hook-Geheimnis erzeugt: $secret (nach GitHub übertragen, docs/deployment.md)"
fi
chmod 600 "$secret"
mkdir -p "$webroot/_previews/_hook"
install_file "$kit/hook.htaccess" "$webroot/_previews/_hook/.htaccess"
install_file "$kit/deploy-hook.php" "$webroot/_previews/_hook/deploy.php"
[ -f "$base/config/production-auto-deploy" ] && say "Produktion: automatischer Deploy AN ($base/config/production-auto-deploy)" \
  || say "Produktion: automatischer Deploy aus (Datei $base/config/production-auto-deploy fehlt)"

# 9. Editor-Watchdog (Start, Neustart, Status; docs/editor-hetzner.md). Aktiv erst mit ~/.config/flyingstars/editor.env.
mkdir -p "$base/bin"
install_file "$kit/editor-ensure.sh" "$base/bin/editor-ensure.sh"
chmod 700 "$base/bin/editor-ensure.sh"
[ -f "$config_dir/editor.env" ] && say "Editor: eingerichtet ($config_dir/editor.env)" \
  || say "Editor: nicht eingerichtet ($config_dir/editor.env fehlt, Watchdog tut nichts)"

say "Host eingerichtet: Klon $site · State $state · Webroot $webroot · HTTPS erzwingen: $force_https"
