// TASLAK — henüz bağlı değil. Android (Capacitor) için gerçek ödeme sağlayıcısı.
// Önerilen yol: RevenueCat Capacitor SDK (@revenuecat/purchases-capacitor) veya doğrudan
// Google Play Billing. Akış:
//  1. Play Console'da ürünleri oluştur: elmas100, elmas550, elmas1200 (consumable),
//     pass_cat, pass_premium (30 günlük tek seferlik / non-renewing).
//  2. purchase(product, ctx): Purchases.purchaseStoreProduct(...) çağır; başarıda
//     {status:'pending', provider:'play', productId, transactionId} döndür.
//  3. Hakkı İSTEMCİ YAZMAZ. RevenueCat webhook'u (veya Play RTDN) bir Cloud Function'a gelir,
//     makbuzu doğrular ve rooms/{room}/elmas/ledger + meta (+ pass/{uid}) yolunu Admin SDK ile yazar.
//     Bu yüzden ctx.grant burada kullanılmaz; istemci yalnızca veritabanındaki değişikliği dinler.
//  4. Kurallarda 'pack' ve 'pass' defter satırlarının istemciden yazılması kapatılır (docs/billing.md).
export const playProvider={
 id:'play',
 async purchase(){throw new Error('Google Play ödemesi henüz bağlanmadı.')},
}
