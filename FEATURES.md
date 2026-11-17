# Yeni oyun özellikleri

## Oynanış

- Her bakım 10 deneyim, günlük ortak görev 30 bonus deneyim kazandırır. Üç bakımın iki farklı kişi tarafından yapılması ortak görevi tamamlar.
- Kedi 10 bakımda genç, 30 bakımda yetişkin olur; sahnede boyutu değişir. Dört rozet ilk bakım, iki kişinin katılımı, dört bakım türü ve 30 bakım için açılır.
- Oyuncağı yakala: 20 saniyede sekiz hedef. Pati hafızası: dört eşleşme. İkisi de aynı oyun bakımı/bekleme süresini kullanır; hafıza oyunu aynı cihazda sırayla oynanabilir, iki cihaz arasında senkron bir oyun değildir.
- Tüy renkleri, aksesuarlar, oyuncaklar, minder/kedi evi ve bahçe/gece atmosferi korunmuş bakım sayacına göre açılır.
- Kedi dolaşır, beslenirken mama kabına yaklaşır, oyundan sonra zıplar ve dinlenirken uyku hareketi yapar. Hareket azaltma tercihi desteklenir.
- Günlük soru havuzu 60 soruya çıkarıldı.

## Anılar ve yönetim

Anı albümüne en fazla 20 fotoğraf eklenir. JPEG/PNG/WebP, en fazla 10 MB kaynak dosya kabul edilir; görsel en fazla 900 piksele indirilir, JPEG olarak tekrar kodlanır ve metaverileri kaldırılır. Veritabanında fotoğraf başına en fazla 180.000 karakter tutulur. Oda üyeleri görebilir, yalnız yükleyen silebilir. Fotoğraflar RTDB'de saklanır; ayrı bir herkese açık dosya URL'si oluşturulmaz.

Notların düzenleme/silme akışları korunmuştur. Ayarlar ekranındaki odadan ayrılma ve hesap silme sunucu işlevlerini çağırır. Oda sahibi ayrılırsa onayından sonra oda tamamen silinir; partner ayrılırsa üyeliği kaldırılır. Hesap silme beş dakika içinde yapılmış giriş ve SİL onayı gerektirir. Hesap sahibinin odaları silinir; başka odalardaki kendi not/fotoğraf/cevapları temizlenir, bakım olayları kişisel kimlikten arındırılır. Paylaşılan bakım toplamı korunur. İşlem birden fazla hizmeti içerdiğinden tek dağıtık transaction değildir; hata durumunda tekrar denenebilir.

## Bildirimler ve sunucu yayını

Kaynaklar `functions/` altında. Yeni not bildirimi bir RTDB tetikleyicisiyle, açlık hatırlatması saatlik zamanlanmış işlevle gönderilir. Açlık bildirimleri kişi başına en fazla altı saatte bir, not bildirimleri en fazla dakikada bir gönderilir. Yedi günden uzun süredir bakım yapılmamış kediler için sürekli hatırlatma gönderilmez. Özel not içeriği kilit ekranına gönderilmez. Her hesap için son etkinleştirilen cihaz kaydı kullanılır; yeni cihazı açmak önceki cihazın kaydını değiştirir.

Canlıda çalıştırmak için:

1. Firebase projesinde Cloud Functions/Cloud Scheduler için gerekli faturalandırmalı planı ve FCM API erişimini etkinleştirin. Bu çalışma bunları açmaz, ücretli kaynak yayınlamaz.
2. `pnpm --dir functions install --frozen-lockfile` ile sunucu bağımlılıklarını kurun. Sunucu hedefi Node 22; yerel testler mevcut Node 24 üzerinde çalıştırılmıştır.
3. Firebase Console → Project settings → Cloud Messaging → Web Push certificates bölümünden public VAPID anahtarını alın. Private anahtarı istemciye koymayın.
4. Frontend ortamına `VITE_FIREBASE_MESSAGING_SENDER_ID` (Firebase config içindeki sender ID), `VITE_FIREBASE_VAPID_KEY` ve `VITE_BACKEND_ENABLED=true` ekleyin.
5. Proje doğrulandıktan sonra `pnpm exec firebase deploy --only database,functions --project bizim-kedimiz` ile kurallar ve işlevleri yayınlayın; frontend'i aynı sürümle yeniden derleyip dağıtın. Mevcut veri geçişi için güvenlik raporundaki notları izleyin.
6. Uygulamadan bildirim izni verin. Gerçek cihazda uygulamayı kapatıp diğer hesaptan not göndererek teslimatı kontrol edin. iOS'ta desteklenen sürüm ve ana ekrana eklenmiş uygulama gerekir.

