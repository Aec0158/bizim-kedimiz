# Oyunlar çökmesi ve ana ekran sürprizleri

## Kesin kök neden ve yeniden üretim

`src/petLife.js:8`, `badgesFor`: `list.map(e => e.actorUid || e.actor)` null girdiyi dereference ediyordu. RTDB bakım kayıtları sayısal ve 1'den başlayan anahtarlara yazılıyor (`database.rules.json` careLog ve App bakım transaction akışı). RTDB bu yoğun sayısal anahtarları `[null, {...}, {...}]` olarak döndürebiliyor. Eski `App.jsx` careLogList, array geldiğinde null girdiyi olduğu gibi bırakıyordu. `Playroom.jsx:13` içindeki Gelişim bölümü `hidden` olsa da render edilir, dolayısıyla Oyunlar'a ilk girişte rozet hesabı çalışır. ErrorBoundary olmadığı için React tüm ağacı kaldırıyordu. Boş bakım geçmişli demo bu koşulu oluşturmaz.

`node --test tests/playroom-regression.test.mjs` düzeltmeden önce şu hata ile başarısız oldu:
`TypeError: Cannot read properties of null (reading 'actorUid') at src/petLife.js:8:84`.
Test, iki üyeli RTDB snapshot biçimini kullanır. Gerçek kullanıcının canlı verisine erişilmedi; yeniden üretim yerel snapshot taklidiyle yapıldı.

## Değişiklikler

- Hem snapshot okumasında hem rozet hesabında null/bozuk kayıtlar süzülür. Veri modeli değiştirilmedi.
- Arcade null skor/profil, eksik zorluk, eski üye/oyun ve sayısal olmayan skor karşısında güvenli. Offline kuyruktaki null girdiler geçerli girdileri düşürmez.
- Kaynaklardaki 69 Phosphor import'u kurulu pakette kontrol edildi; undefined export yok. Tema normalizasyonu mevcut haliyle legacy/bilinmeyen değerleri karşılıyor.
- Ana içerik ErrorBoundary içinde; bölüm çökünce üst bar ve alt menü kalır. Yeniden dene ve sekme değişimi ile kurtarma. Başlangıç için ek kök boundary.
- Son 5 hata localStorage'da `bizim-error-log`: zaman, güvenli hata sınıfı/mesajı, yalnız bileşen isimlerinden oluşan yığın. Ham exception metni, URL, props ve notlar yazılmaz. Diğer > Hesabım > Hata kayıtları.
- Kedim > Evimiz üstünde alıcıya özel bildirim: gönderen, ikon/tür, notun ilk satırı, sayaç, Aç/Sonra. Aç başarılı kayıttan sonra tam notu gösterir. Sonra yalnız görünümü küçültür; okunmamış veri silinmez, yeniden açılabilir ve sayfa yenilemede geri gelir. Hareket azaltma ile giriş animasyonu ve sarılma konfeti kapalı.
- Sarıl gönder, görünür Evimiz alanına taşındı ve mevcut gifts akışının `hug` türünü kullanır. Mevcut günlük bir sürpriz sınırı sarılmaya da uygulanır; ayrı sınırsız sarılma kuyruğu eklenmedi.
- RTDB kural farkı: yalnız `hug` enum değeri ve 14 günlük slotu yeniden kullanırken eski sürprizin açılmış olması şartı. Aynı sender/recipient/openedAt izinleri korunur. Açılmamış sürpriz slot dönüşünde de kaybolmaz; gönderene açıklayıcı hata verilir. Kural testleri eklendi.
- 3D hediye kutusu eklenmedi. `godot/export_presets.cfg:7` giftBox.glb'yi hariç tutuyor; bu değişiklik Godot export'unu yeniden üretmeden güvenli biçimde yapılamayacağı için React kartıyla sınırlı tutuldu.

## Doğrulama

- `CI=true pnpm install --frozen-lockfile`: başarılı (Node 24 / pnpm).
- `node --test tests/*.test.mjs`: 81/81 geçti.
- `pnpm build`: başarılı; mevcut büyük chunk uyarısı var.
- `pnpm test:integration`: Java kurulu değil (`java: command not found`); emülatör/kurallar çalıştırılmadı. Yeni kural testleri Java 21 olan ortamda çalıştırılmalı. Canlıya çıkarken frontend ile birlikte database.rules.json da yayımlanmalı.
- `pnpm exec playwright test -c playwright.games.config.mjs tests/e2e/surpriz.spec.mjs`: 12/12 geçti (42.4 saniye). 5 tema + 3 legacy + bilinmeyen tema; iki sekmede iki demo kimliğiyle gönderim/okundu/yenileme/Sonra/sarılma; çoklu sürpriz; hata boundary ve Hesabım kayıt görünümü doğrulandı. Canlı Firebase hesaplarıyla test yapılmadı.

Ekran görüntüleri `test-results/surpriz-*.png` (gitignore gereği commit dışında). Ana kart: surpriz-gelen.png; açılmış hediye: surpriz-acildi.png; sarılma: surpriz-sarilma.png; çoklu: surpriz-coklu.png; boundary: surpriz-hata-karti.png; tema kontrolleri: surpriz-oyunlar-{pamuk,bahce,gece,seftali,lavanta,rose,sage,blue,unknown}.png.
