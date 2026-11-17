# Blender varlık entegrasyonu

Bu klasör, `/home/ahmet/Masaüstü/assets/models` içindeki özgün Blender çıktılarından
oyunun mobil/WebGL sahnesinde kullanılan modelleri içerir. Kedi `cat/misket.glb`
olarak, oda mobilyaları ise `furniture`, `decor`, `plants`, `bath`, `kitchen` ve
`care` alt klasörlerinden yüklenir.

Kaynak klasör değiştirilmez. Mini oyun efektleri, kartlar ve kullanılmayan renk
varyantları kaynakta korunur ancak ilk açılış paketini küçük tutmak için WebGL PCK
dosyasına dahil edilmez; gerektiğinde ilgili oyuna lazy-load olarak eklenebilir.

Kedi artık CC0 Cute Pets modelidir; kaynak, LOD, renkler ve klip eşlemesi için
[cat/README.md](cat/README.md) dosyasına bakın. Beş kedi rengi ve iki kafa aksesuarı WebGL paketine dahildir.