Yayın/anahtarlar yokken bildirim ve hesap yönetimi ekranları bunu açıkça bildirir; sahte başarı göstermez. Bildirimlerin gerçek FCM teslimatı emülatörde doğrulanamaz. Yerel testler Auth, RTDB ve Functions emülatörlerini kullanır; gerçek kullanıcı hesabı/verisi silinmez.

## Doğrulama komutları

`pnpm test:all`, `pnpm build`, `pnpm audit --audit-level low`, `pnpm --dir functions audit --audit-level low`.

CI frontend ve backend bağımlılıklarını ayrı ayrı kurar ve tarar. Entegrasyon testleri albüm gizliliği/boyutu, push token gizliliği, kilitli görünümler ve yetkisiz hesap yönetimini kapsar. Tarayıcı testi mini oyunu bitirir, fotoğrafı partnerde görür, cevap kilidini kontrol eder, odadan ayrılır ve test hesabını siler.

## Oda düzenleyici ve tablo kataloğu

- Her oda `roomLayouts/{home|sleep|feed|bath}` altında bağımsız düzen ve revizyon tutar. Düzenleyicide mevcut eşyalar da seçilir; sürükleme, dokunarak yerleştirme, hassas oklar, döndürme, boyut, renk, kaldırma ve sıfırlama vardır.
- 29 eşya türü ve 11 tablo: 8 özgün Küçük Prens esinli çizim, 3 kamu malı klasik eser. Klasiklerin kaynakları `public/art/SOURCES.md` içinde ve yüksek çözünürlüklü görüntüleyicide belirtilir. Küçük Prens görselleri 2560 × 1600; klasiklerin uzun kenarı 2560 pikseldir. Sahne dokuları gerektiğinde daha küçük tutulur, ayrıntı görüntüleyicisi tam çözünürlüğü kullanır.
- Oda başına en fazla 32 eşya vardır. Kapı açıklıkları, eşya çakışmaları, duvar sınırları ve kedinin bulunduğu alan istemcide denetlenir. Yürüyüş rotası yeni mobilyaların etrafından hesaplanır. Duvar, zemin ve dış fon renkleri oda bazında kaydedilir.
- Kaydetme RTDB transaction ile yapılır. Başka üye aynı oda düzenini değiştirdiyse eski revizyon yeni düzenin üstüne yazılmaz. Değişiklikler Kaydet'e kadar taslaktır; Vazgeç kayıtlı düzeni korur.
- RTDB kuralları üyelik, oda adı, revizyon artışı, sunucu zamanı, 32 sabit eşya yuvası, ürün/tablo listesi, alan tipleri, koordinat/boyut sınırları ve ek alan reddini uygular. Düzende görsel baytları veya dışarıdan verilen görsel adresleri saklanmaz.

Ek doğrulama: `node --test tests/roomCatalog.test.mjs`; RTDB emülatörü altında `node --test --test-name-pattern='room layouts' tests/integration/database.rules.test.mjs`. Mobil tarayıcıda gerçek sürükleme, kaydetme/yeniden açma, silme, renk/döndürme/boyut ve iki tür 2560 piksel tablo görüntüleyicisi kontrol edildi.

## Ev deneyimi, koleksiyonlar ve çevrimdışı kullanım

