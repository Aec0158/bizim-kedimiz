#!/usr/bin/env bash
set -euo pipefail

apk=${1:?Usage: bash mobile/publish-apk.sh path/to/release.apk}
state="${XDG_STATE_HOME:-$HOME/.local/state}/bizim-kedimiz-updates"
sdk="${ANDROID_HOME:-$HOME/Android}/build-tools/37.0.0"
mkdir -p "$state/public"
test -r "$state/signing.pem"
test -s "$state/apk-cert.txt"
exec 9>"$state/publish.lock"
flock -x 9

badging=$("$sdk/aapt2" dump badging "$apk")
cert=$("$sdk/apksigner" verify --print-certs "$apk" | sed -nE 's/^(Signer #[0-9]+|V[0-9]+ Signer:)[[:space:]]+certificate SHA-256 digest: ([a-f0-9]{64})$/\2/p' | sort -u)
[[ "$cert" =~ ^[a-f0-9]{64}$ ]]
test "$cert" = "$(cat "$state/apk-cert.txt")"
version=$(sed -n "s/^package: name='com\.bizimkedimiz\.expo' versionCode='\([0-9]*\)'.*/\1/p" <<< "$badging")
[[ "$version" =~ ^[1-9][0-9]*$ ]]
[[ "$badging" == *"native-code: 'arm64-v8a'"* ]]
python3 - "$state/public/latest.json" "$version" <<'PY'
import base64, json, pathlib, sys
path = pathlib.Path(sys.argv[1])
if path.exists():
    old = json.loads(base64.b64decode(json.loads(path.read_bytes())["payload"]))
    if int(sys.argv[2]) <= old["versionCode"]:
        sys.exit("Android versionCode must increase for each release.")
PY

scratch=$(mktemp -d "$state/.publish.XXXXXX")
trap 'rm -f -- "$scratch/payload" "$scratch/signature" "$scratch/latest.json" "$scratch/update.apk"; rmdir "$scratch"' EXIT
install -m 0644 "$apk" "$scratch/update.apk"
digest=$(sha256sum "$scratch/update.apk" | cut -d' ' -f1)
bytes=$(stat -c %s "$scratch/update.apk")
test "$bytes" -le 150000000
printf '{"versionCode":%s,"sha256":"%s","bytes":%s}' "$version" "$digest" "$bytes" > "$scratch/payload"
openssl dgst -sha256 -sign "$state/signing.pem" -out "$scratch/signature" "$scratch/payload"
printf '{"payload":"%s","signature":"%s"}\n' "$(base64 -w0 "$scratch/payload")" "$(base64 -w0 "$scratch/signature")" > "$scratch/latest.json"
mv "$scratch/update.apk" "$state/public/BizimKedimiz-$version.apk"
mv "$scratch/latest.json" "$state/public/latest.json"
printf 'Published Android versionCode %s\n' "$version"
