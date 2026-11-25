# Bizim Kedimiz — çizgisel izometrik ev

## Uygulama kararı

React 18 / Vite uygulaması ve Firebase Realtime Database üyelik, bakım, not, skor ve ilerleme akışları korunur. Oda için yeni bir oyun motoru eklenmedi. Canvas 2D üzerinde ortografik izometrik projeksiyon kullanılır: özgün eşya çizimleri, ayak noktaları ve kapladıkları alanla sıralanır; kedi ve etkileşimler canlıdır. Oda tek bir arka plan resmi değildir. Three.js mini oyunlarda kalır; eski House3D/houseModel kaynakları bu sahnenin çalışma yolunda değildir.

İşe başlarken çalışma ağacı temizdi. Projede ve üst dizinlerde AGENTS.md bulunmadı. Mevcut React state + alt düğüm RTDB abonelikleri, revizyon kontrollü düzen transaction'ı, yerel demo ve taslak saklama altyapısı incelendi. Kalıcı kayıt şeması değiştirilmedi.

## Sorumluluklar

| Kaynak | Sorumluluk |
| --- | --- |
| `src/roomCatalog.js` | Mevcut ürün/oda kimlikleri, dünya birimindeki yerleşim, alanlar, sınırlar, duvar/zemin ve kapı kuralları, BFS yolları |
| `src/isometric.js` | Dünya/ekran ve duvar dönüşümleri, çeyrek birim hizalama, poligon hit testi, ayak/alan derinliği, geri al/ileri al snapshot işlemleri |
| `src/illustratedAssets.js` | Ortak kontur, ışık, malzeme ve perspektifle özgün eşya çizimleri; çalışma zamanı nesne tanımlayıcıları |
| `src/illustratedSceneRenderer.js` | Parke/duvar önbelleği, sprite önbelleği, çizim sırası, kapılar, seçim/geçerlilik izi, alfa hit testi, 2.5D ışık |
| `src/illustratedCat.js` | Tek karakterde nefes, göz kırpma, adım, oturma, uyku, sevgi, yeme, içme ve tepki pozları |
| `src/catBehavior.js` | React'ten bağımsız hareket ve davranış denetleyicisi, eşya etrafından yol, mama/su/yatak yaklaşımı ve kapı yolculuğu |
| `src/IllustratedHouse.jsx` | Canvas yaşam döngüsü, işaretçi seçimi/sürükleme/dokunma, görünürlük ve çözünürlük sınırları |
| `src/HouseScene.jsx` | Düzenleme taslağı/geçmişi, doğrulama, kaydet/iptal, kurtarma, bakım geri bildirimi, erişilebilir bağlam menüsü |
| `src/RoomDesigner.jsx` | Mobil alt panel / masaüstü yan katalog, kategoriler, yüzeyler, nesne kontrolleri ve mevcut HD tablo görüntüleyici |
| `src/App.jsx` | Mevcut Firebase ortak ev kayıtları ve gerçek bakım işlemleri, kısa mobil HUD ve dört bakım eylemi |
| `src/cozy-game.css` | Sıcak tasarım token'ları, 100dvh, güvenli ekran boşlukları, dokunma hedefleri ve responsive çalışma alanı |

Kalıcı eşya biçimi değişmez: `{product,x,y,z,rotation,color,scale,art,wall}`. Oda kimlikleri `home`, `sleep`, `feed`, `bath`; düzen `{items,look,revision,uid,at}` olarak saklanır. Piksel kaydedilmez. Çalışma zamanı `assetDescriptor` bunun üzerinden id/assetId/roomId/position/footprint/rotation/surface/renderAnchor/collision/interaction üretir. Mevcut boş kaydedilmiş oda da boş kalır. Yeni zengin başlangıç yerleşimi yalnızca kaydı olmayan odalara uygulanır.

Zemin eşyaları çeyrek birimlere, duvar eşyaları duvar düzlemine yerleşir. Halılar çakışmadan muaftır; katı eşyalar, kapılar ve kedi konumu doğrulanır. Kaydetmeden önce bütün gerekli kapılara erişim kontrol edilir. Geçersiz taslak düzeltilebilmesi için görünür kalır, hata gösterilir ve kaydetme engellenir. Sürüklemeyi tek geçmiş işlemi sayan kontrol ile DOM ok düğmeleri aynı modeli değiştirir. Sadece desteklenen zemin yönlerinde döndürme sunulur.

## Veri bütünlüğü

