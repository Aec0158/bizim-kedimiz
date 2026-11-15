# İlk geliştirme dilimi — teslim ve sınırlar

Bu teslim bütün master listedeki 26 başlığın tamamlandığı iddiası değildir. Öncelik 0 denetimi ve Öncelik 1'in ilk çalışan genişletmesi hazırlanmıştır. Kalan aşamalar aşağıdadır.

## Uygulananlar

- **Kişilik:** Sevecenlik, oyunculuk, merak, bağımsızlık, sosyallik, hareketlilik ve sevilen bakım türü, benzersiz doğrulanmış `careLog` kayıtlarından hesaplanır. Her eylem en fazla 0,8 puan etkiler; özellikler 20–80 sınırında kalır. İki kişinin katkısı dahildir; kullanılmayan günler ceza veya kayıp oluşturmaz. Sahne hareket hızı, oyuncak arama ve sevilme tepkisi bu tercihlerle bağlantılıdır. Ücretli AI yoktur.
- **Duygu ve eşya:** Oyuncak sepetine erişilebilir rota, heyecan; pencere/TV'ye merak tepkisi. TV açık/kapalı ekranı, pencerede hava çizgisi, sepet çevresinde oyuncaklar. Canvas dokunması ve erişilebilir DOM düğmeleri aynı işlemi çalıştırır. Bu etkileşimler cihaz içi oturum durumudur; ortak eşya düzeni veya bakım istatistikleri değişmiş gibi gösterilmez. Lambaların mevcut davranışı korunur.
- **Hatıra yolu:** İlk bakım, 10/30/100 bakım, ilk iki kişilik günlük bakım görevi ve dört bakım türünün tamamlanması. Olay kimlikleri sabittir; her karede veya açılışta yeni sunucu kaydı üretilmez. Fotoğraf albümü korunur. Kaynak kayıtlar silinirse türetilen olay da kalkar; bu değişmez, ayrı bir arşiv defteri değildir. Doğum tarihi veya katılma tarihi mevcut veride yoksa uydurulmaz.
- **Sürprizler:** Çiçek/çay/yıldız hatırası ve isteğe bağlı 160 karakter not. Gönderen başına İstanbul gününde bir kayıt; kişi başına 14 yuva, iki üyede en fazla 28 kayıt. Üye değişse de iki sabit gönderici yuvası korunur, sınır büyümez. Yuvalar 14 gün sonra yeniden kullanılabilir; sonsuz geçmiş yoktur. İki cihaz RTDB aboneliğiyle gönderim/açılmayı görür. Alıcı açılmayı kaydeder; tekrar açma para/ödül üretmez. Gönderen, alıcı ve içerik sonradan değiştirilemez. Kaydetme hatası başarı diye gösterilmez; çevrimdışı gönderim kapalıdır. Oda üyeleri ortak arşivi okuyabilir; notlar özel cihaz önbelleğine eklenmez. Yeni üyelik oda geçmişine erişim verir; daha dar, kişisel mektup gizliliği iddia edilmez.
- **Ortak etkinlik:** İki farklı kişinin aynı İstanbul gününde en az iki farklı bakım yapması ölçülür. Ekonomi veya yeni ödül yazımı yoktur; mevcut ortak görev bonusuyla karıştırılmaz. Ayrı kalıcı başarı defteri hâlâ sonraki aşamadır.
- **Başlangıç düzeltmeleri:** Eski sürüm bağlantısının normalleştirilmesi ve basılı tutma testinin sahne-hazır olma yarışı düzeltildi.

Yeni bölüm: **Diğer → Misket ile yaşam → Misket / Sürprizler / Hatıra yolu**. Ana oda ekranı uzun bir özellik listesine çevrilmedi. Hareket azaltma, Türkçe metinler, 44 piksel kontroller, geri gezinme ve mevcut oda kimlikleri korunur.

## Veri ve güvenlik

Yeni tek kalıcı alan `rooms/{room}/gifts/{owner|partner}/{slot}`:
`{sender, recipient, kind, note, day, at, openedAt?}`. `day`, UTC+3 İstanbul gün sayısı; `slot=day%14`. Zaman ve gün kurallarda sunucunun `now` değeriyle denetlenir; at/ openedAt serverTimestamp olur. Gönderim ve açma slot seviyesinde transaction; istemcide önizleme başarı sayılmaz. Eşzamanlı gönderimde tek yazma geçer. Açan kişi aynı anda iki cihazdaysa zaten açılmış kayıt da başarılı, idempotent sonuçtur.

