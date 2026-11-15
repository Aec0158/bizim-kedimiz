# Bizim Kedimiz — başlangıç denetimi, 16 Kasım 2026

Kaynak: `b75a118`. Başlangıçta yalnız kullanıcıya ait izlenmeyen `assets.zip` vardı; korunmuştur. Projede/üst dizinde AGENTS.md bulunmadı. README, FEATURES, src, public, docs, security, tests, Functions, RTDB kuralları, Firebase ve Render yapılandırmaları incelendi. Bu dosyadaki tablo **geliştirme öncesi** durumdur; yeni teslimin doğrulamaları RESULTS-TR.md içindedir.

## Gerçek mimari

React 18 + Vite 6 + JavaScript; ana ekran/alt menüler React state, telefon geri tuşu appBack katmanıyla yönetiliyor. Oda `IllustratedHouse` → Canvas 2D izometrik çizimler; eski House3D aktif renderer değil. Dört mini oyun Three.js; oyunlar iki kişi için ayrı skor tutar, canlı ortak oturum değildir. Firebase Auth + RTDB alt düğüm abonelikleri; oda düzenleri revizyonlu transaction. Yerel demo ve kullanıcı/oda kapsamlı skor kuyruğu mevcut. Yeni motor veya bağımlılık gerekmez.

Veriler: üyeler/profiller, pet/actions, careLog, messages, dailyAnswers, bucketList, memories, gameScores, houseCare, roomLayouts. Kişilik, sahiplik, para, eğitim, canlı oyun oturumu ve hediye düğümü yok. Katalog sahip olunan eşya listesi değildir. Yıldızlar bakım ve sınırlı istemci rekorlarından türetilir; para değildir. Bu skorlar değerli para ödüllerine güvenilir temel oluşturmaz.

## İstek envanteri

Durumlar: EXISTING = ilgili mevcut testlerle kanıt var; PARTIAL = mevcut mekanik var ama istenen kapsam tamam değil; MISSING = kaynak taramasında anlamlı uygulama bulunmadı; UNVERIFIED = dış hizmet/cihaz/yayın doğrulanmadı. Başlangıçta tekrarlanabilir BROKEN sonucu varsa aşağıdaki başlangıç sonuçlarında ayrıca belirtilir.

| İstek | Durum | Kanıt / sınır |
|---|---|---|
| A1 Kişilik | MISSING | catBehavior ihtiyaç/eylem odaklı; öğrenilen tercih yok |
| A2 Duygular | PARTIAL | pet/play/angry/sleep/eat/groom/stretch pozları var; geniş duygu modeli yok |
| A3 Numaralar | MISSING | Eğitim ve kalıcı ilerleme yok |
| A4 Esenlik/veteriner | MISSING | İhtiyaç göstergeleri var, ölüm yok; veteriner sistemi yok |
| A5 Kutlamalar | PARTIAL | Bakım aşaması/rozet/konfeti var; doğum günü ve anı kaydı yok |
| B1 Eşzamanlı oyun | MISSING | Arcade yalnız yerel oyun + kişi bazlı kayıt |
| B2 Hediye | MISSING | Özel hediye akışı yok |
| B3 Ortak başarılar | PARTIAL | İki kişinin günlük üç bakımı ve ortak rekor koşulları var; eğitim/dekor görevleri yok |
| B4 Oyun fotoğrafı | MISSING | Albüm dosya yükler; Canvas yakalama/poz seçimi yok |
| B5 Ortak zaman çizgisi | PARTIAL | Bakım geçmişi/albüm var; anlamlı dönüm noktası akışı yok |
| C1 Sahip olunan envanter | MISSING | Katalog + oda yerleşimleri var; sahiplik/miktar yok |
| C2 Harcanabilir para | MISSING | Yıldızlar yalnız açma ilerlemesi; bakiye/satın alma yok |
| C3 Eşyalar | PARTIAL | Mama/su/kum/lambalar/tablolar etkileşimli; TV/pencere/sepet pasif |
| C4 Bahçe/balkon | MISSING | Bahçe adlı kozmetik tema gerçek dış alan değil |
| C5 Hava | MISSING | Gün/gece ışığı var; hava durumu yok |
| C6 Mevsim | PARTIAL | Sonbahar/Kış koleksiyonları var; yapılandırılmış etkinlik yok |
| D1 Yeni mini oyun | PARTIAL | Kule, yakalama, hafıza, sıralama mevcut; önerilen yeniler yok |
| D2 Günlük sürpriz | MISSING | Günlük ortak görev bonusu sürpriz ödül değildir |
| D3 Başarılar | PARTIAL | Bakım/işbirliği rozetleri var; eğitim/keşif kalıcı başarı defteri yok |
| D4 Rekabet | PARTIAL | Kişisel/zorluk bazlı rekor ve lider var; haftalık dönem yok |
| D5 Hikâyeler | MISSING | Modüler hikâye görevi yok |
| E1 APK | MISSING | PWA var; APK projesi/imzalı paket yok |
| E2 iOS | MISSING | PWA var; native kabuk/imzalı uygulama yok |
| E3 Bildirim | UNVERIFIED | FCM kodu, izin ve oran sınırı var; canlı teslimat/ücretli backend doğrulanmadı |
| E4 Çevrimdışı | PARTIAL | Modüller/katalog, kozmetik taslak ve skor kuyruğu var; bakım çevrimdışı sahte başarılı değil |
| E5 Geri bildirim | MISSING | Uygulama içi form yok |

