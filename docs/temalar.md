# Tema ve arayüz yenilemesi

Dal: `temalar`, `main` tabanlı. Tema cihazdaki `bizim-theme` anahtarında tutulur; Firebase profili/oda teması yazılmaz. Ortak oda veri modeli ve güvenlik kurallarında yeni tema alanı gerekmez. `interior.palette` (linen/sage/ink) odanın ortak dekorasyonudur ve kişisel temadan bağımsızdır.

## Tercih eşlemesi

| Önceki kayıt | Yeni tema |
| --- | --- |
| rose / Gül kurusu | pamuk / Pamuk |
| sage / Adaçayı | bahce / Bahçe |
| blue / Buz mavisi | lavanta / Lavanta Bulut |
| Boş veya tanınmayan | pamuk / Pamuk |

Sistem koyu mod kullanıyorsa seçicide Gece Masalı önerisi gösterilir. Tema seçimi anında kökteki `data-theme` ve CSS değişkenlerini günceller. Ücretsiz kod içi SVG desenleri tekrarlanır, sabit arka plan kullanılmaz; yeni görsel/font indirilmez.

## Değişen dosyalar

- `src/themes.js`: beş tema, renk değişkenleri, eski tercih eşlemesi, yerel saklama ve dış fon çözümü.
- `src/ThemePicker.jsx`, `src/themes.css`: canlı önizleme kartları, tema stilleri, menü ızgarası, segmentler, profil menüsü ve erişilebilirlik.
- `src/App.jsx`, `src/main.jsx`: ilk boyamadan önce tema, giriş ve Tercihler seçicileri, profil açılır menüsü.
- `src/MobileNavigation.jsx`: açıklamalı ve ikonlu sekiz menü kutucuğu.
- `src/styles.css`, `src/mobile-ui.css`, `src/cozy-game.css`: mevcut arayüz renklerinin tema değişkenlerine taşınması; bakım renklerini bastıran eski kuralların kaldırılması. Uzun satırlar yeniden biçimlendirilmedi.
- `src/GodotHouse.jsx`, `src/RoomDesigner.jsx`: tema ile uyumlu varsayılan dış fon, özel renk seçimi ve temaya dönme kontrolü.
- `tests/themes.test.mjs`: eşleme, depolama izolasyonu, dış fon koruması ve kontrast hesapları.
- `tests/e2e/themes.spec.mjs`: demo akışında beş tema × beş ekran, kalıcılık, yatay taşma, alt menü düğmelerinin ekran sınırları, profil menüsünün Escape ile kapanması; kontak sayfası üretimi.
- `tests/e2e/mobile-navigation.spec.mjs`: profil açılır menüsünden Hesabım'a geçişe uyarlama.

## Kontrast

WCAG sRGB bağıl parlaklık formülü kullanıldı. Aşağıdaki değerler ana zemin içindir; test ayrıca kartları, yardımcı metinleri, vurgu metnini, birincil butonları ve Şeftali'nin bütün degrade duraklarını denetler.

| Tema | Ana metin/zemin | Yardımcı metin/zemin | Bakım butonu/beyaz: Sev / Besle / Oyna / Uyut |
| --- | ---: | ---: | --- |
| Pamuk | 7,98 | 5,72 | 4,89 / 4,38 / 4,91 / 5,21 |
| Bahçe | 9,23 | 5,77 | 4,60 / 4,47 / 4,71 / 5,00 |
| Gece Masalı | 12,24 | 8,71 | 3,44 / 3,04 / 3,80 / 5,06 |
| Şeftali Gün Batımı | 8,56 | 7,32 | 4,87 / 4,52 / 5,03 / 5,55 |
| Lavanta Bulut | 9,17 | 5,77 | 4,84 / 4,53 / 4,78 / 4,85 |

İstenen Gece Besle `#c98a3a`, beyazla yalnızca 2,92:1 verdiği için `#c58738` olarak hafif koyulaştırıldı (3,04:1). Bakım butonları için kullanıcı tarafından istenen eşik 3:1; normal metin ve zemin eşikleri 4,5:1. Şeftali'nin yardımcı metni degradenin alt ucunda da bu eşiği korur. Odak halkaları görünür; kontrol hedefleri en az 44px; hareket azaltma tercihi sekme geçişlerinde uygulanır.

