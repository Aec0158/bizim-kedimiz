# Açılış yüklemesi ve oda ön hazırlığı

17 Kasım 2026. Dal: `acilis-yukleme`. Karşılaştırma tabanı: çalışmaya başlarken alınan `main` (aynı makinede ayrı geçici kaynak kopyası). 412×915 CSS piksel, DPR 2,6, CDP CPU 4× yavaşlatma, başsız sistem Chromium. Fiziksel Android cihazı veya bant genişliği kısıtlaması kullanılmadı. Soğuk ölçüm yeni tarayıcı bağlamı/boş önbellek; sıcak ölçüm aynı bağlamda ikinci gezinme. Süreler tek örnektir; cihaz garantisi veya p95 değildir. Firebase yerine yerel demo oda kullanıldı; canlı Firebase gecikmesi bu sayılara dahil değildir.

## Yüzdenin anlamı

| Aşama | Ağırlık | Tamamlanma koşulu |
| --- | ---: | --- |
| Oturum ve oda verisi | %10 | Oturum çözülür; pet/interior/roomLayouts/houseCare aboneliklerinin ilk değerleri veya üyeliği eşleşen mevcut yerel oda kaydı gelir. |
| Godot dosyaları | %55 | Paket manifestindeki gerçek dosya boyları üzerinden okunan baytlar. CacheStorage isabeti doğrudan dosyanın tüm baytlarını sayar. |
| Motor | %15 | Güvenilir iframe kaynağından `ready`. |
| İlk oda | %10 | İlk gerçek çizimden sonraki `sceneReady`. |
| Diğer odalar | %10 | sleep/feed/bath birer kare çizilir, room_cache'e ayrılır ve salon yeniden çizilir; `prewarmReady`. |

Yüzde monoton artar; süreye göre kendiliğinden artmaz. Her ilerlemede 20 saniyelik takılma sayacı yenilenir. İlerleme olmazsa “Bağlantı yavaş, yine de devam et” çıkar; dosya hatasında yeniden deneme korunur. WebGL/motor hatasında uyumlu resimli oda açılır. Normal akışta saklı eski görüntü balonu görülmez. Kullanıcı erken devam ederse mevcut yükleme/yedek görünümüne erişebilir.

Oturum açılmamış kullanıcıda en az 450 ms sonra onboarding gösterilir; buradaki kısa splash %100 motor/oda hazırlığı iddiasında bulunmaz. Dosya indirme ve gizli motor ısınması devam eder. Oda oluşturulunca gerçek motor aynı kalıcı dosyaları kullanarak başlar. Tema localStorage'dan okunur; beş temanın zemin/desen/vurgu değişkenleri kullanılır; varsayılan Pamuk'tur.

## Önce / sonra

| Ölçüm | Önce | Sonra |
| --- | ---: | ---: |
| Soğuk: ilk salon karesi | 10.70 sn | 10.67 sn |
| Soğuk: tüm odalar hazır, splash kapanabilir | — | 12.81 sn |
| Soğuk: ilk Mutfak geçişi | 825 ms | 102 ms |
| Soğuk: ilk Yatak odası geçişi | 806 ms | 90 ms |
| Soğuk: ilk Banyo geçişi | 778 ms | 94 ms |
| Sıcak (ikinci açılış): ilk salon karesi | 5.35 sn | 5.01 sn |
| Sıcak (ikinci açılış): tüm odalar hazır, splash kapanabilir | — | 7.10 sn |
| Sıcak (ikinci açılış): ilk Mutfak geçişi | 777 ms | 134 ms |
| Sıcak (ikinci açılış): ilk Yatak odası geçişi | 696 ms | 132 ms |
| Sıcak (ikinci açılış): ilk Banyo geçişi | 751 ms | 138 ms |

Geçiş süreleri otomasyonun `click()` çağrısından değil, gerçek DOM tıklama olayından `sceneReady` olayına ölçülür; önceki giriş animasyonunun bitmesi beklenir. İlk üç hedefin tamamında `cacheHit=true` doğrulandı. Yeni geçişlerde Godot kök geri yükleme/kurulum süresi yaklaşık 3–5 ms; kalan süre React/iframe aktarımı, çizim ve kare zamanlamasıdır. GPU ön hazırlığı olmayan ilk denemede kökler hazır olsa bile ilk geçiş ~0,7 sn sürüyordu. Her odayı splash arkasında bir kare çizmek bu maliyeti açılışa taşıdı. Kullanıcıya canlı salon ancak tüm odalar hazır olduğunda açılır; açılışta yaklaşık 2,1 sn ek hazırlık bilinçli bir takastır.

