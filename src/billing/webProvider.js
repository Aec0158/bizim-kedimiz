// TASLAK — henüz bağlı değil. Web/PWA için gerçek ödeme sağlayıcısı (iyzico veya PayTR).
// Akış:
//  1. purchase(product, ctx): kendi sunucumuzdan (Render'daki server/ veya Blaze Cloud Function)
//     oturum kimliği (Firebase ID token) ile bir ödeme oturumu iste; sunucu fiyatı
//     src/billingCatalog.js'ten alır, istemcinin gönderdiği fiyata asla güvenmez.
//  2. Kullanıcıyı iyzico/PayTR ödeme sayfasına yönlendir; {status:'pending', provider:'web'} döndür.
//  3. Ödeme sağlayıcısının sunucu bildirimi (callback/webhook) imzayla doğrulanır, sonra sunucu
//     Admin SDK ile rooms/{room}/elmas defterine hakkı yazar. ctx.grant istemcide çağrılmaz.
//  4. Kurallarda 'pack' ve 'pass' satırları istemciye kapatılır (docs/billing.md).
export const webProvider={
 id:'web',
 async purchase(){throw new Error('Web ödemesi henüz bağlanmadı.')},
}
