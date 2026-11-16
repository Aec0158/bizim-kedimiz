## 17 Kasım — sabit sahne ayarlarının tekrarını kaldırma

Godot ışık/gölge/MSAA, çevre ve etkileşimli mobilya ayarları her kare yerine yalnız durum/revizyon/oda kökü değişince uygulanır. Kedi hareketi kare döngüsünde kalır. 65 birim, 6 ilgili tarayıcı testi ve üretim build geçti. Gerçek telefon FPS ölçümü yok; önceki açılış uzun görevinin çözüldüğü iddia edilmiyor. Yayınlandı ve ana adreste doğrulandı: 338e515fe9d0d3cfddf6380307959862f62f8937, deploy dep-dbtnc58ae00c739o18t0 live. Canlı manifest/3D/oda önbelleği/çevrimdışı kabuk smoke geçti. Geri dönüş: b213b2811d084729a7f2ffa695a5f6d8b183394a.

## 17 Kasım — mobil kaynak ve hareket düzeltmeleri

Oturum içinde ev motoru alt menülerde korunur ve görünmezken durur. DPI tamponu 720 piksel ile sınırlandı; parke MultiMesh kullanır. Oda dışına yürüyüş reddedilir; azaltılmış harekette bacak animasyonu korunur. 65 birim, 23 güvenlik, ayrı gruplarda 4+7+18 tarayıcı testi geçti. İlk açılışta 742 ms uzun görev hâlâ ölçüldü; fiziksel telefon doğrulaması yok. Ayrıntılar PERFORMANCE_REVIEW_2026-11-16.md ve TOUCH_METRICS_2026-11-16.json. Yayınlandı: b213b2811d084729a7f2ffa695a5f6d8b183394a. Ana deploy dep-dbtn6rlbedkc73egjba0, uyumluluk dep-dbtn6rlbedkc73egjbeg live. Ana adreste manifest, gerçek 3D, oda önbelleği ve çevrimdışı kabuk smoke geçti. Geri dönüş: aaa17be604911c208a6cc6a5f0597d1d016330fa. Önceki yayın ayrıntıları aşağıdadır.

# Bizim Kedimiz — geliştirme durumu

Son güncelleme: 16 Kasım 2026. Bu belge güncel kaynak kodunun kısa devir notudur; kod ve testler belgeye göre önceliklidir.

## Mimari

16 Kasım ek yönlendirme: kullanıcı gerçek 3D ve Godot kullanımını açıkça istedi; önceki motor yasağı kaldırıldı. `godot/` altında Godot 4.7.2 Compatibility projesi ve `src/GodotHouse.jsx` React adaptörü kuruldu. Gerçek oda yerleşimleri, kedi davranışları, bakım, kapılar, eşya seçimi/sürükleme, ışık ve tablo önizlemeleri mevcut uygulamaya bağlandı. Yerel izinli GLB modelleri `godot/assets/private/` içinde Git dışında; yalnız paketlenmiş oyun çıktısı dağıtılır. Ayrıntı ve yeniden üretim: `godot/README.md`.

- React 18 + Vite 6 mobil öncelikli PWA.
- Ortak veri: Firebase Authentication ve Realtime Database; oda üyeliği kurallarla korunur.
- Ev: Godot WebAssembly/WebGL2 gerçek 3D renderer. Ekran boyutundan bağımsız oda koordinatları Godot'a 0.5 katsayısıyla aktarılır. Çizim derinlik tamponuyla, seçim ray/collider ile çözülür. Düzenleme geçmişi, çakışma ve kapı erişimi mevcut JS modüllerinde korunur. WebGL2/engine yükleme hatasında kullanıcıya bilgi verilerek Canvas uyumlu görünüm açılır.
- Mini oyunlar: mevcut Three.js oyunları dinamik yüklenir. Yerel oyunlar gerçek eşzamanlı multiplayer olarak sunulmaz.
- Dağıtım: Render statik site, `main` dalı otomatik yayın. Sürümlemeli giriş dosyası ve service worker eski PWA oturumlarını güvenli biçimde yükseltir.

