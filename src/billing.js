// Gerçek para ödemeleri için adaptör dikişi (seam). Uygulamanın geri kalanı yalnızca
// createBilling(...).purchase(productId) çağırır; hangi sağlayıcının çalıştığını bilmez.
//
// Modlar (VITE_BILLING_MODE):
//  - 'test' (varsayılan): testProvider. "Test modu — gerçek ödeme alınmaz" onayı sonrası hak
//    istemciden veritabanına yazılır. GÜVENLİ DEĞİLDİR: istemci kendine elmas verebilir. Yalnızca
//    gerçek ödeme bağlanana kadar kabul edilebilir (docs/billing.md).
//  - 'off': satın alma kapalı; düğmeler devre dışı.
// Gerçek mod eklenirken: src/billing/playProvider.js (Android, RevenueCat / Google Play Billing)
// ve src/billing/webProvider.js (iyzico/PayTR, sunucu üzerinden) uygulanır; hakları ise istemci
// değil güvenilir sunucu (Blaze Cloud Function veya RevenueCat webhook) yazar.
import {BILLING_PRODUCTS} from './billingCatalog.js'
export const TEST_MODE_LABEL='Test modu — gerçek ödeme alınmaz'
// Premium kedi koleksiyonu gibi tek seferlik test alımlarında onay penceresinde gösterilir.
export const TEST_PURCHASE_LABEL='Test satın alma — gerçek para çekilmez'
export function getBillingMode(env=import.meta.env||{}){
 const mode=String(env?.VITE_BILLING_MODE||'test').trim().toLowerCase()
 return mode==='off'?'off':'test'
}
// Sağlayıcı sözleşmesi: purchase(product, ctx) → {status:'granted'|'cancelled'|'pending', provider, productId, transactionId?}
// ctx.confirm(product, {label}) → Promise<boolean>: kullanıcıya gösterilen onay penceresi.
// ctx.grant(product, {source, transactionId}) → Promise: hakkı kaydeder (test modunda istemci yazar).
export const testProvider={
 id:'test',
 async purchase(product,ctx){
  if(!await ctx.confirm(product,{label:product.type==='collection'||product.type==='cat'?TEST_PURCHASE_LABEL:TEST_MODE_LABEL}))return {status:'cancelled',provider:'test',productId:product.id}
  const transactionId=`test-${Date.now().toString(36)}`
  await ctx.grant(product,{source:'test',transactionId})
  return {status:'granted',provider:'test',productId:product.id,transactionId}
 },
}
const offProvider={id:'off',async purchase(){throw new Error('Satın alma şu an kapalı.')}}
export function createBilling({mode=getBillingMode(),confirm,grant}={}){
 const provider=mode==='off'?offProvider:testProvider
 return {
  mode,provider:provider.id,
  // quote.price: arayüzde gösterilen güncel fiyat (ör. tek alınmış kediler düşülmüş paket fiyatı).
  // Yalnızca onayda gösterilir; yazılan fiyatı model hesaplar, kurallar birebir denetler.
  async purchase(productId,quote={}){
   const product=BILLING_PRODUCTS[productId]
   if(!product)throw new Error('Ürün bulunamadı.')
   return provider.purchase(Number.isInteger(quote?.price)?{...product,price:quote.price}:product,{confirm,grant})
  },
 }
}
