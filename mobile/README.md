# Bizim Kedimiz — Expo Go (iOS / Android)

Bu proje mevcut canlı oyunu Expo Go içindeki WebView ile çalıştırır. React/Godot web oyunu yeniden yazılmaz; kayıtlar ve partner eşleşmesi mevcut Firebase sisteminde kalır. Ana oyun Expo SDK 58 ve Expo Go ile çalışır; widget ve özelleştirilmiş native açılış ekranı kurulabilir uygulama derlemesine eklenir.

## Başlat

Proje kökünde bir kez:

```sh
cd mobile
npm ci
npm start
```

Ya da bağımlılıklar kuruluysa kökten `pnpm expo`.

1. iPhone veya Android telefona güncel Expo Go kur.
2. Telefonu bilgisayarla aynı Wi-Fi ağına bağla.
3. Terminaldeki QR kodunu Android’de Expo Go’dan, iPhone’da Kamera uygulamasından okut.
4. Mevcut e-posta ve şifrenle giriş yap. Web tarayıcısının oturumu WebView’a otomatik taşınmaz; aynı hesaba girince kayıtların gelir.

Farklı ağdaysan `npm run start:tunnel` (kökten `pnpm expo:tunnel`) kullan. Expo ilk kullanımda tünel yardımcı paketini yüklemeyi isteyebilir. Bilgisayar ve Metro açık kalmalı. Bu, App Store / Play Store’a dağıtılan bağımsız bir uygulama değildir.

## Canlı oyun / yerel geliştirme

Varsayılan adres `https://bizim-kedimiz.onrender.com/`. Canlı oyunun web güncellemeleri bu uygulamada da görünür.

Yerel web değişikliklerini denemek için kökte `pnpm dev --host 0.0.0.0`, ayrı terminalde Expo çalıştır. `mobile/.env.example` dosyasını `mobile/.env` olarak kopyalayıp `EXPO_PUBLIC_GAME_URL=http://BILGISAYARIN_LAN_IP_ADRESI:5173/` yaz; Expo’yu yeniden başlat. Telefondaki `localhost` bilgisayarı göstermez. HTTP yalnız geliştirme modunda kabul edilir. Expo tüneli Vite sunucusunu tünellemez; bu yerel adres için aynı ağ gerekir.

## Dahil olanlar ve sınırlar

- Web oyununun evi, kedileri, mağazası, sohbeti ve mini oyunları WebView içinde açılır. İlk yükleme internet ister; bütün oyunun çevrimdışı çalıştığı iddia edilmez.
- Sistem çubuklarının güvenli alanını native SafeAreaView ayırır; web tarafına `data-native-insets` işareti verilir ve aynı boşluk ikinci kez eklenmez.
- Android geri tuşu oyunun mevcut geri yığınına bağlanır. Çentik ve alt hareket alanları için safe area, klavye için boyut uyarlaması vardır.
- Bağlantı veya WebView işlemi hatasında yeniden deneme ekranı çıkar. Dış HTTPS bağlantıları telefonun tarayıcısına gider.
- Google OAuth gömülü WebView’da desteklenmediği için Google düğmesi bu kabukta gizlenir. E-posta/şifre girişi kullanılır. Google ile açılmış bir hesaba şifre eklemek için webde "Şifremi unuttum" akışı kullanılabilir.
- Capacitor `SecureMedia` eklentisi Expo Go’ya yüklenemez. Tek görüntülemelik medyanın mevcut web davranışı kalır; ekran görüntüsü engelleme garantisi yoktur. Web Push ve gerçek mağaza ödemeleri Expo Go’ya taşınmış değildir.
- Galeri/kamera seçicisi WebView ve Expo Go’nun cihaz izinlerine bağlıdır; gerçek iPhone ve Android’de ayrıca denenmelidir.
- Godot WASM/WebGL, cihazın sistem WebView desteğini kullanır. Motorun mevcut alternatif çizimi korunur; gerçek cihaz performansı henüz doğrulanmadı.

## Kontrol

```sh
npm test
npm run typecheck
npm run lint
npx expo-doctor
npm run export:check
```

İki platform için Metro çıktısı üretmek fiziksel cihaz testi yerine geçmez. Telefonda: giriş, oda değiştirme, iki parmakla yakınlaştırma, bakım, partner mesajı, fotoğraf seçme, klavye ve arka plandan dönüşü kontrol et.

