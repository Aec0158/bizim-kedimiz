# Elmas ve Pass: ödeme mimarisi

## Ürünler (tek kaynak: `src/billingCatalog.js`)

| Ürün | Fiyat | İçerik |
|---|---|---|
| 100 Elmas | ₺29,99 | 100 Elmas |
| 550 Elmas | ₺149,99 | 550 Elmas (+%10 bonus etiketi) |
| 1200 Elmas | ₺299,99 | 1200 Elmas (en avantajlı) |
| Cat Pass | ₺49,99 | 30 gün, yalnızca alan kişiye: her gün +30 Pati Parası, Altın Tekir tüyü, Altın Çıngırak, Cat Pass rozeti |
| Premium Pass | ₺99,99 | 30 gün, odadaki iki partnere: Cat Pass'in hepsi + her gün +5 Elmas, Elmas Desen duvar kâğıdı, Premium rozeti |

Elmas → Pati Parası takası: 10 → 100, 50 → 550, 100 → 1200.
Pass otomatik yenilenmez. Etkin Pass varken yalnızca Cat → Premium yükseltmesi yapılabilir (yeni 30 gün başlar).

## Veri modeli: `rooms/{room}/elmas`

```
meta:   {count, diamonds, coins}          // sayaçlar: defter satır sayısı, elmas bakiyesi, kazanılan Pati Parası
ledger: {n: {kind, product, diamonds, coins, by, at, source}}   // sıralı, yalnızca eklenir
pass:   {uid: {tier, by, from, n}}        // geçerlilik = from + 30 gün (from sunucu zamanıdır)
claims: {istanbulGünü: {uid: {tier, n, at}}}
```

`kind`: `pack` (elmas paketi), `exchange` (takas), `pass` (Pass alımı), `daily` (günlük ödül).
Pati Parası bakiyesi = mevcut kazanç + `meta.coins` − mağaza harcaması (`src/shopModel.js`).
`until` saklanmaz: istemci `serverTimestamp` + 30 günü kesin hesaplayamaz; kurallar `from + 30 gün > now` ile denetler.

## Kurallar (`node scripts/shop-rules.mjs` ile üretilir)

- Her işlem `ledger/{count}` satırını ve `meta`'yı birlikte yazar; `meta.diamonds` ve `meta.coins` tam olarak o satırın değişimi kadar değişir.
- Satır yalnızca katalogdaki (`LEDGER_ENTRIES`) kind/ürün/miktar/kaynak birleşimlerinden biri olabilir; takas tam paket elmasını düşer, tam paket Pati Parasını ekler.
- `meta.diamonds >= 0`: bakiyeden büyük takas reddedilir.
- Defter ve günlük kayıtlar silinemez, değiştirilemez; oda önceden doldurulmuş `elmas` ile kurulamaz.
- Pass: yalnızca kendi adına, `from == now`, aynı güncellemede eşleşen `pass` defter satırıyla; etkin Pass varken yalnızca Cat → Premium.
- Günlük ödül: İstanbul günü başına kullanıcı başına bir kez, yalnızca etkin Pass ile; Premium satırı (+5 Elmas) odada etkin Premium Pass ister.
- Altın Tekir / Altın Çıngırak etkin Pass ile, Elmas Desen duvar kâğıdı odada etkin Premium ile seçilir. Süre bitince takılı olan kalır ama yeniden seçilemez (duvar kâğıdı odada kalabilir).

## Şu anki güvenlik sınırı (TEST MODU)

`VITE_BILLING_MODE` varsayılan olarak `test`'tir (`off` satışı kapatır). Test modunda
"Test modu — gerçek ödeme alınmaz" onayından sonra **istemci** `pack` ve `pass` satırlarını kendisi yazar.
Yani kurnaz bir kullanıcı tarayıcı konsolundan kendine elmas ve Pass verebilir. Kurallar yalnızca
tutarlılığı (doğru miktarlar, eksiye düşmeme, günde bir ödül) korur, ödemenin gerçekten yapıldığını bilemez.
Bu, gerçek ödeme bağlanana kadar kabul edilebilir; gerçek parayla satışa açmadan önce aşağıdakiler şarttır.

