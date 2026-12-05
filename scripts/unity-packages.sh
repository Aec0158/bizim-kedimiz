#!/usr/bin/env bash
set -euo pipefail

project="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../unity" && pwd)"
destination="$project/Packages/Google"
mkdir -p "$destination"
scratch="$(mktemp -d "$destination/.download.XXXXXX")"
trap 'rm -rf -- "$scratch"' EXIT

while read -r id version checksum; do
    archive="$id-$version.tgz"
    if (cd "$destination" && sha256sum --status -c <<< "$checksum  $archive") 2>/dev/null; then
        continue
    fi
    curl --fail --silent --show-error --location --retry 3 \
        "https://dl.google.com/games/registry/unity/$id/$archive" \
        --output "$scratch/$archive"
    (cd "$scratch" && sha256sum -c <<< "$checksum  $archive")
    mv -- "$scratch/$archive" "$destination/$archive"
done <<'PACKAGES'
com.google.external-dependency-manager 1.2.190 9a326599dab4e6bcaf13cd267689cec9e302abe213929335b3d0f93083b998de
com.google.firebase.app 14.2.0 94b713e94514e3ef1c17143be64009ed9e8c7c9221b4c6078b33e7a3c381372b
com.google.firebase.auth 14.2.0 c1bc03810acf318a8d98e5decb1b764bcb15c5f65bbe7c934308b815ded8325d
com.google.firebase.database 14.2.0 749dbc17ab08d5ae59a7f83448f6b52e6d73c5249b0b11ad8b6cf8750e7954f0
PACKAGES