## Bu geliştirme diliminde eklenenler

### 16 Kasım — düzenleme sırasında artımlı 3D güncelleme

- Oda/duvar görünümü, kedi ve bakım görünümü aynıyken bütün sahneyi silip kurmak yerine eşya farkları uygulanır. Taşıma/döndürme aynı Node3D ve collider'ı korur; renk/boyut/ürün değişikliği yalnız o eşyayı yeniler. Silme/çoğaltma da eşya düzeyindedir. Kedi, zemin, duvarlar ve diğer mobilyalar korunur. Silinen lambaların geçersiz referansları temizlenir; oda önbelleği güncel içerikle saklanır.
- Duvar/zemin yapısı, oda veya kedi/bakım görünümü değişince mevcut tam kurulum yolu korunur. Kaydetme/çakışma kuralları ve sunucu kayıt biçimi değişmedi.
- Geçerli yerel önizleme varken GPU'dan tekrar görüntü okunmaz. Yeni görünüm kaydı düzenleme dışında 1,8 saniye sakinlikten sonra yapılır; sürükleme sırasında görüntü sıkıştırılmaz.
- Regresyon testi 20 taşıma/döndürme, tek eşya rengi değiştirme, lamba silme/geri ekleme ve duvar deseni değiştirmeyi kontrol eder. Oda kökü ve taşınan eşyanın örnek kimliği sabit kalmalıdır. Yerel kurulum süreleri ayrıca test çıktısında ölçülür; fiziksel telefon FPS iddiası yoktur.
- Son üretilen paketin ayrı tarayıcı koşusu 3/3 geçti: ilk oda kurulumu 286 ms, 20 taşıma/döndürme güncellemesi ortalama 0,215 ms ve en çok 1,1 ms. Bunlar yerel Chromium sahne güncelleme CPU süreleridir; GPU kare süresi veya fiziksel Android sonucu değildir. Tam oda kurulumu ile tek eşya işi aynı işlem değildir; bir FPS artışı oranı olarak yorumlanmaz.

### 16 Kasım — kapat/aç sonrası yerel kurulum

- `homeFiles.js` ve export tarafından üretilen `godotBundle.json`: değişmez launcher, JS, WASM, iki ses işleyicisi ve tüm odaların modellerini içeren PCK, motor açılmadan cihazın uygulamaya ait CacheStorage alanında tamamlanır. Sonraki açılışta önce bu dosyalar okunur; yalnız eksik/değişmiş dosyalar indirilir. Launcher da değişmez ve yerelden açılır. Gereksiz Godot splash/ikon ağ istekleri kaldırıldı.
- İlk iframe service worker kontrolüne girmeden açılırsa aynı yerel depoyu kullanan fetch köprüsü vardır. Worklet/normal fetch isteklerindeki `Vary: Origin` farklılıkları yalnız hash'li herkese açık oyun dosyalarında yok sayılır. Tam kapat/aç çevrimdışı testi bu başlık farkından doğan yeniden indirme hatasını yakaladı ve düzeltildi.
- Kurulu uygulamanın giriş HTML'i cihazdan hemen gösterilir; ağ yenilemesi arka plandadır. Build hash'li arayüz JS/CSS dosyaları da önce cihazdan okunur. Böylece ev dosyaları yerelde olsa bile giriş kabuğunun sunucuyu beklemesi kaldırılır. Mevcut sürüm yenileme/kayıtlı olmayan düzen koruması aynen çalışır.
- Mevcut üyelik kontrollü `bizim-home-cache-${room}-${uid}` ev verisi kopyası aynen kullanılır; ikinci bir veri şeması eklenmedi. Ortak değişiklikler çevrimiçiyken Firebase üzerinden eşitlenmeye devam eder.
- Düzenleme dışındaki gerçek sahne, kısa bir boşlukta en çok 720 piksel WebP olarak kaydedilir. Yerel görünüm oda ve hesap/ortak ev kimliğiyle ayrılır, düzen/kedi/ışık tercihi eşleşmiyorsa gösterilmez; 200 kB sınırı vardır. Kapat/aç sırasında son görünüm hemen görünür, canlı motor hazır olunca yerini etkileşimli 3D'ye bırakır. Kaydedilmemiş düzenin görüntüsü saklanmaz.
- İlk dokunuşta desteklenen tarayıcıdan kalıcı depolama istenir. Depolama/kota hatası kalıcı kurulum gibi sunulmaz. Özel alan normal telefon klasörü değildir; tarayıcı verileri silinirse dosyalar yeniden gerekir. Canlı Godot/GPU belleği kapanıştan sonra korunamaz; her yeni süreçte yerel dosyalardan yeniden başlatılır.