Kaynaklar: [Expo Go](https://expo.dev/go), [Expo WebView](https://docs.expo.dev/versions/v58.0.0/sdk/webview/).

## Ana ekran widget’ı ve yeni açılış

SDK 58 `expo-widgets` ile Android (4×2) ve iOS (orta boy) widget’ı tanımlıdır. Seçili kedinin adı, bakım değerleri, ortak günlük seri ve son eşitleme zamanı gösterilir. Oyun açıkken güncellenir; iOS ayrıca altı saatlik yerel bakım tahmini için zaman çizelgesi kullanır. Partnerden gelen yeni kayıtlar oyunun bir sonraki eşitlemesinde yansır. Çıkış yapılınca widget özeti temizlenir. Köprü yalnız izin verilen görsel özeti aktarır; kimlik bilgisi, oda kodu ve mesaj aktarmaz.

**Dinamik widget V2 (Android).** Görünüm `src/widgets/engine` altındaki saf durum motorundan gelir: `config.ts` tüm eşikleri, renkleri, mesajları ve poz eşlemelerini; `resolver.ts` beş katmanı (arka plan, seri alevi, poz, yüz/aksesuar, istatistik+mesaj) öncelik ve histerezis kurallarıyla üretir. Uygulama her olayda (açma/kapama, bakım, kedi değişimi, seri, eşitleme) önümüzdeki iki hafta için kareler hesaplar; Android widget’ı her çizimde (en sık 30 dakikada bir, platform alt sınırı) o anın karesini seçer. Saniyelik güncelleme ve animasyon yoktur. Pozlar gerçek 3D kediden önceden üretilir (`../scripts/render-widget-poses.gd` → `public/widget-cats/poses`), süsler elle yazılmış SVG’lerden (`../scripts/build-widget-art.mjs` → `assets/widget/drawable`, `plugins/withWidgetV2.js` ile uygulamaya gömülür). 20 kedinin her biri için 30 şeffaf WebP poz Android paketine gömülür. Eksik poz aynı kedinin başka pozuna ya da portresine düşer. Uyku durumu, sahnedeki gerçek uyku davranışından gelir. Uyku ihtiyacı ayrı hesaplanır. Önizleme: kökte `pnpm dev`, sonra `/widget-preview.html` (yalnız geliştirme).


Widget **Expo Go’da bulunmaz**. Expo Go ile oyun çalışmaya devam eder, native widget modülü bu ortamda yüklenmez. Kurulabilir sürüm için Expo hesabında oturum açıp şu profilleri kullan:

```sh
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview
npx eas-cli@latest build --platform ios --profile production
```

iOS dağıtımı Apple geliştirici hesabı ve imzalama gerektirir. EAS hesap oturumu olmadan cihaz kurulumu/mağaza dağıtımı yapılmış sayılmaz.

Android’de ana ekrana basılı tut → Widget’lar → Bizim Kedimiz. iOS’ta ana ekrana basılı tut → Düzenle → Widget Ekle → Bizim Kedimiz. Uygulamada Tercihler bölümünde de yönergeler bulunur. Widget son eşitlenen bilgiyi gösterir; Android, oyun kapalıyken son eşitlenen verilerden hazırlanan kareleri işletim sisteminin izin verdiği aralıklarla seçer. Partnerin yeni işlemleri oyunun bir sonraki eşitlemesiyle ulaşır.

Uygulama ikonu ve açılış karakteri oyundaki gerçek Misket modelinden `scripts/render-brand.gd` ile üretilir. Native splash ayarları bağımsız uygulama derlemesine girer; Expo Go’nun kendi başlangıç ekranı değiştirilemez.

## Tailscale üzerinden Android güncellemeleri

1.0.2 ve sonraki Android derlemeleri, açılış ve ön plana dönüşe ek olarak
Android'in zamanladığı bir arka plan göreviyle güncellemeleri kontrol eder.
Görev, oyun ekranı açıkken bir bildirim veya yazı göstermeden oyunun web
dosyalarını hazırlar. Yeni oyun sürümü bir sonraki açılışta kullanılır.
Daha yeni APK özel Tailscale sunucusundan indirilir ve imzalı sürüm
kaydındaki SHA-256 ile doğrulanır. Android 12 ve üstünde izin varsa
otomatik kurulum oyun arka plandayken denenir. Android ek onay isterse
**Diğer → Tercihler → Uygulama güncellemesini kur** düğmesi indirilmiş
paketi açar. Zorla durdurmadan sonra zamanlama uygulama yeniden açılınca
devam eder.

Sonraki Android paketlerinde `mobile/app.json` dosyasındaki
`android.versionCode` değerini artır. Önceki APK ile aynı sertifikayla
ARM64 release paketi üret, ardından proje kökünde çalıştır.

```sh
bash mobile/publish-apk.sh mobile/android/app/build/outputs/apk/release/app-release.apk
```

Yayıncı `~/.local/state/bizim-kedimiz-updates/` altında kurulu
`signing.pem` ve `apk-cert.txt` dosyalarını kullanır. Özel anahtarı
git'e ekleme. Sunucu sadece `public/` dizinini masaüstünün Tailscale
adresinde 8794 numaralı port üzerinden sunar. Bu makinede
`bizim-kedimiz-updates.service` kullanıcı servisi yayın akışını
çalıştırır. Telefon Tailscale'e bağlıyken ve masaüstü erişilebilirken
güncellemeler alınabilir. Web oyunu değişiklikleri canlı sürüm üzerinden
ayrı güncellenir.
