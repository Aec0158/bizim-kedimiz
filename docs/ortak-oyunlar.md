# Birlikte oyunlar

`ortak-oyunlar`, main tabanlı bağımsız worktree. Yeni Cloud Function, push, merge veya deploy yok. Presence ve Notlar değiştirilmez. App.jsx'e yalnız import ve global bileşen bağlantısı eklenir.

## Veri modeli ve doğruluk

`rooms/{room}/live/{pushId}`:

- `kind`: xox / tower / yarn; `host`, `guest`: oda üyesi UID'leri; `seed`: 0–999999.
- `createdAt`: sunucu zamanı. `startedAt`: yalnız davet edilenin bir kez yazabildiği sunucu zamanı. Katılım 120 saniye sonra kurallarca reddedilir.
- `moves/{index}`: değiştirilemez hamle günlüğü. `uid`, `at`; XOX için `cell`, `ended`; kule için `x`, `left`, `width`, `ended`. Yarışta anahtar 500 ms hedef dilimidir.
- `closed: {uid, at}`: ret/terk; tekrar açılamaz.
- `connections/{uid}: true`: yalnız kendi oyuncusu yazar; onDisconnect remove. Yeniden bağlanırken önce disconnect kancası kurulur, sonra true yazılır.
- `reactions/{uid}: {emoji,at}`: üç izinli emoji, 700 ms yazma aralığı.

Bekleniyor/oynanıyor/bitti, sıra, skor, son etkinlik (son hamlenin `at` değeri veya başlangıç/oluşturma zamanı) günlükten türetilir. İstemcinin değiştirebileceği ikinci bir skor/tahta/durum kopyası tutulmaz. Dinleyici son 12 oturumu alır; yeniden açılan oyun aynı günlüğü oynatır. Küçült bağlantıyı kapatır, oyunu bitirmez; katalogdan Devam et kullanılabilir. Terk et iki tarafta oyunu kapatır. Süresi dolmuş davetler arayüzden düşer, sunucusuz olduğundan fiziksel silme görevi yoktur.

`rooms/{room}/liveRecords/{uid}: {session,score}` kule rekorudur. Her iki oyuncunun rekorunu herhangi bir oda üyesi kaydedebilir; kurallar belirtilen bitmiş kule günlüğünden puanı yeniden hesaplar, daha yüksek olmayan değeri reddeder. Yıldız/XP eklenmez; rövanş ödül çoğaltmaz.

Kurallar yalnız oda üyelerine okumayı ve oturum oyuncularına hamleyi açar. XOX'ta dolu kare, sıra, kazanma/beraberlik; kulede sıra, geometrik kesişim ve bitiş; yarışta sunucunun mevcut 500 ms aralığı denetlenir. Her hedef/hamle `runTransaction(..., applyLocally:false)` ile ilk geçerli yazana verilir. İki eşzamanlı işlem aynı puanı iki kez üretemez. Tanınmayan alanlar ve sahte oyuncu/tarih reddedilir. `scripts/live-rules.mjs` sadece live/liveRecords ve ilk oda oluşturma korumasını üretir; presence/notlar kurallarına dokunmaz.

## Oyunlar ve senkron

- Pati XOX: 3×3, sırayla, kazanma ve beraberlik, rövanş.
- Ortak Kule: mevcut `overlapBlock` kesişim mekaniği ve Blender `stack_block_rose.glb` modeli. İki oyuncu sırayla bırakır; kesilen blok sonraki tabandır. Tam kaçırmada veya 20 başarılı denemede biter. Tek oyunculu sürümdeki büyüme bonusu uygulanmaz; doğrulanabilir daralan ortak kule kullanılır.
- Yumak Yarışı: aynı seed + 500 ms slotundan iki cihaz aynı konumu hesaplar. 20 saniye/40 hedef; hedefi sunucuya ilk ulaştıran 1 puan alır. Ağ gecikmesi sonucu etkiler; istemcinin önce dokunduğunu ispatlayan güvenilir sunucu fiziği yoktur.

Yazılan tarihler ServerValue.TIMESTAMP (`serverTimestamp()`); çizim saati `.info/serverTimeOffset + Date.now()`. Her kare RTDB'ye yazılmaz. Geciken yarış hamlesi sonraki dilime taşınmaz, kurallar reddeder. Sunucusuz çözüm otomatik tıklayan değiştirilmiş istemciyi ayırt edemez; fiziksel dokunmayı kanıtlama iddiası yoktur. Kulede konum sınırları ve kesişim doğrulanır; animasyonu gerçekten izlediği kanıtlanamaz.