### 16 Kasım — motor açılışı ve oda önbelleği

- Web'de `super._ready()` kaynaklı varsayılan örnek oda kaldırıldı. Yalnız dünya/kamera hazırlanır; gerçek kayıt gelince sahne kurulur. React iframe'i gerçek ilk `frame_post_draw` / `sceneReady` bildirimine kadar gizler; siyah motor tamponu ve yanlış örnek oda yerine krem DOM yükleme durumu görünür. Native editör önizlemesi korunur.
- Dört odanın pasif sahneleri ağaç dışında saklanır. Aynı içerikle geri dönüldüğünde kök düğüm, kedi, lambalar, seçme halkası ve etkileşim referansları yeniden kullanılır. Düzen/kedi/bakım görünümü değişirse o odanın önceki sahnesi serbest bırakılır. Her karede JSON hesaplanmaz; içerik anahtarı yalnız revizyon değiştiğinde hesaplanır.
- Üç klasik tablo dokusuna yalnız Godot içe aktarımında 1024 piksel/kayıplı sıkıştırma uygulandı. PCK: 17.334.408 → 2.561.912 bayt (%85,2 azalma). Kaynak görseller ve tam boy DOM önizlemeleri değişmedi.
- WASM/JS motoru ile oyun paketi bağımsız içerik hash'li adresler kullanır. `bizim-godot-immutable-v1` worker önbelleği uygulama güncellemelerinde korunur, en çok 16 dosya saklar. Yalnız değişen paket indirilir; aynı motor yeniden indirilmez. Depolama kotası hatası başarılı ağ cevabını bozmaz. Eski `index.*` adresleri uyumluluk için durur.
- Yerel Chromium ölçümü: motor veri köprüsü 1936 ms; ilk salon kurma 200,2 ms, ilk mutfak kurma 41,6 ms, önbellekteki salona dönüş kurma 1,8 ms. Bunlar yerel makine/yerel ağ ölçümüdür; sahne kurma süreleri GPU çizimi, kedi yürüyüşü ve internet indirme süresini içermez. Fiziksel Android sonucu değildir.
- Ek kontroller: veri gelmeden `sceneReady` yok; değişmeyen içerikle yeni revizyon sahneyi kurmaz; gerçek uygulamada salona dönüşte `cacheHit=true`; kurulu worker ile 3D motor internetsiz yeniden açılır. Firebase şeması veya kuralları değişmedi.

### Godot 3D entegrasyonu

### Animasyonlu kedi ve geçiş performansı