Not: Pati Parası kazancı da istemcide hesaplanır (Spark planında Cloud Function yok), yani mağaza
ekonomisi zaten istemciye güvenir. Elmas da test modunda aynı düzeydedir.

## Gerçek moda geçiş

1. Güvenilir sunucu gerekir: Firebase Blaze + Cloud Function **veya** RevenueCat webhook'u alan bir sunucu (ör. Render'daki `server/`).
2. Android: `src/billing/playProvider.js` (RevenueCat Capacitor SDK veya Google Play Billing). Web: `src/billing/webProvider.js` (iyzico/PayTR, ödeme oturumu sunucuda açılır, fiyat sunucuda katalogdan alınır).
3. Makbuz/ödeme bildirimi sunucuda doğrulanır; sunucu Admin SDK ile `ledger/{n}` (`source: 'play'|'web'`), `meta` ve gerekirse `pass/{uid}` yazar. Admin SDK kuralları atlar.
4. `scripts/shop-rules.mjs` içinde `LEDGER_ENTRIES`'teki `pack` ve `pass` satırları istemciye kapatılır (ör. kaynak `test` kaldırılır); istemci yalnızca `exchange` ve `daily` yazabilir.
5. `src/billing.js` içinde mod `play`/`web` için ilgili sağlayıcı seçilir; `purchase()` `pending` döner ve arayüz veritabanındaki değişikliği bekler.
6. Kural testlerine "istemci `pack` yazamaz" testi eklenir.

## Premium kedi koleksiyonları (tek kaynak: `src/catCollections.js`)

| Ürün | Fiyat | İçerik |
|---|---|---|
| Özel Kedi Koleksiyonu (`premium_special_collection`) | ₺79,99 | 6 kedi (Van ve Ankara yalnızca burada) |
| Osmanlı Tarihi Koleksiyonu (`premium_ottoman_collection`) | ₺149,99 | 13 stilize kedi |

Fiyatlar `CAT_COLLECTIONS[].price` (kuruş) ile yapılandırılır; değiştirince `node scripts/shop-rules.mjs` çalıştır.

### Tek kedi satışı

Her premium kedi tek başına da satılır (ürün türü `cat`, ürün kimliği = kedi kimliği, ör. `cat_ottoman_captain`).

| Koleksiyon | Tek kedi fiyatı | Tek tek toplam | Paket | Paketle tasarruf |
|---|---|---|---|---|
| Özel (6 kedi) | ₺19,99 | ₺119,94 | ₺79,99 | ₺39,95 |
| Osmanlı (13 kedi) | ₺14,99 | ₺194,87 | ₺149,99 | ₺44,88 |

Tek fiyat koleksiyon düzeyinde `CAT_COLLECTIONS[].catPrice` ile verilir; bir kedi kendi `price` alanıyla bunu ezebilir
(`catPrice(id)`). Sahiplik odadadır ve iki partnere de geçer: bir kedi, koleksiyonu alınmışsa **ya da** tek başına
alınmışsa (`elmas/cats/{kediId}`) sahiplidir. Arayüz her iki durumda da "Sahip Olundu" der; Kedilerim tek alınmış
kedileri de listeler ("tek alındı").

**Çift ücret yok (seçilen yaklaşım: kurallarda birebir tablo fiyatı).**
- Koleksiyonu alınmış ya da zaten tek alınmış kedi yeniden alınamaz (kural: `cats/{id}` yalnızca yoksa ve koleksiyonu odada yoksa yazılır).
- Kalan paketin fiyatı `PACK_PRICES[koleksiyon][kalan]` tablosundan gelir (`src/catCollections.js`, `remainingPackPrice`):
  `ceil(paket × kalan / toplam)` kuruş, "…99" ile biten en yakın üst fiyata yuvarlanır; kalan kedileri tek tek
  almaktan pahalıysa onların toplamı kullanılır (tek fiyatlar kediye göre farklıysa tavan en ucuz `kalan` kedinin
  toplamıdır, böylece hiçbir kombinasyonda tek tek toplamı aşmaz). Kalan 0 = tamamlandı, satılmaz. Paket asla ücretsiz olmaz.

