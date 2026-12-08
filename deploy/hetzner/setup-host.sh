#!/bin/sh
# Richtet den Hetzner-Host für FlyingStars ein bzw. bringt ihn auf den Stand dieses Checkouts (idempotent).
# Lokal ausführen:  deploy/hetzner/setup-host.sh [ssh-ziel] [optionen von kit/remote-setup.sh]
#   ssh-ziel   Standard flyingstars-hetzner (~/.ssh/config: www59.your-server.de, Port 222, Benutzer gbg9jya)
#   --force-https          Front-Controller erzwingt HTTPS (erst nach Let's-Encrypt-Zertifikat für flyingstars.art)
#   --preview-test         Probe-Router unter flyingstars.art/_pvtest/, solange preview.flyingstars.art fehlt
#   --remove-preview-test  Probe-Router wieder entfernen
#   --rewrite-config       ~/.config/flyingstars/deploy-config.sh neu schreiben (sonst nur, wenn sie fehlt)
# Überträgt kit/ nach ~/flyingstars/deploy-kit/ und startet dort remote-setup.sh.
set -eu
here=$(cd "$(dirname "$0")" && pwd -P)
target=flyingstars-hetzner
case "${1:-}" in -*|'') ;; *) target=$1; shift ;; esac
# Öffentliche Tag-IDs aus den Repository-Variablen (für die Erstanlage der Deploy-Konfiguration).
vars=$(gh variable list -R marc-viladrich/flyingstars-site 2>/dev/null | awk '$1 ~ /^PUBLIC_(GA_ID|GOOGLE_ADS_ID|GOOGLE_ADS_LABEL)$/ && $2 ~ /^[A-Za-z0-9_-]+$/ {printf "%s=%s ", $1, $2}') || vars=
args=
for arg in "$@"; do args="$args '$(printf '%s' "$arg" | sed "s/'/'\\\\''/g")'"; done
COPYFILE_DISABLE=1 tar -C "$here/kit" --format=ustar -cf - . | ssh "$target" "mkdir -p ~/flyingstars/deploy-kit && tar -xf - -C ~/flyingstars/deploy-kit && $vars sh ~/flyingstars/deploy-kit/remote-setup.sh $args"
