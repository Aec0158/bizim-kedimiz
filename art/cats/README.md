# Düzenlenebilir kedi iskeleti

`cat-rig.blend` Blender 5.3 dosyasıdır. Misket, klasik renkler ve 19 premium görünüm aynı 19 kemikli, deriye bağlı iskeleti paylaşır. Dosya Pose Mode'da, kediye yakınlaştırılmış ve kemikler gövdenin önünde görünür olarak kaydedilir. Dope Sheet → Action Editor'dan klip seçilebilir.

Toplam 72 klip vardır: 12 genel hareket ve 20 kedinin her biri için üçer özel hareket (60 `sig_*` Action). Evde ortak beş davranış (etrafı izleme, dolaşma, temizlenme, gerinme, oyuncu sıçrama) ile üç özel hareket sırayla çalışır.

Korunan temel klipler: `idle`, `walk`, `run`, `eat`, `sleep`, `sit`, `jump`, `idle_alt`, `call`.

Projede Blender ile eklenen iskelet klipleri:

- `drink`: 2 sn; baş aşağıda ritmik içme/çene hareketi ve hafif kuyruk hareketi.
- `pet`: 3 sn; oturarak başını yana sürtme, kısık gözler ve yavaş kuyruk hareketi.
- `groom`: 3 sn; sağ ön patiyi kaldırarak yüzünü temizleme, baş/çene hareketi.

Klipler 24 fps'de üretilir; üç ortak bakım klibinin 0/son pozları döngü için eşleşir. İmzalar tek seferliktir. Oyun giriş/çıkışta 0,24 sn karıştırır. Eski yürüme, koşma, uyku vb. klipler ve imza hareketleri korunur. Gövde kaynak sanatçının 7.188 üçgenlik LOD0 sürümüdür; kendi deri ağırlıkları ve UV’leri aynı 19 kemikli rig ile kullanılır. 72 klip korunur. Yeni bir ikinci iskelet eklenmez; mevcut bağlı rig kullanılır.

Üretmek için depo kökünde:

```sh
node scripts/generate-cat-animation-sets.mjs
godot --headless --path godot --script res://export_signature_poses.gd
blender --background --python "$PWD/scripts/animate-cat-rig.py"
godot --headless --path godot --editor --import --quit
godot --headless --path godot --script res://cat_asset_test.gd
godot --headless --path godot --script res://cat_playback_test.gd
node scripts/export-godot.mjs
pnpm build
```

Betik beş GLB'yi sahneler, tamamı başarıyla üretildikten sonra değiştirir; tekrar çalıştırmak klipleri çoğaltmaz. `rig-report.json` kemik, yüz ve klip envanteridir. Düzenlenebilir `.blend` oyuna paketlenmez; yalnız GLB'ler Godot paketine girer. Elle Blender düzenlemesi yaparsan değişikliklerini GLB'ye dışa aktarıp oyun paketini yeniden üretmelisin; betiği tekrar çalıştırmak bu üç klibin elle yaptığın düzenlemelerini yeniden oluşturur.

Temel model Vuena / Popyca Cute Pets CC0 kaynağıdır. Asıl kaynak ve lisans: `godot/assets/generated/cat/README.md` ve `LICENSE.txt`. Kedi renkleri ve kıyafetler oyun tarafında aynı rig üzerindeki görünümlerdir.

## Her kediye ayrı imza

`signature-poses.json`, `godot/export_signature_poses.gd` ile mevcut karakter koreografilerinden ve Galaksi/Sakura için eklenen eklemlerden üretilir. Blender bu hareketleri kaynak kliple birleştirip 60 ayrı `sig_*` Action olarak kemiklere bake eder. Her Action'ın `cat_id`, `signature_id` ve süre bilgisi vardır. Gövde dönüşü ve yükselmesi Root kemiğindedir; oyunda ikinci kez uygulanmaz. Tek ortak saat, klip ile yıldız/çiçek/parşömen gibi aksesuarları eşzamanlı tutar. Her özel klip tek seferliktir; ev davranışları sıradaki özel klibi ayrı bir yerel token ile başlatır. Kullanıcı bakımı, dolaşma veya düzenleme bu gösterileri keser. `Evde dene` 50 saniye sürer; her hareket ayrı düğmeden de seçilebilir.

AnimationMixer manuel saatle her karede ilerletilir. Kare başına seek yapılmaz; böylece geçiş ağırlıkları donmaz. Mobil pakette ortak kütüphane dönüşüm sıkıştırmasıyla saklanır. `cat_playback_test.gd` bütün 60 hareketi gerçek kare ilerlemesiyle ölçer; kök yükselmesi, dönüşü ve kesilmeleri doğrular.

| Kedi | Özel Blender klibi |
|---|---|
| Ankara | `sig_elegant_sit` |
| Galaksi | `sig_star_burst` |
| Altın Pati | `sig_proud_sit` |
| Gece Yıldızı | `sig_wink_twinkle` |
| Mimar | `sig_draft_plan` |
| Kaptan | `sig_spyglass_look` |
| Lonca Ustası | `sig_craft_work` |
| Hatun | `sig_smell_flower` |
| Yeniçeri | `sig_sentry_salute` |
| Lala | `sig_read_scroll` |
| Mevlevi | `sig_gentle_turn` |
| Saray Muhafızı | `sig_guard_stance` |
| Saray Hanımı | `sig_graceful_greet` |
| Şehzade | `sig_playful_hop` |
| Akıncı | `sig_scout_watch` |
| Padişah | `sig_royal_greet` |
| Seyyah | `sig_map_explore` |
| Sakura | `sig_joy_hop` |
| Van | `sig_tail_show` |
| Misket | `sig_misket_stretch` |

## Mobil paket

72 klip yalnız Misket kaynağında saklanır. Dört klasik renk kaynak GLB’si düzenleme hattında korunur; çalışma paketi yalnız Misket’in tek yüksek ayrıntılı gövdesini taşır ve klasik renkler kendi 1024px albedo dokularını takar. Böylece hareketler telefon paketinde beş kez çoğalmaz. Kaynak eski Quaternius modeli ve geliştirme/test araçları web paketine alınmaz; geçerli kedi modelleri paket manifestiyle zorunlu doğrulanır.

## Doğrulama

Otomatik davranış testi 20 kedinin tamamında beş ortak davranışı ve üçer özel hareketi doğrular. Godot canlı oynatma testi 60 hareketi kare kare ilerletir; gerçek Root yükselmesini/dönüşünü ve kullanıcı müdahalesiyle kesilmeyi kontrol eder. Varlık testi kaplamaları, kıyafetleri, aksesuarları, 72 klibi ve tekrar eden nonce isteklerini denetler. Mobil paket boyutu yüksek ayrıntılı modeller için 7 MB sınırıyla birim testinde doğrulanır.
