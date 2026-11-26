# Bizim Kedimiz 2.0

## Mevcut sistem

React 18 ve Vite uygulamasını Render statik site olarak yayımlıyor. Expo SDK 58 ve React Native 0.88 uygulaması, aynı oyunu Android ve iOS'ta WebView içinde açıyor. Android 1.0.1 paketinde imzalı APK güncelleme akışı var. Telefon widget'ları mevcut hesap ve kedi özetini WebView köprüsünden alıyor.

Ev, Godot 4.7.2 Compatibility ile WebGL'de çiziliyor. Salon, yatak odası, mutfak ve banyo aynı sahneyi ve fiziksel kapı planını paylaşıyor. Ev planı ve dekor düzenleyicisi aynı sahneyi kullanıyor. WebGL açılamadığında çizimli görünüm devreye giriyor. Three.js kodu ayrı sahne ve oyun bileşenlerinde kullanılıyor.

Firebase Authentication hesapları, Realtime Database ise eşleşmeyi ve ortak evi tutuyor. Ev sahibi davet isteğini onaylayarak ikinci üyeyi ekliyor. Güvenlik kuralları oda üyeliğini, bakım güncellemelerini, eşya sahipliğini ve ekonomi yazmalarını doğruluyor. Bakım geçmişi Misket'in ihtiyaç ve kişilik hesaplarına giriyor. Kiler tüketim kodu, Mağaza ve koleksiyon modelleri, premium Misket iskeleti, animasyonları ve widget köprüsü 2.0 akışında da kullanılıyor.

## Ortak ev

- Oda yerleşimleri ve kapı geometrisi istemci ve sunucuda aynı kaynak veriyi kullanıyor. Sunucu, dokunulan hedef için tüm rota boyunca mobilya çevresinde mesafe kontrolü yapıyor. Kapı eşiğinin iki tarafı aynı dünya koordinatında buluşuyor.
- Cloud Functions üyelik, cihaz oturumu ve komut sırasını doğrulayıp zaman damgalı rota yayımlıyor. Godot rotayı yerel olarak çiziyor. Rota ilerlerken konum karesi başına ağ yazması yapılmıyor.
- Aktif bağlantılar her soket için kısa ömürlü Realtime Database kaydı kullanıyor. Soket kapanınca kayıt otomatik temizleniyor. Tarayıcı oturumu geri dönünce son güvenli konum kullanılıyor. Yeni bir oturum yatak odasındaki kendi noktasında başlıyor.
- Dolap, koltuk, yatak, kiler, kaplar, Misket ve diğer etkileşimler sunucuda çözümleniyor. Kiler porsiyonu, bakım kaydı ve yinelenen çağrıyı engelleyen makbuz tek işlemde yazılıyor. Partner etkileşimleri kabulden sonra ortak başlangıç saati kullanıyor.
- Misket'in kararları ortak dünya kaydında. İhtiyaç puanları, bakım geçmişinden çıkan kişilik, yakın oyuncular, kullanılabilir eşyalar ve davranış bekleme süreleri hedefi belirliyor. Aktif istemci kalmadığında yeni davranış planı üretilmiyor.
- Kullanıcılar modüler 3B karakteri aynı iskelet üzerinde kişiselleştiriyor. Renkler ve parça seçimleri senkronize ediliyor. Yakınlık menüsü ve ortak fotoğraf akışı mevcut hediye ve albüm kayıtlarını kullanıyor.

## Karakterim (Cloud Functions olmadan)

Ortak dünya kapalıyken de her üye kendi chibi karakterini oluşturup düzenleyebiliyor. Görünüm `rooms/{oda}/avatars/{uid}` altında `AVATAR_OPTIONS` kimlikleri, artan `version` ve sunucu saati `updatedAt` ile tutuluyor. `node scripts/avatar-rules.mjs` komutunun ürettiği kurallar, mevcut oda üyelerine birbirinin görünümünü okuma ve kendi görünümünü yazma izni veriyor. Çevrimdışı düzenlemeler önce cihazda saklanıyor ve bağlantı döndüğünde Firebase işlemiyle eşitleniyor.

