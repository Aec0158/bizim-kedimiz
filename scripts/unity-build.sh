#!/usr/bin/env bash
set -euo pipefail

root="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
project="$root/unity"
editor="${UNITY_EDITOR:-$HOME/Unity/Hub/Editor/6000.3.29f1/Editor/Unity}"
"$root/scripts/unity-packages.sh"
mkdir -p "$project/Builds" "$project/Logs"

apk="$project/Builds/bizim-kedimiz-debug.apk"
log="$project/Logs/android-build.log"
rm -f -- "$apk"
if ! "$editor" -batchmode -nographics -quit -projectPath "$project" -buildTarget Android \
    -executeMethod BizimKedimiz.Editor.AndroidBuild.Run -logFile "$log"; then
    tail -n 100 "$log" >&2
    exit 1
fi
test -s "$apk"
printf '%s\n' "$apk"
