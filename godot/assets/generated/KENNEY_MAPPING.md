# Kenney Furniture Kit 2.0 eşlemesi

Kaynak: `furniture-kit/Models/GLTF format/`, Kenney, CC0. Boyutlar metre (X/Y/Z = genişlik/yükseklik/derinlik).

21 ürün Kenney ile yenilendi; 16 ürünün özgün modeli korundu. Her birleşimde kaynakların doğal ölçeği korunur. TV ünite üstüne, mutfak modülleri yan yana konur; vanity bütünleşik lavabolu dolaptır (kitchenSink).

Godot Kenney modellerini katalog hacmine tek katsayıyla sığdırır; üç eksende germez. Duvar parçaları genişlik/yüksekliğe göre sığdırılıp merkezlenir; derinlikleri korunarak arka yüzleri duvara hizalanır. Katalog ölçüleri yerleşim/çarpışma hacmi olarak kalır; yüksek oran farklarında görsel hacim daha küçük olabilir.

| Ürün | Kenney GLB / koruma nedeni | Doğal G×Y×D | Katalog G×Y×D | Eski eksen gerilme farkı |
|---|---|---|---|---|
| sofa | loungeSofa.glb | 0.98 × 0.46 × 0.41 | 3.00 × 1.60 × 1.40 | 1.14× |
| chair | loungeChair.glb | 0.49 × 0.46 × 0.41 | 1.60 × 1.60 × 1.60 | 1.20× |
| bed | bedDouble.glb | 0.96 × 0.38 × 1.12 | 3.20 × 1.70 × 4.40 | 1.35× |
| table | tableCoffee.glb | 0.66 × 0.23 × 0.40 | 1.50 × 0.80 × 1.20 | 1.53× ⚠ >1.5× |
| dining | tableRound.glb | 0.69 × 0.37 × 0.80 | 2.30 × 1.00 × 1.80 | 1.48× |
| shelf | bookcaseOpen.glb | 0.40 × 0.88 × 0.25 | 1.30 × 2.80 × 1.10 | 1.38× |
| nightstand | cabinetBedDrawer.glb | 0.27 × 0.26 × 0.22 | 0.80 × 1.00 × 0.75 | 1.26× |
| desk | desk.glb | 0.73 × 0.38 × 0.39 | 2.00 × 1.10 × 1.00 | 1.12× |
| piano | KORUNDU: Kitte piyano yok. | — | 2.20 × 1.80 × 1.00 | — |
| plant | pottedPlant.glb | 0.21 × 0.65 × 0.24 | 0.70 × 1.50 × 0.70 | 1.44× |
| palm | KORUNDU: Kitte palmiye yok; pottedPlant yapraklı saksıda kullanıldı. | — | 1.10 × 2.70 × 1.10 | — |
| cactus | KORUNDU: Kitte kaktüs yok. | — | 0.50 × 1.00 × 0.50 | — |
| flowers | KORUNDU: Kitte çiçekli vazo yok. | — | 0.65 × 0.90 × 0.65 | — |
| catHouse | KORUNDU: Kitte kedi evi yok. | — | 1.20 × 1.20 × 1.20 | — |
| clock | KORUNDU: Kitte saat yok. | — | 1.00 × 0.95 × 0.15 | — |
| lamp | lampRoundFloor.glb | 0.15 × 0.86 × 0.18 | 0.65 × 2.50 × 0.65 | 1.47× |
| tableLamp | lampRoundTable.glb | 0.15 × 0.31 × 0.18 | 0.60 × 0.80 × 0.60 | 1.55× ⚠ >1.5× |
| stringLights | KORUNDU: Kitte peri ışığı yok. | — | 3.20 × 0.55 × 0.10 | — |
| rug | rugRectangle.glb | 1.57 × 0.01 × 0.92 | 4.00 × 0.05 × 3.00 | 1.96× ⚠ >1.5× |
| cushion | KORUNDU: Kitte kenarlı kedi yatağı yok; pillow sıradan yastık. | — | 1.20 × 0.25 × 1.00 | — |
| bench | benchCushionLow.glb | 0.42 × 0.20 × 0.22 | 2.20 × 0.80 × 1.10 | 1.31× |
| pouf | loungeSofaOttoman.glb | 0.44 × 0.23 × 0.45 | 0.95 × 0.65 × 0.95 | 1.34× |
| tv | cabinetTelevision.glb + televisionVintage.glb | 0.80 × 0.58 × 0.27 | 2.20 × 1.90 × 0.70 | 1.26× |
| basket | KORUNDU: Kitte örgü sepet yok; cardboardBox uygun değil. | — | 0.90 × 0.45 × 0.90 | — |
| scratchingPost | KORUNDU: Kitte tırmalama ağacı yok. | — | 0.90 × 1.80 × 0.90 | — |
| starLamp | KORUNDU: Kitte yıldız lamba yok. | — | 0.90 × 1.30 × 0.90 | — |
| painting | KORUNDU: Kitte tablo çerçevesi yok; değişen sanat görselleri korunuyor. | — | 2.40 × 1.50 × 0.12 | — |
| window | KORUNDU: wallWindow duvar parçası; perdeli pencere karşılığı yok. | — | 2.60 × 2.70 × 0.25 | — |
| counter | kitchenSink.glb + kitchenStove.glb | 0.86 × 0.49 × 0.45 | 3.00 × 1.80 × 1.30 | 1.27× |
| cabinet | kitchenCabinetUpperDouble.glb | 0.43 × 0.39 × 0.22 | 2.70 × 1.00 × 0.55 | 2.51× ⚠ >1.5× |
| fridge | kitchenFridge.glb | 0.43 × 0.92 × 0.29 | 1.40 × 2.80 × 1.30 | 1.46× |
| vanity | kitchenSink.glb | 0.43 × 0.49 × 0.45 | 2.00 × 1.80 × 1.00 | 2.09× ⚠ >1.5× |
| bath | bathtub.glb | 1.19 × 0.42 × 0.56 | 2.50 × 1.10 × 1.50 | 1.28× |
| mirror | bathroomMirror.glb | 0.30 × 0.43 × 0.14 | 1.50 × 1.50 × 0.10 | 7.19× ⚠ >1.5× |
| food | KORUNDU: Kitte kedi mama kabı yok; dinamik mama durumu korunuyor. | — | 0.80 × 0.30 × 0.80 | — |
| water | KORUNDU: Kitte kedi su kabı yok; dinamik su durumu korunuyor. | — | 0.80 × 0.30 × 0.80 | — |
| litter | KORUNDU: Kitte kum kabı yok; dinamik temizlik durumu korunuyor. | — | 1.40 × 0.45 × 1.00 | — |

## Korunan ürünlerin çalışma zamanı

food/water/litter, scratchingPost ve window mevcut Godot prosedürel/dinamik çizimini kullanmaya devam eder; korunmuş GLB dosyaları önizlemelerde kullanılır. Diğer korunan modellerin GLB kaynakları değişmez.

Not: painting/stringLights için eski katalog WebP bulunmadığından değişmeyen özgün GLB aynı Blender kamerasıyla eski sütununa çizildi.

## Üretim

`scripts/kenney_convert.py` Blender 5.3 ile GLB ve şeffaf PNG üretir. `python3 scripts/kenney_catalog.py` kayıpsız WebP, bu eşleme ve karşılaştırmayı üretir. Kamera (6, -8, 6), 192×192, %6 kenar payı, sıcak alan ışıkları. Kenney malzemeleri dokusuz, roughness 0.7; koyu ekranlar ve yeşil yapraklar anlamsal renklerini korur.
