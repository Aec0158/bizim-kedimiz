# Arka plan müziği · lisanslar

Bütün parçalar **CC0 1.0 (Public Domain Dedication)** lisanslıdır: atıf zorunlu değildir; yine de teşekkür olarak kaynakları burada ve uygulamanın ayarlarında listeliyoruz.
https://creativecommons.org/publicdomain/zero/1.0/

| Dosya | Kullanım | Parça | Yazar | Kaynak | Lisans |
|---|---|---|---|---|---|
| `home-day.ogg`, `home-day.m4a` | Ev, gündüz (mağaza ve menüler de) | Cozy Puzzle In-Game 2 | MintoDog | https://opengameart.org/node/185146 | CC0 |
| `home-night.ogg`, `home-night.m4a` | Ev, gün batımı ve gece / "Gece Masalı" teması | Forget Me Not (looped version) | Kistol | https://opengameart.org/content/forget-me-not | CC0 |
| `games.ogg`, `games.m4a` | Oyunlar sekmesi ve canlı oyunlar | Cozy Puzzle Title | MintoDog | https://opengameart.org/node/183286 | CC0 |

Kaynak dosyalar (değiştirilmemiş indirmeler): `~/Masaüstü/assets/music/opengameart/<parça>/`.

## Dönüştürme

- Yazarların döngüye uygun ("loopable" / "looped version") yayımladığı sürümler kullanıldı; parça uzunlukları ölçü sınırına denk geliyor (90 BPM'de 48 ölçü = 128 s, 95 BPM'de 24 ölçü ≈ 60,6 s), bu yüzden ek kırpma/geçiş yapılmadı.
- Ses yüksekliği iki geçişli `loudnorm` (doğrusal) ile -18 LUFS'a, gerçek tepe -1,5 dBTP'ye eşitlendi.
- `.ogg`: Opus 64 kbps stereo, 48 kHz (Chrome, Firefox, Android).
- `.m4a`: AAC-LC 64 kbps mono, 44,1 kHz (Safari/iOS); mono iki hoparlörde çaldığında stereo sürümle aynı algılanan seviyede olsun diye +1 dB.
- Meta veriler temizlendi (`-map_metadata -1`).
