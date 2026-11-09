# Bizim Kedimiz — Güvenlik incelemesi

Tarih: 9 Kasım 2026. Temel commit: `2317db5`; inceleme commit dışındaki mevcut oyun değişikliklerini de kapsar. Üretim kodu ve kuralları bu incelemede değiştirilmedi.

## Kapsam ve güven düzeyi

React uygulaması, RTDB kuralları, Auth istemcisi, service worker, yayın/CI yapılandırması, kilit dosyası ve mevcut testler incelendi. Tehdit modeli: oturumsuz ziyaretçi, hesap sahibi yabancı, davet bağlantısını ele geçiren kişi ve değiştirilmiş istemci kullanan oda üyesi. Bir oda üyesinin her ortak kaydı değiştirmesine güvenmek, cevap kilidi ve oyun bütünlüğü beklentileri için yeterli değildir.

Aşağıdaki açıklar statik kod ve kural semantiği üzerinden değerlendirilmiştir; Firebase emülatöründe saldırı yeniden üretimi yapılmadı. Java yok. Üretim veritabanı, gerçek hesaplar ve canlı servis üzerinde saldırı, veri yazımı veya yük testi yapılmadı. Canlı kuralların dosyayla aynı olduğu doğrulanmadı. Tarayıcı tabanlı XSS/OAuth sızma testi ve üçüncü taraf minify edilmiş Auth yardımcılarının tam denetimi yapılmadı.

11 birim testi doğrudan çalıştırıldı ve geçti. Bu sonuç güvenlik onayı değildir. Registry toplu advisory sorgusu DNS hatasıyla tamamlanamadı; tüm geçişli bağımlılıkların CVE taraması tamamlanmış sayılmaz. Kısıtlı gizli anahtar örüntüsü taraması Git tarafından izlenen mevcut dosyalarda private key, GitHub token ve AWS erişim anahtarı bulmadı. Git geçmişinin tamamı ve tüm sır türleri taranmadı.

## SEC-01 — Yüksek: Kilitli günlük cevaplar diğer üyeye okunabiliyor

Kanıt: `database.rules.json` → `rooms/$roomId/.read` ve `dailyAnswers/.read`; `src/App.jsx` → `fields` listesinde `dailyAnswers`, `CoupleSpace` içindeki `unlocked`.

Oda üyesi bütün odayı ve tüm günlük cevapları okuyabilir. İki kişinin cevap verme koşulu yalnızca JSX gösteriminde kontrol ediliyor. Partner cevap yazmadan diğer kişinin cevabı kendi cihazına zaten indiriliyor. Geliştirici araçlarından veri incelenebilir; arayüzün gizleme davranışı gizlilik sağlamaz.

Giderim: oda kökündeki geniş okuma iznini kaldır; alan bazlı izinler kullan. Kullanıcı kendi cevabını, partner cevabını ise gerekli iki cevap mevcut olduğunda okuyabilmeli. Gizli cevapları topluca dinleyen istemci akışını da değiştir. Üstte izin bırakıp yalnız alt kurala koşul eklemek çözüm değildir.

Kabul testi: A cevap verdi, B vermedi: B'nin A cevabı, günlük cevap koleksiyonu ve oda kökü okumaları reddedilmeli; B kendi cevabını verdikten sonra ilgili cevap okuması başarılı olmalı.

## SEC-02 — Orta: Oyun sonuçları ve bekleme süreleri güvenilir değil

Kanıt: `pet/.write`, `pet/actions`, `careLog/$eventId`, `pet/coat`, `pet/decor`; `src/domain.js`, `src/progression.js`, `src/Playroom.jsx`.

Üye geçerli aralıktaki kedi değerlerini doğrudan yazabilir. Örneğin hunger=100 veya actions/feed=0 kuralca yasak değil. Mevcut cooldown ile yeni geçiş karşılaştırılmıyor. Bakım yapmadan geçerli şekilli careLog kayıtları eklenebilir. XP bu kayıtların sayısından türetiliyor. Kilitli dekorları doğrudan yazmak için seviye kontrolü yok. Mini oyun sonucu da istemcide belirleniyor.

