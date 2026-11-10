# Eski adres ve önbellek uyumluluğu

İki Render servisi aynı depoya bağlı: birincil `bizim-kedimiz` statik site, eski `biz8m-kedimiz` Docker web servisi. Eski servisin son dağıtımları Dockerfile olmadığı için başarısız oluyordu. Ayrıca sürüme özel worker ve HTML giriş yollarını saklayan istemciler eski sürümde kalabiliyordu.

Birincil site ve Google mobil giriş hazırlığı artık sabit `/sw.js` adresini kaydeder. Worker etkinleşince eski `/app-*.html` girişlerini güncel girişe geçirir; oda sorgusu/hash korunur. Önceki Git sürümlerinin worker/HTML yolları `legacy-releases.json` üzerinden güncel derlemeye takma ad olarak üretilir. Bu, eski worker'ın sabitlediği giriş dosyasını yenilemesini de sağlar. Yerel depolama, Firebase IndexedDB oturumu veya ortak oda veritabanı temizlenmez.

Eski web servisi için küçük bir Node 24 Docker köprüsü eklendi. Birincil sitenin aynı herkese açık derlemesini eski origin altında sunar; kullanıcı farklı origin'e yönlendirilmez. Böylece eski adresteki Firebase/localStorage kapsamı korunur. Eski worker adları `/sw.js` dosyasına, eski HTML giriş adları `/index.html` dosyasına eşlenir. HTML/worker cevapları `no-store` kullanır. Köprü sabit tek upstream kullanır, istemci Cookie/Authorization alanlarını iletmez, yazma isteklerini reddeder, upstream hatasında 502 döndürür. Veritabanına yazan bir backend değildir.

Docker imajı yalnızca köprü dosyasını içerir; `.dockerignore` repo, .env, bağımlılık ve derleme dosyalarını dışarıda tutar. Bu makinede Docker CLI yok; gerçek imaj derlemesi Render dağıtımında doğrulanır. Çalışma zamanı kodu yerel Node HTTP testleriyle doğrulanır. İki servis arasındaki kullanılabilirlik bağımlılığı bilinçlidir: eski adres uyumluluk içindir, birincil statik site ana yayın adresidir. Yeni bir hizmet/ücretli plan oluşturulmadı.

Testler: sabit upstream, kimlik bilgisi iletmeme, eski giriş/worker eşleme, HEAD, health ve hata durumları için üç HTTP testi. Tarayıcıda eski URL alias eşitliği ve eski worker'ın gerçekten kurulduğu bir senaryoda güncellenip eski ekranı terk etmesi kontrol edilir; oda kodu, localStorage ve sessionStorage anahtarlarının korunduğu doğrulanır. Test worker'ı yalnızca `.playwright-dist` dizininde oluşturulur, dağıtılan public dosyalara eklenmez.

Güncel giriş dosyasında yalnızca release sorgusunun kaldırılması yeniden yükleme nedeni değildir. Bu koşul Google/e-posta girişini kesebilecek bir yarış oluşturduğundan saf worker testi ve iki hesaplı tarayıcı akışıyla kapsanır.

Son yerel doğrulama: 41 birim testi ve 11 Playwright testi geçti. Üretim derlemesi ve eski HTML/worker alias eşitliği kontrolü başarılı. Mevcut Three.js mini oyun paketi boyut uyarısı değişmedi. İlk test koşusunda yakalanan gereksiz güncel ekran yüklemesi düzeltildikten sonra paket yeniden çalıştırıldı ve tamamlandı.
