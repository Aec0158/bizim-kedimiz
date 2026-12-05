# Bizim Kedimiz · Unity

Proje Unity 6.3 LTS (6000.3.29f1) ve URP 3D kullanır. Unity Hub’a `unity/` klasörünü eklemeden önce depo kökünde `./scripts/unity-packages.sh` çalıştır. Bu betik Google’ın resmî UPM arşivlerinden Firebase App, Auth ve Realtime Database 14.2.0 ile EDM4U 1.2.190’ı indirir ve özetlerini doğrular. [Google UPM kurulum kılavuzu](https://developers.google.com/unity/instructions)

Android modülü, SDK, NDK ve OpenJDK kurulu olmalı. Aşağıdaki komutları depo kökünden çalıştır.

```sh
./scripts/unity-build.sh
export PATH="$HOME/.local/bin:$PATH"
unity test ./unity --mode EditMode --output ./unity/Logs/editmode.xml -- -nographics -buildTarget Android
```

Derleme EDM4U ile Android bağımlılıklarını çözer ve `unity/Builds/bizim-kedimiz-debug.apk` üretir. Editör farklı bir konuma kuruluysa `UNITY_EDITOR` ile çalıştırılabilir dosyanın yolunu ver. Derleme günlüğü `unity/Logs/android-build.log` dosyasına yazılır.

Android için URP Mobile kalite profili ve Forward renderer seçili. `Boot` mevcut Firebase oturumuyla veya e-posta girişinden sonra `Room` sahnesini açar. Geliştirme derlemelerinde **Odayı önizle** düğmesi odayı girişsiz açar.

### Ev görünümü ve Misket

Alt menüden **Dış**, **Zemin** ve **Üst** görünümlerini veya bir odayı seç. Bir parmakla zemini tutup kaydır. İki parmağı açıp kapatarak yakınlaş veya uzaklaş, çevirerek dön, birlikte dikey kaydırarak eğimi değiştir. Çift dokunuş odayı ya da katı mevcut açıyla kadraja sığdırır. Üstteki döngü oku başlangıç açısını geri getirir. Misket'e dokunarak onu takip edebilirsin. Zemine dokununca oraya yürür. Fareyle sol tuş kaydırır, sağ tuş döndürür, tekerlek yakınlaştırır. Sağ üstteki ışık düğmesi gündüz, akşam ve gece arasında geçiş yapar.

### Blender kiti

`Assets/Art/BlenderKitV2/` projeye ait mobilyaları, mimariyi, sabit donanımı ve bahçe kitini içerir. **Bizim Kedimiz → Build House** kit malzemelerini, LOD prefablarını, ürün kataloğunu, sahneyi ve NavMesh'i yeniden üretir. Unity sahnesi ve Android derlemesi Little Cozy Room veya yerel `Assets/Private/` klasörüne ihtiyaç duymaz.

Oda planı değiştiğinde grafik destekli editörde **Bizim Kedimiz → Bake Villa Lighting** ile gündüz, akşam ve gece ışık haritalarını yeniden pişir.

EditMode testleri dört kapıdan doğrudan geçişi doğrular. `HouseWalkTests` PlayMode senaryosu bütün ev görünümünden Banyo'yu seçer, Misket'i Salon'dan çağırır ve yürüme animasyonu ile hedefe varışını kontrol eder.

Unity 6000.3.29f1’in desteklediği en düşük Android sürümü 7.1 (API 25). Hedef API otomatik seçilir. Bu kurulumda Unity API 36’yı seçti. [Unity Android uyumluluğu](https://docs.unity.com/en-us/engine/6000.3/manual/platform-specific/android/introducing/requirements-and-compatibility)
