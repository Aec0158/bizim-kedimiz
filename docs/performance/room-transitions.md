# Hızlı oda geçişi ölçüm raporu

Dal: `hizli-oda-gecisi`, başlangıç: `main`. 17 Kasım 2026.

## Yöntem

Gerçek üretim React derlemesi + Godot web paketi, Playwright, sistem Chromium 156 (grafik hızlandırması açık, headed), 412×915 CSS piksel, DPR 2.6, dokunmatik, CDP CPU 4× yavaşlatma. Yerel demo verisi kullanıldı; Firebase ağ/sunucu süresi bu render ölçümüne dahil değil. Her koşuda yeni tarayıcı bağlamı ve motor açılışı; motorun ilk Salon çizimi tamamlandıktan sonra aynı sırada sekiz gerçek düğme tıklaması. İlk üç yan oda ziyareti soğuk sahne, Salon dönüşleri önbellekli. Tek karşılaştırmalı koşu; fiziksel telefon garantisi veya p95 sonucu değildir.

Başlangıç DOM `click` olayıdır (Playwright locator beklemesi hariç); bitiş Godot `RenderingServer.frame_post_draw` sonrasındaki `sceneReady` mesajının parent tarafından alınmasıdır. Bakımda onaylanan mama değişiminin ek çizimi de dahil. Giriş yürüyüşü çizimle paralel ilerler; ayrıca `idle` olayları ham kayıtlarda bulunur. WebGL yazılımsal renderer ile ilk deneme ciddi GPU duraklamaları nedeniyle karşılaştırmaya alınmadı.

## Toplamlar (ms)

| Senaryo | Önce | Sonra |
|---|---:|---:|
| Yatak Odası | 2406 | 1045 |
| Salon (Yatak Odası dönüşü) | 647 | 172 |
| Mutfak | 2261 | 934 |
| Salon (Mutfak dönüşü) | 1267 | 160 |
| Banyo | 1811 | 952 |
| Salon (Banyo dönüşü) | 1215 | 167 |
| Besle | 1929 | 325 |
| Uyut | 4170 | 353 |

## Aşamalar (ms, önce → sonra)

İlk altı düğme için ayrık toplamlar. Girdi: tıklamadan ilk davranış güncellemesine; yürüyüş: `exit` → `waiting`; React: çıkış bitti → yeni başlık; köprü: yeni başlık → iframe'in ilk hedef-oda paketini alması; kurulum: Godot `buildMs` (model/resource yükleme ve instantiate dahil); kalan: iframe alımı → çizim bildirimi eksi kurulum. Son sütun Godot frame sırası, ilk GPU çizimi/shader işlemleri ve dönüş postMessage kuyruğunu birlikte içerir. Köprü sütunu React render sonrası 30 Hz gönderim beklemesini de kapsar; saf postMessage maliyeti diye yorumlanmamalıdır. Model yükleme ayrı sayaçla ölçülmedi.

| Senaryo | Girdi | Çıkış yürüyüşü | React | Köprü/gönderim | Godot kurulum | Kalan çizim/kuyruk |
|---|---:|---:|---:|---:|---:|---:|
| Yatak Odası | 16 → 32 | 1590 → 0 | 26 → 38 | 33 → 76 | 145 → 256 | 596 → 643 |
| Salon | 17 → 28 | 513 → 0 | 20 → 26 | 32 → 53 | 12 → 11 | 52 → 54 |
| Mutfak | 21 → 5 | 1352 → 0 | 32 → 76 | 74 → 97 | 154 → 114 | 628 → 642 |
| Salon | 37 → 13 | 494 → 0 | 40 → 42 | 641 → 34 | 2 → 12 | 53 → 59 |
| Banyo | 35 → 1 | 900 → 0 | 46 → 32 | 41 → 107 | 118 → 204 | 671 → 608 |
| Salon | 34 → 38 | 498 → 0 | 38 → 20 | 36 → 54 | 7 → 11 | 602 → 44 |

Hızlı bakımın çok aşamalı akışı:

- **Besle**: 1929 → 325 ms.
  - Önce: feed paketi 793 ms; feed çizildi 833 ms (kurulum 6 ms, cache=True, incremental=False); feed çizildi 1929 ms (kurulum 136.2 ms, cache=False, incremental=False).
  - Sonra: feed paketi 153 ms; feed çizildi 188 ms (kurulum 5.8 ms, cache=True, incremental=False); feed çizildi 325 ms (kurulum 23.5 ms, cache=False, incremental=True).