Ham sonuçlar: `acilis-before.json`, `acilis-after.json`. `interactiveMs`, gerçek `prewarmReady` geliş zamanıdır. Üçüncü splash ekran görüntüsünü yakalamak için yalnız testte bu tamamlanma bildiriminin UI'ya teslimi kısa süre tutulur; ham zaman damgası özgün mesaj geldiğinde kaydedilir. Bu QA beklemesi performans sonucuna dahil edilmez ve uygulamada yoktur.

## Bellek ve çizim yükü

Üç ek oda için Godot `RENDER_VIDEO_MEM_USED` farkı **11.914.492 bayt (11,36 MiB)**; toplam **49.142.393 bayt (46,87 MiB)**. Oda geometrisi ve malzemeleri mevcut model_cache üzerinden paylaşılır. İframe hazırlık boyunca gizli kalır; sonunda yalnız salonun kökü ağaca bağlıdır. Saklı kökler room_cache'te tutulur, işlenmez ve sürekli çizilmez. Hazırlıkta oda başına tek kare GPU maliyeti vardır.

Bu sınırlı GPU farkı nedeniyle üç oda da korundu. Release Web exportunda `MEMORY_STATIC` ve anlık node monitor farkı 0 döndü; bunlar “ek RAM yok” anlamına gelmez ve güvenilir CPU heap ölçümü olarak raporlanamaz. Gerçek Android sürücüsü/CPU heap ölçümü yapılmadı; özellikle düşük bellekli cihazda fiziksel profil gerekir. GPU sayısı Godot'un kaynak tahminidir, işletim sistemi proses belleği değildir.

## Önbellek

Godot motoru/paketi/launcher içerik adreslidir. `bizim-godot-immutable-v1` korunur; dosya baytları önce bu depodan okunur. Yeni PCK hash'i değişmeyen engine hash'ini değiştirmez. İkinci açılışta Godot için **0 gerçek ağ isteği** doğrulandı (tarayıcı HTTP cache'ini devre dışı bırakan Playwright route gözlemi; SW/CacheStorage yanıtları ağa çıkmaz). İlk açılışta 6 dosya isteği vardır.

Katalog görselleri ve `/models/games/` dosyaları sürümlü uygulama cache'inde cache-first'tür. Build worker'ı bunları önceden yükler; sürüm değişiminde yeni cache kurulur ve eskisi silinir. Bu çalışma oyun modellerinin fetch allowlist'inde eksik kalan cache-first yolunu da ekler. Firebase cross-origin trafiği, `/api/` ve `/__/` kişisel verileri bu statik önbelleğe alınmaz; mevcut uygulamaya ait hesap kapsamlı yerel oda kaydı politikası değişmedi.

## Doğrulama

- `CI=true pnpm install --frozen-lockfile`: geçti (PATH: `~/.local/bin`).
- Godot 4.7.2 headless editor import ve `node scripts/export-godot.mjs`: geçti.
- `node scripts/verify-godot.mjs`: geçti. PCK **3.483.752 bayt**, sınır 5.500.000.
- `node --test tests/*.test.mjs`: **79/79 geçti**.
- `pnpm build`: geçti; mevcut büyük chunk uyarısı devam ediyor.
- `pnpm exec playwright test tests/e2e/godot-renderer.spec.mjs --reporter=line`: **5/5 geçti**. Son yeniden kontrolde aynı beş test ve `godot-offline` ilk testi birlikte **6/6 geçti**.
- `pnpm exec playwright test --config playwright.startup.config.mjs --reporter=line`: **4/4 geçti**; soğuk/sıcak açılış, monoton yüzde, üç oda cache isabeti, sıfır sıcak motor trafiği, katalog/model cache varlığı, kısa onboarding/tema, 20 sn kaçış, motor hata yedeği.
- Firebase emülatörü gerektiren kalıcı hesapla tarayıcı kapatma testi çalıştırılmadı; eski önizleme beklentisi yeni splash beklentisine uyarlandı.

## Ekran görüntüleri

- `test-results/acilis-1-files.png`: dosya hazırlığı.
- `test-results/acilis-2-engine.png`: motor uyanışı.
- `test-results/acilis-3-rooms.png`: odalar hazırlanırken splash.
- `test-results/acilis-3-ready.png`: ek canlı oda kanıtı.

Playwright çıktıları gitignore kapsamındadır; çalışma dizininde bırakıldı. Test tekrarları bu klasörü yenileyebilir.
