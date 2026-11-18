# Cute Pets CC0 kedi

Kaynak: Vuena “Cute Pets FREE Sample” / arşivdeki adıyla “Cute Pets & Wildlife FREE Sample”.
Arşivin LICENSE.txt dosyasında hak sahibi Popyca olarak belirtilir; lisans CC0 1.0'dır.
Yerel kaynak: ~/Masaüstü/assets/itch/cute-pets/pack/GLB/animal_cat.glb.
Kaynağın LICENSE.txt dosyası değiştirilmeden bu klasöre kopyalandı.

Üretim: `PATH="$HOME/.local/bin:$PATH" blender --background --python "$PWD/scripts/prepare-cute-cat.py"`
Blender 5.3; kaynak model değiştirilmez. Betik çıktıları depo içindeki bu klasöre yazar.
Yalnız cat_LOD1 (2.452 üçgen), 19 kemik, gömülü 512×512 albedo ve ORM dokuları.
LOD0 (7.188 üçgen) ile attack/hit/death klipleri çıkarılmıştır.

animated_cat.gd anlamsal klipleri kaynak adlarına eşler:
Idle→idle, Walk→walk, Run→run, Idle_Eating→eat, Sleep→sleep,
Sit→sit, Play→jump, Stretch→idle_alt, Groom→call.
Groom için call, hareketsiz idle_alt yerine kısa kafa/ağız hareketi sağlar;
kaynakta gerçek yalanma klibi bulunmaz. Play tek seferliktir; diğer klipler döngülüdür.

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
