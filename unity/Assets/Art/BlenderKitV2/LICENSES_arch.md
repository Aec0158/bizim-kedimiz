# v2 Mimari / Sabitler / Dış Mekân — Lisanslar

| Kaynak | Lisans | Not |
|---|---|---|
| `architecture/`, `fixtures/`, `outdoor/` altındaki tüm GLB + `src/*.blend` | Proje lisansı ("Bizim Kedimiz" sahibine ait; kendi üretim) | `tools/arch_*.py` ile sıfırdan, parametrik üretildi. Üçüncü taraf mesh **kullanılmadı**. |
| `textures/T_*_{BC,N,ORM}.png` (14 set) | Proje lisansı | `tools/arch_tex.py` ile **numpy ile prosedürel üretildi** (periyodik FFT gürültü, ahşap damarı, derzli taş/fayans, mermer damarı, perde dokuması, palet atlası → yükseklik haritasından normal + ORM). Dış doku / CC0 doku **indirilmedi, kullanılmadı** → atıf yükümlülüğü yok. |
| `previews/` | Proje lisansı | Blender Cycles + Workbench ile üretildi. |
| Kod | Proje lisansı | `tools/arch_*.py`. Blender'ın glTF I/O eklentisi ve numpy (BSD) yalnızca araç olarak kullanıldı. |

CC0 doku eklenirse (Poly Haven / ambientCG) buraya ad, URL, indirme tarihi ve değişiklik notu yazılacak.
Referans olarak yalnızca bakıldı (kopyalanmadı): `docs/art-bible.md`, `docs/house-plan.json`, `docs/house-exterior.md`, v1 `art/blender-kit/`.