Beş temanın card/page/text/line/accent tokenları kullanılır. 44 px üzeri dokunma alanları, oyuncu baş harfi avatarları, bağlantı ve sıra metinleri, modal klavye odağı, geri/Escape/küçült, reduced-motion kuralları bulunur. Firebase'siz demo, ortak oda gerektiğini açıklar; BroadcastChannel taklidi eklenmedi.

## Spark bütçesi

Resmî limitler: 100 eşzamanlı bağlantı, 1 GB veri, aylık 10 GB indirme. Kaynaklar: https://firebase.google.com/docs/database/usage/limits ve https://firebase.google.com/docs/database/usage/billing (17 Kasım 2026).

İki telefon yaklaşık iki mevcut SDK bağlantısı kullanır; her dinleyici yeni bağlantı açmaz. XOX en fazla 9, kule 20, yarış 40 hamle yazar. Katılım/bağlantı/reaksiyon/rekor dahil tipik tur yaklaşık 15–60 küçük yazma; yarış hedefi başına yaklaşık 70–120 bayt ham veri, toplam oturum yaklaşık 4–7 KB. İki istemciye delta yayın ve protokol/TLS/transaction ekleriyle tahmini 20–100 KB/tur bütçe ayrılabilir; ölçülmüş ağ faturası değildir. Son 12 oturumun ilk yüklemesi ayrıca yaklaşık 10–80 KB/cihaz olabilir. Günde 100 tur için kabaca 60–300 MB/ay oyun trafiği ve 12–21 MB/ay yeni oturum verisi; diğer uygulama trafiği hariç. Sonsuz günlük büyümesini engelleyen otomatik temizlik yoktur; uzun vadede arşiv/temizlik gerekir. Dinleyicinin 12 kayıtla sınırlanması depodaki eski veriyi silmez. Konsoldaki gerçek kullanım izlenmelidir.

## Doğrulama

Komutlar ve sonuçlar son bölümde güncellenir. E2E yapılandırması `playwright.live.config.mjs`: port 4190, reuseExistingServer:false, ayrı build dizini; iki ayrı 412×915 tarayıcı bağlamı.

Doğrulanan sonuçlar:

- `CI=true pnpm install --frozen-lockfile` ve functions karşılığı başarılı. Functions paketi node22 isterken kullanılan node24 uyarısı mevcut; yeni işlev eklenmedi.
- `pnpm test:unit`: 90/90 (5 yeni oyun mantığı testi dahil).
- `pnpm exec firebase emulators:exec --project bizim-kedimiz --only auth,database,functions "pnpm test:rules"`: 25 mevcut + ilk 5 live testi, 30/30 başarılı.
- İlave yarış transaction ve ortak rekor testleriyle son live paketi 7/7 başarılı. Son kontrol, paralel ajandan ayrılan `firebase.live.json` üzerinde Auth9199/RTDB9100/Functions5101 kullanır: `pnpm exec firebase emulators:exec --config firebase.live.json --project bizim-kedimiz --only auth,database,functions "LIVE_DATABASE_PORT=9100 node --test tests/integration/live.rules.test.mjs && pnpm exec playwright test --config playwright.live.config.mjs"`.
- `pnpm build`: başarılı; mevcut büyük bundle ve statik/dinamik Firebase import uyarıları var.
- Playwright iki bağlam/iki hesap: 1/1 uçtan uca senaryo başarılı. Global davet ev sekmesindeyken alınır; XOX kazanma, offline/online, rövanş/ret, kule bitişi ve yarışın 20 saniyede bitişi denenir; tarayıcı pageerror yok.

Ekran görüntüleri `test-results/ortak-{xox,kule,yumak}-oyun-{ahmet,eda}.png` (tek telefon 412×915), `test-results/ortak-{xox,kule,yumak}-{ahmet,eda}.png` (sonuçlar) ve yan yana `test-results/ortak-{xox,kule,yumak}.png` (824×915). Bu dizin projenin mevcut gitignore kuralıyla yerel test çıktısıdır.

Bilinen sınırlar: Firefox/WebKit ve gerçek fiziksel cihaz çalıştırılmadı; reduced-motion/tema desteği CSS tokenlarına dayanır, bu yeni senaryoda beş temanın her biri için ayrı görsel regresyon yoktur. Auth/RTDB emülatör portları artık isteğe bağlı VITE_AUTH_EMULATOR_PORT/VITE_DATABASE_EMULATOR_PORT değişkenleriyle seçilir; varsayılanlar değişmedi. Üretim Spark yolunda oyunlar yalnız Auth + RTDB kullanır.
