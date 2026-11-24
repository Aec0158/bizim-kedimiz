# Bizim Kedimiz 🐈

Uzak mesafedeki çiftler için ortak sanal kedi, anlık notlar, ruh hali paylaşımı, kavuşma sayacı ve haftalık/aylık bakım analizi.

Günlük çift sorusu iki kişi de yanıt verene kadar cevapları gizler. Ortak hayaller listesi, daha fazla ruh hali seçeneği ve değiştirilebilir kedi adı da içerir.

## iOS ve Android — Expo Go

`mobile/` klasöründe Expo Go projesi bulunur. Mevcut canlı oyun, WebView içinde açılır.

```bash
cd mobile
npm ci
npm start
```

Terminaldeki QR kodunu güncel Expo Go ile açın. Aynı Wi-Fi yoksa `npm run start:tunnel` kullanın. E-posta/şifreyle giriş desteklenir; ilk açılış internet gerektirir. Gerçek cihaz doğrulaması ve native özellik sınırları için [mobil kılavuz](mobile/README.md).

## Yerelde çalıştırma

Node.js 24 veya üzeri gerekir.

```bash
npm install
npm run dev
```

Firebase değişkenleri tanımlanmadıysa uygulama demo modunda açılır. Demo verileri bu tarayıcının `localStorage` alanında tutulur; ayrı cihazlar arasında senkronize olmaz. İki cihaz arasında gerçek zamanlı paylaşım için aşağıdaki Firebase ayarlarını yapın.

Hızlı birim testlerini ve üretim derlemesini çalıştırın:

```bash
npm test
npm run build
```

Tüm test altyapısı için Java 21 ve Chromium gerekir. Firebase Auth/Realtime Database emülatörleri ile Playwright tarayıcı testlerini tek komutla çalıştırabilirsiniz:

```bash
pnpm exec playwright install chromium
pnpm test:all
```

Test katmanları:

| Komut | Doğruladığı alan |
| --- | --- |
| `pnpm test:unit` | Oda kodu, ihtiyaç azalması, bakım/cooldown, haftalık-aylık analiz, ortak günlük soru |
| `pnpm test:rules` | Oda gizliliği, en fazla iki üye, veri tipleri ve sınırları, kimlik sahteciliği, eşzamanlı yazmalar |
| `pnpm test:e2e` | Google sağlayıcı penceresi, iki ayrı hesapla oda kurma/katılma, sohbet, ortak kedi bakımı, dolu odaya ret, mobil/PWA |
| `pnpm test:all` | Birim + emülatör + gerçek Chromium akışlarının tamamı |

`test:rules` ve `test:e2e` komutları Firebase emülatörleri açıkken kullanılır; `test:integration` bunları otomatik olarak başlatır. Testler gerçek Firebase verisini değiştirmez ve ücret oluşturmaz. GitHub Actions içindeki `Test and build` iş akışı her `main` güncellemesinde ve pull request'te aynı paketi otomatik çalıştırır.

## Firebase kurulumu

