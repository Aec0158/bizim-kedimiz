# v2 Mobilya & Dekor — Lisanslar

| Kaynak | Lisans | Not |
|---|---|---|
| `furniture/*.glb`, `furniture/src/*.blend` | Proje lisansı ("Bizim Kedimiz" sahibine ait; kendi üretim) | `tools/fur_*.py` + `tools/build_furniture.py` ile sıfırdan, parametrik üretildi. Üçüncü taraf mesh **kullanılmadı**. |
| `furniture/textures/T_<id>_{A,N,ORM}` | Proje lisansı | Tamamı **bu depodaki betiklerle üretildi**: prosedürel Blender düğüm malzemeleri (Noise/Wave/Voronoi) ve numpy ile yazılan dikişsiz iplik/örgü/hasır desenleri, Cycles ile modele özel UV atlasına **bake** edildi (albedo + normal + ORM). CC0/CC-BY foto-doku (Poly Haven, ambientCG vb.) **kullanılmadı**. |
| `T_<id>_Art` (tablo, ayna, çerçeve fotoğrafı, TV ekranı, mantar pano) | Proje lisansı | `tools/fur_art.py` içinde numpy ile çizilen stilize özgün resimler (manzara, soyut, botanik, kedi silueti, fotoğraf, TV, mantar pano). |
| `previews/furniture/*.png`, `previews/_contact_furniture.png`, `previews/_v1_vs_v2_furniture.png` | Proje lisansı | Blender EEVEE ile art-bible ışığına yakın sahnede render (Khronos PBR Neutral). Karşılaştırma sayfasında yalnızca v1 (kendi) önizlemeleri var; Private paket görüntüsü **yok**. |

Referans olarak yalnızca oran/ölçü açısından bakıldı (kopyalanmadı, dağıtılmadı): `godot/assets/private/*.glb` (Little Cozy Room paketi, kendi lisansına tabidir).
Bu klasörün çıktıları Private paket modellerinin **yerini alır** (bkz. `manifest_furniture.json` → `replaces`); Unity'de `pv:` model anahtarları `bk2:<id>` ile değiştirilince Private paket dağıtım gereksinimi ortadan kalkar.