Etki: bakım analizi, görevler, seviyeler ve ödüller manipüle edilebilir. Hesap ele geçirme veya başka odaya erişim sağlamaz. Önceki geliştirmede eklediğim seviye/ödül sistemi de bu güven sınırına dayanıyor ve sunucuda korunmuş değildir.

Giderim: bakım, cooldown, olay kaydı ve ödülü tek doğrulanan işlemde üret; sunucu zamanı ve tekrar kullanılamayan işlem kimliği kullan. İstemciye serbest pet/log yazımı verme. Rekabet veya parasal ödül eklenecekse mini oyun oturumu ve sonuç doğrulaması sunucuya taşınmalı.

Kabul testi: bekleme sürerken tekrar bakım, sahte log, sıfırlanmış cooldown, eski timestamp ve hak edilmemiş dekor reddedilmeli; eşzamanlı geçerli bakım tek ödül üretmeli.

## SEC-03 — Yüksek: Uygulama düzeyinde veri büyümesi ve kötüye kullanım sınırları eksik

Kanıt: `rooms/$roomId/.write`, `messages/$messageId`, `careLog/$eventId`, `dailyAnswers/$day/$uid`, `bucketList`; App içindeki tüm careLog/dailyAnswers/bucketList dinleyicileri.

Hesabı olan kişi sınırsız sayıda yeni oda oluşturabilir. Oda üyeleri farklı anahtarlarda sınırsız mesaj, olay, soru günü veya hayal kaydı oluşturabilir. Tek kayıttaki metin sınırları toplam kayıt sayısını sınırlamaz. Hayal listesindeki 100 kayıt limiti yalnız istemcidedir; günlük soru anahtarı gün biçimi/zaman penceresiyle doğrulanmıyor. Mesajların 50'li yüklenmesi bir UI optimizasyonudur; geniş oda okuma izni API'den toplu indirmeyi engellemez.

Etki: yazma/okuma maliyeti, kota tüketimi, partnerin cihazında bellek ve CPU baskısı. Sağlayıcının genel kotaları vardır; burada eksik olan kullanıcı/oda düzeyinde iş kurallarıdır. Canlı App Check, bütçe ve kota ayarları incelenmedi.

Giderim: kullanıcı/oda bazlı hız ve adet sınırları; doğrulanmış gün anahtarları; saklama/temizleme politikası; sınırlı sorgu zorunluluğu; uygun indeksler ve sunucu üzerinden kritik yazımlar. App Check ek savunmadır, yetkilendirme ve hız sınırlarının yerine geçmez.

## SEC-04 — Orta: Davet bağlantısı süresiz katılma yetkisi taşıyor

Kanıt: `members/partnerUid/.write`, `claimRoomMembership`, `copyLink`.

Boş partner yuvası için tek koşul oturum açmış olmak ve ilgili oda yolunu bilmektir. Ayrı tek kullanımlık davet belirteci, son kullanma tarihi, davet iptali veya sahip onayı yok. Bağlantıyı yanlışlıkla alan kişi gerçek partnerden önce katılıp eski oda verilerini okuyabilir; kullanıcı onu çıkaramaz.

Üretilen 10 karakterli kod kriptografik rastgelelik kullanır ve yaklaşık 50 bit alan sunar; kolayca tahmin edilebilir olarak değerlendirilmedi. Asıl risk bağlantı sızıntısı ve erişimi geri alamamadır. URL'nin üçüncü taraflara kesin sızdığı gösterilmedi.

Giderim: oda kimliği ile davet sırrını ayır; süreli, tek kullanımlık davet ve iptal mekanizması ekle. Katılma işlemini transaction/sunucu üzerinden onayla; mevcut üye için erişim kaldırma akışı tasarla.

## SEC-05 — Orta: Oda oluştururken başka kullanıcıya üyelik atanabiliyor

Kanıt: oda kökündeki oluşturma izni yalnız ownerUid == auth.uid arıyor. `members` doğrulaması partnerUid için yalnız tip/uzunluk/farklı UID koşullarını taşıyor. Oluşturma sırasında alt `.write` koşulları üstte verilen izni daraltmaz.

