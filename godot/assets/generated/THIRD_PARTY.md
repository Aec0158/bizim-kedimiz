# Furniture asset provenance — round 2

These files are adapted resources for the Bizim Kedimiz game. Restricted asset
licenses do not permit redistribution as standalone assets or an asset library.
Do not copy their source GLBs to public/. Web distribution includes only the
compiled Godot game package and rendered catalog illustrations.

| Package | Author | License | Used files / game resources |
|---|---|---|---|
| Tiny Treats – House Plants 1.0 FREE | Isa Lousberg (www.isalousberg.com) | CC0 1.0 | monstera_plant_medium_potted.gltf → plants/plant.glb; yucca_plant_large_potted.gltf → plants/palm.glb; cacti_plant_pot_small.gltf → plants/cactus.glb; succulent_plant_pot_small.gltf → decor/flowers.glb (with original pink blossoms added) |
| Low Poly Interiors MegaKit 1.1.2 Standard | Amano007 | Package custom license: personal/commercial game use and modification allowed; **no standalone redistribution**, including modified assets; no resale, asset packs, templates, libraries or ML training | Library/Library_Shelf_Tall.glb → furniture/shelf.glb; Kitchen/Cabinet_Base.glb → kitchen/cabinet.glb (three adjoining modules) |
| Kenney Furniture Kit 2.0 | Kenney (kenney.nl) | CC0 | tableCloth.glb → furniture/dining.glb; lampSquareFloor.glb → furniture/lamp.glb; lampSquareTable.glb → furniture/tableLamp.glb. Retained first-pass resources and their source files: KENNEY_MAPPING.md, KENNEY_LICENSE.txt |
| Original Bizim Kedimiz models | Project assets, pre-Kenney git revision c4b7d60 | Existing project provenance | furniture/pouf.glb; bath/mirror.glb; decor/basket.glb restored into runtime care/basket.glb (yarn-filled version); care/cushion.glb restored pad with an original soft raised bed rim added |

All newly imported palette textures are sampled into face materials, then removed
from exported models: zero texture images, PBR roughness 0.72, metallic 0.
Palette: rose #c98a8a, sage #8fae9a, cream #efe3d3, walnut #a9805e,
oak #c8a27c, grey #d9d4cc; muted blue and charcoal retained for detail.
Natural proportions, floor base / wall center pivots are preserved.

Cozy Kitchen Bits by Munchkin Gaming was evaluated but is **not used** in this
round. Its package license allows game use and modifications but prohibits resale
or sharing/redistribution of the models themselves. No Kitchen Bits files are
included. MegaKit free edition contains no lamp assets.

Full third-party license texts: licenses/HOUSE_PLANTS.txt and licenses/MEGAKIT.txt.
The original generated/README.md remains the provenance record for unchanged
project assets. This document supersedes first-pass mappings for the resources
listed above.
