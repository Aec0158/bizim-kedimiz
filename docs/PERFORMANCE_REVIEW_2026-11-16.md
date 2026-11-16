# Mobil performans ve etkileşim kontrolü — 16 Kasım 2026

## Düzeltilen nedenler

- Oda dışındaki dokunuş sonsuz zemine yansıtılıyordu. Godot dokunma sınırı ve JavaScript yol hedefi doğrulaması eklendi. Kapıya yaklaşma için mevcut 5,723 oda koordinatı korunur; oda dışı/NaN/Infinity hedefler reddedilir.
- Hareketi azaltma ayarı yürüyüş animasyonunun hızını sıfırlıyordu. Yürüyüş/koşu, gerçek konum hareketini açıklayan temel animasyon olarak korunur. Durağan süs animasyonu kapalı kalır. Gerçek iskelet bacak dönüşü native testte karşılaştırılır.
- Yüksek DPI ekranlarda GPU tamponu sınırsız büyüyordu. Motor otomatik DPI büyütmesi yerine en uzun kenarı 720 piksel olan, ekran oranını koruyan tampon kullanır. CSS/dokunma alanı tam boy kalır.
- Alt menüler ev bileşenini kaldırdığı için geri dönüşte motor tekrar başlatılıyordu. Ev aynı oturumda korunur; alt menülerde gizlenir. Görünmeyen ev çalışmaya devam ediyordu. IntersectionObserver ve sayfa görünürlüğü ile React veri gönderimi, Godot ağaç işleyişi ve GPU çizimi durdurulur; geri dönünce aynı motor sürer.
- 96 parke parçası ayrı nesne/malzeme kullanıyordu. Renk ve aralıklar korunarak MultiMesh tek toplu çizim kullanır (taş zeminde 48 parça).

## Ölçüm sınırları

Yerel Linux Chromium / yazılımsal WebGL ölçümleri gerçek Android işlemcisi, GPU'su, pil tüketimi veya mobil internet sonucu değildir. 720 piksel bütçesi doğrulandı; belirli bir FPS garantisi yoktur. Godot WASM motorunun yeni tarayıcı sürecinde başlatılması hâlâ gerekir. Kalıcı dosya önbelleği bu başlatma işini ortadan kaldırmaz. İlk internet indirmesi ve gerçek telefondaki açılış için henüz ölçüm yoktur.

## Kapsam

Otomatik test akışları: hesap/oda oluşturma, iki kişi eşleşme ve mesaj, üçüncü kişinin reddi; dört oda, katalog ürünleri, taşıma/döndürme, geri alma, kayıt/yenileme, çakışma, sürüklenen panel, basılı tutma, Android geri davranışı; dört mini oyun ve skor/seri; çevrimdışı açılış ve kayıt kuyruğu, güncelleme; bakım, görevler, gelişim, günlük soru, planlar, günlük, albüm formu, hesap menüsü, kişilik/hatıra/sürprizler, ışık ve pencere.

Mobil gezinme testi fare yerine dokunma (`tap`) kullanır. Her pointerup sonrası iki animation frame'e kadar geçen süre ve 50 ms üzeri ana iş parçacığı görevleri kaydedilir. Bu süre sunucu kaydının tamamlanma süresi değildir. Firebase emülatörleri gerçek kullanıcı verisine dokunmaz.

Tüm olası ürün/donanım/ağ kombinasyonları, gerçek Google oturumu, gerçek bildirim teslimi, fotoğraf yüklemesinin bütün izin senaryoları ve fiziksel telefondaki her dokunuş doğrulanmış sayılmaz. Bu rapor tüm özellikler için eksiksiz cihaz sertifikası değildir.

## Son ölçümler

- 20 dokunma: 31,8–71,8 ms (pointerup → iki rAF). Tek tek sonuçlar `TOUCH_METRICS_2026-11-16.json` dosyasında.
- Açılışta 742 ms uzun görev kaydedildi. Bu giderilmiş olarak sunulmuyor; gerçek telefon profili ve motor başlatma maliyetinin daha ileri azaltılması hâlâ gereklidir.
- Ayrı son Godot paket koşusu: motor köprüsü 1570 ms; ilk oda CPU kurulumu 174,2 ms; mutfak 47,5 ms; hazır salona dönüş 4,4 ms. Taşıma güncellemesi ortalama 0,13 ms, en yüksek 0,4 ms. Bunlar farklı işlerin ölçümleridir, birbirinden çıkarılarak FPS kazancı hesaplanmaz.
- 65 birim ve 23 emülatör güvenlik testi geçti. Native bacak hareketi testi geçti. Son render paketi 4/4; son gezinme/oyun/çevrimdışı/güncelleme grubu 7/7 geçti. 17 Kasım son ek ortak kullanım regresyonu 18/18 geçti. Önceki animasyon zamanlama testi tekrar koşuda geçti; zamanlama duyarlılığı kaydedildi.
