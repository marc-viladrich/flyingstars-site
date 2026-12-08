#!/bin/sh
# Preview-Name (Slug) aus einem Branchnamen, eindeutig je Branch: preview-slug.sh <branch>
# Ein Branchname, der schon ein gültiger Slug ist (a–z, 0–9, -, höchstens 63 Zeichen), bleibt unverändert. Jeder andere
# wird normalisiert (Kleinbuchstaben, alles andere → -, höchstens 54 Zeichen) und bekommt die ersten 8 Hex-Zeichen von
# SHA-256 des vollen Branchnamens angehängt. So landen hetzner/pipeline und hetzner-pipeline (oder zwei lange Namen
# mit gleichem Anfang) nie auf demselben Slug. Genutzt von preview-hetzner.yml für Ordner und Concurrency-Gruppe.
set -eu
branch=${1:?Branchname fehlt}
if printf '%s' "$branch" | grep -Eq '^[a-z0-9][a-z0-9-]{0,62}$' && [ "$branch" != none ]; then
  printf '%s\n' "$branch"; exit 0
fi
base=$(printf '%s' "$branch" | tr 'A-Z' 'a-z' | sed -E 's/[^a-z0-9]+/-/g; s/^-+//' | cut -c1-54 | sed -E 's/-+$//')
hash=$(printf '%s' "$branch" | { sha256sum 2>/dev/null || shasum -a 256; } | cut -c1-8)
printf '%s\n' "${base:+$base-}$hash"
