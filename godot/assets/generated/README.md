# Blender varlık entegrasyonu

Bu klasör, `/home/ahmet/Masaüstü/assets/models` içindeki özgün Blender çıktılarından
oyunun mobil/WebGL sahnesinde kullanılan modelleri içerir. Kedi `cat/misket.glb`
olarak, oda mobilyaları ise `furniture`, `decor`, `plants`, `bath`, `kitchen` ve
`care` alt klasörlerinden yüklenir.

Kaynak klasör değiştirilmez. Mini oyun efektleri, kartlar ve kullanılmayan renk
varyantları kaynakta korunur ancak ilk açılış paketini küçük tutmak için WebGL PCK
dosyasına dahil edilmez; gerektiğinde ilgili oyuna lazy-load olarak eklenebilir.

## Kenney mobilyaları

21 katalog ürünü CC0 lisanslı **Kenney Furniture Kit 2.0** modelleriyle yenilendi.
Kaynak parça eşlemesi, birleşimler, korunan 16 ürün ve boyut farkları
[KENNEY_MAPPING.md](KENNEY_MAPPING.md), lisans [KENNEY_LICENSE.txt](KENNEY_LICENSE.txt)
içindedir. Kenney modelleri doğal oranlarıyla katalog hacmine sığdırılır; pastel,
dokusuz PBR malzemeler kullanır. Yeniden üretim: `scripts/kenney_convert.py`
(Blender, mutlak betik ve repo yolu), ardından `python3 scripts/kenney_catalog.py`.
Önizlemeler `public/catalog-illustrated` altındadır. Kenney dışındaki kaynaklar
ve dinamik kedi bakım çizimleri korunmuştur.

Kedi artık CC0 Cute Pets modelidir; kaynak, LOD, renkler ve klip eşlemesi için
[cat/README.md](cat/README.md) dosyasına bakın. Beş kedi rengi ve iki kafa aksesuarı WebGL paketine dahildir.
