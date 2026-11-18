# Slim web export template

Rebuild from the repository root with `scripts/build-godot-template.sh`. The script installs tools under `~/.local`, checks source revisions, and copies the release ZIP to `godot/templates/web_release_slim.zip`. Then run:

```sh
godot --headless --path godot --editor --import --quit
node scripts/export-godot.mjs
node scripts/verify-godot.mjs
```

The template is pinned to Godot `4.7.2-stable`, commit `ed1daf0bf001b61586d9930840f2f1394092c079`, Emscripten `4.0.11` (the version in that tag's `.github/workflows/web_builds.yml`), emsdk commit `708dcbcc9ee23bc7d2dad44fc90db377e38b771c`, and SCons `4.10.1`. Python 3.9+, Git, Java (for Closure), and a C/C++ build host are prerequisites. No sudo is used. The [Godot 4.7 web compilation guide](https://docs.godotengine.org/en/4.7/engine_details/development/compiling/compiling_for_web.html) requires Emscripten 4.0.0+.

Build flags: `-j4 platform=web arch=wasm32 target=template_release optimize=size lto=full threads=no dlink_enabled=no debug_symbols=no use_closure_compiler=yes javascript_eval=yes build_profile=godot/slim.gdbuild` (the script passes an absolute profile path). This matches the preset's disabled thread/GDExtension variants. The ZIP is excluded from game resources; it is an export tool input, never a browser download. The export manifest hashes the template, profile and build script as well as existing sources. Engine and PCK content addresses remain independent.

## Feature audit

The hand-authored `slim.gdbuild` disables whole unused features/modules, and deliberately does not prune individual classes: dynamically loaded GLB resources and inherited classes make an inferred class allowlist fragile.

- `main.tscn` loads `integrated.gd`, which extends `room.gd`; `animated_cat.gd` supplies the rigged pet. Keep GDScript, all 3D rendering, standard/shader materials, primitive meshes, MultiMesh, cameras, lights, shadows and environments.
- Imported GLBs include meshes, Skin/Skeleton3D, animation tracks and AnimationPlayer. Keep GLTF and mesh optimization. Original PNGs and WebP paintings are imported textures; keep WebP, PNG, Basis Universal and BC decompression.
- `integrated.gd` creates StaticBody3D/CollisionShape3D/BoxShape3D and uses `PhysicsRayQueryParameters3D` for picking. Keep Godot 3D physics. No Jolt backend or raycast module (Embree lightmap tooling) is required.
- `Label3D` renders room names and cat thoughts. Keep FreeType, SVG and the fallback text server with the default font. Turkish Latin text does not require complex-script shaping. MSDF is unused; materials use default rasterized fonts. Advanced shaping and MSDF are disabled.
- JavaScriptBridge callbacks, eval/postMessage, capture and visibility handling are required and retained.
- There are no audio assets, audio players, CSG/GridMap, navigation nodes, 2D physics, XR, video or runtime multiplayer/network protocol clients. Cat routing lives in React and uses existing collision/footprint logic. Disable those unused modules; retain core audio/platform worklets and HTTP functionality.
- The profile is the exact disabled-module/options list. Uncertain or shared supporting modules remain enabled. No game code is changed to accommodate the template.

If the game's feature set changes, update the profile conservatively and rebuild/re-export. Enable any missing module rather than adding a game workaround. The committed exported web files allow normal React builds without installing the compiler toolchain.

## Result (2026-11-18)

The template ZIP (7.3 MB) is committed so `pnpm build` (which runs `verify-godot.mjs` and hashes the ZIP) works on a fresh clone without the toolchain. The full-LTO link needs roughly 7 GB RAM; on a 14 GB shared machine it took 3.5 hours.

| File | Official 4.7.2 raw / br-11 / gzip-9 | Slim raw / br-11 / gzip-9 |
| --- | --- | --- |
| engine `.wasm` | 39,514,754 / 7,095,787 / 10,153,810 | 28,808,865 / 5,105,667 / 7,331,802 |
| engine `.js` | 279,815 / 59,854 / 68,917 | 101,982 / 32,278 / 37,351 |
| cold Godot download (launcher, js, wasm, worklets, pck) | 43,298,963 / 10,272,460 / 13,617,864 | 32,415,241 / 8,256,009 / 10,764,331 |

The Evimiz room renders identically to the official engine (15 of 329,160 pixels differ, within the Label3D text), with no console errors.
