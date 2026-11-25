# Bizim Kedimiz — Godot 3D

Godot 4.7.2 Compatibility renderer, GDScript, tek iş parçacıklı WebAssembly. `src/GodotHouse.jsx`, mevcut `HouseScene` renderer sözleşmesini uygular. React/Firebase; hesabı, bakım, sohbet, oda revizyonu ve eşya doğrulamasını yönetir.

## Çalıştırma

- Editör: `godot --editor --path godot`.
- Entegre uygulama: `pnpm dev`.
- Özgün tablo dokuları: `node scripts/export-godot-art.mjs`.
- Godot değişiklikleri: `godot --headless --path godot --editor --import --quit`, ardından `node scripts/export-godot.mjs` ve `pnpm build`.
- Temel kontrol: `godot --headless --path godot --script res://smoke_test.gd`.
- Kamera yakınlaştırma (iki parmak / tekerlek) ve imza isteği: `godot --headless --path godot --script res://camera_view_test.gd`.
- Bütün ev (odalar bir kez kurulur, geçişte yeniden kurulum yok, kesik duvarlar): `godot --headless --path godot --script res://house_test.gd`.
- Web sahnesi: `pnpm exec playwright test tests/e2e/godot-renderer.spec.mjs`.
- Firebase ve uygulama kontrolleri: `pnpm test:integration`.

Render commit edilmiş `public/godot` çıktısını kullanır; sunucuda Godot kurulması gerekmez. Native editör varsayılan oda önizlemesi gösterir. Gerçek hesap ve düzenleme React web kabuğu üzerinden çalışır; bağımsız native hesap istemcisi henüz yoktur.

## Veri köprüsü

React mevcut oda düzenine katalog boyutlarını ekler. Oda birimi Godot metrelerine 0.5 katsayısıyla dönüşür. Ekran pikseli kalıcı konum olarak kullanılmaz.

Aynı origin iframe'e yalnız sahne verisi gönderilir; token ve mesajlar gönderilmez. JavaScriptBridge seçim, yerleştirme, kapı ve bakım isteklerini üst pencereye iletir. React `event.origin` ve `event.source` denetler. Kaydetme, revizyon çatışması, çakışma, kapı erişimi ve geri al/ileri al mevcut modüllerde kalır.

Kedi davranışları ve yol bulma `catBehavior.js` içinde çalışır; Godot hareket ve pozları çizer. Görsel kareler veritabanına yazılmaz. Duvar/zemin yerleşimi, ray seçimi ve sürükleme, ışık, kedi görünümü ve tablo dokuları desteklenir. WebGL2 açılamazsa kullanıcı bilgilendirilerek uyumlu görünüm kullanılır. Mevcut service worker indirilen 3D dosyalarını saklar; ikinci bir Godot worker kurulmaz.

### Cihaza kurulan ev paketi

`src/godotBundle.json` export sırasında üretilir ve kaynak/çıktı bütünlük kontrolüne dahildir. React, motoru açmadan önce bu listedeki değişmez launcher, JS, WASM, ses işleyicileri ve tüm odaları/modelleri içeren PCK'yi `bizim-godot-immutable-v1` CacheStorage alanına alır. Yeniden açılışta her dosya önce cihazdan okunur; yalnız eksik veya içerik adresi değişmiş dosyalar istenir. İlk iframe henüz service worker kontrolünde değilse launcher'ın fetch köprüsü de aynı yerel depoyu kullanır. Hash'li herkese açık oyun dosyalarında `Vary: Origin` farklılıkları yok sayılır; özel veriler bu kurala dahil değildir.

Kurulu uygulamanın HTML kabuğu sunucu beklenmeden cihazdan açılır, ağ yenilemesi arka planda yapılır. Build hash'li `/assets/` JavaScript/CSS dosyaları da yerelden kullanılır. Yeni sürüme geçiş mevcut güvenli güncelleme protokolünde kalır; kaydedilmemiş düzen açıkken zorla yenileme yapılmaz.

İlk kullanıcı dokunuşunda desteklenen tarayıcıdan kalıcı depolama istenir. Tarayıcı bunu reddedebilir; site verileri kullanıcı tarafından temizlenirse paket yeniden indirilir. Kota/depolama hatası kalıcı kurulummuş gibi gösterilmez. Bu alan telefonun görünür dosya klasörü değil, uygulamanın origin'e bağlı özel cihaz deposudur.

Hesap/ortak ev kimliği ve oda ile ayrılmış en son gerçek sahne görünümü yerel olarak tutulur. Geometri, kedi görünümü veya ışık tercihi değişirse eski görüntü kullanılmaz. 3D ekranı, düzenleme dışında kısa bir boşlukta en fazla 720 piksel WebP olarak kaydedilir (200 kB üst sınır). Yeniden açılışta görüntü hemen gösterilir ve "Son görünüm · ev canlandırılıyor" açıklaması vardır; canlı etkileşim motor hazır olunca açılır. Kaydedilmemiş düzenin görüntüsü saklanmaz.

