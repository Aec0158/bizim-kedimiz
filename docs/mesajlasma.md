# Mesajlaşma uygulama raporu

`main` tabanlı `mesajlasma` dalı. Cloud Functions veya Storage gerektiren yeni kod yok; statik Render/PWA istemcisi ve RTDB kullanılır. StartupLoader.jsx, startupProgress.js ve GodotHouse.jsx değiştirilmedi.

## Veri modeli ve erişim

- `rooms/{room}/presence/{uid}`: `{online,lastSeen}`. `.info/connected`, `onDisconnect().set()` ve visibility/pagehide ile güncellenir. Oda üyeleri okur, yalnız kayıt sahibi yazar; `lastSeen` sunucu zamanı olmalıdır. Üst barda partnerin durumu ve son görülme süresi gösterilir. Aynı kullanıcının birden fazla sekmesi için tek presence kaydı kullanılır; sekmeler birbirinin durumunu etkileyebilir.
- `reads/{uid}`: son görünür gelen mesajın zamanı. Yalnız kendi okuma imleci ileri taşınabilir, gelecek zaman yazılamaz. Görünür sohbet ve görünür mesajlar IntersectionObserver ile izlenir. Tüm 500 mevcut mesajın metaverisi sayacı besler; alt rozet 99+, sayfa başlığı ve desteklenen PWA app badge güncellenir. Karşı okuma imleci kendi balonlarında ✓✓ Görüldü üretir.
- `messages/{0..499}`: mevcut metin/sender/senderUid/at alanları, isteğe bağlı `clientId`, `mediaId`, `mediaToken`. Yalnız mesajın sahibi düzenler/siler. Mevcut iki saniyelik sunucu hız sınırı korunur. Mesaj kimliği RTDB'nin dizi olarak döndürdüğü sayısal anahtarlarda da korunur.
- `mediaIndex/{0..17}`: sender, recipient, token, MIME, kodlanmış size, count, once, ready, at; alıcının ilk açışında openedAt. Bu küçük indeks dinlenir, içerik yalnız açarken indirilir. Token, boşaltılıp yeniden kullanılan yuvadaki farklı medyanın eski balondan açılmasını engeller.
- `media/{slot}/chunks/{0..31}`: en fazla 262144 karakterlik data-URL parçaları. Gönderen yalnız hazırlama aşamasında yazar; ready sonrası içerik değiştirilemez. Yalnız üyeler normal içeriği okuyabilir. İndeks MIME, boyut, parça sayısı ve parça indeks/boyut sınırları kurallarda doğrulanır. Kurallar video süresini veya gerçek codec/ikili MIME içeriğini çözümleyemez; bu kontroller istemcidedir.

## Medya sınırları ve ücretsiz kota

Fotoğraf albümün mevcut preparePhoto fonksiyonuyla JPEG'e çevrilir: en uzun kenar 900 piksel (istenen 1280 üst sınırından küçük), en fazla 180000 data-URL karakteri. EXIF yeniden çizimle kaldırılır.

MP4/WebM video en fazla 30 saniye; küçük dosya olduğu gibi kullanılır. 6 MiB üzerindeki dosya destekleyen tarayıcılarda canvas + MediaRecorder ile en fazla 720 piksel/24 FPS, yaklaşık 900 kbit/s video ve 64 kbit/s sesle yeniden kodlanır. Ses captureStream desteğine bağlıdır. Desteklenmeyen tarayıcıda açık hata verilir; büyük/uzun dosya gönderilmiş sayılmaz. Son dosya en fazla 6 MiB, data-URL en fazla 8 MiB kodlanmış karakter olabilir. Kodlama gerçek zamanlıdır, uzun videoda 30 saniyeye kadar beklenebilir.

Sabit 18 yuva × 32 parça × 256 KiB = **144 MiB** (yaklaşık 151 MB) oda başına sert içerik üst sınırı. Base64 yaklaşık %33 ek alan tükettiğinden dosya sınırı istenen yaklaşık 8 MB'den daha muhafazakârdır. Kota rezervasyonu RTDB transaction ile yapılır. Gönderen kendi açılmamış/eski medyasını tek tek veya topluca temizleyebilir. Yarım kalan yükleme yuvaları da bu temizlemeye dahildir. Metin mesajı silmek medyayı otomatik silmez; medya temizleme ayrıca kullanılabilir.