Oda kurucusu bildiği başka bir UID'yi partnerUid olarak başlangıç verisine yerleştirebilir ve başka UID adına profil ekleyebilir. Bu başka mevcut odaları açmaz veya mağdur hesabını ele geçirmez; davet kabulü/üyelik rızası ve oda başlangıcı bütünlüğünü bozar.

Giderim: oluşturma sırasında partnerUid bulunmamasını ve profil anahtarının kurucu UID ile sınırlı olmasını doğrula. Üyeliği ayrı ve yalnız katılan kişinin doğrulanmış işlemiyle ekle.

Kabul testi: kurucunun partnerUid önceden dolu oda oluşturması ve farklı UID profili eklemesi reddedilmeli.

## SEC-06 — Orta: Görünen isimler kimlik doğrulaması sağlamıyor

Kanıt: messages.sender, careLog.actor, activity.text, mood.name ve dailyAnswers.name tip/uzunluk kontrolüne sahip ancak doğrulanmış profile bağlanmıyor.

Bir üye kendi UID'siyle yazarken partnerin ismini kullanabilir. UID sahteciliğine karşı kontroller var, ancak ekrandaki gönderen/aktivite etiketi yanıltılabilir. Profil isimlerinin aynı seçilebilmesi de belirsizliği artırıyor.

Giderim: ekranda yazarı UID → profil eşlemesinden göster; serbest metni kimlik etiketi olarak kullanma. Geçmiş ad korunacaksa sunucu üretimli imzalı/korumalı bir alan kullan. Ayrı avatar ve 'sen/partner' göstergesi ekle.

## SEC-07 — Orta, yapılandırma eksikliği: Tarayıcı savunma başlıkları tanımlı değil

Kanıt: `render.yaml` ve `index.html` içinde CSP, frame-ancestors, X-Content-Type-Options, Referrer-Policy ve Permissions-Policy tanımı yok. Canlı HTTP başlıkları ölçülmedi; platform ekliyor olabilir.

Bu tek başına XSS kanıtı değildir. Bir içerik enjeksiyonu halinde etkiyi sınırlandıran savunma eksiktir; iframe'e alınabiliyorsa clickjacking riski bulunur.

Giderim: önce CSP report-only ile gerçek Firebase/Google/font bağlantılarını ölç, sonra script-src/connect-src/frame-src ve frame-ancestors kısıtlarını uygula. Auth iframe'inin aynı origin çalışmasını koru. `nosniff`, uygun Referrer-Policy, izin politikaları ekle. Auth HTML'deki sabit nonce gerçek rastgele CSP nonce'u değildir; ileride CSP yazarken bunu güvenli nonce sanma. HTTPS/HSTS'yi canlı uçta doğrula.

## SEC-08 — Düşük: Hesap varlığını açıklayan hata mesajları

Kanıt: App Auth hata eşlemelerinde email-already-in-use/user-not-found/wrong-password ve şifre sıfırlama mesajları.

Sağlayıcı bu hata kodlarını döndürüyorsa kullanıcı hesabının varlığı anlaşılabilir. Firebase e-posta enumeration protection ayarı incelenmedi; etkinse bazı yollar zaten gizleniyor olabilir.

Giderim: sağlayıcıdaki enumeration protection'ı doğrula; kullanıcıya genel hata ve sıfırlama yanıtı göster. Kimlik doğrulama kötüye kullanım limitlerini ve e-posta doğrulama politikasını kontrol et.

## SEC-09 — Düşük: Demo verileri ortak cihazda kalıcı

Kanıt: `bizim-data-${room}` localStorage kaydı; çıkışta yalnız oda/kişi seçimi temizleniyor, demo modunda çıkış akışı yok.

Aynı tarayıcı profiline erişen kişi demo notlarını/cevapları okuyabilir. Bu internet üzerinden uzaktan bir veri sızıntısı değildir. Canlı Auth oturumunun kalıcılığı da kullanıcıya açık biçimde sunulmuyor.

Giderim: demo verilerini silme, ortak cihaz/oturum süresi seçimi ve açık kalıcılık bilgisi ekle. Kullanıcı isteği olmadan mevcut verileri silme.

## SEC-10 — Düşük: Service worker önbelleği gereğinden geniş