## Dış fon ve geriye uyumluluk

Eski varsayılan `#e8cbb0`, temaya uyma işareti olarak çözülür. Yeni temanın hesaplanan rengi yalnızca render katmanına verilir; Firebase'e yazılmaz. Diğer kayıtlı dış fon renkleri olduğu gibi korunur. Düzenleyicide “Dış fon: temaya uy” ortak fonu yeniden varsayılana döndürür. Godot varlıklarının ve oyun/karakter illüstrasyonlarının kendi malzeme renkleri korunur.

## Doğrulama

- `CI=true pnpm install --frozen-lockfile`
- `node --test tests/*.test.mjs`: 77/77 geçti.
- `pnpm build`: geçti; mevcut büyük JavaScript parçası uyarısı sürüyor.
- `pnpm exec playwright test -c playwright.games.config.mjs tests/e2e/themes.spec.mjs`: 6/6 geçti; Firebase emülatörü olmadan demo akışı, 412×915. Her tema ayrı tarayıcı bağlamında çalıştırılarak Godot WASM belleği serbest bırakılır.
- Görüntüler: `test-results/tema-<pamuk|bahce|gece|seftali|lavanta>-<giris|evimiz|bakim|oyunlar|diger>.png` (25 PNG).
- Kontak: `~/Masaüstü/assets/temalar/kontak.png` (beş Evimiz ekranı yan yana); yeniden üretim kaynağı aynı klasörde `kontak.html`.

Mobil görüntü incelemesinde eski `!important` bakım/menü renkleri, koyu temanın açık üst şeridi ve uzun menü düzeni ve Şeftali hap menünün eski ortalama dönüşümünden kaynaklanan kayması düzeltildi. Test çıktıları ve ekran görüntüleri repodaki mevcut ignore kuralları gereği commit'e dahil edilmez.

## Ortak arayüz düzeni — 24 Kasım 2026

`src/app-ui.css`, sohbetin sade kart ve yuvarlak kontrol dilini ana ekranlara taşır. Beş temanın renk değişkenleri, desenleri, kedi ve ev görselleri korunur. Üst çubuk, sekmeler, mağaza/kiler kartları, bakım, oyun kataloğu ve Diğer menüsü ortak yüzey ve boşluklarla düzenlenir. Simgeler varsayılan olarak çizgili gösterilir; özel dolu simgeler kendi seçimlerini korur. 3D sahne/kamera boyutları, oda düzenleyicisi ve tam ekran oyun panoları bu stil dosyasının kapsamına dahil değildir.

Beş tema ve mağaza/sohbet senaryolarının toplam 9 uçtan uca kontrolü geçti. Açık ve gece ekranları görsel olarak incelendi; son oyun düğmesi ve Biz kartı düzenlemelerinden sonra Pamuk/Gece akışları tekrar geçti. Eski düğme gölgeleri sadeleştirildikten sonra Pamuk akışı bir kez daha geçti ve üretim derlemesi tamamlandı. Tema testleri artık Biz ve Mağaza ekranlarında da taşmayı ve ekran görüntülerini denetler.

### Expo güvenli alanı ve çubuk yerleşimi

Web stilleri `viewport.css` içindeki `--app-safe-top/bottom/left/right` değişkenlerini kullanır. Normal tarayıcıda bunlar CSS `env(safe-area-inset-*)` değerlerini korur. Expo'da native SafeAreaView zaten sistem çubuklarını dışarıda bıraktığından `data-native-insets=true` ile web payları sıfırlanır. İşaret hem WebView uyarlama betiğinde hem mevcut Expo kullanıcı aracısını tanıyan web başlangıcında konur. Böylece eski Expo kabuğu da yeni web sürümünden yararlanır.

Ana ekran başlığı 56 px + tarayıcı üst payı, alt menü 68 px + tarayıcı alt payı ayırır; ana ekranın yerleşim rezervi de aynı değerlerdir. Oda seçimi/bakım satırı arasında boşluk bırakılır. `viewport-insets.spec.mjs` CDP ile 34/47 px sistem payını taklit ederek Expo'da bunların ikinci kez eklenmediğini, tarayıcıda korunduğunu ve küçük ekranda kontrollerin çakışmadığını denetler.
