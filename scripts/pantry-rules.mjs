// Kiler (pantry) rules, applied by scripts/shop-rules.mjs (run: node scripts/shop-rules.mjs).
// rooms/$roomId/pantry: stock grows only with a valid shop purchase row (exact catalogue price and
// amount, pinned in the shop/purchases whitelist) or the one-time starter kit; it shrinks only by
// exactly one portion together with the matching care write (feed / water / litter) or one treat.
// Idempotent: every patch of an existing rule checks for its marker first.
import {PANTRY_VARIETIES,PANTRY_TYPES,STARTER_KIT,PANTRY_LIMITS} from '../src/pantryCatalog.js'
const any=(list,f)=>`(${list.map(f).join(' || ')})`
const portion=Object.fromEntries(PANTRY_TYPES.map(t=>[t.id,t.portion]))
// Variety ids start with their type id (checked here so the prefix rules below stay exact).
for(const v of PANTRY_VARIETIES){if(!v.id.startsWith(v.type)||v.id.includes('_'))throw new Error(`pantry variety ${v.id} must start with '${v.type}' and contain no '_'`)}
for(const a of PANTRY_TYPES)for(const b of PANTRY_TYPES)if(a!==b&&b.id.startsWith(a.id))throw new Error('pantry type ids must not prefix each other')
const isType=(expr,type)=>`${expr}.beginsWith('${type}')`
const portionExpr=v=>`(${isType(v,'dry')} ? ${portion.dry} : ${isType(v,'wet')} ? ${portion.wet} : ${isType(v,'water')} ? ${portion.water} : ${isType(v,'litter')} ? ${portion.litter} : -1)`
const slotMatches=(slot,v)=>`((${slot} == 'food' && (${isType(v,'dry')} || ${isType(v,'wet')})) || (${slot} == 'water' && ${isType(v,'water')}) || (${slot} == 'litter' && ${isType(v,'litter')}))`
export function applyPantryRules(roomRules,{R,member}){
 // Paths from pantry/stock/$variety.
 const NP='newData.parent().parent()',OP='data.parent().parent()',NR='newData.parent().parent().parent()'
 const old='(data.exists() ? data.val() : 0)'
 const newCount=`${NR}.child('shop/meta/count').val()`,oldCount=`(${R}.child('shop/meta/count').exists() ? ${R}.child('shop/meta/count').val() : 0)`
 const row=`${NR}.child('shop/purchases').child('' + (${newCount} - 1))`
 const bought=`(${newCount} == ${oldCount} + 1 && !${R}.child('shop/purchases').child('' + (${newCount} - 1)).exists() && ${row}.child('item').val().beginsWith($variety + '_') && newData.val() == ${old} + ${row}.child('amount').val())`
 const starter=`(!${OP}.child('starterGranted').exists() && ${NP}.child('starterGranted/at').val() == now && ${any(Object.entries(STARTER_KIT),([v,a])=>`($variety == '${v}' && newData.val() == ${old} + ${a})`)})`
 const careId=`('' + ${NR}.child('pet/careCount').val())`
 const fed=`${NR}.child('careLog').child(${careId}).child('action').val() == 'feed' && !${R}.child('careLog').child(${careId}).exists()`
 const used=slot=>`${NP}.child('use/${slot}/variety').val() == $variety && ${NP}.child('use/${slot}/at').val() == now`
 const spent=`(data.exists() && ((((${isType('$variety','dry')} && newData.val() == data.val() - ${portion.dry}) || (${isType('$variety','wet')} && newData.val() == data.val() - ${portion.wet})) && ${used('food')} && ${fed}) || (${isType('$variety','water')} && newData.val() == data.val() - ${portion.water} && ${used('water')} && ${NR}.child('houseCare/water/at').val() == now) || (${isType('$variety','litter')} && newData.val() == data.val() - ${portion.litter} && ${used('litter')} && ${NR}.child('houseCare/litter/at').val() == now) || (${isType('$variety','snack')} && newData.val() == data.val() - 1 && ${NP}.child('treat/variety').val() == $variety && ${NP}.child('treat/at').val() == now)))`
 const W=PANTRY_LIMITS.treatWindowMs,chain="newData.child('chain').val()"
 roomRules.pantry={
  '.read':member,
  starterGranted:{
   // One-time free starter kit; its stock rows are checked in stock/$variety.
   '.write':`${member} && !data.exists() && newData.exists()`,
   '.validate':"newData.hasChildren(['by','at'])",
   by:{'.validate':'newData.val() == auth.uid'},
   at:{'.validate':'newData.val() == now'},
   $other:{'.validate':false},
  },
  stock:{$variety:{
   '.write':`${member} && newData.exists() && (${bought} || ${starter} || ${spent})`,
   '.validate':`newData.isNumber() && newData.val() % 1 == 0 && newData.val() >= 0 && newData.val() <= ${PANTRY_LIMITS.max} && ${any(PANTRY_VARIETIES,v=>`$variety == '${v.id}'`)}`,
  }},
  // Variety chosen for the next feed / water / litter change (either partner).
  inUse:{$slot:{
   '.write':`${member} && newData.exists()`,
   '.validate':`newData.isString() && ${any(PANTRY_VARIETIES.filter(v=>v.type!=='snack'),v=>`newData.val() == '${v.id}'`)} && ${slotMatches('$slot','newData.val()')}`,
  }},
  // Last consumption per slot: only together with exactly one portion out of that variety.
  use:{$slot:{
   '.write':`${member} && newData.exists() && newData.parent().parent().child('stock').child(newData.child('variety').val()).val() == data.parent().parent().child('stock').child(newData.child('variety').val()).val() - ${portionExpr("newData.child('variety').val()")}`,
   '.validate':`newData.hasChildren(['variety','at']) && newData.child('variety').isString() && ${slotMatches('$slot',"newData.child('variety').val()")}`,
   variety:{'.validate':'newData.isString()'},
   at:{'.validate':'newData.val() == now'},
   $other:{'.validate':false},
  }},
  // Last treat: any time (no cooldown), one piece out of stock. chain counts treats inside the
  // diminishing-returns window (a minute of clock slack either side); joy is capped.
  treat:{
   '.write':`${member} && newData.exists() && newData.parent().child('stock').child(newData.child('variety').val()).val() == data.parent().child('stock').child(newData.child('variety').val()).val() - 1`,
   '.validate':`newData.hasChildren(['variety','by','at','chain','joy']) && ${any(PANTRY_VARIETIES.filter(v=>v.type==='snack'),v=>`newData.child('variety').val() == '${v.id}'`)} && (!data.exists() ? ${chain} == 1 : data.child('at').val() < now - ${W + 60000} ? ${chain} == 1 : data.child('at').val() > now - ${W - 60000} ? ${chain} == data.child('chain').val() + 1 : (${chain} == 1 || ${chain} == data.child('chain').val() + 1))`,
   variety:{'.validate':'newData.isString()'},
   by:{'.validate':'newData.val() == auth.uid'},
   at:{'.validate':'newData.val() == now'},
   chain:{'.validate':'newData.isNumber() && newData.val() % 1 == 0 && newData.val() >= 1'},
   joy:{'.validate':`newData.isNumber() && newData.val() >= 0 && newData.val() <= ${PANTRY_LIMITS.treatCap}`},
   $other:{'.validate':false},
  },
  $other:{'.validate':false},
 }
 // A feed needs one food portion in the same update.
 const feedBranch="(newData.child('action').val() == 'feed' && newData.parent().parent().child('pet/actions/feed').val() == newData.child('at').val() + 3600000"
 const feedNeed=" && newData.parent().parent().child('pantry/use/food/at').val() == now"
 const log=roomRules.careLog.$eventId
 if(!log['.write'].includes(feedBranch))throw new Error('careLog feed rule changed; update scripts/pantry-rules.mjs')
 if(!log['.write'].includes(feedBranch+feedNeed))log['.write']=log['.write'].replace(feedBranch,feedBranch+feedNeed)
 // Water / litter changes need one portion of water / litter in the same update.
 const house=roomRules.houseCare.$kind,houseNeed=" && newData.parent().parent().child('pantry/use').child($kind).child('at').val() == now"
 if(!house['.write'].includes(houseNeed))house['.write']+=houseNeed
 // Rooms cannot be created with a pre-filled pantry; the starter kit comes later, once.
 if(!roomRules['.write'].includes("!newData.child('pantry').exists()"))roomRules['.write']+=" && !newData.child('pantry').exists()"
}
