# Bizim Kedimiz — Godot 3D

Godot 4.7.2 Compatibility renderer, GDScript, tek iş parçacıklı WebAssembly. `src/GodotHouse.jsx`, mevcut `HouseScene` renderer sözleşmesini uygular. React/Firebase; hesabı, bakım, sohbet, oda revizyonu ve eşya doğrulamasını yönetir.

## Çalıştırma

- Editör: `godot --editor --path godot`.
- Entegre uygulama: `pnpm dev`.
- Özgün tablo dokuları: `node scripts/export-godot-art.mjs`.
- Godot değişiklikleri: `godot --headless --path godot --editor --import --quit`, ardından `node scripts/export-godot.mjs` ve `pnpm build`.
- Temel kontrol: `godot --headless --path godot --script res://smoke_test.gd`.
- Web sahnesi: `pnpm exec playwright test tests/e2e/godot-renderer.spec.mjs`.
- Firebase ve uygulama kontrolleri: `pnpm test:integration`.

Render commit edilmiş `public/godot` çıktısını kullanır; sunucuda Godot kurulması gerekmez. Native editör varsayılan oda önizlemesi gösterir. Gerçek hesap ve düzenleme React web kabuğu üzerinden çalışır; bağımsız native hesap istemcisi henüz yoktur.

## Veri köprüsü

React mevcut oda düzenine katalog boyutlarını ekler. Oda birimi Godot metrelerine 0.5 katsayısıyla dönüşür. Ekran pikseli kalıcı konum olarak kullanılmaz.

Aynı origin iframe'e yalnız sahne verisi gönderilir; token ve mesajlar gönderilmez. JavaScriptBridge seçim, yerleştirme, kapı ve bakım isteklerini üst pencereye iletir. React `event.origin` ve `event.source` denetler. Kaydetme, revizyon çatışması, çakışma, kapı erişimi ve geri al/ileri al mevcut modüllerde kalır.

Kedi davranışları ve yol bulma `catBehavior.js` içinde çalışır; Godot hareket ve pozları çizer. Görsel kareler veritabanına yazılmaz. Duvar/zemin yerleşimi, ray seçimi ve sürükleme, ışık, kedi görünümü ve tablo dokuları desteklenir. WebGL2 açılamazsa kullanıcı bilgilendirilerek uyumlu görünüm kullanılır. Mevcut service worker indirilen 3D dosyalarını saklar; ikinci bir Godot worker kurulmaz.

## Varlıklar

`assets.zip` içindeki Little Cozy Room GLB modelleri kullanılır. Kaynaklar `assets/private` altında Git dışında tutulur. Lisans ham kaynak paylaşımını yasaklar, paketlenmiş oyun dağıtımına izin verir. Arşiv değiştirilmez. Godot'u başka makinede yeniden derlemek için izinli kaynak modeller gerekir; React build için web çıktısı yeterlidir.

Tablolar özgün `src/princeArt.js` çizimleri ve `public/art/SOURCES.md` içinde açıklanan kamu malı eserlerden üretilir. Tam çözünürlüklü önizleme DOM görüntüleyicide açılır. Kedi ve tamamlayıcı tesisat geometrileri özgündür.

Godot Engine MIT lisanslıdır. Motor lisansı ve üçüncü taraf bildirimleri: https://godotengine.org/license/ ve https://github.com/godotengine/godot/blob/4.7.2-stable/COPYRIGHT.txt . Web motoru resmi 4.7.2 dağıtımıdır.

## Sınırlar

Kedi rigli bir ticari karakter değil, özgün stilize 3D karakterdir. Mobilyalar statik modellerdir. Arayüz, sohbet, albüm ve menüler erişilebilir React kontrolleri olarak kalır; ev sahnesi gerçek 3D'dir. Fiziksel Android/iPhone performans ölçümü ayrıca yapılmalıdır.