Kanıt: `public/sw.js` aynı origin'deki her başarılı GET yanıtını önbelleğe alıyor; yalnız tam üç auth helper yolu özel olarak dışarıda. Sorgu parametreli sayfalar ayrı cache anahtarları oluşturabilir.

Şu an Firebase verileri farklı origin'de olduğundan bu yolla sohbetlerin cache edildiği sonucuna varılmadı. Ancak gelecekte aynı origin'e özel API eklendiğinde bu politika hassas yanıtları saklayabilir; çok sayıda farklı URL cache büyümesine neden olabilir.

Giderim: yalnız sürümlenmiş statik varlıklar ve uygulama kabuğu için allowlist; `/__/auth/**` ve tüm API yolları için network-only; boyut/sürüm temizliği.

## Test ve tedarik zinciri notları

- Mevcut kurallar testlerinde cevapların erken okunmasına, sahte bakım/log/ödüle, davet iptaline, baştan atanmış partner üyeliğine ve adet/hız sınırlarına negatif test yok.
- `tests/integration/database.rules.test.mjs` farklı eşzamanlı bakım testinde hâlâ energy=75 bekliyor. Oyun artık joy artırdığı için bu beklenti güncel davranışla tutarsız. Önceki değişiklikte emülatör çalıştırılmadığından bu hata yakalanmamış; güvenlik taramasında tespit edildi.
- CI düşük yetkili `contents: read` kullanıyor ve frozen lockfile kurulumu var. Action referansları tam commit SHA yerine v4 etiketleriyle sabitlenmiş. Bağımlılık audit/secret scan adımı yok.
- `.gitignore` `.env` ve `.env.local` içeriyor fakat bütün `.env.*` türevlerini kapsamıyor. Şu an izlenen tek env dosyası boş `.env.example`.
- Self-hosted Firebase Auth yardımcıları yaklaşık 659 KB minify edilmiş üçüncü taraf kod; kaynak sürümü/hash ve otomatik güncelleme süreci görünmüyor. Tam OAuth protokol denetimi yapılmadı; bir OAuth bypass bulgusu ileri sürülmedi.
- Lockfile Vite 6.4.5 kullanıyor. Resmî GHSA-8g5g-mxqh-grgj kaydı 6.4.4'ü etkilenmiş, 6.4.5'i düzeltilmiş gösteriyor. Bu belirli advisory mevcut sürüme açık olarak yazılmadı. Diğer paketler için genel 'CVE yok' sonucu verilmedi.

## Olumlu kontroller

Oturumsuz ve üye olmayan kullanıcı için genel oda okuması izinli değil. Dolu odaya üçüncü kişinin partner yazması engelleniyor. Mesaj yazarı UID kontrolü ve yalnız kendi notunu düzenleme/silme koşulları mevcut. Çok sayıda alanda tip, uzunluk, aralık ve bilinmeyen alan reddi var. Uygulama kullanıcı metinlerini React ile render ediyor; uygulama kaynaklarında doğrudan dangerouslySetInnerHTML/eval kullanımı gözlenmedi. Bunlar tüm saldırı yollarının elendiği anlamına gelmez.

Firebase web API anahtarı istemci yapılandırmasıdır; görünmesi tek başına sır sızıntısı değildir. Güvenlik kuralları, IAM, API kısıtları ve App Check önemlidir. Service-account özel anahtarı aynı kategoriye girmez.

## Düzeltme sırası ve tamamlanma ölçütü

1. SEC-01 için veri okuma modelini değiştir ve emülatör negatif testleriyle kanıtla.
2. SEC-03 için kota/hız/saklama sınırlarını tasarla; canlı App Check ve faturalandırma alarmlarını doğrula.
3. SEC-02 için güvenilir bakım/ödül işlemi; SEC-04/05 için davet ve üyelik yaşam döngüsü.
4. SEC-06/07/08/09/10 savunmalarını uygula; güvenlik başlıklarını ve OAuth'u gerçek tarayıcıda test et.
5. Java 21 olan ortamda tüm kurallar/E2E testlerini çalıştır; registry erişimi olan ortamda kilitli tüm bağımlılıkları tara; geçmiş sır taraması yap.
6. Yayınlanan kuralları ve HTTP başlıklarını doğrula. Bu adımlar tamamlanmadan 'tam güvenli' veya 'tam sızma testi geçti' sonucu verilmemeli.

