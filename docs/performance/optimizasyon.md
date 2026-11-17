# Optimizasyon — Bizim Kedimiz

Başlangıç: o andaki `main` / `9e6301cca35c1529a6f9d3d58bd90c0ae40b6de2`. Ölçülen uygulama kaynaklarının son durumu: `29a0ba3` (sonraki commit'ler ölçüm/test/rapor düzeltmeleridir). Çalışma dalı: `optimizasyon`. Push, merge veya deploy yapılmadı.

## Ölçüm yöntemi

- Chromium 156.0.8078.79, Linux, AMD Ryzen 3 3200G (4 çekirdek); yazılımsal WebGL/SwiftShader. Gerçek telefon GPU ölçümü değildir.
- Demo build, 412 × 915 CSS piksel, DPR 2,6, CPU 4×. Fast 3G: 1.500 kbit/sn, 562,5 ms gecikme; Slow 4G: 1.600 kbit/sn, 150 ms gecikme. Her profilde yeni tarayıcı bağlamıyla soğuk, aynı bağlamda yeniden açılışla sıcak ölçüm.
- `pnpm perf <etiket>`: Godot doğrulaması, demo build, visualizer, ağ geçidi üzerinden soğuk/sıcak runtime ölçümü ve üç Lighthouse CI mobil koşusu. `docs/performance/lhci/<etiket>/` sonuçları içerir. 4193 ve 4194 portları boş olmalıdır. `PLAYWRIGHT_CHROMIUM_PATH` ile Chromium yolu belirtilebilir.
- Ağ geçidi gzip aktarım gövdelerini sayar ve tüm aynı kaynak trafiğine ortak hız sınırı uygular. Bu, yalnız ana CDP hedefine ağ kısıtı koymanın service worker indirmelerini kaçırması sorununu giderir. Bu fixture ETag/304 doğrulamasını simüle etmez; üretim aktarımı sunucunun sıkıştırma/304 politikasına göre farklı olabilir. Fontun 96.084 baytlık kazancı bu fixture'daki gövde aktarımıdır; gerçek sunucu 304 döndürse bile cache-first ağ isteğini/RTT'yi kaldırır. HTTP/TLS başlıkları ve Google Fonts gibi dış kaynaklar bu bayt sayacına dahil değildir; değerler uygulama kaynaklarının transferidir.
- Splash %100, uygulamanın mevcut `scene=1` yaşam döngüsü kaydından ölçülür; DOM'daki %100 tek render içinde kaldırılabildiği için yalnız MutationObserver kullanmak güvenilir değildir. Splash kaldırılma zamanı da ayrıca kaydedilir.
- Ev hazır olduktan sonra 10 saniyelik üst sayfa `longtask` ve `requestAnimationFrame` penceresi alınır. Buradaki 0 uzun görev, hazır evin üst frame'i içindir; Godot iframe'inin açılışta bloklamadığı anlamına gelmez. Lighthouse TBT ayrı açılış penceresini/simülasyonu ölçer. FPS, üst sayfanın kare zamanlamasıdır; Godot'un kendi GPU FPS sayacı değildir. React üretim commit hook'u ve fiber performed-work bayraklarıyla App/HouseScene/ChatPanel çalışmaları sayılır.
- Sekme süresi tıklama komutundan lazy yüklemenin bitip iki animasyon karesi geçmesine kadardır; Playwright tıklama/kararlılık beklemesini içerir. INP adayı `PerformanceEventTiming` interactionId içeren olayların maksimum süresidir. Bu az etkileşimli laboratuvar örneği, gerçek kullanıcılardan toplanmış alan INP'si değildir. Lighthouse navigasyon raporu INP üretmez.
- Lighthouse üç soğuk mobil koşunun medyanıyla raporlanır; localStorage demo kimliği korunur, HTTP önbelleği/CacheStorage/service worker kayıtları her koşudan önce temizlenir. Lighthouse'un simüle ağ modeli ile gerçek hız sınırlı runtime açılış testi ayrı deneylerdir.
- Önce/sonra ekran görüntüleri sabit tarih ve aynı demo kimliğiyle, animasyonlar kapatılarak karşılaştırıldı. Hareketli 3D sahne maskelendi. Kedim, Oyunlar, Notlar, Biz ve Diğer ekranlarında eş boyutlarda, kanal farkı >8 olan piksel sayısı **0** (`visual/comparison.json`). Godot görselleri mevcut e2e testleriyle doğrulanır.

## Değişiklikler ve kararlar

1. Playroom, Album, AccountPanel, SharedLifePanel ve demo Notlar ilk ziyarette lazy yüklenir. RoomDesigner/ArtPreview yalnız açılınca; GameScene ve StackGame yalnız oyun açılınca yüklenir. Her Suspense sınırı yereldir: yeni panel yüklenirken mevcut ev iframe'i kaldırılmaz. Notlar ilk ziyaretten sonra bağlı kalır; taslak korunur. Album modülü ChatStore'un paylaştığı `preparePhoto` işlevini de içerdiğinden Chat açılırken yüklenebilir; bu paylaşım ayrıca ayrılmadı. GameScene de LiveGames tarafından paylaşılır; three/WebGL yine gerçek oyun/fallback yolunda açılır.
2. Canlı Notlar arka planda bekleyen gönderimleri/silmeleri işlediği için canlı modda bağlı kalmaya devam eder. Kuyruğu ayrı bir servise taşımadan bu davranışı ertelemek veri eşitlemesini değiştirirdi. Presence hook'u da başlangıçta Firebase gerektirir. Bu nedenle Firebase istemcisi tek, tutarlı statik import yaklaşımıyla kullanılır; karışık statik/dinamik istemci uyarısı kaldırılır. SDK'nın zaten gerekli olduğu bu değişikliğe bağımsız bayt kazancı atfedilmez.
3. React, Firebase, Phosphor ve three ayrı vendor parçalarıdır. Ana giriş dosyasının küçülmesi, aynı oranda toplam indirme azalması anlamına gelmez. three hâlâ yaklaşık 629 kB ham boyuttadır ve 500 kB uyarısı dürüstçe korunur; eşik yükseltilmez. three oyun/fallback yolunda çalıştırılır.
4. Mevcut service worker üreticisi `assets/` altındaki bütün JS/CSS dosyalarını PRELOAD'a otomatik ekler; yeni lazy parçalar da çevrimdışı kurulumdadır. Hash'li `/assets/` ve Godot dosyaları zaten cache-first/immutable çalışır. Lazy kod ilk çalıştırmayı erteler; tüm çevrimdışı paketin indirilmesini kaldırmaz.
5. Chat ve LiveGames CSS'i girişte, eski cascade sırasıyla tutulur. İlk denemede lazy CSS'in daha geç yüklenmesi Oyunlar kart ölçülerini değiştirdi; bu yaklaşım geri alındı. Son piksel karşılaştırması eşleşir.
6. Emülatör portları ortamdan alınabilir; üretim varsayılanları değişmez. Makinedeki başka oturumun 9099/9000 portlarına müdahale etmeden entegrasyon testleri 9199/9100/5101 ile çalıştırılır.

7. Dosya indirme ilerlemesi aynı görünen yüzde/etiketi tekrar üretirken startup store artık yeni snapshot/bildirim üretmez. 1.000 sentetik dosya ara güncellemesinde aynı %65 sonucuyla abone bildirimi **1.000 → 55 (-%94,5)** oldu (`progress-notifications.json`). Dosya baytları/stage hesabı korunur; tamamlanma ve yeniden açılış bildirimleri test edilir. Godot kaynakları değiştirilmez.

## Değiştirilmeyenler / geri alınan denemeler

- DM Sans ve Manrope hâlâ genel ekranlarda gerçek CSS font aileleri olarak kullanılıyor. Temsilî Lighthouse izlerinde Google Fonts CSS + iki WOFF2 toplam **62.825 bayt** harici transfer olarak görüldü (iki sürümde de aynı); uygulama ağ geçidinin bayt tablosuna dahil değildir. Bunları silmek görünümü değiştirirdi. BizimKedimiz yerel WOFF2 preload'u mevcut ve korunur. Katalog görsellerinde lazy/async decoding zaten var. Kaynak bazlı sayaç, önceden cache'e alınan yerel fontun sıcak açılışta ağdan tekrar indirildiğini gösterdi (96.084 bayt). `/fonts/` build'e bağlı cache-first yoluna eklendi; yeni release ayrı cache kullandığından güncel font yine indirilir. Yeni birim testi hem sıcak cache isabetini hem sürüm değişiminde yeni fontu doğrular.
- GodotHouse, IntersectionObserver ve document.visibilityState ile gizli evin durum gönderimini/render döngüsünü zaten durduruyor. Godot kaynağında ayrıca `Engine.max_fps = 30` sınırı var; pause callback hem `get_tree().paused` hem `RenderingServer.render_loop_enabled` değerini değiştiriyor. Görünür durumdaki 30 Hz / ekonomi 20 Hz durum gönderme temposu, hareket davranışını değiştirmemek için korunur. Godot kaynakları/paketi değiştirilmedi.
- Ev ana menüsünde backdrop-filter zaten kapalı. Ölçülmüş boya maliyeti olmadan CSS efektleri veya animasyonlar değiştirilmedi.
- Her saniyelik `now` App seviyesinde kalıyor. Süre sonları, bakım eşikleri ve günlük veri abonelikleri bu saate bağlı. Ana iş parçacığında uzun görev kanıtı olmadan geniş bir saat refaktörü veya callback'leri yok sayan memo karşılaştırması yapılmadı. Demo Notlar'ın evde ilk açılışta gereksiz çalışması lazy mount ile kaldırılır. İlk ziyaret sonrası ve canlı mod için ChatContent ayrıca React.memo ile ayrıldı; callback köprüleri useLayoutEffect ile güncel onManage/onDemoSend işlevlerini tutar. Mesaj listesi, oda, presence veya yerel panel durumu değişince içerik normal şekilde render olur; yalnız App saati değiştiğinde mesaj listesi tekrar çizilmez. Diğer ağaçtaki saniyelik render'lar raporda açıkça gösterilir.
- İlk ölçüm denemesinde yalnız ana hedefin CDP `encodedDataLength` sayacı yüzlerce kB gösteriyordu; worker/iframe aktarımını kaçırdığı için bu sonuçlar kullanılmadı. Sonuçlar ortak ağ geçidiyle tekrar alındı.

Canlı oyun e2e testinde, ikinci telefonun evdeyken davet alması varsayılıyordu; başlangıç commit'inde LiveGames yalnız Playroom/Oyunlar içinde bağlıdır. Mevcut uygulama davranışı genişletilmedi: fixture iki telefonu da Oyunlar'a alacak şekilde düzeltildi.

Görsel referanslar yeniden üretilirken `PERF_VISUAL_BASELINE_DIST=<başlangıç-build-dizini> node scripts/performance/visual.mjs` kullanılır; varsayılan çağrı yalnız `after` görsellerini günceller, eski referansı ezmez.

## İyileştirme commit'leri

| Commit | Değişiklik | Ölçülen etki |
|---|---|---|
| `9fa1284` | Lazy ekranlar, vendor ayrımı, tutarlı Firebase import'u | Giriş JS 901,53 → 146,40 kB; başlangıç bağımlılık toplamı aşağıda ayrı |
| `7e2b57b` | Notlar içeriğinde memo ve güncel callback köprüleri | Ara Fast 3G koşusunda ziyaret sonrası 10 sn render 7 → 0; son dört koşulda da 0 |
| `29a0ba3` | Build cache'inden yerel font sunumu | Ara sıcak akışta 103.949 → 8.326 bayt; 96.084 baytlık font isteği 1 → 0 |
| `d4bef16` | Aynı görünen startup snapshot'larını birleştirme | 1.000 ara bildirim → 55; son ev örneklerinde toplam React commit medyanı 14 → 10 |

Ara koşu kaydı [intermediate-runtime.json](intermediate-runtime.json); son karşılaştırma `lhci/before` / `lhci/after` içindedir. Diğer commit'ler ölçüm aracı, fixture portları ve rapor içindir.

## Sonuçlar

### Paketler

| Metrik | Önce | Sonra | Kazanç (azalma) |
|---|---|---|---|
| Ana giriş JS, ham bayt | 901.526 | 146.425 | +83,76% |
| HTML giriş bağımlılıkları JS, ham bayt | 901.526 | 818.055 | +9,26% |
| HTML giriş bağımlılıkları JS, gzip bayt | 243.293 | 213.669 | +12,18% |
| Tüm JS parçaları, ham bayt | 1.589.596 | 1.591.169 | -0,10% |
| Tüm JS parçaları, gzip bayt | 425.655 | 429.884 | -0,99% |

Ana girişin **-%83,8** olması, kritik JS toplamının -%83,8 olması değildir: gerçek ilk JS bağımlılık toplamı ham **-%9,3**, gzip **-%12,2**. Offline kurulumu tüm lazy parçaları da indirir; toplam JS paketinde küçük bir artış vardır. Vendor sınırları React/Firebase/Phosphor'u ana uygulama değişikliklerinden ayırır.

[Önce visualizer](lhci/before/visualizer.html) · [Sonra visualizer](lhci/after/visualizer.html). Build release damgası nedeniyle aynı kaynakla üretilen build'lerin giriş hash'leri değişebilir.

### Lighthouse CI — üç bağımsız soğuk koşu medyanı

| Metrik | Önce | Sonra | Kazanç (azalma) |
|---|---|---|---|
| LCP (ms) | 5.014 | 4.299 | +14,27% |
| TBT (ms) | 12.879 | 12.032 | +6,57% |
| CLS | 0,00230 | 0,00309 | -34,36% |

CLS artışı yaklaşık +0,00079 gibi küçük bir mutlak farktır; iki değer de düşük. Navigasyon Lighthouse raporu INP üretmez; etkileşim örneği aşağıdadır. Başlangıç temsilî raporunda uzun görevler engine JS (5.074 ms) ve GodotHouse yolunda (5.039 ms) yoğunlaşır. Yaklaşık 12 saniyelik son TBT hâlâ yüksek; başlangıç performansı tamamen çözülmüş sayılmaz.

[before temsilî rapor](lhci/before/127_0_0_1--2026_11_17_16_40_17.report.html) · [after temsilî rapor](lhci/after/127_0_0_1--2026_11_17_16_49_51.report.html)

### Gerçek hız sınırlı açılış

| Profil / durum | Önce bayt | Sonra bayt | Aktarım kazancı | Önce %100 (sn) | Sonra %100 (sn) | Süre kazancı |
|---|---|---|---|---|---|---|
| Fast3G / cold | 16.997.155 | 17.002.282 | -0,03% | 102,57 | 102,69 | -0,12% |
| Fast3G / warm | 100.473 | 5.029 | +94,99% | 5,11 | 5,17 | -1,21% |
| Slow4G / cold | 16.997.155 | 17.002.282 | -0,03% | 94,75 | 94,70 | +0,05% |
| Slow4G / warm | 100.858 | 5.029 | +95,01% | 5,16 | 4,99 | +3,14% |

Baytlar ilk hazır kareye kadardır. Ağ fixture'ında **soğuk toplam aktarım azalmadı**, yaklaşık 17 MB kaldı; Godot WASM+PCK baskın. Sıcak açılışta önbellekteki fontun ağdan tekrar alınması kaldırıldı. Büyük Godot indirmesi soğuk %100 süresini baskıladığı için splash süresinde anlamlı kalıcı kazanç görülmedi. Sıcak build-hash JS/CSS için sunucu isteği her iki sürümde de sıfır; zaten çalışan immutable davranış korunur.

### INP adayı ve 10 saniyelik ev sürekliliği

| Profil / durum | Önce INP adayı (ms) | Sonra (ms) | Kazanç | Önce FPS | Sonra FPS | FPS farkı |
|---|---|---|---|---|---|---|
| Fast3G / cold | 320 | 3.344 | -945,00% | 48,2 | 47,6 | -1,24% |
| Fast3G / warm | 1.120 | 200 | +82,14% | 29,8 | 29,4 | -1,34% |
| Slow4G / cold | 240 | 192 | +20,00% | 48,4 | 47,8 | -1,24% |
| Slow4G / warm | 224 | 176 | +21,43% | 29,3 | 29,4 | +0,34% |

**Fast 3G soğuk koşulda INP adayı 320 → 3.344 ms kötüleşti; bu sonuç saklanmadı.** Dört koşuldan üçünün INP adayı düştü, fakat bu tek koşul ve GPU/iframe eve dönüş yolu ayrıştırılmadan genel INP iyileşmesi iddia edilemez. FPS yaklaşık aynı: kalıcı FPS artışı doğrulanmadı. Bu çalışma gerçek telefonda akıcı kullanımın kanıtı değildir; Godot kaynakta zaten 30 FPS ile sınırlıdır. Üst sayfa rAF sayacı bununla aynı metrik değildir.

Dört koşulun her birinde, hazır evin üst frame'inde 10 saniyelik uzun görev sayısı **0 → 0**, toplam uzun görev süresi **0 → 0 ms**, kare aralığı p95 yaklaşık **33,3–33,4 → 33,3–33,4 ms**. Lighthouse'taki yüksek açılış TBT'siyle farklı pencere/kapsamdır. Görünür evin durum mesajları yaklaşık 17–19 Hz gözlendi; gizli Oyunlar sekmesinde bir saniyede **0 → 0** mesaj. Kaynak limit hâlâ balanced 30 / economy 20 Hz, fiilî tempo kare zamanlamasıyla sınırlanır.

### React render örneği (dört koşulun medyanı)

| Metrik | Önce | Sonra | Azalma |
|---|---|---|---|
| Toplam React commit / 10 sn | 14,0 | 10,0 | +28,57% |
| App çalışması / 10 sn | 10,0 | 10,0 | +0,00% |
| HouseScene çalışması / 10 sn | 10,0 | 10,0 | +0,00% |
| İlk evde Notlar içeriği / 10 sn | 10,0 | 0,0 | +100,00% |
| Ziyaret sonrası gizli Notlar içeriği / 10 sn | 8,0 | 0,0 | +100,00% |

App saati **tüm App fonksiyonunu hâlâ saniyede bir çalıştırır**; bu giderildi diye raporlanmaz. Memo sınırı Notlar'ın içerik ağacını korur. Startup store'un aynı snapshot bildirimlerini kesmek de gereksiz commit'leri azaltır. Sayaç önceki ağaçla paylaşılan fiber düğümlerini dışlar; yalnız eski PerformedWork bayrağına bakıp gereğinden fazla saymaz.

### Sekme geçişleri

| Profil / durum | Geçiş | Önce (ms) | Sonra (ms) | Kazanç |
|---|---|---|---|---|
| Fast3G / cold | Kedim → Oyunlar | 575,7 | 640,6 | -11,27% |
| Fast3G / cold | Oyunlar → Notlar | 456,3 | 506,9 | -11,09% |
| Fast3G / cold | Notlar → Biz | 623,9 | 936,8 | -50,15% |
| Fast3G / cold | Biz → Kedim | 3.887,3 | 4.142,8 | -6,57% |
| Fast3G / warm | Kedim → Oyunlar | 675,5 | 688,6 | -1,94% |
| Fast3G / warm | Oyunlar → Notlar | 463,9 | 436,1 | +5,99% |
| Fast3G / warm | Notlar → Biz | 825,6 | 1.781,7 | -115,81% |
| Fast3G / warm | Biz → Kedim | 1.858,4 | 858,0 | +53,83% |
| Slow4G / cold | Kedim → Oyunlar | 509,2 | 1.221,9 | -139,96% |
| Slow4G / cold | Oyunlar → Notlar | 505,0 | 496,8 | +1,62% |
| Slow4G / cold | Notlar → Biz | 2.202,3 | 393,0 | +82,16% |
| Slow4G / cold | Biz → Kedim | 1.790,3 | 865,2 | +51,67% |
| Slow4G / warm | Kedim → Oyunlar | 648,1 | 672,0 | -3,69% |
| Slow4G / warm | Oyunlar → Notlar | 485,9 | 499,1 | -2,72% |
| Slow4G / warm | Notlar → Biz | 604,5 | 808,8 | -33,80% |
| Slow4G / warm | Biz → Kedim | 1.764,6 | 650,5 | +63,14% |

İlk Oyunlar açılışında lazy yükleme ek bir maliyet getirdi; bu ilk-sekme gecikmesi karşılığında daha az kritik JS yüklenir/çalıştırılır. Özellikle soğuk Slow 4G Oyunlar geçişi yavaşladı; tüm sekmeler hızlandı denemez. Eve dönüş süresi yazılımsal WebGL bağlamında değişken ve önemli bir kalan darboğazdır.

### Oda geçişleri (mevcut room-transition spec, CPU 4×)

| Geçiş sırası | Önce (ms) | Sonra (ms) | Kazanç |
|---|---|---|---|
| 1. Yatak Odası | 696 | 684 | +1,72% |
| 2. Salon | 151 | 180 | -19,21% |
| 3. Mutfak | 661 | 722 | -9,23% |
| 4. Salon | 137 | 98 | +28,47% |
| 5. Banyo | 654 | 673 | -2,91% |
| 6. Salon | 142 | 145 | -2,11% |
| 7. Besle | 343 | 355 | -3,50% |
| 8. Uyut | 398 | 365 | +8,29% |
| Medyan | 370,5 | 360,0 | +2,83% |

Oda ölçümü Fast 3G/Slow 4G açılışından ayrı, önceden yüklenmiş sahnelerdeki mevcut spec'tir. Tek koşu farkları nedensellik/istatistiksel güven göstermez. Godot scene, yolculuk ve çizim protokolü değiştirilmedi. Ham kayıtlar: [önce](room-optimizasyon-before.json), [sonra](room-optimizasyon-after.json).


## Doğrulama

Son uygulama kaynakları üzerinde:

| Komut / kontrol | Sonuç |
|---|---|
| `CI=true pnpm install --frozen-lockfile` | Başarılı; lockfile değişmedi |
| `CI=true pnpm --dir functions install --frozen-lockfile` | Başarılı; lockfile değişmedi; istenen Node 24 ile engines=22 uyarısı |
| `pnpm test:unit` | **99/99** |
| `CI=true pnpm test:integration --config .firebase-perf.json` | **36/36 kural + 25/25 temel e2e + 2/2 mesajlaşma + 1/1 canlı oyun**, son koşu tekrar gerektirmeden temiz geçti |
| `pnpm test:e2e:demo` | **29/29 oyun/ev + 6/6 açılış** |
| `pnpm build` | Başarılı; yalnız three yaklaşık 629 kB için 500 kB uyarısı korunur |
| `node scripts/verify-godot.mjs` | Başarılı |
| Mevcut room-transition spec, son build | 8 geçiş tamamlandı; ham sonuç ve tablo yukarıda |
| Görsel karşılaştırma | **5/5**, hareketli ev alanı maskeli, kanal farkı >8 olan piksel **0** |
| Mobil runtime / LHCI | Her sürümde 4 runtime senaryosu + 3 bağımsız soğuk Lighthouse raporu |

Entegrasyon için `firebase.json` geçici kopyasında auth=9199, database=9100, functions=5101, hub=4410 ve logging=4510 kullanıldı; `LIVE_DATABASE_PORT=9100`, `FUNCTIONS_EMULATOR_HOST=127.0.0.1:5101` verildi. Geçici `.firebase-perf.json` kaldırıldı. Standart boş portlarda varsayılan komut/config değişmeden kullanılabilir.

İlk koşudaki auth port çakışması, iki zaman aşımı ve testin sabit RTDB portu kayda geçirildi; son entegrasyon koşusu temizdir. Canlı oyun fixture'ında iki ekranın da Oyunlar'a alınması yukarıda açıklanır. Görsel helper'ın eski hazır kontrolü dolu portta başka sunucuya bağlanabiliyordu; bu geçersiz referanslar atıldı. Son referans `9e6301c` kaynak arşivinden yeniden build edilip ayrı 4493 portunda, child process hazır/exit kontrolüyle üretildi; görseller gerçek başlangıç/son kaynak karşılaştırmasıdır.


Godot PCK: **5.284.896 bayt**, üst sınır 5.500.000. Kaynak/paket bütünlüğü doğrulandı; Godot'ta değişiklik olmadığı için yeniden export gerekmedi.