Kaydetme mevcut `runTransaction` içinde açılıştaki `baseRevision` ile karşılaştırılır. Partnerin kaydı değiştiğinde taslak sessizce üzerine yazılmaz; kullanıcıya iptal edip güncel düzeni açması söylenir. Başarısız kayıt düzenleyiciyi kapatmaz. RTDB aboneliği partnerin kaydını taşır. Kaydedilmemiş taslak cihazda 350 ms gecikmeyle, kullanıcı + ortak oda + oda kimliği kapsamıyla saklanır; sayfa yenileme/çıkış ve iptalde kayıp uyarısı vardır. Animasyon kareleri Firebase'e yazılmaz. Ortak kapıların iki tarafındaki yaklaşma alanları `godot/house_plan.json` dosyasından üretilir. Önceki bir kayıt bu alanı kapatıyorsa eşya düzeni yüklemede yerel olarak uyarlanır; kayıt ve revizyon ancak kullanıcının normal kaydetme işlemiyle değişir.

Bakım animasyonu gerçek bakım işlemi onayından veya ortak `pet.actions` değişiminden doğar. Besle/Uyut kısa yolu önce kapılardan ilgili odaya yürütür. Bakımın cooldown ve hata kuralları korunur. Kediye dokunma menüsü ve bakım/düzenleme DOM kontrolleri Canvas dışındadır. Odalar arasındaki geçişler aynı kedi denetleyicisini korur; mevcut oda kaydı korunur.

## Özgün varlık envanteri ve üretim kaydı

35 ürün için `illustratedAssets.js` içinde kod ile çizilen özgün Canvas varlıkları ve aynı çizimlerden alınan 192×192 WebP katalog önizlemeleri (`public/catalog-illustrated/`, toplam yaklaşık 172 KB) vardır. Kanepe dikişi ve minderler, kitaplıktaki kitaplar, parke damarı, perde, bitki yaprakları, örgü halı, lambader çizgileri, kedi yatağı, mama/su/kum kapları, mutfak ve banyo eşyaları bu settendir. Mobilya için üretken görsel modeli kullanılmadı; tutarlı perspektif ve düzenlenebilir hit test için kod çizimleri seçildi. Referans oyunun görseli, logosu veya tarayıcı arayüzü kopyalanmadı.

Mevcut 11 tablo kimliği korunur: 8 Küçük Prens temalı özgün sahne çizimi ve kaynakları mevcut katalogda belirtilen 3 klasik eser. Sahne önizlemesi 512 pikselde önbelleğe alınır; mevcut 2560 piksel HD tablo görüntüleyici ve klasik resimlerin doğal oranları korunur. Yeni bir sanat lisansı iddiasında bulunulmaz.

Yeni bitmap varlık: `public/art/cozy-paper.webp` (768×768, yaklaşık 68 KB). Built-in `image_gen.imagegen` aracıyla üretilen özgün ince kâğıt/kumaş dokusunun WebP sürümü; zemin/duvarda çok düşük opaklıkla kullanılır. Bu varlık oda resmi değildir.

Üretimde kullanılan tam prompt:

> Use case: stylized-concept. Asset type: seamless subtle paper and linen grain texture for an original hand-illustrated cozy mobile dollhouse game. Generate ONLY an evenly lit warm ivory handmade paper / very fine woven linen surface, straight-on orthographic macro, extremely subtle fine fibers and sparse warm beige grain, matte, minimal contrast, no objects, no edges, no folds, no scene, no text, no logo, no watermark, no gradients, no vignette. Seamlessly tileable all edges. Neutral cream color suitable for softly tinting with sage, terracotta and wood colors in a Canvas game. This is a production material texture, not a room picture.

Araç: built-in `image_gen.imagegen`, `transparent_background: false`, yeni üretim, referans görsel kullanılmadı. Kaynak çıktı: `/home/ahmet/.codex/generated_images/01a1bd2c-d52c-7e10-8c7b-5518576244d4/exec-fca5f846-63dc-4f72-909c-134c83528a8c.png`. PIL ile 768 piksele küçültülüp WebP'ye dönüştürüldü; çalışma zamanı yalnızca repo içindeki varlığı kullanır.

Katalog önizlemelerini yeniden üretmek için geliştirme sunucusu açıkken:

```sh
node scripts/export-illustrated-catalog.mjs
```

## Performans ve sınırlar

Statik oda tabanı önbelleğe alınır. Sprite LRU en fazla 60 görsel ve görsel başına en fazla 600×600 piksel tutar. DPR ekonomi modunda 1, diğer modlarda en fazla 2; çizim tavanı seçime göre 24/30/60'tır. Bunlar FPS garantisi değildir. React state her animasyon karesinde güncellenmez. Tanılama DOM alanları yalnızca değer değişince yazılır. Gizli sekmede veya görünmeyen sahnede RAF durur; observer, listener, animasyon ve görsel kaynakları unmount sırasında temizlenir.

Geliştirme modunda son 120 çizimin p95 süresi saniyede bir `data-render-p95-ms` olarak okunabilir. Yerel Chromium kontrolünde 15 eşyalı salonda yaklaşık 0.8 ms p95 çizim ölçüldü. Bu, fiziksel Android cihazı/GPU/bellek profili veya kare gecikmesi ölçümü değildir; gerçek Android'de 60 FPS doğrulanmış sayılmaz.