Canlı Godot düğümleri/GPU kaynakları kapanan süreçle birlikte sonlanır. Diskteki paket ve mevcut hesap kontrollü ev düzeni kaybolmaz; motor her yeni süreçte yerel dosyalardan yeniden başlar. Firebase'ın mevcut yerel ev kopyası korunur, ortak kullanıcı değişiklikleri çevrimiçiyken eşitlenmeye devam eder.

### Geçiş optimizasyonu

Web açılışında örnek oda kurulmaz. Motorun `ready` bildirimi yalnız veri köprüsünü açar; React, gerçek kayıtlı sahnenin ilk çiziminden gelen `sceneReady` bildirimine kadar iframe'i gizler. İlk açılışta krem renkli DOM yükleme durumu vardır; oda değişirken motor yeniden başlatılmaz.

### Bütün ev

Dört oda (Salon, Yatak odası, Mutfak, Banyo) tek bir bina olarak bir kaide üzerinde **bir kez** kurulur: Salon önde, Yatak odası solunda, Mutfak arkasında, Banyo arka köşede (`house_plan.json`, 6 m aralık, ortak duvarlar). Her oda kendi yönünü korur (arka duvar -z, sol duvar -x); odaklanan oda eski tek oda görünümüyle aynıdır, eşyalar oda içi koordinatlarını korur. React her odanın düzenini `rooms` alanıyla yalnız değiştiğinde gönderir; odaklanan oda `layout` ile gelir. Önce odaklanan oda kurulur ve çizilir, diğer odalar, kaide, saçak kirişleri ve bahçe bitkileri ilk kareden sonra her karede bir parça olarak hazırlanır (`prewarmProgress`/`prewarmReady`).

Oda değişimi yeniden kurulum yapmaz: kamera yeni odaya kayar (`sceneReady.cacheHit=true`, `buildMs`≈0). Bir düzenleme yalnız o odanın değişen eşyalarını yamar; ortağın başka odadaki değişikliği arka planda o odayı yamar. Görünüm (duvar kâğıdı/zemin) değişirse yalnız o oda yeniden kurulur. Kiler (buzdolabı ve dolap) her zaman mutfaktadır.

Odaklanan odanın önündeki iç duvarlar alçak bir kesit olarak kesilir (üzerindeki eşyalar/kapılar gizlenir, dokunma almaz). İki parmakla veya tekerlekle zoom 1'in altına inilince kamera bütün eve kayar ve tüm iç duvarlar kesilir (dollhouse görünümü); başlıktaki ev düğmesi (`house` komutu) aynı geçişi yapar. Düzenleme sırasında kamera odaya kilitlidir. Başka bir odaya (zeminine veya eşyasına) dokunmak o odaya geçer (`room` olayı). Salon, Yatak Odası ve Mutfak ile; Banyo ise Yatak Odası ve Mutfak ile ortak kapı paylaşır. Karşı köşeler arası yolculuk iki kapıdan geçer. `house_plan.json` hem Godot açıklıklarını hem de React yol bulma ve yerleşim kurallarını tanımlar. Yeni kapıları kapatan kayıtlı eşyalar aynı kimlikle, cihazda en yakın uygun konuma alınır. Otomatik Firebase yazımı yoktur.

Oda geçişi kesintisiz bir kamera kaymasıdır: kamera eski odadan yenisine yumuşak hızlanıp yavaşlayarak (smootherstep) 0,6–1 sn'de kayar, ortada hafifçe uzaklaşır (`camera_view.gd` `glide_*`). Kaymanın saati karede en çok 1/15 sn ilerler; telefonda yavaş bir kare (ör. ilk kez görülen bir odanın gölgelendiricileri) kaymayı bekletir, sonuna atlatmaz. Eskiden üstel yaklaşım tek bir uzun karede (1 sn'lik WebGL shader derlemesi) bitiyor ve geçiş ışınlanma gibi görünüyordu; artık bütün odaların malzemeleri ön ısıtmadan sonra küçük bir görünmez görünümle bir kez derlenir (`warm_shaders`). Kamera kedinin yaklaştığı her ortak kapıyla birlikte komşu odaya kayar. Kedi iki odanın aynı dünya koordinatındaki eşiğinden yürür; başlıktaki oda adı son eşikte değişir. Azaltılmış harekette kedi yürümez ve yeni oda arka plan renginden 0,28 sn’de belirir. Odaklanan oda görünümü doldurur (`update_fit`), komşu odalar hafif bir pusla geri çekilir (`FocusOverlay`) ve odaklanan odanın üstündeki saçak gizlenir. Bahçe rengi temadan bağımsız sabit bir doğal yeşildir.

