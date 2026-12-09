#!/bin/sh
# Signal an den Hetzner-Host: „bitte mit GitHub abgleichen“ (deploy/hetzner/kit/deploy-hook.php → tick.sh).
# Aufruf aus deploy-hetzner.yml und preview-hetzner.yml, auch lokal nutzbar:
#   DEPLOY_HOOK_SECRET=… sh deploy/hetzner/signal-host.sh [url]
# Der Body enthält nur einen Zeitstempel; er bestimmt nichts, was gebaut wird. Signatur: HMAC-SHA256 wie GitHubs
# X-Hub-Signature-256. Das Geheimnis geht über die Umgebung an node, nie über die Kommandozeile.
set -eu
url=${1:-${DEPLOY_HOOK_URL:-http://preview.flyingstars.art/_hook/deploy.php}}
[ -n "${DEPLOY_HOOK_SECRET:-}" ] || { echo "DEPLOY_HOOK_SECRET fehlt" >&2; exit 1; }
body=$(printf '{"ts":%s}' "$(date +%s)")
signature=$(node -e 'process.stdout.write(require("crypto").createHmac("sha256",process.env.DEPLOY_HOOK_SECRET).update(process.argv[1]).digest("hex"))' "$body")
curl --fail-with-body -sS --max-time 20 --retry 3 --retry-all-errors \
  -H 'Content-Type: application/json' -H "X-Hub-Signature-256: sha256=$signature" \
  --data-binary "$body" "$url"
