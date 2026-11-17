# Mobilya 2 uygulama raporu

Dal: `mobilya-2`, taban: `kenney-mobilya` (`508660b`). Push/merge yapılmadı.

13 ürünün GLB ve 192×192 şeffaf WebP önizlemesi yenilendi. Yeni içe aktarımlarda dokular yüzey renklerine dönüştürüldü: 0 doku, roughness 0.72, metallic 0. Kaynak GLB dosyaları public içine konmadı; MegaKit kaynakları yalnız Godot oyun kaynakları/paketinde kullanıldı. Lisanslar: THIRD_PARTY.md ve licenses/.

## Ürün başına kaynak

| Ürün | Son kaynak / işlem |
|---|---|
| sofa | KORUNDU — Kenney CC0: loungeSofa.glb |
| chair | KORUNDU — Kenney CC0: loungeChair.glb |
| bed | KORUNDU — Kenney CC0: bedDouble.glb |
| table | KORUNDU — Kenney CC0: tableCoffee.glb |
| dining | Kenney Furniture Kit 2.0 / CC0 / tableCloth.glb |
| shelf | megakit/pack/LowPoly_Interiors_MegaKit/Models/GLB/Library/Library_Shelf_Tall.glb |
| nightstand | KORUNDU — Kenney CC0: cabinetBedDrawer.glb |
| desk | KORUNDU — Kenney CC0: desk.glb |
| piano | KORUNDU — mevcut özgün proje modeli / mevcut dinamik çizim |
| plant | house-plants/pack/Tiny_Treats_House_Plants_1.0_FREE/Assets/gltf/monstera_plant_medium_potted.gltf |
| palm | house-plants/pack/Tiny_Treats_House_Plants_1.0_FREE/Assets/gltf/yucca_plant_large_potted.gltf |
| cactus | house-plants/pack/Tiny_Treats_House_Plants_1.0_FREE/Assets/gltf/cacti_plant_pot_small.gltf |
| flowers | house-plants/pack/Tiny_Treats_House_Plants_1.0_FREE/Assets/gltf/succulent_plant_pot_small.gltf |
| catHouse | KORUNDU — mevcut özgün proje modeli / mevcut dinamik çizim |
| clock | KORUNDU — mevcut özgün proje modeli / mevcut dinamik çizim |
| lamp | Kenney Furniture Kit 2.0 / CC0 / lampSquareFloor.glb |
| tableLamp | Kenney Furniture Kit 2.0 / CC0 / lampSquareTable.glb |
| stringLights | KORUNDU — mevcut özgün proje modeli / mevcut dinamik çizim |
| rug | KORUNDU — Kenney CC0: rugRectangle.glb |
| cushion | Original project model restored from c4b7d60; original pad adapted with soft raised oval bed rim |
| bench | KORUNDU — Kenney CC0: benchCushionLow.glb |
| pouf | Original project model restored from c4b7d60 |
| tv | KORUNDU — Kenney CC0: cabinetTelevision.glb, televisionVintage.glb |
| basket | Original project model restored from c4b7d60 (decor/basket → care/basket) |
| scratchingPost | KORUNDU — mevcut özgün proje modeli / mevcut dinamik çizim |
| starLamp | KORUNDU — mevcut özgün proje modeli / mevcut dinamik çizim |
| painting | KORUNDU — mevcut özgün proje modeli / mevcut dinamik çizim |
| window | KORUNDU — mevcut özgün proje modeli / mevcut dinamik çizim |
| counter | KORUNDU — Kenney CC0: kitchenSink.glb, kitchenStove.glb |
| cabinet | megakit/pack/LowPoly_Interiors_MegaKit/Models/GLB/Kitchen/Cabinet_Base.glb |
| fridge | KORUNDU — Kenney CC0: kitchenFridge.glb |
| vanity | KORUNDU — Kenney CC0: kitchenSink.glb |
| bath | KORUNDU — Kenney CC0: bathtub.glb |
| mirror | Original project model restored from c4b7d60 |
| food | KORUNDU — mevcut özgün proje modeli / mevcut dinamik çizim |
| water | KORUNDU — mevcut özgün proje modeli / mevcut dinamik çizim |
| litter | KORUNDU — mevcut özgün proje modeli / mevcut dinamik çizim |

## Uygulama notları