## Başlangıç testleri ve riskler

- 47 birim testi geçti; üretim derlemesi geçti. Projede ayrı lint/typecheck komutu yok.
- Frontend `pnpm audit --json`: 0 açık. Üretim WebGL parçasında 500 kB uyarısı var; yeni oyun motoru eklenmeyecek.
- Auth/RTDB/Functions emülatöründe kurallar ve 20 tarayıcı testi başlangıç paketi çalıştırıldı; kesin sonuç RESULTS-TR.md içine yazılır.
- Gerçek Google/FCM teslimatı, fiziksel Android/iPhone, canlı Firebase kuralları kaynak dosyadan doğrulanamaz. Emülatör kanıtı canlı yayın kanıtı değildir.
- RTDB oda kökü okunamaz; alt düğüm üyelik kuralları, eşleştirme, cooldown ve atomik bakım kaydı mevcut. Yeni alanların oda yaratılırken kök yazma izniyle tohumlanmasını ayrıca engellemek gerekir.
- Kişilik ve hatıralar doğrulanmış careLog üzerinden türetilebilir: ek yazma, şema geçişi ve yarış riski gerektirmez. Oyun rekorlarına para bağlanmayacak.
- Cloud Functions ücretli hizmet gerektirebilir. Yeni ücretli hizmet/API açılmayacak. APK/iOS imzaları veya mağaza dağıtımı yapılmayacak.

## Aşama kararı

Bu geniş kapsam tek doğrulanmamış yeniden yazıma dönüştürülmeyecek. İlk dilim: A1, A2'ye bağlı görsel tepkiler, C3'ün hafif yerel etkileşimleri, B5'in mevcut güvenilir kayıtlardan hatıraları, B2'nin sınırlı ve yetkili hediye akışı, B3'ün ölçülebilir ortak görevleri. Ekonomi ve gerçek multiplayer ayrı güvenlik sınırları gerektirir; henüz teslim edilmiş sayılmaz. İlk dilim mevcut ortak veriyle ve eski oda kayıtlarıyla çalışmalı.

## Tam başlangıç sonucu (değişiklik öncesi)

Kural paketi 20/20; tarayıcı paketi 18/20 geçti. Başarısızlıklar:
1. `release-migration`: eski giriş adresi aynı güncel HTML'i yüklediğinde APP_UPDATE_READY onaylanıyor fakat adres yalnız `/` veya `/index.html` için normalleştiriliyordu. Eski `/app-...html` adresi korunuyordu (BROKEN). Düzeltme adresi davet kodu ve sürüm bilgisini koruyarak normalleştirir; gereksiz sayfa yüklemesi yapmaz.
2. Basılı tutma testi: seçili eşyanın ilk çizimi beklenmeden koordinat okunuyor, `before=null` ile assertion TypeError oluşuyordu. Ürün hatası kanıtı değildir; test hazır olma koşulu eksikti. Test artık koordinatın yazılmasını bekler.

Frontend ve Functions bağımlılık denetimleri ayrı ayrı 0 açık bildirdi. Önceki kaynak raporlarında bulunan eski tarihler bu sonuç yerine kullanılmadı.
