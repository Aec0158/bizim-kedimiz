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

## Model ayrıntısı güncellemesi

Kedi orijinal LOD0 geometriye (7.188 üçgen) ve 1024px kaynak albedoya geçer; tüm renkler çalışma anında tek gövde/animasyon kütüphanesini paylaşır. 16 ana mobilyanın bağlantılı katı parçalarına boyuta göre üç segmentli kenar yuvarlatma ve ağırlıklı normaller uygulanır; parçalar tekrar birleştirilerek malzeme başına çizim sayısı korunur. Ahşap/kumaş malzemelerinde mesafeye göre süzülen ince yüzey ayrıntısı vardır. Yüksek ayarı 4× MSAA ve 2048px gölge haritası kullanır; pil dostu ayarda gölgeler ve MSAA kapalı kalır.

Tekrar üretim: `scripts/upgrade-cat-detail.py`, `scripts/refine-furniture.py`. Mobilya başlangıçları `art/models/baseline` altında, ölçüm raporu `art/models/quality-report.json` içinde saklanır; Blender betiği tekrar çalıştırılınca kenarlar üst üste yuvarlatılmaz.

### Ayrıntılı banyo ve mutfak parçaları

Ayna, lavabolu dolap, küvet, mutfak tezgâhı ve asma dolap `scripts/build-detailed-fixtures.py` ile ayrı parçalar olarak modellenir. Düzenlenebilir kaynaklar `art/models/fixtures/*.blend` altında, parça envanteri `report.json` içindedir. Aynada ince sırt, oval cam, üç katmanlı çerçeve, metal bezel, çıtçıtlar ve raf; lavaboda içi açık hazne, süzgeç, kavisli musluk, kapak çerçeveleri, kulp, havluluk ve sabun; tezgâhta gerçek lavabo boşluğu, ocak ızgaraları, düğmeler ve fırın kapağı bulunur. Küvet iç ve dış kabuk, ağız kıvrımı, su, gider, ayaklar ve banyo tablasıyla modellenir. Çizim sayısını sınırlamak için dekor parçaları dışa aktarımda malzemeye göre birleştirilir; bu modellerde küçük parçaları yok eden otomatik LOD azaltma kapalıdır.

`mirror_reflection.gd`, odaklanılan odada görünür olan tek aynaya küçük bir gerçek zamanlı sahne görüntüsü sağlar. Dengeli ayar 256px / yaklaşık 6 güncelleme/sn, yüksek ayar 512px / 10 güncelleme/sn kullanır; pil dostu ayarda ikinci çizim yapılmaz. Aynanın kendi çerçevesi/camı ve kesit duvarları yakalama kamerasından çıkarılır. Silinen aynanın görüntü alanı birlikte serbest bırakılır.