Eski oda/renk/düzen/kedi verisine toplu yazma veya dönüştürme yoktur. Kişilik ve hatıraların kaynağı mevcut logdur, bağımsız sahte sayaç alanı kabul edilmez. RTDB kuralları kimlik, üyelik, iki farklı kişi, ürün, metin sınırı, gün/slot, tek gönderim, değişmez içerik ve alıcı onayını doğrular. Yeni oda kök yaratma izniyle hediye geçmişi önceden doldurulamaz. Hesap silme temizliği yeni hediye notlarını da bulur ve kaldırır. Ücretli hizmet açılmadı, gerçek kullanıcı verisi silinmedi.

## Doğrulama

Kesin son komut/sonuçlar çalışma tamamlanırken bu bölüme eklenir. Başlangıç kanıtı AUDIT-TR.md'dedir. Masaüstü Chromium'un telefon viewport testi fiziksel telefon ve gerçek FCM teslimatı kanıtı değildir.

## Kalan aşamalar — uygulanmış sayılmayanlar

1. **Öncelik 2:** Sunucunun otorite olduğu sahiplik defteri, güvenli para kazanma/satın alma/ödül defteri; tek transaction içindeki bakiye+envanter ve idempotent talepler. Mevcut istemci skorları para basamaz. Eski yerleşimler ücretsiz, geriye uyumlu sahipliğe geçirilmeli; mevcut eşya kaybedilmemeli. Eğitim ve günlük sürpriz ödülü bu temelden sonra.
2. **Öncelik 3:** Gerçek iki cihazlı oturum modeli, deterministik oyun/skor, ayrılma/yeniden bağlanma ve tek ödül. Mevcut dört yerel oyun gerçek multiplayer diye adlandırılmayacak. Haftalık karşılaştırmalar ve oyun içi fotoğraf bu dilimde.
3. **Öncelik 4:** Ayrı dış alanlar, ayarlanabilir hava, modüler sezon/hikâye görevleri, cezalandırmayan esenlik ve kutlamalar. Mevcut kozmetik bahçe teması dış alan değildir.
4. **Öncelik 5:** Android için mevcut PWA'yı koruyan TWA/Bubblewrap değerlendirmesi; alan adı doğrulama (assetlinks) ve kullanıcıya ait imza anahtarı gerekir. Bu teslim APK üretmedi veya dağıtmadı. iOS PWA korunur; native kabuk için macOS/Xcode, Apple imzaları ve cihaz testi gerekir. İmzalı iOS uygulaması yoktur. Bildirimler için mevcut FCM izin/oran sınırı korunur; yeni gerçek teslimatlar doğrulanmadan vaat edilmez. Offline ve geri bildirim formu ayrı işlerdir.

## Yayın sırası

16 Kasım yayın kapsamı: RTDB kuralları ve frontend. Faturalandırma kapalı ve canlı Functions listesi boş olduğundan, ücretli bir hizmet açılmadı; Functions hesap temizleme değişikliği yalnız kaynakta hazırdır. Frontend'i eski kurallara karşı tek başına yayınlamak hediye işlemlerini reddettirir. Yayın öncesi:
1. Hedef Firebase proje/ortamı doğrulansın; yedek ve kural farkı incelensin.
2. Mevcut ücretli Functions koşulları ayrıca değerlendirilerek hesap temizleme değişikliği planlansın; bu çalışma faturalandırmayı açmaz.
3. Eklemeli RTDB kuralları yayınlansın, sonra frontend yayımlansın; iki gerçek test hesabıyla gönder/al/aç/yenile ve üyelik iptali kontrol edilsin.
4. Eski frontend yeni kurallarla çalışır. Geri almada hediye verisini silmeyin; UI geri alınabilir, özel verinin hesap silme temizliği korunmalı.

