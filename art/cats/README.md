# Düzenlenebilir kedi iskeleti

`cat-rig.blend` Blender 5.3 dosyasıdır. Misket, klasik renkler ve 19 premium görünüm aynı 19 kemikli, deriye bağlı iskeleti paylaşır. Dosya Pose Mode'da, kediye yakınlaştırılmış ve kemikler gövdenin önünde görünür olarak kaydedilir. Dope Sheet → Action Editor'dan klip seçilebilir.

Toplam 32 klip vardır: 12 genel hareket ve 20 kediye özgü imza.

Korunan temel klipler: `idle`, `walk`, `run`, `eat`, `sleep`, `sit`, `jump`, `idle_alt`, `call`.

Projede Blender ile eklenen iskelet klipleri:

- `drink`: 2 sn; baş aşağıda ritmik içme/çene hareketi ve hafif kuyruk hareketi.
- `pet`: 3 sn; oturarak başını yana sürtme, kısık gözler ve yavaş kuyruk hareketi.
- `groom`: 3 sn; sağ ön patiyi kaldırarak yüzünü temizleme, baş/çene hareketi.

Klipler 24 fps'de üretilir; üç ortak bakım klibinin 0/son pozları döngü için eşleşir. İmzalar tek seferliktir. Oyun giriş/çıkışta 0,24 sn karıştırır. Eski yürüme, koşma, uyku vb. klipler ve imza hareketleri korunur. Deri ağırlıkları, 2.452 üçgenlik mobil mesh ve malzemeler değiştirilmez. Yeni bir ikinci iskelet eklenmez; mevcut bağlı rig kullanılır.

Üretmek için depo kökünde:

```sh
godot --headless --path godot --script res://export_signature_poses.gd
blender --background --python "$PWD/scripts/animate-cat-rig.py"
godot --headless --path godot --editor --import --quit
godot --headless --path godot --script res://cat_asset_test.gd
node scripts/export-godot.mjs
pnpm build
```

Betik beş GLB'yi sahneler, tamamı başarıyla üretildikten sonra değiştirir; tekrar çalıştırmak klipleri çoğaltmaz. `rig-report.json` kemik, yüz ve klip envanteridir. Düzenlenebilir `.blend` oyuna paketlenmez; yalnız GLB'ler Godot paketine girer. Elle Blender düzenlemesi yaparsan değişikliklerini GLB'ye dışa aktarıp oyun paketini yeniden üretmelisin; betiği tekrar çalıştırmak bu üç klibin elle yaptığın düzenlemelerini yeniden oluşturur.

Temel model Vuena / Popyca Cute Pets CC0 kaynağıdır. Asıl kaynak ve lisans: `godot/assets/generated/cat/README.md` ve `LICENSE.txt`. Kedi renkleri ve kıyafetler oyun tarafında aynı rig üzerindeki görünümlerdir.

## Her kediye ayrı imza

`signature-poses.json`, `godot/export_signature_poses.gd` ile mevcut karakter koreografilerinden ve Galaksi/Sakura için eklenen eklemlerden üretilir. Blender bu hareketleri kaynak kliple birleştirip 20 ayrı `sig_*` Action olarak kemiklere bake eder. Her Action'ın `cat_id`, `signature_id` ve süre bilgisi vardır. Gövde dönüşü ve yükselmesi Root kemiğindedir; oyunda ikinci kez uygulanmaz. Tek ortak saat, klip ile yıldız/çiçek/parşömen gibi aksesuarları eşzamanlı tutar. İmzalar tek seferliktir; tekrar isteği gelmeden döngüye girmez.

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

32 klip yalnız Misket kaynağında saklanır. Dört klasik renk GLB’si yalnız aynı iskelet/deri/malzemeyi taşır; `animated_cat.gd` onlara ortak AnimationLibrary’yi bağlar. Böylece hareketler telefon paketinde beş kez çoğalmaz. Kaynak eski Quaternius modeli ve geliştirme/test araçları web paketine alınmaz; geçerli kedi modelleri paket manifestiyle zorunlu doğrulanır.

## Doğrulama

161 birim testi, Godot iskelet/kemik/döngü testleri, 20 imzanın farklı keyframe verisi ve tek tam dönüş kontrolü, kıyafet/aksesuar testleri geçti. Kamera ve dört odalı sahne smoke testleri başarılı. WebAssembly üzerinde üç renderer/imza/evde dene senaryosu ve yedi genel hareketi kapsayan son bakım senaryosu geçti. Üretim derlemesi ve kaynak/paket bütünlüğü doğrulandı; paket 5.454.892 bayt ile mevcut 5,5 MB sınırının altında. Gerçek Android/iPhone performansı ayrıca kontrol edilmelidir.
