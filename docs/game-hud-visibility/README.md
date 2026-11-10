# Ortak sayaç katmanı ve ücretsiz ahşap font

Dört oyunun sayaç çizimi `GameScene` bileşenine taşındı. Önceden her oyun dalı kendi overlay'ini yerleştiriyordu. Artık her sahne önce WebGL tuvalini, ardından aynı `GameScore` output'unu üretir. HUD z-index 10 ve bağımsız compositing katmanındadır; WebGL yüzeyi z-index 0 ile kendi stacking context'i içindedir. HUD’un tuvalin arkasında kalmasına yol açabilecek katman sırası ayrıştırıldı. Tıklamalar HUD'dan geçmeye devam eder.

Kullanıcının ekranındaki kulede eski `0 puan`/`4 kat` satırları bulunuyordu; bu, ekranın eski kod yolunu da taşıdığını gösteriyordu. Görünür sekmede 30 saniyelik güncelleme kontrolü eklendi. Aktif oyun veya oda düzenleme varken bu kontrol ertelenir. Mevcut eski worker/HTML alias geçişi korunur.

Kullanıcı Oak Wood yerine ücretsiz benzer bir ahşap fontu onayladı. Rye Regular, resmi Google Fonts kaynağından değiştirilmeden alınıp yerel dosya olarak eklendi. Sorkin Type Co / SIL OFL 1.1 lisansı ve kaynak kaydı `public/fonts/rye/` içindedir. Oak Wood dosyası eklenmedi. Rye yalnızca büyük puan/kat sayısı, birim ve kazanım yazılarında kullanılır. HTML fontu önden yükler; servis worker fontu çevrimdışı önbelleğe alır.

43 birim testi ve 4 ilgili tarayıcı testi başarılı: üç oyunda gerçek skor değişimleri, kule büyümesi, azaltılmış hareket, eski worker geçişi ve saklanan verinin korunması. HUD testleri her dört oyunda fontun yüklenmesini, tuvalden sonra DOM sırasında bulunmasını, üstün z-index'i ve screenshot içinde okunabilir koyu glyph piksellerinin gerçekten bulunmasını kontrol eder. Bu sadece DOM'da görünürlük iddiası değildir. 390×844 önizlemede yakalama ve kule görsel olarak kontrol edildi; fiziksel Android cihaz testi yapılmadı.

Üretim derlemesi başarılı; mevcut mini oyun Three.js paketi boyut uyarısı sürer.
