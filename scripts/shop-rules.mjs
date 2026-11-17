import {coats} from '../src/petLife.js'
// Generates the rooms/$roomId/shop subtree and patches pet cosmetics, gifts and room creation
// so they accept shop-owned items. Idempotent: run again after changing SHOP_ITEMS.
// Usage: node scripts/shop-rules.mjs
import {readFileSync,writeFileSync} from 'node:fs'
import {SHOP_ITEMS,SHOP_LIMITS} from '../src/shopModel.js'
import {GIFT_KINDS,SHOP_GIFT_KINDS} from '../src/sharedLife.js'
const file=new URL('../database.rules.json',import.meta.url),rules=JSON.parse(readFileSync(file))
const roomRules=rules.rules.rooms.$roomId
const R="root.child('rooms').child($roomId)"
const member=`auth != null && (${R}.child('members/ownerUid').val() == auth.uid || ${R}.child('members/partnerUid').val() == auth.uid)`
const any=(list,f)=>`(${list.map(f).join(' || ')})`
const durable=SHOP_ITEMS.filter(i=>i.kind==='durable'),consumable=SHOP_ITEMS.filter(i=>i.kind==='consumable'),food=consumable.filter(i=>i.category==='food'),gifts=consumable.filter(i=>i.gift)
for(const g of gifts)if(!SHOP_GIFT_KINDS[g.id])throw new Error(`SHOP_GIFT_KINDS is missing ${g.id}`)
// Paths relative to a rule at shop/<x>/<$y>: shop node = newData.parent().parent()
const S='newData.parent().parent()',OS='data.parent().parent()'
const oldCount=`(${OS}.child('meta/count').exists() ? ${OS}.child('meta/count').val() : 0)`
const newCount=`${S}.child('meta/count').val()`
const today=`(((now + 10800000) - ((now + 10800000) % 86400000)) / 86400000)`
const giftSlot=`('' + (${today} % 14))`
roomRules.shop={
 '.read':member,
 meta:{
  // A purchase increments count by one and spent by exactly that purchase's catalogue price.
  '.write':`${member} && newData.exists() && newData.child('count').val() == (data.child('count').exists() ? data.child('count').val() : 0) + 1 && newData.parent().child('purchases').child('' + (newData.child('count').val() - 1)).exists() && !data.parent().child('purchases').child('' + (newData.child('count').val() - 1)).exists() && newData.child('spent').val() == (data.child('spent').exists() ? data.child('spent').val() : 0) + newData.parent().child('purchases').child('' + (newData.child('count').val() - 1)).child('price').val()`,
  '.validate':"newData.hasChildren(['count','spent'])",
  count:{'.validate':`newData.isNumber() && newData.val() % 1 == 0 && newData.val() >= 1 && newData.val() <= ${SHOP_LIMITS.purchases}`},
  spent:{'.validate':'newData.isNumber() && newData.val() % 1 == 0 && newData.val() >= 0'},
  $other:{'.validate':false},
 },
 purchases:{$n:{
  // Append-only ledger, one slot per purchase in order; edits and deletes are denied.
  '.write':`${member} && !data.exists() && newData.exists() && $n == '' + ${oldCount} && ${newCount} == ${oldCount} + 1`,
  '.validate':`newData.hasChildren(['item','price','by','at','source']) && ${any(SHOP_ITEMS,i=>`(newData.child('item').val() == '${i.id}' && newData.child('price').val() == ${i.price})`)}`,
  item:{'.validate':'newData.isString()'},
  price:{'.validate':'newData.isNumber()'},
  by:{'.validate':'newData.val() == auth.uid'},
  at:{'.validate':'newData.val() == now'},
  source:{'.validate':"newData.val() == 'coins'"},
  $other:{'.validate':false},
 }},
 owned:{$item:{
  // Ownership is written once, in the same update as the purchase that bought it.
  '.write':`${member} && !data.exists() && newData.exists() && newData.val() == ${newCount} - 1 && ${S}.child('purchases').child('' + newData.val()).child('item').val() == $item && !${OS}.child('purchases').child('' + newData.val()).exists()`,
  '.validate':`newData.isNumber() && ${any(durable,i=>`$item == '${i.id}'`)}`,
 }},
 stock:{$item:{
  '.write':`${member} && newData.exists() && ((newData.val() == (data.exists() ? data.val() : 0) + 1 && ${newCount} == ${oldCount} + 1 && ${S}.child('purchases').child('' + (${newCount} - 1)).child('item').val() == $item && !${OS}.child('purchases').child('' + (${newCount} - 1)).exists()) || (data.exists() && newData.val() == data.val() - 1 && ((${any(food,i=>`$item == '${i.id}'`)} && ${S}.child('treat/item').val() == $item && ${S}.child('treat/at').val() == now) || (${any(gifts,i=>`$item == '${i.id}'`)} && ((${R}.child('members/ownerUid').val() == auth.uid && newData.parent().parent().parent().child('gifts/owner').child(${giftSlot}).child('kind').val() == $item && newData.parent().parent().parent().child('gifts/owner').child(${giftSlot}).child('at').val() == now) || (${R}.child('members/partnerUid').val() == auth.uid && newData.parent().parent().parent().child('gifts/partner').child(${giftSlot}).child('kind').val() == $item && newData.parent().parent().parent().child('gifts/partner').child(${giftSlot}).child('at').val() == now))))))`,
  '.validate':`newData.isNumber() && newData.val() % 1 == 0 && newData.val() >= 0 && newData.val() <= ${SHOP_LIMITS.stock} && ${any(consumable,i=>`$item == '${i.id}'`)}`,
 }},
 treat:{
  // Last treat given; must be written together with a one-item stock decrement.
  '.write':`${member} && newData.exists() && newData.parent().child('stock').child(newData.child('item').val()).val() == data.parent().child('stock').child(newData.child('item').val()).val() - 1`,
  '.validate':`newData.hasChildren(['item','by','at']) && ${any(food,i=>`newData.child('item').val() == '${i.id}'`)}`,
  item:{'.validate':'newData.isString()'},
  by:{'.validate':'newData.val() == auth.uid'},
  at:{'.validate':'newData.val() == now'},
  $other:{'.validate':false},
 },
 $other:{'.validate':false},
}
// Pet cosmetics: owned shop values are accepted next to the existing care-count unlocks.
const SHOP_MARK=`) || (${R}.child('shop').exists() && `
const baseWrite=s=>s.startsWith('(')&&s.includes(SHOP_MARK)?s.slice(1,s.indexOf(SHOP_MARK)):s
for(const slot of ['coat','accessory','toy']){
 const node=roomRules.pet[slot],items=durable.filter(i=>i.slot===slot)
 const care=`(${R}.child('pet/careCount').exists() ? ${R}.child('pet/careCount').val() : 0)`
 const base=slot==='coat'?`${member} && ${any(coats,([id,,level])=>`(newData.val() == '${id}' && ${care} >= ${(level-1)*10})`)}`:baseWrite(node['.write'])
 node['.write']=items.length?`(${base}${SHOP_MARK}${member} && ${any(items,i=>`(newData.val() == '${i.value}' && ${R}.child('shop/owned/${i.id}').exists())`)})`:base
 const shopValues=new Set(SHOP_ITEMS.filter(i=>i.slot).map(i=>i.value))
 const values=slot==='coat'?[...coats.map(([id])=>id),...items.map(i=>i.value)]:[...new Set([...node['.validate'].matchAll(/newData\.val\(\) == '([^']+)'/g)].map(m=>m[1]).filter(v=>!shopValues.has(v)).concat(items.map(i=>i.value)))]
 node['.validate']=values.map(v=>`newData.val() == '${v}'`).join(' || ')
}
// Gifts: shop gift kinds are valid only when the sender's stock drops by one in the same update.
const slot=roomRules.gifts.$sender.$slot
slot.kind['.validate']=Object.keys({...GIFT_KINDS,...SHOP_GIFT_KINDS}).map(k=>`newData.val() == '${k}'`).join(' || ')
const STOCK_MARK=" && (newData.child('kind').val() == '"
const room="newData.parent().parent().parent()"
const stockCheck=`${STOCK_MARK}${Object.keys(GIFT_KINDS).join("' || newData.child('kind').val() == '")}' || ${room}.child('shop/stock').child(newData.child('kind').val()).val() == ${R}.child('shop/stock').child(newData.child('kind').val()).val() - 1)`
let w=slot['.write']
if(w.includes(STOCK_MARK))w=w.slice(0,w.indexOf(STOCK_MARK))+w.slice(w.indexOf(" - 1)",w.indexOf(STOCK_MARK))+5)
const anchor="newData.child('at').val() == now"
if(!w.includes(anchor))throw new Error('Gift write rule changed; update scripts/shop-rules.mjs')
slot['.write']=w.replace(anchor,anchor+stockCheck)
// Rooms cannot be created with a pre-filled shop.
if(!roomRules['.write'].includes("!newData.child('shop').exists()"))roomRules['.write']+=" && !newData.child('shop').exists()"
// Keep free whitelists intact; append ownership-gated shop variants idempotently.
for(const [node,key] of [[roomRules.roomLayouts.$area.items.$slot.product,'product'],[roomRules.roomLayouts.$area.look.wallpaper,'wallpaper']]){
 const old=node['.validate'],base=old.match(/newData\.isString\(\) && newData\.val\(\)\.matches\(\/\^.*?\$\/\)/)?.[0];if(!base)throw new Error('Room whitelist changed')
 node['.validate']=`(${base}) || ${any(durable.filter(i=>i[key]),i=>`(newData.val() == '${i[key]}' && ${R}.child('shop/owned/${i.id}').exists())`)}`
}
writeFileSync(file,JSON.stringify(rules,null,2)+'\n')
console.log(`shop rules: ${SHOP_ITEMS.length} items (${durable.length} durable, ${consumable.length} consumable)`)