Verilen Spark bütçesi olan 1 GB depolama / 10 GB aylık indirme **proje genelindedir**. Oda kotası toplam proje kullanımını veya aylık indirmeyi garanti etmez: çok oda, tekrar açılan normal videolar veya kötü niyetli üye bütçeyi tüketebilir. İçerik otomatik indirilmez; tek açılışta indirilir, küçük indeks dinlenir. Altı tam oda yaklaşık 864 MiB içerik kullanır; albüm/diğer veri ve JSON için ayrıca pay gerekir. 144 MiB'lik bir odanın yaklaşık 70 kez tümden indirilmesi tek başına yaklaşık 10 GiB eder. Cloud Functions olmadan RTDB kuralları kümülatif aylık indirme kotasını sayamaz; Firebase konsolundan proje kullanımının izlenmesi gerekir.

## Tek görüntüleme ve ekran güvenliği

Gönderen tek görüntülük içerik için RTDB okuma hakkına sahip değildir; kendi seçtiği dosyanın yerel kopyasına zaten sahiptir. Alıcı transaction ile openedAt'ı yalnız bir kez koyabilir. Alıcıya bu işaretten sonra 60 saniyelik indirme penceresi verilir. Pencere içinde parçalara birden fazla HTTP okumasını RTDB kuralları engelleyemez; bu **tek açma talebi** korumasıdır, kriptografik DRM değildir.

Görüntüleyici kapanınca parçalar ve indeks atomik silinir; iki tarafta da Açıldı / silindi görünür. Çevrimdışı silme IndexedDB kuyruğuna alınır. Uygulama çökerse hemen sunucudan fiziksel silme garantisi yoktur: okuma izni 60 saniyede biter ve alıcı yeniden bağlıyken açık kalmış eski kayıtlar temizlenir. Sunucu zamanlayıcısı yoktur. İndirilmiş baytlar, SDK/tarayıcı belleği veya değiştirilmiş istemcideki kopyalar uzaktan geri alınamaz; JS bellek temizliği GC zamanlamasını garanti etmez.

Tek görüntülük canvas yalnız basılı tutarken görünür, bırakınca gizlenir. Alıcı adı ve zaman filigranı canvas'a çizilir. blur, visibilitychange, pagehide, resize ve beforeprint anında canvas karartılır, video durdurulur, kaynak ve React içerik referansları bırakılır. Bağlam menüsü/sürükleme/uzun basma seçimi kapalıdır; yazdırma CSS'i görüntüleyiciyi gizler. Görsel DOM'da img olarak sunulmaz.

Web/PWA işletim sistemi ekran görüntüsünü, harici kayıt uygulamasını veya başka cihaz kamerasını engelleyemez. getDisplayMedia başka sekme/uygulamanın kaydını keşfetme API'si sağlamaz; kullanıcıdan yanıltıcı ekran paylaşım izni istenmez. İstenen dürüst açıklama görüntüleyicide bulunur.

Android projesine SecureMedia Capacitor plugin'i eklendi ve MainActivity'de kayıt edildi. Tek görüntülük açılırken içerik yüklenmeden FLAG_SECURE istenir; kapanırken kaldırılır. Web'de köprü sessizce yok sayılır. Android SDK bu çalışma ortamında bulunmadığından yerel derleme ve gerçek Android ekran kaydı doğrulaması yapılmadı.

## Kuyruk ve doğrulama

IndexedDB outbox oda ve kullanıcıya göre ayrılır; medya dahil bekleyen gönderiler yeniden yüklemede korunur. Sunucu onayı gelmeden kuyruktan kaldırılmaz. clientId belirsiz onaydan sonra yinelenen mesajı önler. Ağ geri gelince ve 15 saniyelik denemelerde tekrar gönderilir; sekme değişiminde sohbet servisi bağlı kalır. Yükleme/indirme yüzdesi, hata ve kuyruk durumu gösterilir. Silme tekrarları token kontrolüyle yeni yuvadaki başka içeriğe uygulanmaz. IndexedDB erişim hatası kullanıcıya bildirilir.

Komutlar PATH'e ~/.local/bin eklenerek Node 24 ile çalıştırıldı. İki frozen-lockfile kurulumu başarılı. Functions paketi kendi Node 22 engine uyarısını verdi; yeni özellikler functions'a bağımlı değildir.

- `node --test tests/*.test.mjs`: 86/86 başarılı.
- `pnpm exec firebase emulators:exec --project bizim-kedimiz --only auth,database,functions "pnpm test:rules"`: 28/28 başarılı; presence, reads, MIME/boyut/parça sınırı ve tek görüntüleme/silme dahil.
- `pnpm build`: başarılı; mevcut büyük bundle ve statik/dinamik import uyarıları var.
- `playwright.chat.config.mjs`: 4187 portu ve .chat-dist klasörü, diğer worktree'nin 4173 portundan bağımsız. Test ffmpeg ile küçük WebM üretir, 412×915 iki ayrı bağlamda eşleşme/presence, okunmamış rozet/başlık, Görüldü, fotoğraf/video açma ve tek görüntüleme→iki tarafta silinme kontrolü yapar. Sunucudaki parça silinmesi ayrıca REST üzerinden kontrol edilir; çevrimdışı kuyruk sekme değiştirildikten sonra tekrar bağlanarak doğrulanır.

