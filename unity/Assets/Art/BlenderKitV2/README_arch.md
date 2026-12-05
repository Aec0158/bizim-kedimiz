# Blender Kit v2 — Mimari / Mutfak-Banyo Sabitleri / Dış Mekân

114 model (`manifest_arch.json`): `architecture/` 54, `fixtures/` 26, `outdoor/` 34. Her model: `<id>.glb` (+ ağaçlar için `<id>_LOD1.glb`), `src/<id>.blend`, `previews/<cat>/<id>.png`.
Kontak sayfaları: `previews/_contact_arch.png`, `_contact_fixtures.png`, `_contact_outdoor.png`; v1 karşılaştırma: `previews/_v1_vs_v2_arch.png`; doku önizleme: `previews/_textures.png`.

## Kurallar
- 1 u = 1 m, Z-yukarı (GLB Y-yukarı). **Ön yüz = Blender −Y = glTF +Z.** Kapı/pencere: −Y = dış, +Y = iç mekân.
- Pivot: kapı/kapak/kanat = menteşe ekseni (ayrı düğüm, `movableNodes`), kabin/mutfak modülü = arka-alt orta (duvar y=0), mobilya/ağaç = taban orta.
- Malzeme ≤ 2 / model: tiling gövde dokusu **veya** `M_Pal` palet atlası + 1 ek (`M_Glass` / `M_Curtain` / ikinci doku). Ağaç GLB’sinde özel `_WIND.x` = rüzgâr sallanma maskesi (gövde 0 → uç 1).
- UV0 = doku (tile 1 m = 512 px; taş 2 m = 1024 px), UV1 = `UVMap_Lightmap` (smart-project).
- **GLB'ler dokuyu harici URI ile bağlar** (`../textures/T_*.png`, boyut için gömülmedi). Unity: `M_<ad>` malzemelerini `textures/` içindeki setlerle eşle (BC=sRGB, N=OpenGL normal, ORM: R=AO G=Rough B=Metal → URP MaskMap için kanal yeniden paketle).
- Yeniden üretim: `blender -b --factory-startup -P <abs>/tools/arch_tex.py`, sonra `arch_build.py -- arch|fix|out [id|glob]`, `arch_render.py -- arch|fix|out`, `arch_contact.py -- arch|fix|out [cols]`, `arch_compare.py`, `python3 arch_manifest.py`. (Flatpak Blender: betik yollarını **mutlak** ver.)

## QA durumu (blender-asset-qa, profil `game`)
113/114 model **0 hata**. `parking_marks_2car` için QA iki ayrı tekerlek takozunu “floating” olarak işaretler. Her iki takozun tabanı z=0 düzlemindedir. Takozlar ile zemin şeritleri arasındaki boşluk otopark yerleşiminin parçasıdır.
- Yeniden sınanan `bath_organizer`, `kitchen_island_180`, `pantry_cabinet_90`, `shower_cabin_90`, `fire_pit` ve `planter_trough_v2` hata vermedi.
- UV0 atlas ve döşeme örtüşmeleri beklenen uyarılardır. UV1 için `arch_uvcheck.py` kullanılır.
- Önizlemeler EEVEE ile, sıcak ana ışık ve yumuşak dolgu ışığı altında alınır. Cycles seçeneği `ARCH_CYCLES=1 blender ... arch_render.py`. Tül, çift taraflı tek kumaş yüzeyidir ve alfa dokusu 0.45–0.69 aralığındadır.