- Karşılama ekranındaki "Karakterini oluştur" kartında "Tasarla" düzenleyiciyi açıyor ve "Rastgele" hızlı bir görünüm seçiyor. Düzenleyicide "Şimdilik atla" hazır görünümü seçiyor. Seçim odaya üye olunduğunda kaydediliyor.
- Kadın ve Erkek seçimi saç, sakal, giyim ve aksesuar seçeneklerini belirliyor. Eski görünümler kadın ve sakalsız olarak açılıyor, kayıtlı renk ve parçaları kullanmaya devam ediyor.
- İlk oluşturmada "3B önizleme" seçilen karakteri döndürülebilen bir sahnede gösteriyor. Sahne, bu düğmeye dokunulduğunda yükleniyor.
- Karakteri olmayan üye evde kapatılabilir bir öneri kartı görüyor.
- Düzenleyici profil menüsünden, Diğer menüsünden, ev araç çubuğundaki tişört düğmesinden ve 3B evdeki kendi karakterinden veya mutfaktaki Asma Dolap'tan açılıyor.
- Karakterini kaydettikten sonra zemine ve kapılara dokunarak onda yürürsün. Evde partnerin son kaydedilen görünümüyle durur. Evi düzenlerken karakterler gizlenir.
- Misket odaları kendi rotasıyla gezer. Ortak hareketler ile kedi modelinin özel animasyonlarını sırayla seçer. Bakım geçmişi ve son sevme zamanı, oyuncuya yaklaşma veya mesafeli kalma eğilimini değiştirir.
- Mama, su ve kum işlemleri oyuncunun ilgili kaba ulaşmasıyla başlar. Mevcut Firebase işlemleri bakımı ve kiler stoğunu birlikte kaydeder. Oyuncu rotası cihazda çalışır.
- Düzenleyici açıkken Godot kamerası sayfanın üst kısmında kalan bantta kendi karakterini çerçeveliyor ve seçimler canlı önizleniyor. Kaydırılmış perspektif (frustum) kullanıldığı için mercek doğal kalıyor.
- Ortak dünya açıkken aynı düzenleyici "Karakterin" adıyla çalışıyor. İlk ortak oturum evde kaydedilmiş görünümü kullanıyor.

## Görsel varlıklar

| Eksik varlık | Uygulanan davranış |
| --- | --- |
| Misket için mobilyaya tırmanma ve kucakta konumlanma klipleri ile model bağlantı noktaları | Misket mobilyanın veya oturan oyuncunun yanına gidip yerde oturuyor. |
| Ayrı esneme sonu, esneme sırasında miyav sesi ve pencere bakışı klipleri | Mevcut gerinme, uykulu ve dikkat animasyonları kullanılıyor. |
| Eşli sarılma ve el ele tutuşma için el hedefleri ve sanatçı tarafından hazırlanmış iki kişilik klipler | Prosedürel eklem hareketleri, güvenli iki hizalama noktası ve eşzamanlı animasyon başlangıcı kullanılıyor. |
| Banyo ve duş için giysili karaktere özel animasyon | Karakter banyo veya lavabo yanında kısa bir yıkanma pozu uyguluyor. |

Karakter geometrisi projede üretiliyor. Misket ve ev, depodaki mevcut lisanslı varlıkları kullanıyor.

## Doğrulama ve yayın

Geri dönüş noktası `backup/pre-bizim-kedimiz-2.0` ve taban sürüm `96b6184`. Geliştirme dalı `codex/bizim-kedimiz-2.0`.

Canlı proje, Cloud Functions faturalandırması kapalı olduğu için 2.0 sunucu fonksiyonlarını çalıştırmıyor. Web dağıtımı, yeni sunucu ve kurallar hazır olduğunda `VITE_SHARED_HOME_ENABLED=true` ile ortak dünyayı açıyor. Firebase yapılandırması bulunmayan yerel yapıda `?ev2=1` tek cihaz önizlemesini açıyor.

Yeni senaryolar varsayılan olarak yerel Firebase emülatöründe çalışıyor. Açılan hesaplar ve test verileri emülatörün `demo-bizim-kedimiz` projesinde bulunuyor.

```bash
pnpm test:unit
pnpm build
pnpm exec firebase --project demo-bizim-kedimiz emulators:exec --only auth,database,functions "pnpm exec playwright test -c playwright.shared-home.config.mjs"
```
