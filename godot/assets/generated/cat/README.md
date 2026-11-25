# Cute Pets CC0 kedi

Kaynak: Vuena “Cute Pets FREE Sample” / arşivdeki adıyla “Cute Pets & Wildlife FREE Sample”.
Arşivin LICENSE.txt dosyasında hak sahibi Popyca olarak belirtilir; lisans CC0 1.0'dır.
Yerel kaynak: ~/Masaüstü/assets/itch/cute-pets/pack/GLB/animal_cat.glb.
Kaynağın LICENSE.txt dosyası değiştirilmeden bu klasöre kopyalandı.

Üretim: `PATH="$HOME/.local/bin:$PATH" blender --background --python "$PWD/scripts/prepare-cute-cat.py"`
Blender 5.3; kaynak model değiştirilmez. Betik çıktıları depo içindeki bu klasöre yazar.
Kaynak sanatçının cat_LOD0 modeli (7.188 üçgen), 19 kemik, gerçek kaynak dokudan 1024×1024 albedo ve 512×512 ORM kullanılır.
Düşük ayrıntılı LOD1 ve attack/hit/death klipleri çalışma sahnesine alınmaz. Klasik renkler ayrı geometri yüklemek yerine aynı yüksek ayrıntılı gövdeye kendi albedo dokusunu takar.

animated_cat.gd anlamsal klipleri kaynak adlarına eşler:
Idle→idle, Walk→walk, Run→run, Idle_Eating→eat, Sleep→sleep,
Sit→sit, Play→jump, Stretch→idle_alt, Call→call (miyavlama).
Play tek seferliktir; diğer klipler döngülüdür.

misket varsayılan turuncu tekirdir. Diğer GLB'lerin yalnız turuncu tüy pikselleri
beyaz/kara/kiremit/sarı tonlarına çevrilir; desen gölgeleri, gözler, pembe kulaklar
ve krem bölgeler korunur. Mevcut peach/silver/cocoa ayarları sırasıyla
misket/beyaz/kiremit olarak eşlenir; beyaz/kara/kiremit/sari adları da desteklenir.

Mağaza tüyleri (lavender, galaxy) ayrı GLB değildir: misket'in mesh/iskeleti
kullanılır, tek tüy malzemesinin albedo dokusu `lavender_animal_cat_albedo.png`
veya `galaxy_animal_cat_albedo.png` ile değiştirilir; albedo_color beyaz kalır.
Dokular `PATH="$HOME/.local/bin:$PATH" blender --background --python "$PWD/scripts/prepare-cat-coats.py"`
ile misket albedosundan üretilir (aynı turuncu tüy maskesi; çizgiler, gözler,
pembe kulaklar ve krem bölgeler korunur). lavender açık pastel lila; galaxy
sıcak oda ışığında siyah değil lacivert okunacak orta lacivert ve sabit tohumlu
3×3 (her dördüncüsü artı kollu) minik yıldız beneklerdir. Eskiden kullanılan albedo_color
tonlaması turuncu dokuyla çarpıldığı için kediyi tamamen karartıyordu; bilinmeyen
yeni tüy değerleri tonlanmadan misket'e döner.

Önceki .95 dünya birimi azami boyut ve taban pivotu korunur; Head–Spine ilişkisi
modeli oyunun +Z ileri eksenine döndürür. Uyku/oturma artık gerçek animasyonla
çizilir. bow/crown GLB'leri Head kemiğinin tüm dönüşümünü izler.

Doğrulama: `godot --headless --path godot --script cat_asset_test.gd` ve
`pnpm exec playwright test tests/e2e/godot-renderer.spec.mjs --reporter=line`.
Poz görüntüleri varsayılan olarak ~/Masaüstü/assets/itch/cute-pets/oyunda/ altına yazılır;
CAT_POSE_OUTPUT ile başka dizin seçilebilir.

## Premium kediler (19 karakter)

Kimlikler, palet, aksesuarlar, imza ve efekt `src/catCollections.js` ile aynıdır;
Godot kopyası `godot/cat_characters.gd`. `cat_asset_test.gd` JS dosyasını okur ve
alanlar kayarsa başarısız olur. Hepsi misket'in mesh'ini, iskeletini ve albedosunu paylaşır.

- Görünüm: `godot/cat_coat.gdshader` misket albedosunu çalışma anında boyar. İki küçük
  kayıpsız maske `scripts/prepare-cat-characters.py` ile üretilir:
  `character_regions.png` (turuncu tüy, krem, iris, Van başlık/kuyruk) ve
  `character_patterns.png` (göğüs yıldızı, sırt çiçekleri, galaksi benekleri, renk akışı).
  Desenler dinlenme pozundaki 3B konumdan hesaplanıp UV'ye basıldığı için dikişlerde kopmaz.
  Göz renkleri sol/sağ ayrıdır (Van heterokromi). Gece Yıldızı göz kırpması shader'dadır.