Çizim 2.5D'dir; serbest 3D kamera dönüşü hedeflenmez. Normal oda ve sınırlı kedi yakınlaştırması vardır. Katalog mevcut sınırsız ürün erişimini korur: kaldırma nesneyi odadan çıkarır, ürün katalogda tekrar eklenebilir, geri alma eski nesnenin özelleştirmelerini geri getirir. Ayrı bir sahip olunan eşya ekonomisi/envanter şeması eklenmedi. Mevcut mini oyunların renderer'ı ve görsel varlıkları bu görevde değiştirilmedi.

## Çalıştırma ve doğrulama

Node 24+, pnpm 10.23.0. Normal geliştirme:

```sh
pnpm install
pnpm dev --host 0.0.0.0 --port 4180
```

Yerel adres: `http://localhost:4180`. Mevcut `.env` yapılandırması canlı Firebase'i kullanabilir; otomatik testler Auth/Database/Functions emülatörleriyle izole çalıştırıldı. Kimlik bilgileri bu belgede veya testte kopyalanmaz.

```sh
pnpm build
pnpm test:unit
pnpm test:integration
```

Projede lint/typecheck script'i yok; varmış gibi raporlanmaz. Firebase emülatörü için Java 21 gerekir. Bu çalışma sırasında Function Node 22 hedefi için yerel Node 24 uyumsuzluk uyarısı alındı; işlev entegrasyon testleri mevcut yerel runtime ile çalıştırıldı. Üretime dağıtım yapılmadı.

Birim testleri dönüşüm/duvar koordinatı, derinlik, yerleşim ve çakışma, halı istisnası, kapı yolları, geçmiş, mevcut kayıtların korunması, kararlı kedi kimliği ve altı kapı yolculuğunu kapsar. Firebase testleri üyelik, bakım ve revizyon kontrolünü kapsar. Tarayıcı testleri iki kişinin çakışması, renk/yön/sürükleme, kaydetme/yeniden yükleme, taslak kurtarma, offline skor, not/üyelik/hesap akışları, mobil menüler ve gerçek ışık piksel değişimini kapsar.

Üretim derlemesi başarılıdır. Oda chunk'ı yaklaşık 34 KB (gzip 13.3 KB); mevcut mini oyun Three.js chunk'ı yaklaşık 535 KB için Vite boyut uyarısı sürer. Bu bir derleme hatası değildir.

## Görsel inceleme

Gerçek geliştirme uygulaması T3 tarayıcı önizlemesinde incelendi. `cozy-house-screenshots/` klasöründe 360×800, 390×844, 412×915, 1280×900 ana ekranları, mobil/masaüstü editör ve dört oda örnekleri bulunur. Üç telefon boyutunda belge genişlik/yüksekliği viewport ile aynıydı; yatay taşma veya normal bakım için sayfa kaydırma görülmedi. Ana sahne yükseklikleri sırasıyla 418, 462 ve 533 CSS pikseldi; 390 ekranında önceki HUD sürümünde 468 piksel ölçülmüştü. Mobil katalog kendi içinde kayar; oda üstte, kayıt/iptal altta erişilebilir kalır. Masaüstünde panel sağa geçer.

Görsel kontrolde gece karartması oda silüetiyle sınırlandı, editörün okunabilirliği için gün ışığı önizlemesi kullanıldı, katalog önizlemeleri büyütüldü, dokunma alanları ve metinler iyileştirildi. Işık tercihi editörde değiştirilmez. Fiziksel telefon, VoiceOver/TalkBack ve düşük donanımlı Android üzerinde ayrıca cihaz testi yapılmadı.

Son doğrulama sonucu: 34 birim testi, 20 Firebase entegrasyon testi ve 8 Playwright tarayıcı testi geçti. `pnpm build` ve `git diff --check` başarılı. Tam test koşusunun biri dış SIGTERM ile kesildi; aynı tarayıcı paketi yeniden çalıştırılıp 8/8 tamamlandı. Nihai sahne tanımlayıcı bağlantısından sonra üretim derlemesi ve birim testleri tekrar geçti, tarayıcıda çizim ve katalog yüklemeleri yeniden kontrol edildi.

Geliştirme sunucusunun test ortamındaki süreç sonlanması sırasında tarayıcı geçmişinde Vite WebSocket/bağlantı hataları birikti; sunucu PTY oturumunda yeniden başlatıldı. Son kontrolde katalog önizlemelerinin tamamı 192 piksel doğal genişlikle yüklendi. Bunlar üretim uygulamasının çalışma hatası olarak yorumlanmadı; otomatik tarayıcı kontrollerinde `pageerror` denetimleri geçti.
