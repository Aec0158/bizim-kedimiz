import {catAnimations} from './catAnimationSets.js'
import {findWalkPath,bounds,productById} from './roomCatalog.js'
import {DOORS} from './houseNavigation.js'
import {calculateNeed} from './domain.js'
import {bowlHasFood} from './houseCare.js'
import {catEmotion,thoughtFor} from './catEmotion.js'
// The 3D house (GodotHouse) builds the rooms as one building: the Salon's left door opens onto the
// bedroom's open side and its centre back door onto the kitchen's. With `walkThrough` the cat crosses
// those shared doorways (room-local threshold points below) instead of reappearing at a far door, and
// journeys run at a natural pace so the camera can glide along.
export const PORTALS={sleep:{x:5.9,z:0},feed:{x:0,z:5.9}}
const EXIT_SECONDS=.6,ENTER_SECONDS=.55
const pace=(distance,seconds)=>Math.min(12,Math.max(4,distance/seconds))
export function createCatBehavior(room='home',{walkThrough=false}={}){
 const state={id:globalThis.crypto?.randomUUID?.()||'cat-'+Date.now(),room,x:0,z:2.4,facing:1,mode:'idle',emotion:'relaxed',thought:'',thoughtUntil:0,nextThoughtAt:0,route:[],journey:null,waitUntil:2.5,poseUntil:0,transition:0,actions:null,message:'',performance:null,toyInteraction:null}
 let elapsed=0,commandId=0,previousEditing=false,previousItems=null,p,treatSeen,animationCharacter,animationStep=0,performanceToken=0
 const reaction=text=>{if(state.message!==text){state.message=text;p?.onReaction?.(text)}}
 function routeDistance(){let distance=0,point=state;for(const next of state.route){distance+=Math.hypot(next.x-point.x,next.z-point.z);point=next}return distance}
 function advance(dt,speed){let budget=dt*speed;while(state.route.length&&budget>0){const next=state.route[0],dx=next.x-state.x,dz=next.z-state.z,d=Math.hypot(dx,dz);state.facing=dx-dz<0?-1:1;if(d<=budget+.00001){state.x=next.x;state.z=next.z;state.route.shift();budget=Math.max(0,budget-d)}else{state.x+=dx/d*budget;state.z+=dz/d*budget;budget=0}}}
 function route(target,required=false){const points=findWalkPath(state,target,p.layout.items);if(required&&(!points.length||Math.hypot(points.at(-1).x-target.x,points.at(-1).z-target.z)>.45))return false;state.route=points;return points.length>0}
 function approach(product){const v=Object.values(p.layout.items).find(v=>v.product===product);if(!v)return false;const b=bounds(v),solid=productById(product).solid,dx=solid?b.w/2+.65:.5,dz=solid?b.d/2+.65:.5;for(const target of [{x:v.x,z:v.z+dz},{x:v.x+dx,z:v.z},{x:v.x-dx,z:v.z},{x:v.x,z:v.z-dz}].sort((a,b)=>Math.hypot(a.x-state.x,a.z-state.z)-Math.hypot(b.x-state.x,b.z-state.z)))if(Math.abs(target.x)<5.4&&Math.abs(target.z)<5.4&&route(target,true))return true;return false}
 // Keep the collision-safe door route, but budget short gestures instead of seconds.
 // No speed cap: long detours must fit the same navigation latency budget.
 // Shared doorway between two rooms of the 3D house: where the cat leaves `from` and enters `to`.
 function portalFor(from,to){if(!walkThrough)return null;if(from==='home'&&PORTALS[to])return {exit:DOORS[to],entry:PORTALS[to]};if(to==='home'&&PORTALS[from])return {exit:PORTALS[from],entry:DOORS[from]};return null}
 // `fallback` (walk-through navigation) runs instead when no door journey is possible.
 function travel(target,fallback){if(state.journey||target===state.room)return false;if(state.room!=='home'&&target!=='home'){fallback?.();return false}const portal=portalFor(state.room,target),door=portal?.exit||DOORS[target];if(!door||!route({x:door.x*.9,z:door.z*.9},true)){if(fallback)fallback();else reaction('Kapıya giden yolu açık bırak.');return false}if(walkThrough)state.route.push({x:door.x,z:door.z});state.journey={to:target,stage:'exit',door:portal&&state.room!=='home'?'':target,speed:walkThrough?pace(routeDistance(),EXIT_SECONDS):Math.max(5,routeDistance()/.18)};state.mode='walk';p.onTravel?.(true);reaction(walkThrough?'':'Birlikte diğer odaya geçelim…');return true}
 // Explicit navigation opens the destination immediately; entry still uses its door.
 function navigate(target){if(walkThrough){travel(target,()=>jump(target));return}jump(target)}
 function jump(target){if(state.journey||target===state.room||state.room!=='home'&&target!=='home'||!DOORS[target])return;state.route=[];state.journey={to:target,stage:'waiting',door:target};p.onTravel?.(true);reaction(walkThrough?'':'Yeni odaya geçiyoruz…');p.onRoomChange(target)}
 function pose(mode,duration,message){state.mode=mode;state.poseUntil=elapsed+duration;state.waitUntil=elapsed+duration+2;reaction(message)}
 function updateEmotion(){const next=catEmotion(p.pet,p.now,state.mode),changed=next.id!==state.emotion;state.emotion=next.id
  if((changed||elapsed>=state.nextThoughtAt)&&!['relaxed','happy'].includes(next.id)){state.thought=thoughtFor(next.id);state.thoughtUntil=elapsed+2.6;state.nextThoughtAt=elapsed+11}
  if(elapsed>state.thoughtUntil)state.thought=''
 }
 function playToy(toy=p?.pet.toy||'yarn',token=++performanceToken){
  if(!p||p.editing||state.journey)return false
  state.route=[];state.performance=null
  state.toyInteraction={toy,token:String(token),startedAt:elapsed,time:0,duration:8}
  pose('play',8,'Oyuncağımla oynuyorum!')
  return true
 }
 function care(action){state.toyInteraction=null;state.performance=null;if(state.journey||p.editing)return;if(action==='feed'&&state.room==='feed'&&approach('food')){state.mode='seekFood';reaction('Mama kabına gidiyorum…')}else if(action==='sleep'){if(approach('bed')||approach('cushion'))state.mode='seekSleep';else pose('sleep',16,'Sıcacık bir uyku…')}else if(action==='pet'){state.route=[];pose('pet',3,(p.personality?.affection??50)>55?'Mırr… Biraz daha yanında kalayım.':'Mırr… İyi ki varsın.')}else if(action==='play')playToy();else if(action==='treat'){state.route=[];pose('excited',3,'Mmm, ödül! Teşekkürler 💕')}}
 function update(props,dt){p=props;elapsed+=dt;
  if(state.toyInteraction){
   state.toyInteraction.time=elapsed-state.toyInteraction.startedAt
   if(state.toyInteraction.time>=8||state.route.length||p.editing||p.room!==state.room)state.toyInteraction=null
  }
  const character=p.pet.character||'misket'
  if(animationCharacter!==character){animationCharacter=character;animationStep=0;state.toyInteraction=null;state.performance=null;state.route=[];state.mode='idle';state.poseUntil=elapsed;state.waitUntil=elapsed+1}
  if(p.animationsReady===false)state.waitUntil=Math.max(state.waitUntil,elapsed+1)
state.transition=Math.max(0,state.transition-dt*3)
  if(p.room!==state.room){state.performance=null;const previous=state.room;state.room=p.room;const portal=portalFor(previous,p.room),door=portal?.entry||(state.room==='home'?DOORS[previous]:DOORS.home),start=portal?1:.86;state.x=door.x*start;state.z=door.z*start;state.journey={to:p.room,stage:'enter',door:portal?(p.room==='home'?previous:''):(state.room==='home'?previous:'home')};state.transition=1;route({x:door.x*.5,z:door.z*.5});if(!state.route.length){state.journey=null;p.onTravel?.(false)}else state.journey.speed=walkThrough?pace(routeDistance(),ENTER_SECONDS):Math.max(5,routeDistance()/.12)}
  if(previousItems!==p.layout.items){previousItems=p.layout.items;if(state.route.length&&!p.editing){const destination=state.route.at(-1);if(!route(destination,true)){state.route=[];if(state.journey){state.journey=null;p.onTravel?.(false)}reaction('Düzen değişti. Yolumu yeniden bulayım.')}}}
  if(previousEditing!==p.editing){previousEditing=p.editing;state.performance=null;state.route=[];state.waitUntil=elapsed+2;state.mode='idle'}
  if(p.command?.id!==commandId&&p.command){commandId=p.command.id;if(p.command.type==='navigate')navigate(p.command.room);if(['travel','door'].includes(p.command.type))travel(p.command.room);if(p.command.type==='reaction')care(p.command.action);if(p.command.type==='furniture'&&p.command.active){if(approach(p.command.product)){state.mode=p.command.product==='basket'?'seekToy':'seekCurious';reaction(p.command.product==='basket'?'Oyuncaklarımı buldum!':'Burada ne varmış?')}else pose('curious',3,'Burada ne varmış?')}}
  // A new treat (from either partner) makes the cat happy right away; the first value seen is only remembered.
  const treatAt=p.pantry?.treat?.at??null;if(treatSeen!==undefined&&treatAt!==treatSeen&&treatAt)care('treat');treatSeen=treatAt
  if(state.actions){const changed=Object.keys(p.pet.actions||{}).find(k=>(p.pet.actions[k]||0)>(state.actions[k]||0));if(changed)care(changed)}state.actions={...p.pet.actions}
  if(p.editing){state.thought='';return state}
  if(state.route.length){const energy=calculateNeed(p.pet,'energy',p.now),pace=energy<25?.72:energy<45?.88:1;advance(dt,state.journey?.speed??(1.7+(p.personality?.activity??50)*.004)*pace);if(!state.route.length){if(state.journey?.stage==='exit'){state.journey.stage='waiting';p.onRoomChange(state.journey.to)}else if(state.journey?.stage==='enter'){state.journey=null;p.onTravel?.(false);pose('sit',2,walkThrough?'':'Eve hoş geldik.')}else if(state.mode==='seekFood')pose(bowlHasFood(p.pet,p.now)?'eat':'angry',4,bowlHasFood(p.pet,p.now)?'Mırıl mırıl…':'Miyav! Mama kabım boş.');else if(state.mode==='seekSleep')pose('sleep',18,'Biraz dinleniyorum…');else if(state.mode==='seekToy')playToy();else if(state.mode==='seekCurious')pose('curious',4,'Ne kadar ilginç…');else if(state.mode==='seekWater')pose('drink',4,'Taze su çok güzel.');else if(state.mode==='seekScratch')pose('scratch',4,'Patilerimi çalıştırıyorum.');else pose('sit',2,'')}
  }else if(!state.journey){if(elapsed>state.poseUntil&&!['idle','walk','sit'].includes(state.mode))state.mode='idle';if(elapsed>state.waitUntil&&p.preferences?.motion!==false){const step=animationStep++%8
   state.performance=null
   if([0,3,6].includes(step)){
    const animation=catAnimations(character)[[0,3,6].indexOf(step)]
    state.performance={id:animation.id,token:String(++performanceToken),character,duration:animation.length}
    pose('signature',animation.length,'')
   }else if(step===1){
    const points=[{x:1.4,z:2.4},{x:-2,z:1.6},{x:2.2,z:-1.4},{x:0,z:0}],point=points[Math.floor(animationStep/8)%points.length]
    if(route(point,true)){state.mode='walk';state.waitUntil=elapsed+5}else pose('idle',3,'')
   }else if(step===5)playToy()
   else if(step===7&&animationStep%16===0&&calculateNeed(p.pet,'energy',p.now)<24){
    if(approach('bed')||approach('cushion'))state.mode='seekSleep';else pose('sleepy',4,'Biraz dinleneyim…')
   }else if(step===7&&animationStep%16===0&&calculateNeed(p.pet,'hunger',p.now)<29&&approach('food'))state.mode='seekFood'
   else pose(({2:'groom',4:'stretch',5:'play',7:'idle'})[step],step===7?3:4,'')
  }}

  updateEmotion()
  return state
 }
 return {state,update,travel,playToy,go(target){return travel(target,()=>{})},perform(seconds){if(!p||p.editing||state.journey||!(seconds>0))return false;state.toyInteraction=null;state.performance=null;state.route=[];pose('signature',Math.min(seconds,8),'');return true},moveTo(target){if(p&&!p.editing&&!state.journey&&route(target,true)){state.toyInteraction=null;state.performance=null;state.mode='walk';state.waitUntil=elapsed+6}},get elapsed(){return elapsed}}
}
