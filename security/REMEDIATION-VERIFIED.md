# Güvenlik düzeltmeleri ve doğrulama — 9 Kasım 2026

Bu belge SECURITY-REVIEW.md ve SCAN-RESULTS.md içindeki önceki başarısız doğrulama durumlarını günceller. Önceki raporlar tarihsel kanıt olarak korunmuştur.

## Uygulanan düzeltmeler

- Desteklenmeyen `numChildren()` ifadeleri kaldırıldı. Kurallar Firebase Realtime Database emülatörünün gerçek derleyicisiyle yükleniyor.
- Yeni notlar 0–499, hayaller 0–99 kayıt alanlarıyla sınırlı. Notlar zaman sırasıyla sorgulanıyor; silinen not alanı yeniden kullanılabilir. Eski push-ID notlarının sahipleri düzenleme/silme hakkını korur, bu eski anahtarlarla yeni kayıt açılamaz.
- Günlük cevaplar İstanbul gününe göre 366 alanlık döngüde saklanır; yeni yazım günün doğru alanını kullanmak zorundadır. Önce kendi cevabını vermeden partnerin cevabı okunamaz. Boş partner cevabı, kendi yanıtı kaydedildikten sonra güvenle dinlenebilir.
- Başlangıçta kurucu dışında profil/partner eklenemez. Kullanıcı başına oda oluşturma kaydı atomik olarak doğrulanır. Tek bekleyen katılım isteği 10 dakika geçerlidir; sahibi onaylar, reddeder veya partnerin erişimini kaldırır.
- Bakım değerleri, bekleme süreleri, aktör, sayaç ve olay kaydı birlikte doğrulanır. Pet ve olay kaydı tek atomik yazımdır; kayıtsız bakım, bakımsız kayıt, tekrar, yanlış aktör/aksiyon ve sahte sayaç artışı reddedilir. Karşı tarafın eşzamanlı değişikliğinde istemci güncel veriyi okuyup yeniden dener.
- Dekor hakları istemcinin hesapladığı seviyeye değil korunan bakım sayacına bağlıdır. Sayaç 4000 bakım üst sınırına sahiptir; uzun süreli kullanım için ayrıca güvenilir arşivleme tasarlanmalıdır. Mini oyunu insanın oynadığını kanıtlayan bir anti-bot sistemi değildir.
- Firebase 13.2.0'a yükseltildi. `pnpm-workspace.yaml` içindeki sınırlı override'larla grpc-js 1.14.7, Pub/Sub 6.3.2, glob 14.0.4 ve uuid 11.1.1 kullanılıyor. Pub/Sub yükseltmesi güvenli OpenTelemetry, glob yükseltmesi güvenli minimatch getiriyor. Node 24 gereksinimi açıkça belirtildi.
- CI'ye `pnpm audit --audit-level low` eklendi. Daha önce uygulanan genel giriş hata metinleri, demo temizleme, statik önbellek allowlist'i ve HTTP savunma başlıkları korunuyor.

## Doğrulama

- Firebase Auth/Realtime Database emülatörleri üzerinde kural derleme/yükleme.
- 11 birim testi.
- 13 güvenlik entegrasyon testi: oda izolasyonu, cevap gizliliği, sahip onayı/iptal, süresi dolmuş istek, atomik oda oluşturma, sahte bakım/sayaç/dekor, not sahipliği, cevap yazma sıklığı, kayıt alanı sınırları ve eşzamanlı bakım.
- 3 Playwright testi: Google sağlayıcı akışı, iki kullanıcı ve üçüncü kişinin reddi, not/bakım senkronizasyonu, iki tarafın günlük cevaplarının doğru zamanda açılması, mobil/PWA.
- Tüm kilitli bağımlılıkları kapsayan pnpm audit: 0 bilinen açık. Bu, istismar edilebilir hiçbir hata bulunmadığı garantisi değildir.
- Üretim derlemesi ve diff whitespace kontrolü.

Kanıtlar: `audit-after.json`, `verified-tests.log`, `verified-build.log`.

## Yayın ve mevcut veri

Bu çalışma canlıya yayın yapmaz. Yeni uygulama ve kurallar birlikte dağıtılmalıdır; eski istemciler yeni atomik bakım/yeni cevap yolu olmadan yazamaz. Yayından önce Realtime Database yedeği alınmalı. Eski kayıtlar otomatik silinmez. Eski tarih anahtarlı cevaplar yeni döngü alanlarına taşınmamıştır; eski bakım geçmişi sayaç başlangıcına otomatik kredi sağlamaz. Gerekirse güvenilir yönetim ortamında yedekten kontrollü veri geçişi hazırlanmalıdır; istemciye kendi geçmişini/sayacını atama izni verilmemelidir.

Canlı App Check, IAM/API kısıtları, e-posta enumeration protection, global kota/bütçe alarmları ve yeni HTTP başlıklarının canlıda etkinliği bu yerel doğrulama kapsamında değildir. Script/connect CSP halen report-only; temel object-src/base-uri/frame-ancestors politikası zorlanmaktadır. Kural izinlerinin yerine App Check kullanılamaz. Kullanıcı başına limitler hesap çiftliklerini tek başına durdurmaz.