## Kaynaklar

- [Firebase RTDB kural mirası](https://firebase.google.com/docs/database/security/core-syntax)
- [RTDB koşulları ve doğrulama](https://firebase.google.com/docs/database/security/rules-conditions)
- [Firebase güvenlik kontrol listesi](https://firebase.google.com/support/guides/security-checklist)
- [Firebase web API anahtarları](https://firebase.google.com/docs/projects/api-keys)
- [Google giriş yönlendirmesi ve self-hosted helper](https://firebase.google.com/docs/auth/web/redirect-best-practices)
- [Vite GHSA-8g5g-mxqh-grgj](https://github.com/vitejs/vite/security/advisories/GHSA-8g5g-mxqh-grgj)

Makine tarafından çıkarılan kural kanıtları: `static-evidence.json`.

## Düzeltme çalışması — 9 Kasım 2026

Bu ek önceki bulgu metinlerini tarihsel kayıt olarak korur. Yerelde uygulananlar:

- Oda kökü okuması kapatıldı. Cevaplar UID bazlı okunuyor; partner cevabı için okuyanın kendi cevabı şart. İstemci gizli koleksiyonu artık indirmiyor.
- Oda oluşturma kullanıcı başına tek kayıtla atomik eşleştirildi; başlangıç partneri ve sahte başlangıç profilleri engellendi. Eski hesaplar için kayıt indeksi otomatik geriye doldurulmaz.
- Katılma isteği 10 dakika geçerli, en fazla 5 bekleyen istek var; sahibi onaylıyor ve partner erişimini kaldırabiliyor. Yeni partner önceki ortak geçmişi görebilir; bu akış yeni bir gizli oda oluşturmanın yerine geçmez.
- Bakımda mevcut değere göre izinli geçiş, server now ile yakın timestamp, cooldown ve lastActor doğrulanıyor. Bakım olay anahtarı action+cooldown ile eşleştirildi; tekrar/sahte kayıt yazımı kısıtlandı. Kozmetik yazma hakkı sunucudaki bakım sayısına bağlı. Mini oyunun gerçek insan tarafından oynandığı doğrulanmıyor; kurallara uygun bakımı otomatikleştirmek hâlâ mümkün.
- Limitler: 500 not, 4000 bakım olayı, 366 cevap günü, 100 hayal. Yeni notlar arasında 2 saniye, cevaplar arasında 20 saat. Sınıra gelince yeni yazım reddedilir; bakım geçmişini otomatik arşivleme henüz yoktur. Bunlar hesap çiftliği/global trafik saldırılarını tek başına önlemez.
- Not/ruh hali/cevap/bakım isimleri profile bağlandı; profil adı değiştirilemiyor. UI not gönderenini UID profilinden gösteriyor. Kullanıcılar aynı görünen adı seçebilir; UID ve Sen/Partner ayrımı önemlidir.
- Hesap hata metinleri genelleştirildi. Demo verilerini silme seçeneği eklendi. Cache statik allowlist'e daraltıldı, auth/API yolları hariç tutuldu. Temel CSP ve diğer HTTP savunma başlıkları yapılandırıldı; script/connect CSP yalnız report-only aşamasındadır.
- Kurallar testleri yeni erişim modeline göre güncellendi; E2E katılım akışı sahip onayına uyarlandı.

Doğrulama: 11 birim testi geçti; üretim derlemesi geçti. Java bulunmadığı için yeni RTDB kuralları emülatörde derlenip çalıştırılamadı. Bu kuralların canlıya yayınlanması, emülatör testleri geçmeden önerilmez. Yerel JSON doğrulaması Firebase kural derleyicisinin yerine geçmez.

Kalan operasyonel işler: emülatör + E2E koşusu, canlı App Check/enumeration protection/API kısıtlarının doğrulanması, bütçe/global kötüye kullanım sınırları, tam bağımlılık/sır geçmişi taraması, CSP report-only gözlemi ve kural+uygulama birlikte yayını. Bu çalışma bunların yapıldığını iddia etmez.