| Kalan kedi | Özel (6, tek ₺19,99) | Osmanlı (13, tek ₺14,99) |
|---|---|---|
| 13 | — | ₺149,99 |
| 12 | — | ₺138,99 |
| 11 | — | ₺126,99 |
| 10 | — | ₺115,99 |
| 9 | — | ₺103,99 |
| 8 | — | ₺92,99 |
| 7 | — | ₺80,99 |
| 6 | ₺79,99 | ₺69,99 |
| 5 | ₺66,99 | ₺57,99 |
| 4 | ₺53,99 | ₺46,99 |
| 3 | ₺40,99 | ₺34,99 |
| 2 | ₺26,99 | ₺23,99 |
| 1 | ₺13,99 | ₺11,99 |
| 0 | tamamlandı | tamamlandı |

- Kural, odada o koleksiyondan tek alınmış kedileri sayar (`(cats/x var ? 1 : 0) + …`) ve sayıyı iç içe koşullarla
  tablodaki değere eşler; `collection` satırının `price` alanı tam bu değer olmalıdır. Hesap yazımdan **önceki**
  durumdan (`root`) yapılır; her alım defterin sıradaki satırını (`ledger/{count}`) aldığından aynı anda iki alım
  işlenemez, yani fiyat bayat olamaz. Tablo değişirse `node scripts/shop-rules.mjs` çalıştırılır.
- Bir koleksiyonun bütün kedileri tek tek alınmışsa paket tamamlanmış sayılır: "Sahip Olundu" gösterilir, kural da paketi reddeder.

Arayüz: kilitli her kedi kartında "Satın al · ₺19,99" (onayda test etiketi), koleksiyon kartında paket fiyatı,
"Tek tek: ₺119,94 · Paketle tasarruf ₺39,95" ve tek alım sonrası "Kalan N kedi · ₺… (tek tek ₺…)" ile "Kalan N kediyi al · ₺…".

Ürün türü `collection`; Elmas paketleriyle aynı `createBilling` sağlayıcısından ve aynı test modundan geçer.
Onay penceresi "Test satın alma — gerçek para çekilmez" der. Sağlayıcı `granted` dönmeden (yani hak yazılıp
kurallar kabul etmeden) arayüz başarı göstermez; sahiplik her zaman veritabanından okunur.

Kediler yalnızca kozmetiktir: açlık, Pati Parası ve oyunları etkilemez.

### Veri modeli

```
rooms/{room}/elmas/ledger/{n}:      {kind:'collection', product:<koleksiyon>, diamonds:0, coins:0, price:<kuruş>, by, at, source:'test'}
rooms/{room}/elmas/collections/{id}: {by, at, n}     // oda düzeyi: iki partner paylaşır; her koleksiyon bir kez
rooms/{room}/elmas/ledger/{n}:      {kind:'cat', product:<kediId>, diamonds:0, coins:0, price:<tek fiyat>, by, at, source:'test'}
rooms/{room}/elmas/cats/{kediId}:    {by, at, n}     // tek kedi alımı; oda düzeyi, bir kez
rooms/{room}/pet/character:          'misket' | kedi kimliği   (+ characterBy = uid, characterAt = sunucu zamanı)
rooms/{room}/catNames/{kediId}:      özel görünen ad (1–24 karakter, < > yok); kimlik değişmez. Misket'in adı pet/name'de kalır (18).
```

### Kurallar (üretilir)

