# Bizim Kedimiz — geliştirme durumu

Son güncelleme: 16 Kasım 2026. Bu belge güncel kaynak kodunun kısa devir notudur; kod ve testler belgeye göre önceliklidir.

## Mimari

- React 18 + Vite 6 mobil öncelikli PWA.
- Ortak veri: Firebase Authentication ve Realtime Database; oda üyeliği kurallarla korunur.
- Ev: ekran boyutundan bağımsız oda koordinatları kullanan Canvas 2D izometrik renderer. Katman sırası ayak izi/derinlik ile hesaplanır; düzenleme geçmişi, çakışma ve kapı erişimi ayrı modüllerdir.
- Mini oyunlar: mevcut Three.js oyunları dinamik yüklenir. Yerel oyunlar gerçek eşzamanlı multiplayer olarak sunulmaz.
- Dağıtım: Render statik site, `main` dalı otomatik yayın. Sürümlemeli giriş dosyası ve service worker eski PWA oturumlarını güvenli biçimde yükseltir.

## Bu geliştirme diliminde eklenenler

- Misket'in fiziksel ihtiyaçlarından ayrı, deterministik duygu katmanı: uykulu, aç, sıkılmış, sevecen, oyuncu, meraklı, sabırsız, mutlu ve huzurlu.
- Düşük enerjide daha yavaş yürüme; yatağa yönelme, oyuncak/tırmalama arama, ilgi isteme; kısa ve hız sınırı olan düşünce balonları. Kozmetik balonlar veritabanına yazılmaz.
- Her başlangıç odasında düzenlenebilir `Sıcak Peri Işıkları`; gündüz/gece ve mevcut lamba ayarıyla birlikte çizilir. Tavan aydınlatması olmayan odalarda genel ışık yedeği korunur.
- Sohbet açılışında son mesaja yerleşme; eski notlar yüklenirken okuma konumunu koruma; kullanıcı eski mesajları okurken yeni not sayacı; partner çevrimiçi/çevrimdışı göstergesi.
- Realtime Database kuralına yalnız `stringLights` ürünü için dar duvar-yerleşimi izni eklendi. Üyelik, alan, ürün, ölçek, konum ve veri şekli kontrolleri korunur; zemine yanlış yerleştirme reddedilir.

## Korunan mevcut özellikler

Kimlik doğrulama, iki kişilik oda, partner onayı, bakım, isim değiştirme, ortak notlar, anı albümü, günlük soru, sürprizler, kişilik, dört oda, dekorasyon/revizyon çatışması, mini oyunlar, çevrimdışı skor kuyruğu, geri tuşu yönetimi, PWA otomatik güncellemesi ve mevcut kayıt biçimi korunur. Eski oda düzenlerine toplu dönüşüm uygulanmaz.

## Yerel asset incelemesi

Kullanıcının proje kökündeki `assets.zip` dosyası salt okunur incelendi ve değiştirilmedi. Yaklaşık 55 MB / 7.980 giriş içeriyor.

- `assets/little-cozy-room/little-cozy-room`: 50 adet 3B model ve 2B önizleme. Lisans bitmiş ticari/kişisel üründe kullanıma izin veriyor, ham varlığın yeniden dağıtımını yasaklıyor.
- `assets/cozy-town-200x5-*`: çok sayıda ikon; ticari proje kullanımına izin veriyor, tek başına yeniden dağıtımı yasaklıyor.
- Bazı piksel kedi paketlerinde doğrulanabilir lisans dosyası bulunmadı.

Bu dilimde arşivden dosya kopyalanmadı. Mevcut çizgisel Canvas perspektifiyle 3B/piksel paketlerin sanat dili uyuşmadığı ve bazı lisanslar belirsiz olduğu için özgün, kodla çizilen varlıklar tercih edildi. Referans ekran görüntüleri yalnız sanat yönü olarak kullanıldı.

## Test ve kalite durumu

- Birim testleri: 55/55 geçti.
- Firebase Auth/RTDB/Functions emülatör kuralları: 23/23 geçti.
- Playwright tarayıcı paketi: 22/22 geçti. İki gerçek SDK istemcisi, sohbet son konumu/presence, dört oda kaydı, eşzamanlı düzenleme çatışması, ışık ölçümü, otomatik PWA güncellemesi ve mobil geri tuşu dahildir.
- Üretim derlemesi geçti. Mevcut `WebGLScene` parçasının 500 kB üzeri uyarısı devam ediyor.
- `pnpm audit --json`: 0 açık.
- Ayrı lint/typecheck betiği yoktur.

## Bilinen eksikler ve sonraki öncelikler

1. Sohbette veritabanı kurallarıyla korunan geçici yazıyor göstergesi ve çok cihazlı presence gizlilik ayarı.
2. Sunucu otoriteli Coin/Elmas cüzdanı, idempotent ödül defteri, sahip olunan eşya envanteri ve mağaza.
3. WAITING → READY → COUNTDOWN → PLAYING → FINISHED durumlarını kullanan gerçek iki cihazlı ortak mini oyun.
4. Tutarlı lisanslı/özgün yüksek kaliteli 2.5D varlık üretim hattı, ses paketi ve fiziksel Android/iPhone ölçümü.

## Yayın

- Sürüm: `2026.11.16-cozy-emotions`
- Kaynak commit: `dc5ee2e15caed878e8f797a021b388bcbdd2afc7`
- Durum: Firebase kuralı yayımlandı; Render statik site ve uyumluluk web servisi `live`.
- Statik deploy: `dep-dbt3nktbedkc73cremb0`
- Uyumluluk deploy: `dep-dbt3nktbedkc73cremlg`
- Canlı adres: `https://bizim-kedimiz.onrender.com`
- Doğrulama: kök ve sürümlü HTML HTTP 200; service worker doğru commit'i gösteriyor; canlı JS sohbet iyileştirmesini ve `stringLights` varlığını içeriyor.
- Bilinen sınır: canlı UI tarayıcı yüzeyi altyapı hatasıyla açılamadı; görsel kontrol aynı adayın yerel Playwright üretim sunucusunda 360×800, 390×844, 412×915 ve 1280×900 boyutlarında yapıldı. Fiziksel telefon testi değildir.
- Geri dönüş referansı: önceki canlı commit `a85e91ebc3a5425b4563a5aba5d91ee0347975ae`. Firebase kuralı yeni ürüne yalnız ek izin verdiği için eski istemciyle geriye uyumludur; kullanıcı verisi geri alınmaz veya silinmez.

Veri silme, ücretli hizmet açma veya kullanıcı kayıtlarını dönüştürme yapılmadı.