- Aksesuarlar: `godot/cat_accessories.gd`, Godot primitiflerinden kod ile üretilen özgün
  düşük poligonlu parçalar (üçüncü taraf model yok); BoneAttachment3D ile Head/Spine/Hips/Tail_1'e bağlanır.
  Kostümler (kaftan, elbise, yelek, zırh, pelerin, önlük, tennure, kemer) gövdenin kendi
  üçgenlerinden ofsetlenmiş kabuklardır ve gövdenin kemik ağırlıklarını kopyalar: gövdeyle
  birlikte bükülür, bacak ve kuyruğu kapsamaz. Mini taht yalnız imza sırasında görünür.
- Davranışlar: `cat_pose_modifier.gd` (SkeletonModifier3D) klibin üstüne kemik dönüşleri ekler.
  | Davranış | Taban klip | Ek | Web modu/duygu |
  |---|---|---|---|
  | Idle | idle | – | idle (relaxed) |
  | Walk / Run | walk / run | – | rota / yolculuk |
  | Sit | sit | – | sit |
  | Sleep | sleep | – | sleep |
  | Eat | eat | – | eat |
  | Drink | eat | yavaş, baş aşağı | drink |
  | Play | jump | kuyruk sallama | play, scratch |
  | Happy | idle | kuyruk dik+sallanır, baş salınır | excited, duygu happy |
  | Sad | idle (yavaş) | baş/kulak/kuyruk aşağı, yarı kapalı göz | sleepy, duygu hungry/bored/sleepy |
  | Angry | idle | kulak yatık, kuyruk kabarık, kısa tıslama (çene) | angry, duygu irritated |
  | Attention | call | baş yukarı ve eğik | attention, curious |
  | Pet | sit | gözler kısık, baş sürtme | pet |
  | Groom | sit | ön pati yüze, yalanma salınımı | groom |
  | Signature | imzaya göre | `cat_signatures.gd` | pet.signatureAt |
  | (Stretch) | idle_alt | – | stretch |
- İmzalar: `cat_signatures.gd`, her imza kimliği için ayrı zaman fonksiyonu (kemik + gövde
  dönüşü/yüksekliği + geçici prop). Mevlevi: walk klibiyle dört ayak üzerinde 6 sn yavaş tam dönüş, gözler kapalı.
- Efektler: `cat_effects.gd`, CPUParticles3D (≤24 parçacık), ekran dışında VisibleOnScreenEnabler3D ile durur;
  `effects:false` iken hiç oluşturulmaz, parıltı kapanır.
- Web sözleşmesi: pet sözlüğünde `character` (yok/misket/bilinmeyen → misket, coat/accessory çalışır),
  `effects` (varsayılan true) ve `signatureAt` (ms; daha yeni değer imzayı bir kez oynatır; yükleme anındaki
  değer taban kabul edilir, 4 sn'den yeni ise oynatılır). `effects` ve `signatureAt` canlı alanlardır,
  odayı yeniden kurmaz; `character` değişince yalnız kedi yerinde yeniden kurulur.
- Mağaza portreleri: `godot --path godot --script cat_portraits.gd -- --out=$PWD/public/cats --effects=0 --quality=.9`
  (gerçek GPU gerekir, `--headless` olmaz) → `public/cats/<id>.webp`, 256 px, şeffaf, aynı kamera.


## Blender kaynak dosyası ve ek kemik animasyonları

Düzenlenebilir ortak kaynak: `art/cats/cat-rig.blend`. `scripts/animate-cat-rig.py`
19 kemik ve deri ağırlıklarını koruyarak `drink` (2 sn), `pet` (3 sn), `groom` (3 sn)
kliplerini ekler. Misket GLB’si 72 klibi taşır: 12 genel hareket ve 60 ayrı `sig_*` imza. Dört klasik renk aynı AnimationLibrary’yi kullanır; klipler paket içinde çoğaltılmaz. 19 premium karakter ve mağaza
görünümleri de bu rig/klipleri paylaşır. Drink/Pet/Groom artık `eat`/`sit` üstündeki
prosedürel hareket yerine Blender klibini çalar; eski kaynak eksikse eski poz yedeği
korunur. Bu üç durumda giriş ve çıkış karışımı 0,24 sn'dir.

`prepare-cute-cat.py` çalıştırıldığında ek klip üreticisi de sonunda çağrılır. Yalnız
yeni klipleri üretmek için `blender --background --python "$PWD/scripts/animate-cat-rig.py"`.
Kaynak model değiştirilmez; `.blend` dağıtılan oyun paketine eklenmez. Ayrıntılar:
`art/cats/README.md`.

60 imza klibi `export_signature_poses.gd` → `art/cats/signature-poses.json` → Blender hattıyla üretilir. Her kedi kendi `sig_<signature_id>` klibini oynatır; Root hareketi bake edilmiştir. Oyun yalnız prop/efektleri canlı yönetir.
