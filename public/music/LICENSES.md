# Arka plan müziği · kaynaklar

Parçalar oyun sahibi tarafından Google Gemini ile Bizim Kedimiz için özel olarak ürettirildi (2026-11-18).
Kullanım koşulları için Google'ın üretken yapay zekâ hizmet şartları geçerlidir.

| Dosya | Kullanım | Parça |
|---|---|---|
| `home-day.ogg`, `home-day.m4a` | Ev, gündüz (mağaza ve menüler de) | Afternoon Purr |
| `home-night.ogg`, `home-night.m4a` | Ev, gün batımı ve gece / "Gece Masalı" teması | Paper Lanterns at Midnight |
| `games.ogg`, `games.m4a` | Oyunlar sekmesi ve canlı oyunlar | Sunlight on the Rug |

Özgün dosyalar: `~/Masaüstü/assets/music/gemini/`.

## Dönüştürme

- Baştaki sessizlik kırpıldı; sondaki 2 sn başlangıçla üçgen çapraz geçişle birleştirildi (kesintisiz döngü).
- `loudnorm` ile -18 LUFS, gerçek tepe -1,5 dBTP.
- `.ogg`: Opus 64 kbps stereo, 48 kHz (Chrome, Firefox, Android).
- `.m4a`: AAC-LC 64 kbps mono (Safari/iOS), +1 dB.
