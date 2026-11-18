import {coats} from '../src/petLife.js'
// Generates the rooms/$roomId/shop subtree and patches pet cosmetics, gifts and room creation
// so they accept shop-owned items. Idempotent: run again after changing SHOP_ITEMS.
// Usage: node scripts/shop-rules.mjs
import {readFileSync,writeFileSync} from 'node:fs'
import {SHOP_ITEMS,SHOP_LIMITS} from '../src/shopModel.js'
import {GIFT_KINDS,SHOP_GIFT_KINDS} from '../src/sharedLife.js'
import {LEDGER_ENTRIES,PASS_ITEMS,PASS_MS,PASSES,BILLING_LIMITS} from '../src/billingCatalog.js'
import {CAT_COLLECTIONS,PREMIUM_CATS,FREE_CAT,catsIn} from '../src/catCollections.js'
import {CAT_NAME_MAX} from '../src/catModel.js'
import {PANTRY_SKUS} from '../src/pantryCatalog.js'
import {applyPantryRules} from './pantry-rules.mjs'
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
  // Shop items (retired ones are no longer sold) carry no amount; pantry packs pin price and amount.
  '.validate':`newData.hasChildren(['item','price','by','at','source']) && (${any(SHOP_ITEMS.filter(i=>!i.retired),i=>`(newData.child('item').val() == '${i.id}' && newData.child('price').val() == ${i.price})`)} && !newData.child('amount').exists() || ${any(PANTRY_SKUS,s=>`(newData.child('item').val() == '${s.id}' && newData.child('price').val() == ${s.price} && newData.child('amount').val() == ${s.amount})`)})`,
  item:{'.validate':'newData.isString()'},
  price:{'.validate':'newData.isNumber()'},
  amount:{'.validate':'newData.isNumber()'},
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
// Elmas & Pass (rooms/$roomId/elmas). One ordered ledger like shop/purchases; meta holds the
// diamond balance (never negative) and the Pati Parası credited by exchanges and daily claims.
// TEST MODE: members may append 'pack' and 'pass' rows themselves. Real payments must move those
// rows to a trusted server (Cloud Function / RevenueCat webhook) and deny them here (docs/billing.md).
const E=`${R}.child('elmas/pass')`
const passOf=uid=>`${E}.child(${uid})`
const live=p=>`(${p}.child('from').isNumber() && ${p}.child('from').val() + ${PASS_MS} > now)`
const premiumOf=k=>`(${R}.child('members/${k}').isString() && ${passOf(`${R}.child('members/${k}').val()`)}.child('tier').val() == 'premium' && ${live(passOf(`${R}.child('members/${k}').val()`))})`
const premiumRoom=`(${premiumOf('ownerUid')} || ${premiumOf('partnerUid')})`
const passActive=`(${live(passOf('auth.uid'))} || ${premiumRoom})`
const EL='newData.parent().parent()',OEL='data.parent().parent()'
const oldLedger=`(${OEL}.child('meta/count').exists() ? ${OEL}.child('meta/count').val() : 0)`
const entryAt=(base,n)=>`${base}.child('ledger').child('' + ${n})`
const tiers=any(PASSES,p=>`newData.child('tier').val() == '${p.id}'`)
// Individually bought cats, read from the state BEFORE this write (root), so a write cannot discount itself.
const ownsSingle=id=>`${R}.child('elmas/cats/${id}').exists()`
// Collection rows: count the collection's cats the room already owns singly (sum of ternaries) and map that
// count to the exact PACK_PRICES value with nested ternaries. count == total maps to -1 (never matches; the
// collections rule also refuses a complete pack). Exact, because every purchase takes the next ledger slot:
// two concurrent purchases cannot both commit.
const discounted=({cats,table})=>{const count=`(${cats.map(id=>`(${ownsSingle(id)} ? 1 : 0)`).join(' + ')})`;let expr='-1';for(let k=cats.length-1;k>=0;k--)expr=`(${count} == ${k} ? ${table[cats.length-k]} : ${expr})`;return expr}
const priceRule=price=>price===undefined?"!newData.child('price').exists()":typeof price==='number'?`newData.child('price').val() == ${price}`:`newData.child('price').val() == ${discounted(price)}`
roomRules.elmas={
 '.read':member,
 meta:{
  '.write':`${member} && newData.exists() && newData.child('count').val() == (data.child('count').exists() ? data.child('count').val() : 0) + 1 && ${entryAt('newData.parent()',"(newData.child('count').val() - 1)")}.exists() && !${entryAt('data.parent()',"(newData.child('count').val() - 1)")}.exists() && newData.child('diamonds').val() == (data.child('diamonds').exists() ? data.child('diamonds').val() : 0) + ${entryAt('newData.parent()',"(newData.child('count').val() - 1)")}.child('diamonds').val() && newData.child('coins').val() == (data.child('coins').exists() ? data.child('coins').val() : 0) + ${entryAt('newData.parent()',"(newData.child('count').val() - 1)")}.child('coins').val()`,
  '.validate':"newData.hasChildren(['count','diamonds','coins'])",
  count:{'.validate':`newData.isNumber() && newData.val() % 1 == 0 && newData.val() >= 1 && newData.val() <= ${BILLING_LIMITS.ledger}`},
  // The balance can never go below zero: an exchange larger than the balance is rejected.
  diamonds:{'.validate':'newData.isNumber() && newData.val() % 1 == 0 && newData.val() >= 0'},
  coins:{'.validate':'newData.isNumber() && newData.val() % 1 == 0 && newData.val() >= 0'},
  $other:{'.validate':false},
 },
 ledger:{$n:{
  '.write':`${member} && !data.exists() && newData.exists() && $n == '' + ${oldLedger} && ${EL}.child('meta/count').val() == ${oldLedger} + 1`,
  '.validate':`newData.hasChildren(['kind','product','diamonds','coins','by','at','source']) && ${any(LEDGER_ENTRIES,([kind,product,diamonds,coins,source,price])=>`(newData.child('kind').val() == '${kind}' && newData.child('product').val() == '${product}' && newData.child('diamonds').val() == ${diamonds} && newData.child('coins').val() == ${coins} && newData.child('source').val() == '${source}' && ${priceRule(price)})`)} && (newData.child('kind').val() == 'pack' || newData.child('kind').val() == 'exchange' || (newData.child('kind').val() == 'pass' && '' + ${EL}.child('pass').child(auth.uid).child('n').val() == $n) || (newData.child('kind').val() == 'daily' && '' + ${EL}.child('claims').child('' + ${today}).child(auth.uid).child('n').val() == $n) || (newData.child('kind').val() == 'collection' && '' + ${EL}.child('collections').child(newData.child('product').val()).child('n').val() == $n) || (newData.child('kind').val() == 'cat' && '' + ${EL}.child('cats').child(newData.child('product').val()).child('n').val() == $n))`,
  kind:{'.validate':'newData.isString()'},
  product:{'.validate':'newData.isString()'},
  diamonds:{'.validate':'newData.isNumber()'},
  coins:{'.validate':'newData.isNumber()'},
  by:{'.validate':'newData.val() == auth.uid'},
  at:{'.validate':'newData.val() == now'},
  source:{'.validate':'newData.isString()'},
  // Only collection and cat rows carry a price (kuruş); the entry whitelist pins it exactly (see LEDGER_ENTRIES).
  price:{'.validate':'newData.isNumber()'},
  $other:{'.validate':false},
 }},
 // Premium cat collections: room-level, bought once (never edited or removed), written in the same
 // update as the matching 'collection' ledger row. TEST MODE: members write it; real payments move
 // this to a trusted server and deny client writes (docs/billing.md).
 collections:{$collection:{
  // A collection whose cats were all bought one by one is complete and cannot be bought.
  '.write':`${member} && !data.exists() && newData.exists() && ${entryAt(EL,"newData.child('n').val()")}.child('kind').val() == 'collection' && ${entryAt(EL,"newData.child('n').val()")}.child('product').val() == $collection && !${entryAt(OEL,"newData.child('n').val()")}.exists()`,
  '.validate':`newData.hasChildren(['by','at','n']) && ${any(CAT_COLLECTIONS,c=>`($collection == '${c.id}' && !(${catsIn(c.id).map(cat=>ownsSingle(cat.id)).join(' && ')}))`)}`,
  by:{'.validate':'newData.val() == auth.uid'},
  at:{'.validate':'newData.val() == now'},
  n:{'.validate':'newData.isNumber() && newData.val() % 1 == 0 && newData.val() >= 0'},
  $other:{'.validate':false},
 }},
 // Single premium cats: room-level, bought once, never when its collection is already owned; written
 // in the same update as the matching 'cat' ledger row (whose price the whitelist pins). TEST MODE as above.
 cats:{$cat:{
  '.write':`${member} && !data.exists() && newData.exists() && ${entryAt(EL,"newData.child('n').val()")}.child('kind').val() == 'cat' && ${entryAt(EL,"newData.child('n').val()")}.child('product').val() == $cat && !${entryAt(OEL,"newData.child('n').val()")}.exists()`,
  '.validate':`newData.hasChildren(['by','at','n']) && ${any(PREMIUM_CATS,cat=>`($cat == '${cat.id}' && !${R}.child('elmas/collections/${cat.collection}').exists())`)}`,
  by:{'.validate':'newData.val() == auth.uid'},
  at:{'.validate':'newData.val() == now'},
  n:{'.validate':'newData.isNumber() && newData.val() % 1 == 0 && newData.val() >= 0'},
  $other:{'.validate':false},
 }},
 pass:{$uid:{
  // A new 30-day pass only when none is active, or an active Cat Pass upgrades to Premium.
  '.write':`${member} && $uid == auth.uid && newData.exists() && (!data.exists() || !${live('data')} || (data.child('tier').val() == 'cat' && newData.child('tier').val() == 'premium')) && ${entryAt(EL,"newData.child('n').val()")}.child('kind').val() == 'pass' && ${entryAt(EL,"newData.child('n').val()")}.child('product').val() == newData.child('tier').val() && !${entryAt(OEL,"newData.child('n').val()")}.exists()`,
  '.validate':`newData.hasChildren(['tier','by','from','n']) && ${tiers}`,
  tier:{'.validate':'newData.isString()'},
  by:{'.validate':'newData.val() == auth.uid'},
  from:{'.validate':'newData.val() == now'},
  n:{'.validate':'newData.isNumber() && newData.val() % 1 == 0 && newData.val() >= 0'},
  $other:{'.validate':false},
 }},
 claims:{$day:{$uid:{
  // Once per Istanbul day per member, only with an active pass; premium rows need a room Premium Pass.
  '.write':`${member} && $uid == auth.uid && !data.exists() && newData.exists() && $day == '' + ${today} && ${passActive} && (newData.child('tier').val() == 'cat' || ${premiumRoom}) && ${entryAt('newData.parent().parent().parent()',"newData.child('n').val()")}.child('kind').val() == 'daily' && ${entryAt('newData.parent().parent().parent()',"newData.child('n').val()")}.child('product').val() == newData.child('tier').val() && !${entryAt('data.parent().parent().parent()',"newData.child('n').val()")}.exists()`,
  '.validate':`newData.hasChildren(['tier','n','at']) && ${tiers}`,
  tier:{'.validate':'newData.isString()'},
  n:{'.validate':'newData.isNumber() && newData.val() % 1 == 0 && newData.val() >= 0'},
  at:{'.validate':'newData.val() == now'},
  $other:{'.validate':false},
 }}},
 $other:{'.validate':false},
}
// Pet cosmetics: owned shop values are accepted next to the existing care-count unlocks.
const SHOP_MARK=`) || (${R}.child('shop').exists() && `
const baseWrite=s=>s.startsWith('(')&&s.includes(SHOP_MARK)?s.slice(1,s.indexOf(SHOP_MARK)):s
for(const slot of ['coat','accessory','toy']){
 const node=roomRules.pet[slot],items=durable.filter(i=>i.slot===slot),pass=PASS_ITEMS.filter(i=>i.slot===slot)
 const passBranch=pass.map(i=>` || (newData.val() == '${i.value}' && ${i.tier==='premium'?premiumRoom:passActive})`).join('')
 const care=`(${R}.child('pet/careCount').exists() ? ${R}.child('pet/careCount').val() : 0)`
 const base=slot==='coat'?`${member} && ${any(coats,([id,,level])=>`(newData.val() == '${id}' && ${care} >= ${(level-1)*10})`)}`:baseWrite(node['.write'])
 if(!items.length)throw new Error(`${slot} needs at least one shop item so the generated rule keeps its SHOP_MARK`)
 node['.write']=`(${base}${SHOP_MARK}${member} && ${any(items,i=>`(newData.val() == '${i.value}' && ${R}.child('shop/owned/${i.id}').exists())`)})${pass.length?` || (${member} && (false${passBranch}))`:''}`
 const shopValues=new Set([...SHOP_ITEMS.filter(i=>i.slot).map(i=>i.value),...PASS_ITEMS.map(i=>i.value)])
 const values=slot==='coat'?[...coats.map(([id])=>id),...items.map(i=>i.value),...pass.map(i=>i.value)]:[...new Set([...node['.validate'].matchAll(/newData\.val\(\) == '([^']+)'/g)].map(m=>m[1]).filter(v=>!shopValues.has(v)).concat(items.map(i=>i.value),pass.map(i=>i.value)))]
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
// Premium cats (cosmetic only). pet/character may be misket or a cat the room owns: its collection
// was bought, or the cat itself was bought singly (elmas/cats/{id}).
// The ownership check lives in .validate so it also holds when the whole pet node is rewritten.
const owns=c=>`${R}.child('elmas/collections/${c.id}').exists()`
const catAllowed=v=>`(${v} == '${FREE_CAT}' || ${any(CAT_COLLECTIONS,c=>`(${any(catsIn(c.id),cat=>`${v} == '${cat.id}'`)} && ${owns(c)})`)} || ${any(PREMIUM_CATS,cat=>`(${v} == '${cat.id}' && ${ownsSingle(cat.id)})`)})`
// A switch must be stamped with the switcher and server time in the same update (partner notice).
roomRules.pet.character={'.write':`${member} && newData.exists()`,'.validate':`newData.isString() && ${catAllowed('newData.val()')} && (newData.val() == data.val() || (newData.parent().child('characterBy').val() == auth.uid && newData.parent().child('characterAt').val() == now))`}
roomRules.pet.characterBy={'.write':`${member} && newData.exists()`,'.validate':"newData.isString() && (newData.val() == auth.uid || newData.val() == data.val())"}
roomRules.pet.characterAt={'.write':`${member} && newData.exists()`,'.validate':"newData.isNumber() && (newData.val() == now || newData.val() == data.val())"}
// Care updates rewrite the whole pet node; they must keep the selected cat unchanged (like coat).
const KEEP_CAT=" && newData.child('character').val() == data.child('character').val() && newData.child('characterBy').val() == data.child('characterBy').val() && newData.child('characterAt').val() == data.child('characterAt').val()"
if(!roomRules.pet['.write'].includes(KEEP_CAT))roomRules.pet['.write']+=KEEP_CAT
const NO_CAT=" && (data.exists() || !newData.child('pet/character').exists())"
if(!roomRules['.validate'].includes(NO_CAT))roomRules['.validate']+=NO_CAT
// Custom display names per premium cat id (the id never changes), only for cats the room owns.
// Misket keeps its name in pet/name. Deleting a name restores the catalogue name.
roomRules.catNames={
 '.read':member,
 $catId:{
  '.write':`${member} && ${catAllowed('$catId')} && $catId != '${FREE_CAT}'`,
  '.validate':`newData.isString() && newData.val().length >= 1 && newData.val().length <= ${CAT_NAME_MAX} && !newData.val().contains('<') && !newData.val().contains('>') && !newData.val().beginsWith(' ') && !newData.val().endsWith(' ')`,
 },
}
// Rooms cannot be created with a pre-filled shop.
if(!roomRules['.write'].includes("!newData.child('shop').exists()"))roomRules['.write']+=" && !newData.child('shop').exists()"
if(!roomRules['.write'].includes("!newData.child('elmas').exists()"))roomRules['.write']+=" && !newData.child('elmas').exists()"
if(!roomRules['.write'].includes("!newData.child('catNames').exists()"))roomRules['.write']+=" && !newData.child('catNames').exists()"
// Keep free whitelists intact; append ownership-gated shop variants idempotently.
for(const [node,key] of [[roomRules.roomLayouts.$area.items.$slot.product,'product'],[roomRules.roomLayouts.$area.look.wallpaper,'wallpaper']]){
 const old=node['.validate'],base=old.match(/newData\.isString\(\) && newData\.val\(\)\.matches\(\/\^.*?\$\/\)/)?.[0];if(!base)throw new Error('Room whitelist changed')
 // Premium wallpapers: newly chosen only with a room Premium Pass; an already applied one may stay after expiry.
 const pass=PASS_ITEMS.filter(i=>i.slot===key).map(i=>` || (newData.val() == '${i.value}' && (data.val() == '${i.value}' || ${i.tier==='premium'?premiumRoom:passActive}))`).join('')
 node['.validate']=`(${base}) || ${any(durable.filter(i=>i[key]),i=>`(newData.val() == '${i[key]}' && ${R}.child('shop/owned/${i.id}').exists())`)}${pass}`
}
// Kiler (pantry) subtree and its care / house-care / room-creation patches.
applyPantryRules(roomRules,{R,member})
writeFileSync(file,JSON.stringify(rules,null,2)+'\n')
console.log(`shop rules: ${SHOP_ITEMS.length} items (${durable.length} durable, ${consumable.length} consumable); elmas: ${LEDGER_ENTRIES.length} ledger rows, ${PASS_ITEMS.length} pass items; cats: ${CAT_COLLECTIONS.length} collections, ${PREMIUM_CATS.length} single cats; pantry: ${PANTRY_SKUS.length} packs`)