Lambalar odaklanan odada, bütün ev görünümünde ise tüm odalarda parlar. Ekonomi genel görünümde yalnız yayıcı malzemeleri kullanır; dengeli ve yüksek ayarlar genel görünümde oda başına bir gölgesiz dolgu ışığı kullanır. Görüş dışındaki odalar frustum ile ayıklanır. Duvarlar oda başına iki çizim çağrısında birleştirilir, kaide/saçak tek ağdır. Test: `godot --headless --path godot --script res://house_test.gd`.

Motor dosyaları ve oyun paketi birbirinden bağımsız içerik hash'i taşıyan adreslerle yüklenir. Service worker bu değişmez adresleri uygulama sürümleri arasında korur; güncellenen oyun paketi aynı WASM motorunu yeniden indirtmez. En çok 16 dosya tutulur. Eski `index.*` adresleri önceki istemcilerle uyumluluk için korunur. Üç büyük klasik tablo dokusu yalnız 3D içe aktarımda 1024 pikselle ve kayıplı sıkıştırmayla sınırlıdır; asıl önizlemeler değişmez.

Oda geometrisi yalnız içerik değiştiğinde gönderilir. Dinamik kareler `sceneRevision` ile bu geometriyi yeniden kullanır; Godot her karede tüm düzeni JSON'a çevirmez. React'in boş varsayılan nesneleri sabittir; saat ve duygu güncellemeleri odayı yeniden kurdurmaz. Mobilya PackedScene kaynakları ve ayak izi ölçüleri önbellektedir. Geçiş rotası gerçek yürüme/koşma ile kapıya yaklaşık 0,6 sn, odaya girişte 0,55 sn hedefler; bir karede birden fazla kısa yol düğümü tüketilir, engel kontrolleri korunur.

## Varlıklar

Web paketi, `assets/generated` altındaki özgün ve CC0 modelleri kullanır. Kitaplık sahnede üretilir; eski kitaplık GLB’si Web paketinden dışlanır. Eski masaüstü önizleme modelleri `assets/private` altında bulunabilir. Bu klasör varsa içe aktarma ve Web dışa aktarmasından önce proje dışına taşıyın. Web dışa aktarma filtresi özel klasörü ayrıca dışlar ve betik 5,5 MB PCK sınırını denetler.

Renk seçicideki renk Kenney modellerinin kumaş/ahşap yüzeylerine düz bir renk olarak basılmaz: renk yumuşatılır (doygunluk ≤0,42, parlaklık ≤0,82) ve kumaşta ince dokuma + yumuşak parlaklık, ahşapta hafif damar veren tek bir gölgelendirici kullanılır (`paint_model`). Böylece canlı bir seçim (ör. B-612 koleksiyonunun #edc76c'si) parlayan sarı bloklara dönüşmez. Kedi yatağı (yuvarlak minderli simit) ve tırmalama ağacı / Kedi Şatosu (sisal direk, raf, ponpon, minderli seyir yeri; şatoda kapılı kovuk ve kule çatısı) prosedüreldir; katalog ölçüleri ve çarpışma hacimleri değişmedi.

Tablolar özgün `src/princeArt.js` çizimleri ve `public/art/SOURCES.md` içinde açıklanan kamu malı eserlerden üretilir. Tam çözünürlüklü önizleme DOM görüntüleyicide açılır. Tamamlayıcı tesisat geometrileri özgündür.

Ana kedi Vuena / Popyca Cute Pets CC0 modelidir: 19 kemik, 2.452 üçgen ve 32 iskelet klibi (12 genel hareket ve 20 kediye özel imza). Düzenlenebilir Blender dosyası `art/cats/cat-rig.blend`; üretici `scripts/animate-cat-rig.py`. Klasik renkler ve 19 premium görünüm aynı iskeleti paylaşır; kostümler deri ağırlıklarıyla, aksesuarlar kemik bağlantılarıyla hareket eder. Temel 9 klibe Blender ile drink/pet/groom eklenmiştir. Kaynak/lisans `assets/generated/cat/README.md` ve `LICENSE.txt` içindedir. `assets/cat/quaternius-cat.glb` yalnız eski yedek kaynaktır; lisansı o klasörde korunur.

Godot Engine MIT lisanslıdır. Motor lisansı ve üçüncü taraf bildirimleri: https://godotengine.org/license/ ve https://github.com/godotengine/godot/blob/4.7.2-stable/COPYRIGHT.txt . Web motoru, 4.7.2 kaynaklarından boyut için derlenen özel şablondur; yeniden üretim ve özellik denetimi: [templates-notes.md](templates-notes.md).

## Sınırlar

Kedi düşük poligonlu, iskeletli ücretsiz bir modeldir; fotogerçekçi değildir. Uyku, yürüme, koşma, oturma, yeme, oyun ve bakım klipleri vardır; bu çalışma fotogerçekçi yüz kası veya fizik simülasyonu eklemez. Mobilyalar statik modellerdir. Arayüz, sohbet, albüm ve menüler erişilebilir React kontrolleri olarak kalır; ev sahnesi gerçek 3D'dir. Fiziksel Android/iPhone performans ölçümü ayrıca yapılmalıdır.