- Quaternius Cat (CC0): `godot/assets/cat/quaternius-cat.glb`, 238672 bayt; kaynak/lisans `godot/assets/cat/LICENSE.md`. `animated_cat.gd` modelin kendi iskelet ve Idle, Walk, Run, Idle_Eating kliplerini kullanır; kürk ve başı izleyen aksesuar korunur. Model tüm oyunla birlikte paketlenir.
- Geçiş hareket hesabında tüm zaman bütçesi yol düğümlerinde tüketilir; amaçlı geçişte koşu kullanılır. Aynı 60 Hz varsayılan rota simülasyonunda önce mutfak/yatak/banyo 5.62/4.73/6.37 s; sonra 1.78/1.73/1.78 s. Bu fiziksel cihaz ölçümü değildir. Yeni birim testi 10/30/60 Hz'de süreyi ve mobilya engellerini doğrular.
- Oda geometrisi içerik değişiminde bir kez gönderilir; dinamik karelerde geometri yoktur. `sceneRevision` Godot'un büyük düzeni her karede serialize etmesini kaldırır. React boş varsayılanları sabitlenmiştir; saat/duygu render'ları sahneyi yeniden oluşturmaz. Model kaynakları ve AABB'ler önbellektedir.
- Yeni E2E testi motor iframe'inin oda geçişinde değişmediğini, aynı kedi kimliğini ve durağan karelerde sıfır geometri paketi gönderilmesini doğrular.

- `GodotHouse.jsx`: same-origin ve iframe kaynağı denetimli sahne köprüsü. Firebase token'ı veya özel mesaj gönderilmez. Davranış kareleri veritabanına yazılmaz.
- `godot/integrated.gd`: katalog boyutlarına uyan GLB/prosedürel ürünler, açık cepheli dört oda, fiziksel derinlik ve ışık, gerçek tablo dokuları, seçili eşya ve geçersiz yerleşim halkası; mobil koordinat dönüşümü; kapı açılma, yürüme/uyuma/göz kırpma/baş-kuyruk hareketleri. Kedi rengi ve aksesuarı mevcut kayıttan okunur.
- `scripts/export-godot*.mjs`, `verify-godot.mjs`: yerel Godot web çıktısı ve özgün tablo dokuları; kaynak ve çıktı SHA-256 doğrulaması. Render'da Godot kurulması gerekmez; `pnpm build` güncel web çıktısını denetler.
- Mevcut PWA service worker değişmez 3D dosyalarını uygulama sürümlerinden bağımsız önbellekte saklar. İkinci bir Godot worker kurulmaz.
- Renderer yüklenmeden katalog açılırsa null kedi konumunun yerleşimi bozması düzeltildi; regresyon testi eklendi.
- Yeni şema veya üretim verisi dönüşümü yok. Yeni backend/ücretli hizmet açılmadı.

- Misket'in fiziksel ihtiyaçlarından ayrı, deterministik duygu katmanı: uykulu, aç, sıkılmış, sevecen, oyuncu, meraklı, sabırsız, mutlu ve huzurlu.
- Düşük enerjide daha yavaş yürüme; yatağa yönelme, oyuncak/tırmalama arama, ilgi isteme; kısa ve hız sınırı olan düşünce balonları. Kozmetik balonlar veritabanına yazılmaz.
- Her başlangıç odasında düzenlenebilir `Sıcak Peri Işıkları`; gündüz/gece ve mevcut lamba ayarıyla birlikte çizilir. Tavan aydınlatması olmayan odalarda genel ışık yedeği korunur.
- Sohbet açılışında son mesaja yerleşme; eski notlar yüklenirken okuma konumunu koruma; kullanıcı eski mesajları okurken yeni not sayacı; partner çevrimiçi/çevrimdışı göstergesi.
- Realtime Database kuralına yalnız `stringLights` ürünü için dar duvar-yerleşimi izni eklendi. Üyelik, alan, ürün, ölçek, konum ve veri şekli kontrolleri korunur; zemine yanlış yerleştirme reddedilir.

## Korunan mevcut özellikler

Kimlik doğrulama, iki kişilik oda, partner onayı, bakım, isim değiştirme, ortak notlar, anı albümü, günlük soru, sürprizler, kişilik, dört oda, dekorasyon/revizyon çatışması, mini oyunlar, çevrimdışı skor kuyruğu, geri tuşu yönetimi, PWA otomatik güncellemesi ve mevcut kayıt biçimi korunur. Eski oda düzenlerine toplu dönüşüm uygulanmaz.

## Yerel asset incelemesi

Kullanıcının proje kökündeki `assets.zip` dosyası salt okunur incelendi ve değiştirilmedi. Yaklaşık 55 MB / 7.980 giriş içeriyor.