1. Uygulamanın Firebase projesi `bizim-kedimiz` olarak oluşturulmuştur. [Firebase Console](https://console.firebase.google.com/project/bizim-kedimiz) üzerinden açabilirsiniz. Yeni bir Firebase hesabında kurulum yapıyorsanız kendi projenizi oluşturun.
2. **Authentication → Sign-in method** bölümünde **Email/Password** ve **Google** girişleri etkin olmalı. Mevcut projede ikisi de etkinleştirilmiştir. Google OAuth izin ekranında destek adresi olarak `cankalahmeteren26@gmail.com` görünür.
3. **Realtime Database** Avrupa (Belçika) bölgesinde oluşturulmuştur. Güvenlik kuralları `database.rules.json` dosyasındadır.
4. Firebase Web App yapılandırması projeye kaydedilmiştir. Yeniden kurulumda **Project settings → Your apps** bölümünden API key, Database URL, Project ID ve App ID değerlerini alın. Auth domain, yayınlandığı alan adından otomatik belirlenir.
5. Proje kökünde `.env` oluşturup aşağıdaki alanları doldurun:

```dotenv
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_DATABASE_URL=https://proje-id-default-rtdb.firebaseio.com
VITE_FIREBASE_PROJECT_ID=proje-id
VITE_FIREBASE_APP_ID=...
```

6. `firebase.json` ve `.firebaserc` proje ayarlarını içerir. Sağlayıcı ve veritabanı kurallarını yayınlamak için `pnpm dlx firebase-tools@latest deploy --only auth,database --project bizim-kedimiz` komutunu çalıştırın. Oda verisini sadece odanın iki UID üyesi okuyabilir; davet kodunu yalnızca partnerinizle paylaşın.
7. Render kullanırken `public/__/auth` altındaki Firebase giriş yardımcısı dosyaları ve `public/__/firebase/init.json`, aynı alan adında yönlendirmeli Google girişini sağlar. Google OAuth yönlendirme adresi `https://bizim-kedimiz.onrender.com/__/auth/handler` olarak `firebase.json` içinde tanımlıdır. Yeni bir alan adı kullanırsanız `firebase.json` içindeki adresi ve `public/__/firebase/init.json` içindeki `authDomain` değerini de güncelleyin.
8. Geliştirme sunucusunu `.env` sonrasında yeniden başlatın: `npm run dev`.

## GitHub'a Private (Özel) depo olarak push

1. GitHub'da **New repository** ile bir depo oluşturun ve görünürlüğü **Private** seçin. README ekleme seçeneğini kapalı bırakın (bu proje zaten README içeriyor).
2. Proje klasöründe terminal açıp Git deposunu başlatın ve dosyaları ekleyin:

   ```bash
   git init
   git add .
   git commit -m "Bizim Kedimiz uygulamasını ekle"
   git branch -M main
   git remote add origin https://github.com/KULLANICI/DEPO.git
   git push -u origin main
   ```

3. `KULLANICI/DEPO` kısmını GitHub kullanıcı adı ve depo adıyla değiştirin. `.env` `.gitignore` içinde olduğundan gizli yerel yapılandırma Git'e eklenmez.

## Render üzerinde Static Site yayınlama

1. [Render Dashboard](https://dashboard.render.com/) hesabınıza girin ve **New → Static Site** seçin.
2. GitHub hesabınızı bağlayıp **Private** deponuzu seçin. Render isterse depoya erişim izni verin.
3. Ayarları şöyle girin:

   | Alan | Değer |
   | --- | --- |
   | Branch | `main` |
   | Build Command | `pnpm run build` (Render installs from `pnpm-lock.yaml`) |
   | Publish Directory | `dist` |

4. **Environment → Environment Variables** bölümüne `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_DATABASE_URL`, `VITE_FIREBASE_PROJECT_ID` ve `VITE_FIREBASE_APP_ID` değerlerini ekleyin. `VITE_` öneki Vite'ın bu değerleri istemci derlemesine alması için gereklidir. `VITE_FIREBASE_AUTH_DOMAIN` gerekmez; uygulama yayınlandığı alan adını kullanır.
5. **Create Static Site** ile ilk derlemeyi başlatın. Ortam değişkeni değiştirirseniz yeni deploy tetikleyin; Vite değerleri derleme sırasında gömer.
6. Render URL'sini Firebase Authentication → Settings → Authorized domains listesine ekleyin. Böylece e-posta/şifre girişi yayınlanan domainde çalışabilir.

Alternatif olarak depodaki `render.yaml` dosyası Render Blueprint ile aynı build, publish, SPA yönlendirme ve servis çalışanı önbellek ayarlarını tanımlar.

### Telefona uygulama gibi ekleme

Site Render'ın HTTPS adresinde açıldıktan sonra:

- **Android (Chrome):** Menü `⋮` → **Uygulamayı yükle** veya **Ana ekrana ekle**.
- **iPhone/iPad (Safari):** **Paylaş** → **Ana Ekrana Ekle**. iOS'ta kurulum Safari üzerinden yapılır.

Ana ekrandan açıldığında uygulama tarayıcı çerçevesi olmadan çalışır. Service worker daha önce açılan dosyaları çevrimdışı önbelleğe alır; Firebase ile sohbet ve ortak oda senkronizasyonu için internet gerekir.

## Özellikler

- Oda oluşturma, davet bağlantısını kopyalama ve oda koduyla katılma
- Firebase Auth e-posta/şifre ile hesap oluşturma ve giriş, şifre sıfırlama, Realtime Database senkronizasyonu ve çevrimiçi kişi sayısı
- Zamanla azalan yemek, mutluluk ve enerji değerleri; sırasıyla 1 saat, 30 dakika ve 45 dakika bakım bekleme süresi
- Canlı aktivite, notlaşma, günlük mood paylaşımı, kavuşma sayacı ve kalp konfeti
- Mobil uyumlu React, Vite, Tailwind CSS ve Lucide arayüzü

## Oyun ilerlemesi

Her bakım 10 deneyim kazandırır. İstanbul takvim gününde iki farklı kişinin toplam
üç bakım yapması ortak görevi tamamlar ve 30 deneyim ekler. Her 100 deneyimde bir
seviye açılır; gümüş/kakao tüyler ve minder/kedi evi seviye ödülleridir.
Oyuncağı yakala oyununda 20 saniyede sekiz hedef yakalamak oyun bakımını tamamlar.
Oyun mutluluğu, Dinlendir eylemi enerjiyi artırır. İlerleme mevcut bakım kayıtlarından
hesaplanır; demo modunun son 4000 kayıt sınırı geçerlidir.

Not sahipleri kendi notlarını düzenleyebilir ve silebilir. Canlı modda son 50 not
getirilir, önceki notlar kullanıcı isteğiyle yüklenir. Yeni alanlar ve not yönetimi
izinleri için güncellenmiş `database.rules.json` canlıya ayrıca yayınlanmalıdır.

Bu özelliklerin güncel uygulaması ve sunucu yayın adımları için [oyun özellikleri notlarına](FEATURES.md) bakın.

## Güvenlik doğrulaması

Güncel düzeltmeler, test kapsamı, bağımlılık override gerekçeleri ve mevcut verilerin yayın öncesi geçiş notları için [doğrulanmış güvenlik raporuna](security/REMEDIATION-VERIFIED.md) bakın. `pnpm audit --audit-level low` güvenlik taramasını yeniden çalıştırır.