- `cat` satırı kedinin katalog tek fiyatına, `collection` satırı `PACK_PRICES` tablosundaki kalan-paket fiyatına birebir eşit `price` taşımalı; diğer satırlarda `price` olamaz.
- `cats/{id}`: yalnızca bilinen premium kedi, yalnızca yoksa ve koleksiyonu odada yoksa, aynı güncellemedeki `cat` satırıyla eşleşmeli; silinemez.
- `collections/{id}` yalnızca yoksa yazılır (ikinci alım reddedilir), aynı güncellemedeki `collection` satırıyla eşleşmeli, silinemez/değiştirilemez; defter yalnızca eklenir.
- `pet/character`: `misket`, koleksiyonu odada alınmış bir kedi ya da tek alınmış bir kedi. Denetim `.validate`'te olduğundan bakım yazımı (tüm pet düğümü) kilitli kediyi sokamaz; bakım yazımı seçili kediyi değiştiremez. Değişiklik `characterBy == auth.uid` ve `characterAt == now` ile damgalanır.
- `catNames/{id}`: yalnızca üyeler, yalnızca odanın sahip olduğu (paketle ya da tek) premium kedi; oda bu düğümlerle önceden doldurulamaz.

### Kedi değiştirme kararı

İki partner de kediyi değiştirebilir (tüy/aksesuar değişikliği gibi). Değişiklik canlı eşitlenir; partner
"Eda kediyi Sakura yaptı" bildirimini görür (son 2 dakikadaki, partnerden gelen değişiklik; yeniden yüklemede tekrarlanmaz).
Bakım değerleri, dekor ve ilerleme pet düğümünde kalır; eski kedi silinmez, Kedilerim'de bekler. "Evde dene" yalnızca
bu cihazda ~20 sn gösterir, hiçbir şey yazmaz.

### Gerçek ödeme için eksikler

Test modunda `collection` defter satırını ve `collections/{id}` hakkını **istemci** yazar; yani konsoldan kendine
koleksiyon verebilir. Gerçek satıştan önce: makbuz/ödeme sunucuda (Blaze Cloud Function veya RevenueCat webhook)
doğrulanmalı, sunucu Admin SDK ile `ledger/{n}` (`source:'play'|'web'`) ve `collections/{id}` yazmalı; ardından
`scripts/shop-rules.mjs` içinde `collection` satırlarının ve `collections` düğümünün istemci yazımı kapatılmalı
(`'.write': false`) ve "istemci koleksiyon yazamaz" kural testi eklenmeli. Play Console'da iki koleksiyon
non-consumable ürün olarak açılmalı.

### Tek kediler için gerçek ödeme notları

- Play Console'da her premium kedi **ayrı bir non-consumable ürün** olarak açılır (ürün kimliği = kedi kimliği,
  ör. `cat_ottoman_captain`), iki koleksiyon da ayrı non-consumable ürün olarak kalır. Toplam 21 ürün.
- Play'de bir ürünün fiyatı sabittir; kalan paketler bu yüzden tablodaki her satır için ayrı bir non-consumable
  SKU olarak açılır (ör. `premium_ottoman_collection_r12`; Özel için 5, Osmanlı için 12 ek SKU). Fiyatlar zaten
  "…99" ile bittiği ve hiçbiri ücretsiz olmadığı için mağaza fiyat basamaklarına uyar. Sunucu, odadaki tek alım
  sayısına göre doğru SKU'yu seçer ve makbuzdaki ürünün bu sayıyla eşleştiğini doğrular (eşleşmezse hak yazmaz).
- Sunucu doğrulaması: makbuz (Play `purchaseToken`) sunucuda Google Play Developer API ile doğrulanır, ürün kimliği
  ve odanın o anki sahipliği (paket/tek) sunucuda katalogdan kontrol edilir, ardından Admin SDK ile `ledger/{n}`
  (`kind:'cat'`, `source:'play'`, katalog fiyatı) ve `elmas/cats/{kediId}` tek bir çok yollu güncellemede yazılır.
  Zaten sahip olunan kedi için gelen makbuz hak yazmaz, iade/destek kaydı oluşturur. Satın alma onaylanır (acknowledge)
  ancak hak yazıldıktan sonra.
- Gerçek moda geçerken `cat` satırlarının ve `cats` düğümünün istemci yazımı kapatılır (`'.write': false` / `source:'test'`
  kaldırılır) ve "istemci tek kedi yazamaz" kural testi eklenir. Seçim ve ad kuralları değişmez (sahipliği okurlar).
