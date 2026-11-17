# Açılış düzeltmesi — 17 Kasım 2026

Dal: `acilis-duzeltme`, başlangıç: `main` / `930aed8`. App.jsx yeniden biçimlendirilmedi veya değiştirilmedi.

## Kanıtlanan kök neden

930aed8 kaynak satırları:

- `src/StartupLoader.jsx:17–20`: 20 saniye ilerleme olmayınca devam-et sunuluyor; `dismissed=true` sahne hazır olmasa da bütün açılış göstergesini kaldırıyor.
- `src/GodotHouse.jsx:102–106`: `!painted` için tek yerel gösterge kayıtlı resim + “Evimiz hazırlanıyor…”; yüzde yok. Bu nedenle devam-et sonrası ekran görüntüsündeki durum doğrudan oluşuyor.
- `src/App.jsx:803`: `${tab}:${moreSection}` anahtarlı ErrorBoundary, sekme değişimlerinde bütün evi yeniden mount ediyor. `src/startupProgress.js:3–15` modül düzeyindeki tamamlanmış aşamaları hiç sıfırlamıyor. Yeni iframe eski motorun %100 durumunu miras alıyor. Tema ve Firebase alan güncellemelerinde ayrı bir Godot key yok; startupRoomReady yalnız true yapılıyor. Firebase ikinci veri bildiriminin tek başına remount yaptığını gösteren bir kanıt bulunmadı.
- `src/GodotHouse.jsx:106` iframe görünürlüğünü prewarmReady'ye de bağlıyor. `godot/integrated.gd:536–555` ön hazırlık boyunca aktif sahneyi başka odalara değiştiriyordu. İlk oda hazır olsa bile ev saklanıyordu.
- `startupStage('fallback')` sadece hata / zaman aşımında çağrılıyor. Bu yol etkileşimli IllustratedHouse'a geçiyor; görüntüdeki eski resimli Godot bekleyişinin doğrudan nedeni değil.

Eski sürümün mevcut 4180 sunucusunda ayrı Playwright testiyle yeniden üretildi: demo hesabıyla gerçek WASM açıldı, cihaz önizlemesinin kaydı beklendi, yeniden yüklemede origin/source doğrulamasından önce yalnız engine `ready` mesajı tutuldu. 20 saniye sonra devam-et tıklandı. Test aynı anda `.home-local-preview img` görünür, eski balon görünür, progressbar sayısı sıfır olduğunu doğruladı (33,8 sn). Bu deterministik geciktirme, uzun WASM başlangıcının UI sözleşmesini yeniden üretir; gerçek Android cihazın neden yavaşladığını kanıtlamaz. Telefonun o oturumunda devam-et mi yoksa remount mu gerçekleştiği mevcut ekran görüntüsünden kesinleştirilemez.

## Yeni akış

- Ağırlıklar data10/files55/engine15/scene20. Odaların ön hazırlığı yüzdeyi ve ilk etkileşimi bloke etmiyor.
- Firebase onboarding, gerçek oda verisi hazırmış gibi dataReady vermiyor. Ev gerçek veri kapısı açılana kadar motoru başlatmıyor.
- Her mount/boot/tekrar-ready motor ve sahne aşamalarını yeniliyor; oda değişimi ve visibility dönüşü yeni seçili oda çizimini bekliyor. bfcache pageshow da aynı doğrulamayı istiyor.
- Splash kapatılsa veya daha önce tamamlanmış olsa bile hazır olmayan evde aynı gerçek aşamaları gösteren kompakt yüzde var. Kayıtlı önizleme artık yükleme arayüzünde kullanılmıyor. Notlar ve diğer sekmeler serbest.
- Godot frame_post_draw sonrasında sceneReady/resumed gönderiyor. Oda eşleşmesi doğrulanmadan iframe açılmıyor. Ön hazırlık her karede bir oda kurup seçili odayı çizimden önce geri getiriyor; görünür oda değişmiyor.
- Açık motor hatası veya 90 saniyelik yanıt yokluğu etkileşimli uyumlu eve geçiyor. Süre yüzdeyi ilerletmiyor.
- Son üç sayfa açılışı `bizim-startup-log` altında tutuluyor; aşama başlangıç/bitişleri (0/1), mount/unmount, motor başlangıç sayısı, devam-et, visibility ve pageshow olayları milisaniye ile kaydediliyor. Hesabım > Hata kayıtları > Açılış kaydı üzerinden okunabiliyor. Yalnız izinli olay adları, sayılar ve boolean; hesap, oda kodu, not, hata metni yok. Yeni sayfa yüklemesi yeni açılış; sekme remount aynı kayıtta.