- İyi bulunan sofa, chair, bed, nightstand, desk, tv, counter, vanity, fridge, bath GLB’leri taban dalla bayt düzeyinde aynı.
- Tiny Treats yucca küçük palmiye benzeri dolgun bitki olarak kullanıldı. Flowers, sukulent kasesi ve özgün gül kurusu çiçeklerden oluşur.
- MegaKit ücretsiz paketinde lamba yok. İlk turdaki yuvarlak modeller yerine Kenney kare lambalar kullanıldı. Yemek masası dikdörtgen tableCloth modelidir.
- Cabinet_Base üç modül halinde birleştirildi; duvar dolabı sınırlarına doğal oranla sığdırılır. Kitaplı raf Library_Shelf_Tall.
- Pouf ve mirror doğrudan c4b7d60 GLB’lerine döndürüldü. Care/basket boş olduğu için aynı revizyondaki yumaklı decor/basket runtime care/basket dosyasına alındı.
- Kenney öncesi git minder GLB’si zaten düz peddi. Özgün ped geri yüklendi ve çevresine özgün yumuşak oval yatak kenarı eklendi; bu dosya birebir geri dönüş değil, özgün modelin uyarlamasıdır.
- Cozy Kitchen Bits değerlendirilip kullanılmadı; tezgâh iyi bulunan Kenney sürümünde kaldı.
- Pivot ve doğal oranla sığdırma ilk tur kurallarıyla aynı. Yeni bitkiler de tek katsayıyla sığdırılır; yerleşim/çarpışma ölçüleri değiştirilmedi.
- Mutfak defaultLook floorColor #edc76c → #e6d6b9. Kayıt yapısı, migration veya kayıtlı look nesneleri değiştirilmedi.
- godot/assets/generated/cat/ ve godot/animated_cat.gd değişmedi.

## Doğrulama

- Paket: `home-7231f524a06a7ac9.pck`, **2,876,212 bayt**; sınır 5.500.000 bayt.
- Godot headless editor import: geçti.
- node scripts/export-godot.mjs: geçti.
- node scripts/verify-godot.mjs: geçti.
- node --test tests/*.test.mjs: 68/68 geçti.
- pnpm build: geçti; mevcut Vite >500 kB chunk uyarısı devam ediyor.
- pnpm exec playwright test tests/e2e/godot-renderer.spec.mjs --reporter=line: 4/4 geçti (46,3 saniye).
- 13 önizlemenin 192×192 ve RGBA olduğu, değişen GLB hash’leri, yeni modellerin dokusuz PBR malzemeleri, korunan 10 GLB ve kedi dosya izolasyonu ayrıca doğrulandı.
- Blender ürün renderları, üç sürümlü karşılaştırma, dört gerçek Godot odası ve değişen 13 ürünün oyun içi görüntüleri gözle incelendi.

## Görseller (mutlak yollar)

- Karşılaştırma: /home/ahmet/Masaüstü/assets/kenney/karsilastirma2.png
- Oda kontak sayfası: /home/ahmet/Masaüstü/assets/kenney/rooms2-contact.png
- Ürün oyun içi kontak sayfası: /home/ahmet/Masaüstü/assets/kenney/catalog-game-qa2.png
- /home/ahmet/Masaüstü/assets/kenney/screenshots2/godot-home.png
- /home/ahmet/Masaüstü/assets/kenney/screenshots2/godot-sleep.png
- /home/ahmet/Masaüstü/assets/kenney/screenshots2/godot-feed.png
- /home/ahmet/Masaüstü/assets/kenney/screenshots2/godot-bath.png

Tüm ürünler: /home/ahmet/Masaüstü/assets/kenney/screenshots2/catalog-<id>.png. İlk karşılaştırmadaki özgün katalog görselleri ESKİ sütununda korundu; painting/stringLights özgün önizlemeleri bulunmadığından değişmeyen ilk tur görselleri kullanılır.

## Tekrar üretim

PATH: ~/.local/bin; Blender --python parametresi mutlak olmalı. Hazırlık ve render çıktıları Flatpak erişimi için HOME altında tutulur.

```sh
python3 scripts/furniture_round2_prepare.py
blender -b --python "$PWD/scripts/furniture_round2.py" -- "$PWD"
python3 scripts/furniture_round2_catalog.py
godot --headless --path godot --editor --import --quit
node scripts/export-godot.mjs
```
