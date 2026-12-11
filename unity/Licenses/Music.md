# Arka plan müziği · kaynak ve lisans

Parçalar eski web uygulamasından (`public/music/`) taşındı. Kaynak kaydı eski projenin
`public/music/LICENSES.md` dosyasındadır:

> Parçalar oyun sahibi tarafından Google Gemini ile Bizim Kedimiz için özel olarak ürettirildi (2026-11-18).
> Kullanım koşulları için Google'ın üretken yapay zekâ hizmet şartları geçerlidir.

Üçüncü taraf bir müzik paketi ya da ücretli lisans kullanılmadı.

| Dosya | Parça | Kullanım |
|---|---|---|
| `Assets/StreamingAssets/Music/home-day.ogg` | Afternoon Purr | Ev, gündüz (Otomatik seçimde 07:00–19:00) |
| `Assets/StreamingAssets/Music/home-night.ogg` | Paper Lanterns at Midnight | Ev, akşam ve gece; "Gece Masalı" teması |
| `Assets/StreamingAssets/Music/games.ogg` | Sunlight on the Rug | Oyun alanı (Ayarlar > Ses'ten seçilir) |

## Dönüştürme

Eski uygulamadaki döngüye hazır, -18 LUFS'a eşitlenmiş Opus dosyaları (`public/music/*.ogg`) Unity'nin
çalabildiği Ogg Vorbis'e çevrildi: `ffmpeg -i <parça>.ogg -map_metadata -1 -c:a libvorbis -q:a 3 -ar 48000`.
Döngü noktaları ve ses düzeyi korunur.