## Doğrulama

- Her iki istenen frozen-lockfile kurulum tamamlandı. Host Node24; functions paketinin Node22 motor uyarısı var; emülatör Node24 ile çalıştı.
- Godot import ve export yeniden çalıştırıldı; hashli PCK/launcher, manifest ve bundle birlikte güncellendi.
- `node scripts/verify-godot.mjs`: geçti.
- `node --test tests/*.test.mjs`: 85/85 geçti.
- `pnpm build`: geçti (mevcut büyük chunk uyarısı).
- `pnpm exec playwright test -c playwright.startup.config.mjs --reporter=line`: son tam koşu 6/6 geçti (2,8 dk). Startup paketi gerçek WASM soğuk/sıcak başlangıç, onboarding, indirme hatası, motor hatası, yavaş motor + devam-et + sekme remount + visibility testi içeriyor. Mobil 412×915 / DPR2.6 / CPU6. Fast3G kontrollü testte dosyalar alındıktan sonra etkin; motor ready/draw kontrollü geciktiriliyor. Soğuk Fast3G altında Android WASM derlemesini birebir ölçtüğümüz iddia edilmiyor.
- Firebase Auth/Database/Functions emülatörleriyle yeni gerçek hesap, oda oluşturma, cache'li yeniden açılış: geçti. Bu test Firebase gerçektir, renderer kontrollüdür; böylece veri akışı ile çizim kapısı bağımsız sınanır.
- `pnpm exec playwright test tests/e2e/godot-renderer.spec.mjs --reporter=line --timeout=90000`: seri son tekrar 5/5 geçti (1,3 dk). İstenen bayraksız komut da çalıştırıldı; yoğun eşzamanlı test yükünde bir koşuda 120 sn poz testi, sonraki koşuda varsayılan 45 sn high-DPI testi zaman aşımına uğradı. Varsayılan süreyi CLI üzerinden 90 sn yaparak tam paket yeşil doğrulandı; mevcut renderer testlerinin kaynakları değiştirilmedi.
- Ayrı gerçek WASM testi visibility dönüşü, bfcache bildirimi ve iframe reload sonrası çizim onayını doğrular.
- Startup test sunucusu artık 4182'de her çalıştırmada yeniden kurulur. İlk koşular 4180'de başka worktree'den kalan eski sunucuyu reuse ediyordu; bunlar yeni sürümün sonucu olarak raporlanmadı.

Fiziksel Android/Ana ekrana eklenmiş PWA bu ortamda çalıştırılmadı. İşletim sisteminin process öldürmesi yerine iframe reload ve yeni sayfa yüklemesi, visibility/bfcache olayları sınandı. Yeni cihaz kaydı bir sonraki gerçek telefon açılışındaki nedeni ayırabilecek.

Ara doğrulama notu: bir önceki paralel ağır tarayıcı koşusunda startup oda geçişi ve renderer poz testi zaman aşımına uğradı. Startup tam tekrarında 6/6, renderer seri tekrarda 5/5 geçti. Eski sunucu reuse kaynaklı başarısız ilk koşular ayrıca yukarıda açıklandı.
