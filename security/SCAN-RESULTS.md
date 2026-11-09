# Çalıştırılan güvenlik taramaları — 9 Kasım 2026

Sonuç: yayın öncesi kontrol başarısız. Üretime yayın yapılmadı. Bu tur uygulama kaynakları değiştirilmedi.

## Firebase kuralları ve E2E

Önceki değerlendirmeden farklı olarak Java 21 `/home/ahmet/.cache/bizim-kedimiz-test-runtime/` altında bulundu. Sandbox localhost portlarını engelledi; yetkili sandbox dışı çalıştırmayla emülatör başlatıldı.

Firebase derleyicisi kuralları reddetti: `numChildren()` RTDB Security Rules tarafından desteklenmiyor. Sekiz kullanım hata verdi. Önceki düzeltmede bu SDK metodu yanlışlıkla kural dilinde kullanılmıştır. JSON sözdizimi ve Vite derlemesi bunu yakalayamaz.

Kanıt: `emulator-scan.log`. Entegrasyon testlerinin gövdeleri çalışmadı; emülatör başlangıcı başarısız olduğundan ardından gelen Playwright E2E aşaması çalışmadı. Bunlar geçmedi veya atlatılmadı. Çözüm, bu kontrolleri kaldırmak değil; atomik doğrulanan sayaçlar/sabit kayıt yuvaları veya güvenilir sunucu işlemleriyle üyelik/adet/ödül kısıtlarını yeniden kurmaktır. Ardından tüm negatif testler tekrar çalıştırılmalıdır.

## Bağımlılıklar

Kilit dosyasındaki 800 paket-sürüm girdisi npm advisory bulk uç noktasına gönderildi; dönen aralıklar semver ile eşleştirildi. Beş pakette toplam altı bildirim: 1 yüksek, 4 orta, 1 düşük.

| Paket ve etkilenen sürüm | Seviye | Bildirim |
| --- | --- | --- |
| @grpc/grpc-js 1.9.16 | Yüksek | [Yetkisiz sertifikanın yetkili kabul edilmesi](https://github.com/advisories/GHSA-m9gg-hp2v-232j) |
| @grpc/grpc-js 1.9.16 | Düşük | [Hata mesajlarında bilgi ifşası](https://github.com/advisories/GHSA-f596-whhp-79r4) |
| @opentelemetry/core 1.30.1 | Orta | [Sınırsız bellek tahsisi](https://github.com/advisories/GHSA-8988-4f7v-96qf) |
| glob 10.5.0 | Orta | [İptal sonrası dosya taramasının sürmesi](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) |
| minimatch 9.0.9 | Orta | [Hizmet engelleme riski](https://github.com/advisories/GHSA-g3hv-75wg-m249) |
| uuid 9.0.1 | Orta | [Buffer sınırı denetimi eksikliği](https://github.com/advisories/GHSA-w5hq-g745-h8pq) |

Bunlar kilit dosyasında eşleşen açık paketlerdir; sitenin ziyaretçiye açık bir istismar yoluna sahip olduğunun kanıtı değildir. grpc 1.9.16 Firestore paketinden geliyor; uygulama kaynakları Auth/Realtime Database kullanıyor. Diğer bulguların listelenen yolları araç/Google Cloud bağımlılıklarına uzanıyor. Browser bundle için tam ulaşılabilirlik analizi yapılmadı. Her sürümü körlemesine major override etmek yerine üst paketleri uyumlu sürüme yükseltip tekrar audit ve test yapılmalı.

Ham yanıt: `dependency-advisories.json`. Semver eşleşmeleri ve doğrudan üst paketler: `dependency-findings.json`. Parent listelerinde aynı paketin etkilenmeyen sürümlerini kullanan yollar da açıkça sürüm numarasıyla bulunur.

## Git geçmişindeki sırlar

Tüm ulaşılabilir Git ref'lerindeki 114 benzersiz blob tarandı. Private key, klasik GitHub token, AWS access key ve Google OAuth client-secret örüntülerinde eşleşme yok. Değerler raporlara yazılmadı. Bu sınırlı örüntü taramasıdır; tüm sır türlerini, silinmiş/ulaşılamayan Git nesnelerini veya çalışma ağacındaki izlenmeyen dosyaları kapsamaz. Kanıt: `secret-history-scan.json`.

## Canlı HTTP başlıkları

`https://bizim-kedimiz.onrender.com/` için salt okunur HEAD isteği 200 döndü. HSTS ve X-Content-Type-Options: nosniff mevcut. CSP, CSP report-only, Referrer-Policy ve Permissions-Policy bu yanıtta yok. Yerel render.yaml değişiklikleri canlıda doğrulanmadı. Bu kontrol yalnız ana sayfanın yanıtını kapsar. Kanıt: `live-headers.txt`.

## Diğer kontroller

11 birim testi geçti; Vite üretim derlemesi geçti; git diff whitespace kontrolü geçti. Canlı Firebase kuralları, App Check, IAM, API kısıtları ve enumeration protection ayarları bu taramada okunmadı.