- Düzenleyicide 50 adımlık geri al/ileri al (Ctrl/Cmd+Z, Shift+Z), renk/boyut/dönüşü koruyarak çoğaltma, merkez ve ızgara hizalama bulunur. Tek sürükleme bir geçmiş adımıdır. Oda/hesap bazlı taslak cihazda 30 gün saklanır; ekran değiştirip geri gelince kurtarılır. Ortak revizyon değişmişse eski taslak otomatik uygulanmaz. Vazgeç taslağı siler, başarılı kayıt temizler.
- Altı koleksiyon: Sıcak Keten, Botanik Ev, B-612 Gecesi, Klasik Galeri, Sonbahar Akşamı ve Kış Masalı. Düz, panel, puantiye, yıldız ve tuğla olmak üzere beş duvar kâğıdı deseni seçilir. Her koleksiyon renk, duvar kâğıdı, zemin, eşya ve tablo birleşimini uygulanabilir bir oda taslağı olarak sunar. Altı yeni fiziksel model: ahşap bank, kadife puf, retro TV ünitesi, oyuncak sepeti, tırmalama ağacı, yıldız lambası. Toplam 35 tablo dışı eşya türü vardır.
- Yıldızlar mevcut kayıtlar üzerinden hesaplanır: her benzersiz bakım 5; iki kişinin toplam üç bakım yaptığı gün 20; üye başına oyun/zorluk rekorunun her 20 puanı 1, rekor başına en fazla 100 yıldız. Tekrar kaydetme ek ödül üretmez. Bu, harcanabilir para veya sunucuda doğrulanmış bir ekonomi değildir; dekorasyon açma ilerlemesidir. Oyun rekorları mevcut sınırlandırılmış istemci skorlarıdır. Sunucu taraflı oyun doğrulaması yoktur.
- Ortak panel, günlük iki kişilik bakımı, su/kum durumunu, dört oyunda iki kişinin rekor sahibi olmasını ve son yedi günde beş ayrı bakım gününü gösterir. Temizlik ve haftalık görevler yıldız üretmez; açıklamalar ödül kaynağını belirtir. Koleksiyonlar oyunlar/gelişim ekranından da izlenir.
- Aynı 3D kedi sürekli yürür; oturur, gerinir, patisini temizler, sevilince tepki verir. Açsa boş kaba gider; mama varsa yer, taze sudan içer, kum kabına ve tırmalama ağacına gider. Uyku eylemi/az enerjiyle yatak yanına yürüyüp kıvrılır; bu görsel davranışlar istatistikleri kendiliğinden yükseltmez. Su günlük, kum en geç 24 saatte bir bakım ister.
- Işık İstanbul saatine göre gündüz/gün batımı/gece değişir; elle seçilebilir. Etkileşim sesleri varsayılan olarak kapalıdır; ses düzeyi ayarlanır. Hareket kapatılabilir ve ilk kullanımda sistemin azaltılmış hareket tercihi dikkate alınır.
- 24/30/60 FPS ve piksel oranı seçenekleri vardır. Ekran dışındaki ve arka plandaki oda çizilmez. Eşyalar yalnızca düzen/bakım değişiminde güncellenir. Tarih biçimleyicisi ve ödül hesabı tekrar kullanılır.
- PWA kurulumunda tüm derlenmiş uygulama/oyun modülleri ve küçük katalog önizlemeleri indirilir. Daha önce açılmış en fazla 16 sanat dosyası önbellekte kalır. İlk ziyaret/kurulum internet ister; bütün HD sanat arşivi önceden indirilmez.
- Firebase kullanırken çevrimdışı oyun rekorları cihazda hesap+oda için en fazla 12 en iyi kayıt olarak tutulur. Yeniden bağlantıda üyelik denetimli mevcut skor transaction'ıyla eşitlenir. Daha yeni bekleyen rekor eski bir yanıtla silinmez. Kuyruk, sunucu kaydı yapılana kadar başarıyla eşitlendi diye gösterilmez. Ortak bakım çevrimdışıyken yapılmış gibi gösterilmez. Son oda durumu kullanıcıya özel cihaz önbelleğinden okunabilir; kişisel not/fotoğraflar bu önbelleğe eklenmez.
- Cloud Functions/FCM ve hesap yaşam döngüsünün canlıya alınması için yukarıdaki Firebase faturalandırma ve bildirim anahtarı koşulları hâlâ geçerlidir; bu sürüm bu ücretli hizmetleri etkinleştirmez.

