import type {CatWidgetProps} from '../widgets/types';
import {buildTimeline,type Codes,type WidgetInput} from '../widgets/engine/resolver.ts';
import {BASE_SPRITE,compactFrame} from '../widgets/engine/assets.ts';
const score=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)?Math.max(0,Math.min(100,Math.round(value))):0;
const time=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)&&value>0?value:undefined;
/** Parsed bridge summary: v1 display fields plus the optional V2 extras (older web builds omit them). */
export type WidgetSummary=CatWidgetProps&{extras?:{
 streakBest?:number;streakReady?:boolean;streakDone?:boolean;streakDay?:number;streakPrevious?:number;
 streakPeopleDone?:number;streakWeek?:number[];restUntil?:number;lastFedAt?:number;lastRestAt?:number;lastCareAt?:number;
}};
const careCount=(n:unknown):n is number=>typeof n==='number'&&Number.isInteger(n)&&n>=0&&n<=2;
export function parseWidgetMessage(raw:string,source:string,trusted:string):WidgetSummary|null{
 try{
  if(raw.length>4096||new URL(source).origin!==new URL(trusted).origin)return null;
  const data=JSON.parse(raw);
  if(data.type!=='bizim-widget'||data.version!==1)return null;
  if(data.clear)return {name:'Ortak evimiz',hunger:0,joy:0,energy:0,streak:0,streakStatus:'Başlamak için oyunu aç',updatedLabel:'Oturum kapalı',observedAt:0,feedReadyAt:0,ready:false};
  if(!data.summary||typeof data.summary.name!=='string'||!Number.isFinite(data.summary.observedAt))return null;
  const p=data.summary;
  if(![p.hunger,p.joy,p.energy,p.streak].every(Number.isFinite))return null;
  const extras=Number.isSafeInteger(p.streakDay)?{streakBest:Math.max(0,Number(p.streakBest)||0),streakReady:!!p.streakReady,streakDone:!!p.streakDone,streakDay:p.streakDay,streakPrevious:Math.max(0,Number(p.streakPrevious)||0),
   streakPeopleDone:careCount(p.streakPeopleDone)?p.streakPeopleDone:undefined,
   streakWeek:Array.isArray(p.streakWeek)&&p.streakWeek.length===7&&p.streakWeek.every(careCount)?p.streakWeek as number[]:undefined,
   restUntil:time(p.restUntil),lastFedAt:time(p.lastFedAt),lastRestAt:time(p.lastRestAt),lastCareAt:time(p.lastCareAt)}:undefined;
  return {name:p.name.slice(0,24),catId:typeof p.catId==='string'&&/^(misket|cat_[a-z_]{1,40})$/.test(p.catId)?p.catId:'misket',hunger:score(p.hunger),joy:score(p.joy),energy:score(p.energy),streak:Math.max(0,Math.min(10000,Number(p.streak)||0)),streakStatus:typeof p.streakStatus==='string'?p.streakStatus.slice(0,80):'',updatedLabel:`Son bilgi: ${new Date(p.observedAt).toLocaleString('tr-TR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}`,observedAt:p.observedAt,feedReadyAt:Number.isFinite(p.feedReadyAt)?p.feedReadyAt:0,ready:true,...(extras?{extras}:{})};
 }catch{return null;}
}
export function widgetTimeline(props:CatWidgetProps){
 return Array.from({length:25},(_,i)=>{
  const at=Date.now()+i*900000,hours=Math.max(0,at-props.observedAt)/3600000;
  const changedDay=Math.floor((at+10800000)/86400000)!==Math.floor((props.observedAt+10800000)/86400000);
  return {date:new Date(at),props:{...props,hunger:Math.max(0,Math.round(props.hunger-hours*4)),joy:Math.max(0,Math.round(props.joy-hours*2)),energy:Math.max(0,Math.round(props.energy-hours*3)),streakStatus:changedDay?'Yeni gün · Oyunu aç':props.streakStatus}};
 });
}
/** Per-device (per-player) visit memory. Widget refreshes and background work never update it. */
export type VisitState={lastVisitAt?:number;returnedAt?:number;returnGapHours?:number};
/** Foreground session start: a long gap since the last session starts the welcome-back window. */
export function visitOnOpen(state:VisitState,now:number,welcomeAfterHours=72):VisitState{
 const gap=state.lastVisitAt?(now-state.lastVisitAt)/3600000:0;
 return gap>=welcomeAfterHours?{lastVisitAt:now,returnedAt:now,returnGapHours:gap}:{...state,lastVisitAt:now};
}
/** WidgetDataProvider: bridge summary + this device's visit memory → resolver input (no invented fields). */
export function toWidgetInput(summary:WidgetSummary,visit:VisitState):WidgetInput{
 const x=summary.extras;
 return {ready:summary.ready,catId:summary.catId||'misket',name:summary.name,observedAt:summary.observedAt,
  fullness:summary.ready?summary.hunger:undefined,joy:summary.ready?summary.joy:undefined,energy:summary.ready?summary.energy:undefined,
  // Older web builds send only the streak count: show it, never derive danger or breaks from it.
  streak:summary.ready?(x?{current:summary.streak,best:Math.max(x.streakBest||0,summary.streak),ready:!!x.streakReady,todayDone:!!x.streakDone,day:x.streakDay!,previous:x.streakPrevious}
   // day-1 + not done = "unknown today" → neutral pending flame, no warnings, count kept.
   :{current:summary.streak,best:summary.streak,ready:true,todayDone:false,day:Math.floor((summary.observedAt+10800000)/86400000)-1}):undefined,
  restUntil:x?.restUntil,lastFedAt:x?.lastFedAt,lastRestAt:x?.lastRestAt,lastCareAt:x?.lastCareAt,
  lastVisitAt:visit.lastVisitAt,returnedAt:visit.returnedAt,returnGapHours:visit.returnGapHours};
}
/** Widget props: v1 fields (iOS) + precomputed V2 frames and the sprite URIs they reference. */
export function buildWidgetProps(summary:WidgetSummary,visit:VisitState,now:number,sprites:Record<string,string>,previous:Codes={}){
 const available=(sprite:string)=>!!sprites[sprite];
 const models=buildTimeline(toWidgetInput(summary,visit),now,previous);
 const frames=models.map(m=>compactFrame(m,available));
 const used=new Set(frames.map(f=>f.cat));
 const refs:Record<string,string>={};
 for(const id of used)if(sprites[id])refs[id]=sprites[id];
 if(sprites[BASE_SPRITE])refs[BASE_SPRITE]=sprites[BASE_SPRITE];
 const {extras:_extras,...v1}=summary;
 return {props:{...v1,v:2,frames,sprites:refs} as CatWidgetProps,codes:models[0]?.codes||{}};
}
