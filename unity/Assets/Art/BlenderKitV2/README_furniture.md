# Blender Kit v2 — Mobilya & Dekor

Ayrıntılı, **modele özel bake edilmiş doku setli** mobilya/dekor kütüphanesi (Unity URP Lit, mobil).
Katalog kimlikleri `manifest_furniture.json → catalogIds`; Private paket modellerinin yerini alanlar `replaces` alanında. `sharedFixture: true` girdileri kendi mimari, sabit donanım veya dış mekân dosyasına bağlanır. `stock_*` kimlikleri sabit oda kataloğundaki eşleşmelerdir.

75 mobilya ve dekor modeli, 16 paylaşılan donanım ve dış mekân eşleşmesi. `game` QA profilinde 75 mobilya modelinde 0 hata.

## Çıktılar
- `furniture/<id>.glb` (LOD0), `furniture/<id>_LOD1.glb` (%50, dokusuz; LOD0 malzemeleri aynı adla kullanılır), `furniture/src/<id>.blend`
- `furniture/textures/T_<id>_A.jpg` (albedo, sRGB), `_N.png` (normal, OpenGL, tangent), `_ORM.png` (R=AO, G=roughness, B=metallic; glTF/Unity MaskMap'e dönüştürülür), benzersiz resimler `T_<id>_Art.png`
- `manifest_furniture.json`, `LICENSES_furniture.md`, `previews/furniture/<id>.png`, `previews/_contact_furniture.png`, `previews/_v1_vs_v2_furniture.png`

## Kurallar (art-bible §3–4)
- 1 u = 1 m, uygulanmış dönüşüm, pivot taban ortası (duvar eşyası: arka-alt orta), ön yüz Blender −Y = glTF +Z.
- ≤2 malzeme: `M_<id>_Body` (atlas) ve gerekirse `M_<id>_Fabric` (**aynı dokuyu kullanan renklendirilebilir slot**; baseColorFactor = varsayılan tint, Unity'de `_BaseColor` ile değiştirilir) ya da `M_<id>_Glow` (emissive, dokusuz) / `M_<id>_Art` (benzersiz resim: tablo, ayna, TV ekranı).
- UV0 = doku atlası (çakışmasız, uniform texel yoğunluğu); UV1 = lightmap (çakışmasız, kenar boşluğu ≥ 4 px @1024). Art yüzleri UV0'da 0..1 resim koordinatı kullanır (UV1'de atlasa dahil).
- Tangent'ler GLB'ye yazılı (MikkTSpace). Metallic ikili (0/1).

## Yeniden üretim
```
blender -b --factory-startup -P <mutlak-v2-yolu>/tools/build_furniture.py -- [--quick] [id|glob ...]
blender -b --factory-startup -P <mutlak-v2-yolu>/tools/fur_preview.py -- [--res 512] [id ...]
python3 v2/tools/fur_contact.py sheet out.png <sütun> <hücre> id ...
python3 v2/tools/build_manifest_furniture.py
```
Aileler: `fur_m_soft.py` (kanepe/koltuk/yatak/yastık), `fur_m_case.py` (dolap/çekmece/TV/piyano/raf), `fur_m_table.py` (masa/sandalye/bank),
`fur_m_plants.py`, `fur_m_decor.py` (ışık, halı, kedi, duvar dekoru). Çekirdek: `fur_geo.py` (yumuşak kutu, tüp, yaprak, dönel gövde),
`fur_mats.py` (prosedürel bake kaynağı malzemeler), `fur_pipe.py` (UV → bake → export → LOD → QA).

Katalog ve sabit oda ekleri `fur_m_stock.py` içinde üretilir. Blender 5.3 EEVEE önizlemeleri için `fur_preview.py -- --res 360 --spp 12` kullanılabilir.
