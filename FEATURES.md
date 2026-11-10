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