- `assets/little-cozy-room/little-cozy-room`: 50 adet 3B model ve 2B önizleme. Lisans bitmiş ticari/kişisel üründe kullanıma izin veriyor, ham varlığın yeniden dağıtımını yasaklıyor.
- `assets/cozy-town-200x5-*`: çok sayıda ikon; ticari proje kullanımına izin veriyor, tek başına yeniden dağıtımı yasaklıyor.
- Bazı piksel kedi paketlerinde doğrulanabilir lisans dosyası bulunmadı.

3D geçişinde Little Cozy Room GLB modelleri yerel özel varlık klasörüne kopyalandı. Kaynak GLB'ler ve `assets.zip` Git'e eklenmez. Referans ekran görüntüleri yalnız sanat yönüdür. Diğer lisansı belirsiz paketler kullanılmadı. Özgün Küçük Prens çizimleri ve mevcut kamu malı klasikler sahne dokularına dönüştürüldü; tam çözünürlüklü DOM önizlemeleri korundu. Motor lisansı ve üçüncü taraf bildirimleri `public/godot/` içindedir.

## Test ve kalite durumu

- Son düzenleme optimizasyonu: 64/64 birim, 23/23 güvenlik ve 28/28 E2E geçti. Son paket üzerinde eşya kimliğini de doğrulayan ayrı Godot render koşusu 3/3 geçti. Üretim build ve kaynak/paket bütünlük kontrolü başarılı. Şema ve güvenlik kuralları değiştirilmedi.

- Birim testleri: 64/64 geçti; tam paket yerel kurulum/eksik dosya tamamlama, kota ve hata durumu, önizleme hesap ayrımı ve geçersizleşmesi, değişmez motor önbelleği ve paket bütçesi dahil. Ek testler, ağ cevabı henüz gelmeden kurulu giriş sayfasının döndüğünü ve JS kodunun ağ isteği olmadan okunduğunu doğrular.
- Firebase Auth/RTDB/Functions emülatör kuralları: 23/23 geçti.
- Playwright tarayıcı paketi: 27/27 geçti (7,3 dakika). Son Vary/launcher/yerel kurulum düzeltmelerinden sonra ek koşular 3/3 ve 5/5 geçti: üç yeni disk profiliyle gerçek Chromium süreci kapatılıp internetsiz açıldı; son görünüm, canlı 3D ve oda değişimi çalıştı, oyun dosyası listesi değişmedi. Genişletilmiş koşuda aynı kapat/aç senaryosu dördüncü kez ve ilk kurulum/önbellek/oda çizimi tekrar geçti. İki SDK istemcisi, sohbet/presence, kayıt/sürükleme, düzenleme çatışması, ışık ölçümü, PWA güncellemesi ve mobil geri tuşu korundu. 360×800, 390×844, 412×915 ve 1280×900 görüntüleri kontrol edildi; yeniden açılış görüntüsü `test-results/home-reopen-preview.png`.
- Native dört oda smoke kontrolünün assertion'ları geçti. Headless dummy renderer `material is null` günlüğü verdi; aynı durum önceki commit'in renderer koduyla da tekrarlandı. Gerçek WebGL tarayıcı sahnesi testlerinde bu hata görülmedi.
- Son uygulama kabuğu düzenlemesinden sonra 23/23 güvenlik ve 15/15 ilgili E2E (2,7 dakika) tekrar geçti; gerçek süreç kapat/aç, çevrimdışı oda, eski sürüm yükseltme, düzenleme/kaydetme ve mobil geri tuşu dahil. İlk denemede ortaya çıkan JS/CSS `Vary: Origin` eşleşme sorunu da hash'li uygulama dosyalarında giderildi.
- Üretim derlemesi geçti. Mevcut `WebGLScene` parçasının 500 kB üzeri uyarısı devam ediyor.
- Son duvar desenleri/eşya malzeme düzenlemelerinden sonra Godot render ve piksel tabanlı aydınlatma testleri ayrıca 2/2 geçti. Null konumda ilk kedi alanını koruyan ek yerleşim kontrolünden sonra 56/56 birim testi ve üretim build tekrar geçti. Native Godot smoke testi başarılı.
- `pnpm audit --json`: 0 açık.
- Ayrı lint/typecheck betiği yoktur.