Ekran görüntüleri `test-results/mesaj-{presence,unread,photo,video,once,deleted}.png` altındadır. test-results gitignore kapsamında yerel doğrulama çıktısıdır.

Son uçtan uca koşu: **1/1 başarılı (43,1 saniye)**; çevrimdışı kuyruk ve sekme değiştirdikten sonra otomatik gönderim dahil. Native Android ve tarayıcılar arası yeniden kodlama matrisi bu koşunun kapsamı dışındadır.

## Mesajlaşma cila

Normal fotoğraf/video balonları küçük resim için içeriği indirir; video ilk kare, oynat işareti ve yerel metadata süresini gösterir. İndirme sırasında kartta yüzde bulunur. Normal görüntüleyicide fotoğraf sığdır/yakınlaştır ve video yerel oynatıcı kontrolleri vardır. Tek görüntülük içerik küçük resim için indirilmez; kilitli kart ve gönderici açılma durumu gösterilir. Bu sunum değişikliği normal medya için önceki yalnız dokununca indirme davranışını değiştirir ve kota tüketimini artırabilir.

Presence partnerin profil adını kullanır; partner yoksa üst bar göstergesi yoktur. Sohbet kendi/gelen balon renkleri, gün ayırıcıları ve visualViewport yüksekliğine uyan giriş bölümü kullanır. Gerçek cihaz klavyesi ayrıca kontrol edilmelidir.

Paralel geliştirmede izolasyon: `firebase.chat.json` Auth 9196, RTDB 9197 ve Functions 5196 portlarını; `playwright.chat.config.mjs` 4196 preview portunu kullanır. Çalıştırma: `FUNCTIONS_EMULATOR_HOST=127.0.0.1:5196 pnpm exec firebase emulators:exec --config firebase.chat.json --project bizim-kedimiz --only auth,database,functions "pnpm test:rules && pnpm exec playwright test --config playwright.chat.config.mjs"`. Varsayılan uygulama emülatör portları korunmuştur; sadece test yapılandırması Vite port değişkenlerini verir.

Son cila doğrulaması: 86/86 birim testi, 28/28 kural testi ve Pamuk/Gece iki kullanıcılı Playwright 2/2 geçti (1,7 dk). Üretim derlemesi başarılı; mevcut bundle boyutu ve karışık statik/dinamik import uyarıları sürüyor. 412×915 yedi durum ve 360×915 sohbet/presence için toplam 18 PNG üretildi ve görsel olarak kontrol edildi. Gerçek mobil klavye ve native Android bu çalışmada doğrulanmadı.

## DM düzeni (2026-11-24)

Sohbet artık tek partner başlığı, aktiflik durumu, gruplu yuvarlak balonlar ve alt yazma çubuğu kullanır. Ana uygulamanın üst çubuğu sohbet açıkken gizlenir; alt gezinme korunur. Mesaj listesi kendi içinde kayar ve visualViewport değişiminde yazma alanına yer bırakır. Geri düğmesi eve döner; bilgi alanı ve medya görüntüleyicisi uygulamanın geri katmanıyla kapanır.

Kamera, galeri ve kısa video seçimi aynı yazma çubuğundadır. Çok satırlı metin desteklenir (mevcut 300 karakter sınırı korunur); masaüstünde Enter gönderir, Shift+Enter yeni satır açar. Telefon klavyesinde Enter yeni satırdır. Son kendi mesajında okuma durumu gösterilir. Medya alanı bilgileri başlıktaki bilgi düğmesine taşındı; kendi mesajında basılı tutma / üç nokta düzenleme ve silmeyi açar.

Gönderim kuyruğuna yazma başarısızsa metin ve seçilen ek korunur. Gönderim sırasında düğmeye tekrar basılması aynı taslağı iki kez kuyruğa eklemez. Fotoğraf/video ile gönderilen metin artık medya altında görünür. Yeni veritabanı alanı veya kural değişikliği yoktur; sesli arama ve yeni tepki/veri özellikleri eklenmedi. Fiziksel cihaz klavye testi ayrıca gerekir.

Doğrulama: 161 birim testi, iki kullanıcılı Pamuk/Gece mesaj-medya testleri (2/2), dar ekran mesaj menüsü ve DM yazma/taslak/medya hatası senaryoları geçti. Son gruplama değişikliğinden sonra DM senaryosu tekrar geçti. Üretim derlemesi başarılı; açık/gece ekran görüntüleri incelendi. Klavye yüksekliği daraltılmış tarayıcıyla denendi; fiziksel telefon testi yapılmadı.