Doğrulama: `node --test tests/*.test.mjs`; Auth+RTDB+Functions emülatörleriyle `node --test tests/integration/database.rules.test.mjs`; `tests/e2e/experience.spec.mjs` gerçek Firebase istemcisinde çevrimdışı skor kuyruğunu ve yeniden bağlantıda doğru hesaba kaydı kontrol eder. Mobil düzenleyicide çoğaltma, geri alma, taslak kurtarma, koleksiyon kaydı; 3D kedide boş kap/mama/uyku davranışları ayrıca kontrol edilir.

### Gerçek oda aydınlatması

Lambader, masa lambası ve yıldız lambası artık yerleştirildikleri konumdan sıcak ışık yayar; aydınlık malzemeleri diğer mobilyaların malzemelerinden ayrıdır. Dekoratif lamba olmayan mutfak, banyo veya boş odada tavan ışığı devreye girer. Oda üstündeki kontrollerden gündüz/gün batımı/gece seçilir ve lambalar açılıp kapatılır; aynı tercihler ses/ışık ayarlarında da vardır ve cihazda saklanır. Otomatik lamba ayarı akşam/gecede açılır. Işık havuzu en fazla dört dekoratif ışık kullanır, ışıklara ek gölge haritası oluşturulmaz; pil tasarrufunda da gerçek aydınlatma çalışır. Tablolar da ortam ışığından etkilenir, HD görüntüleyici özgün görseli gösterir.

`tests/e2e/lighting.spec.mjs` yalnızca durum etiketini kontrol etmez: gerçek oda ekran görüntüsündeki yüzey parlaklığını karşılaştırır, gündüz/gece ve açık/kapalı lamba farkını, tercihin yeniden açılışta korunmasını ve lambasız mutfaktaki tavan ışığını doğrular.

## Kısa mobil sayfalar ve alt menüler

- Kedim: Evimiz / Bakım / Görevler. Oda ve kedi bölümler arasında gizlenir; aynı 3D karakter ve düzenleme taslağı korunur. Bakım ekranından mutfağa/yatak odasına yönlendirme kapı yürüyüşünü kullanır; odalar arası rota salondan geçer.
- Oyunlar: Oyunlar / Gelişim / Görünüm. Dört oyun iki sütunlu kısa kartlarda; gelişim ve görünüm içerikleri oyun listesinin üstünde tekrarlanmaz. Tam ekran oyun ve kişi bazlı skor panosu korunur.
- Biz: Günün sorusu / Planlarımız / Günlük. Kavuşma, ruh hali ve son hareket günlük bölümündedir. Soru ve plan taslakları alt menü değiştirince silinmez.
- Diğer bir menü listesidir: albüm, bakım geçmişi, bildirimler, oda yönetimi ve hesap. Ayrıntı sayfalarının geri düğmesi vardır. Profil simgesi hesap sayfasını açar; doğrudan çıkış yapmaz. Hesap silme ayrı açılan bölümde ve mevcut yazılı onayla çalışır.
- Albüm: Albüm / Anı ekle; galeri sayfa başına dört fotoğraf gösterir. Bakım geçmişi: Özet / Kişiler / Bakımlar. Notlarda kaydırılan mesaj alanı ve sabit kalan yazma alanı bulunur.
- Sıcak renkler ve oda illüstrasyonları korunur; çizgi ikonlar, düz düğmeler, tutarlı aralıklar ve daha hafif kartlar kullanılır. Oda ayarları üç nokta menüsündedir; ışık kontrolleri odanın üstünde kalır.

`tests/e2e/mobile-navigation.spec.mjs` telefon boyunda yatay taşmayı ve ana sayfa uzunluklarını, alt menü erişimini, form taslaklarını, bakım yönlendirmesindeki kedi kimliğini ve profil davranışını doğrular. Albüm ve hesap testleri yeni menü akışına uyarlanmıştır.