Çalıştırma: Node 24+, `pnpm dev` (Vite varsayılan http://localhost:5173). Firebase env yoksa demo yereldir, iki cihaz paylaşımı vaat etmez. Emülatör doğrulaması `pnpm test:integration`, üretim derlemesi `pnpm build`. Yeni bağımlılık yoktur.

### Kalan durum sınıflandırması

A1 ilk sürümü uygulanmıştır; A2/C3/B3/B5 kapsamı genişletilmiştir fakat master listedeki bütün örnekleri kapsamaz. B2 sınırlı ortak hatıra hediyesi olarak uygulanmıştır; satın alınmış/sahip olunan eşya hediyesi değildir, alıcıya özel gizli mektup servisi değildir. A3, A4, B1, B4, C1, C2, C4, C5, D2, D5, E5 hâlâ MISSING; A5, C6, D1, D3, D4, E4 PARTIAL; E1/E2 için yalnız paketleme değerlendirmesi vardır, uygulama paketi yoktur; E3 canlı teslimatı UNVERIFIED. Ekonomiyi veya eşzamanlı oyunu hazır diye raporlamak yanlış olur.

### Doğrulanmış son sonuçlar

- `node --test tests/*.test.mjs`: **52/52 geçti**. Kişiliğin yavaş/sınırlı değişimi, iki kişinin katkısı, tekrar kayıtların ayıklanması, yeniden yükleme tutarlılığı, İstanbul gün sınırı, anlamlı hatıra kimlikleri, hediye girdi sınırları, hesap silmede özel not temizliği ve eşya yaklaşım davranışı dahil.
- Auth/RTDB/Functions emülatörleriyle `node --test tests/integration/*.test.mjs`: **23/23 geçti**. Yeni hediye yetkileri, tek gönderim, eşzamanlı iki yazmadan yalnız birinin kabulü, alıcı onayı, üyelik iptali, kökten hediye önceden doldurma reddi dahil. Beklenen permission_denied satırları olumsuz güvenlik testleridir.
- `playwright test --retries=0 --reporter=list`: **21/21 geçti**. Başlangıçta başarısız olan iki senaryo da artık geçiyor. Auth, eşleştirme, üçüncü kişi reddi, not, bakım, albüm/yönetim, oda kaydı/revizyon çatışması, dört oyun HUD, offline skor, ışık, PWA yükseltme ve mobil gezinme mevcut pakette korundu.
- Son sabit owner/partner hediye yuvası modelinden sonra `playwright test tests/e2e/shared-life.spec.mjs --retries=0 --reporter=list`: **2/2 geçti**. Gönderme/alma/açma ve yeniden yükleme iki ayrı gerçek Firebase SDK istemcisinde; ayrıca pencere çizimi değişimi, kedinin yaklaşması ve bakım verisinin değişmemesi kontrol edildi. Bu ikinci koşu, yeni modeli eski derleme üstünden başarılı saymamak için yapıldı.
- Son üretim derlemesi geçti. Var olan Three.js parçasının 500 kB uyarısı sürüyor. Ayrı lint/typecheck script'i yok; çalıştırılmış gibi gösterilmedi.
- Frontend ve `functions/` için ayrı `pnpm audit --json`: **0 açık**. Yeni paket veya ücretli hizmet eklenmedi.
- Chromium'da 360×800, 390×844, 412×915, 1280×900 yatay taşma kontrolü; sürpriz ekranının telefon ve masaüstü görüntüleri gözle incelendi. Kanıtlar `screenshots/` altında sentetik test hesaplarıyla alındı. Fiziksel Android/iPhone ve gerçek FCM teslimatı yapılmadı.

Geliştirme sırasında yayın veya uzaktaki kullanıcı verisine yazma yapılmadı. Sonraki yayın talebiyle eklemeli RTDB kuralları yayımlandı; uygulama verisine toplu yazma yapılmadı. `assets.zip` korunmuştur. Kaynak sürümün testleri ve kanıtları bu raporda korunur. Canlı hesap silme hizmeti henüz etkin değildir; mevcut arayüzün hizmet-kapalı durumu korunur.

### 16 Kasım yayın kaydı

Kullanıcının yayın talebiyle Firebase projesi `bizim-kedimiz` doğrulandı. Faturalandırma durumu salt okunur API ile `false`, Functions listesi boş bulundu. Cloud Functions/Cloud Scheduler veya ücretli API etkinleştirilmedi. Yayın öncesi canlı kuralların önceki kaynak sürümü `b75a118` ile birebir eşleştiği doğrulandı ve geçici, özel izinli dosyada yedeği alındı. `firebase deploy --only database --project bizim-kedimiz --non-interactive` başarıyla tamamlandı. Yeni hediye kuralları canlıya alındı; kişi/oda verisi değiştirilmedi. Frontend main dalının mevcut Render otomatik yayın akışıyla dağıtılır. Functions değişikliği yayınlanmış gibi raporlanmaz.