## Bilinen eksikler ve sonraki öncelikler

1. Sohbette veritabanı kurallarıyla korunan geçici yazıyor göstergesi ve çok cihazlı presence gizlilik ayarı.
2. Sunucu otoriteli Coin/Elmas cüzdanı, idempotent ödül defteri, sahip olunan eşya envanteri ve mağaza.
3. WAITING → READY → COUNTDOWN → PLAYING → FINISHED durumlarını kullanan gerçek iki cihazlı ortak mini oyun.
4. Ses paketi ve fiziksel Android/iPhone performans ölçümü. Mevcut kedi CC0 düşük poligonlu rigli modeldir; ayrıca uyku klibi yoktur.

## Yayın

- Sürüm: `2026.11.16-incremental-room-editing`
- Kaynak commit: `aaa17be604911c208a6cc6a5f0597d1d016330fa`
- Durum: Godot 3D entegre uygulama Render statik site ve uyumluluk web servisinde `live`. Firebase şeması/kuralı bu sürümde değişmedi.
- Statik deploy: `dep-dbtaf27f3r2c73f90cr0`
- Uyumluluk deploy: `dep-dbtaf27f3r2c73f90d0g`
- Ara paket sürümü `693ee7b478ed4e8679da359c6a852bf16116c525`, `dep-dbt9k0tbedkc73d17ogg` / `dep-dbt9k0tbedkc73d17ol0` ile iki adreste doğrulandı; son sürüm buna giriş HTML/JS yerel açılışını ekler.
- Canlı adres: `https://bizim-kedimiz.onrender.com`
- Canlı düzenleme regresyonu 1/1 geçti: 20 taşıma/döndürmede oda ve eşya örnekleri korunuyor; renk/lamba/duvar değişimleri hatasız. Yerel Chromium'dan canlı adrese bağlanan testte başlangıç 187,9 ms, hareket güncellemesi ortalama 0,18 ms, en çok 0,6 ms ölçüldü (CPU sahne güncellemesi; fiziksel cihaz/FPS değil). İki adreste manifest, 3D çizim, oda önbelleği ve çevrimdışı kabuk smoke kontrolleri geçti.
- Doğrulama: service worker doğru commit'i gösteriyor. Canlı manifest yerel paketle eşleşiyor; hash'li WASM HTTP/MIME doğru. `scripts/smoke-godot-release.mjs` hem ana hem eski adreste 390×844 Chromium ile değişmez launcher'dan gerçek 3D sahneyi hatasız açtı; mutfağa geçiş/salona dönüşte `cacheHit=true` ve kurulu giriş ekranının internetsiz yeniden açılması doğrulandı. Kullanıcı hesabı veya üretim verisi değiştirilmedi; görüntü `test-results/godot-production.png`.
- Bilinen sınır: fiziksel Android/iPhone performans ölçümü yok. Native editör proje önizlemesidir; hesap ve ortak kayıt React/Firebase kabuğunda çalışır. Menüler, sohbet ve albüm erişilebilir DOM arayüzleridir.
- Dar/dikey ekran kadrajı ekran oranına göre düzeltilmiştir. 360×800, 390×844, 412×915 ve 1280×900 ek 3D kareleri gözle incelendi; son düzeltmede renderer ve aydınlatma testleri tekrar 2/2 geçti.
- Geri dönüş referansı: önceki doğrulanan uygulama commit'i `4b4944702df475f7476443c75f2e1926fab3439b`. Şema değişmediğinden önceki uygulama verilerle uyumludur; veri geri alınmaz veya silinmez.

Veri silme, ücretli hizmet açma veya kullanıcı kayıtlarını dönüştürme yapılmadı.