- **Uyut**: 4170 → 353 ms.
  - Önce: home paketi 798 ms; home çizildi 2114 ms (kurulum 157.6 ms, cache=False, incremental=False); sleep paketi 3506 ms; sleep çizildi 4170 ms (kurulum 107.7 ms, cache=False, incremental=False).
  - Sonra: home paketi 117 ms; home çizildi 170 ms (kurulum 24.5 ms, cache=True, incremental=False); sleep paketi 308 ms; sleep çizildi 353 ms (kurulum 6 ms, cache=True, incremental=False).

## Bulgular ve değişiklikler

- `src/catBehavior.js:14`: kapı yürüyüşünde çıkış bütçesi 1.35 → 0.18 sn, giriş 0.55 → 0.12 sn. Uzun güvenli rotalar için hız üst sınırı kaldırıldı. `navigate` komutu alt düğmelerde çıkış yürüyüşünü atlar, aynı kediyi yeni odanın kapısından sokar. Sahnedeki kapıya dokunmak hâlâ önce yürütür. Eşya çarpışmaları, düzenleme kilidi ve bakımın yolculuk sonrasına bırakılması korunur.
- `src/HouseScene.jsx:28`, `:51`: travelRequest ve alt düğmeler `navigate` kullanır; geçiş durumu render bileşenine iletilir. Yeni durum metni anlık geri bildirim verir. Yan odadan hızlı bakım hâlâ Salon üzerinden ilerler.
- `src/GodotHouse.jsx:27`: önizleme ekran görüntüsü alma geçiş sırasında ertelenir, yeni komut eski zamanlayıcıyı iptal eder. Piksel okuma/encode işi geçişle yarışmaz.
- `godot/integrated.gd:35`, `:459`: bakım değişiminde tüm sahneyi kurmak yerine yalnız mama/su/kum nesnesi güncellenir. Önbellek açıklaması saklanır, bakım değişse bile aynı geometri ve kedi görünümüyle eski root yeniden kullanılır. Look/layout/pet görünümü değiştiğinde tam kurulum devam eder.
- `src/App.jsx:780` bakım eylemi varış sonrası onaylanmaya devam eder; bu dosyaya değişiklik gerekmedi.
- `src/useScreenTransition.js:5`: oda kimliğine bağlı değil; oda düğmesinde 230 ms animasyon/bekleme eklemiyor. 1800 ms önizleme ve toast zamanlayıcıları navigasyon beklemesi değildir.
- `tests/cat-travel.test.mjs:17`: gereksiz 1.2 sn alt sınırı kaldırıldı; güvenli yürüyüş 0.5 sn bütçesiyle ve anlık navigasyon/kapıdan giriş ayrı testlerle korunuyor. Mevcut “walk before changing rooms” testi değiştirilmedi.
- `tests/e2e/godot-renderer.spec.mjs:72`: bakım sonrası önbellek root kimliği ve tek mama nesnesinin incremental güncellemesi doğrulanır.
- `tests/e2e/room-transition.spec.mjs:5`: tekrar kullanılabilir mobil ölçüm; JSON ham olaylar `room-before.json` ve `room-after.json` içinde. İsteğe bağlı çalışır; normal auth e2e grubuna karışmaz.
- Yeniden üretilen paket: `public/godot/home-ef8789df67fa552a.pck`, `launcher-8363097bd28f4c9a.html`, `manifest.json`, `src/godotBundle.json`; önceki içerik hash'li pack/launcher kaldırıldı.

## Tekrarlama ve doğrulama

```bash
export PATH="$HOME/.local/bin:$PATH"
ROOM_PERF_OUTPUT=/tmp/room-transition.json ROOM_PERF_MAX_MS=1100 \
  pnpm exec playwright test tests/e2e/room-transition.spec.mjs \
  --config=playwright.games.config.mjs --reporter=line
```

`DISPLAY` gereklidir; sistem Chromium yolu `PLAYWRIGHT_CHROMIUM_PATH` ile değiştirilebilir. Yeni bağlamda yerel dosyaların ilk indirilmesi ve motor açılışı geçiş toplamının dışındadır. İlk ziyaretler hâlâ en pahalı aşama: soğuk kurulum/ilk çizim yaklaşık 0.7–0.9 sn; önceden ziyaret edilen odalar çok daha hızlıdır.

- `godot --headless --path godot --editor --import --quit`: başarılı.
- `node scripts/export-godot.mjs`: başarılı.
- `node scripts/verify-godot.mjs`: başarılı.
- `node --test tests/*.test.mjs`: 69/69 başarılı.
- `pnpm build`: başarılı; mevcut büyük chunk uyarısı devam ediyor.
- `pnpm exec playwright test tests/e2e/godot-renderer.spec.mjs --reporter=line`: 4/4 başarılı (44 sn).
- Mobil ölçüm testi: 1/1 başarılı, sekiz geçişin tamamı <1100 ms (28.6 sn toplam test).