## Geliştirme V1 — ilk dilim (yayın sürümü)

RTDB kuralları ve frontend yayın kapsamındadır; faturalandırma kapalı olduğundan Functions hesap temizleme değişikliği canlıya alınmadı. Kodun gerçek durum denetimi [AUDIT-TR.md](docs/development-v1/AUDIT-TR.md), yeni kişilik/hatıra/hediye ve eşya etkileşimlerinin kapsamı, veri kuralları ve kalan aşamalar [RESULTS-TR.md](docs/development-v1/RESULTS-TR.md) içindedir. Bu not, yukarıdaki tarihsel 3D anlatımını değiştirmez: aktif oda renderer'ı Canvas 2D izometriktir. Katalog sahip olunan envanter, yıldızlar harcanabilir para ve yerel mini oyunlar eşzamanlı multiplayer değildir.

## Mağaza

Pati Parası ortak oda cüzdanıdır: benzersiz bakım başına 3, iki kişinin günlük ortak bakım görevi başına 15, oyun rekorundan gelen her yıldız başına 1 kazanılır. Yıldızlar harcanmaz; ürün kilitlerini açar. Satın almadan önce onay istenir. Çevrimdışıyken satın alma, ikram ve hediye gönderme kapalıdır.

- Kadife Kanepe: 160 Pati Parası.
- Ay Lambası: 120 Pati Parası.
- Bulut Halı: 90 Pati Parası.
- Kedi Şatosu: 220 Pati Parası, 150 yıldızda açılır.
- Kalpli Duvar Kâğıdı: 80 Pati Parası.
- Dalgalı Duvar Kâğıdı: 80 Pati Parası, 80 yıldızda açılır.
- Lavanta Tüy: 150 Pati Parası.
- Yıldızlı Gece Tüyü: 250 Pati Parası, 200 yıldızda açılır.
- Örgü Atkı: 70 Pati Parası.
- Yuvarlak Gözlük: 90 Pati Parası.
- Çiçek Tacı: 140 Pati Parası, 100 yıldızda açılır.
- Tüy Oltası: 60 Pati Parası.
- Lazer Işığı: 100 Pati Parası, 50 yıldızda açılır.
- Ton Balıklı Ödül: 25 Pati Parası.
- Kedi Kreması: 30 Pati Parası.
- Taze Kedi Otu: 40 Pati Parası, 60 yıldızda açılır.
- Mühürlü Mektup: 20 Pati Parası.
- Kırmızı Gül: 30 Pati Parası.
- Kalp Balon: 35 Pati Parası.
- Çikolata Kutusu: 45 Pati Parası, 40 yıldızda açılır.

Dekor ve görünüm bir kez alınır, iki üyenin ortak envanterine eklenir. İkramlar ve hediyeler stoktur (en fazla 99); kullanımda bir adet düşer. Son ikram mutluluğa geçici bonus verir, altı saatte doğrusal azalır; pet veritabanı değerleri değişmez. Mağazadan gönderilen sürpriz de kişi başına günlük tek hediye sınırına dahildir; mağazada Gönder notsuz gönderir, yaşam panelinde isteğe bağlı not eklenebilir.

rooms/{room}/shop altında meta/count ve meta/spent, değiştirilemeyen sıralı purchases defteri, owned, stock ve son treat tutulur. Kurallar üyeliği, katalog fiyatını, sıra artışını, stok hareketlerini ve sahipliği denetler. Ücretli dekor ve duvar kâğıdı kaydı sahiplik ister. Bakiye istemcide kontrol edilir: kurallar kazanılmış toplamı Cloud Functions olmadan doğrulayamaz; bu sunucuda doğrulanmış bir ekonomi değildir. Demo aynı yamaları cihazın localStorage kaydına uygular. Gerçek para paketleri Blaze planıyla daha sonra gelecek; bu sürümde ödeme yoktur.
