#!/usr/bin/env bash
# Godot 4.7.2 web release; no root/system installation required.
set -euo pipefail
repo_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
source_dir="${GODOT_SOURCE_DIR:-$HOME/.local/src/godot}"
emsdk_dir="${EMSDK_DIR:-$HOME/.local/src/emsdk}"
scons_env="$HOME/.local/share/godot-scons"
godot_commit=ed1daf0bf001b61586d9930840f2f1394092c079
emsdk_commit=708dcbcc9ee23bc7d2dad44fc90db377e38b771c
mkdir -p "$(dirname "$source_dir")" "$(dirname "$emsdk_dir")"
if [[ ! -d "$source_dir/.git" ]]; then
  git clone --depth 1 --branch 4.7.2-stable https://github.com/godotengine/godot.git "$source_dir"
fi
[[ "$(git -C "$source_dir" rev-parse HEAD)" == "$godot_commit" ]] || { echo 'Wrong Godot source revision' >&2; exit 1; }
[[ -z "$(git -C "$source_dir" status --porcelain --untracked-files=no)" ]] || { echo 'Godot source has tracked modifications' >&2; exit 1; }
if [[ ! -d "$emsdk_dir/.git" ]]; then
  git clone https://github.com/emscripten-core/emsdk.git "$emsdk_dir"
  git -C "$emsdk_dir" checkout "$emsdk_commit"
fi
[[ "$(git -C "$emsdk_dir" rev-parse HEAD)" == "$emsdk_commit" ]] || { echo 'Wrong emsdk revision' >&2; exit 1; }
"$emsdk_dir/emsdk" install 4.0.11
"$emsdk_dir/emsdk" activate 4.0.11
# shellcheck disable=SC1091
source "$emsdk_dir/emsdk_env.sh"
if [[ ! -x "$scons_env/bin/scons" ]]; then
  python3 -m venv "$scons_env"
  "$scons_env/bin/python" -m pip install scons==4.10.1
fi
[[ "$("$scons_env/bin/python" -c 'import SCons; print(SCons.__version__)')" == 4.10.1 ]]
cd "$source_dir"
"$scons_env/bin/scons" -j4 platform=web arch=wasm32 target=template_release \
  optimize=size lto=full threads=no dlink_enabled=no debug_symbols=no \
  use_closure_compiler=yes javascript_eval=yes \
  build_profile="$repo_dir/godot/slim.gdbuild"
mkdir -p "$repo_dir/godot/templates"
cp bin/godot.web.template_release.wasm32.nothreads.zip "$repo_dir/godot/templates/web_release_slim.zip"
