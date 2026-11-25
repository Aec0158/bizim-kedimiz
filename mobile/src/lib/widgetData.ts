import type {CatWidgetProps} from '../widgets/types';
const score=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)?Math.max(0,Math.min(100,Math.round(value))):0;
export function parseWidgetMessage(raw:string,source:string,trusted:string):CatWidgetProps|null{
 try{
  if(raw.length>4096||new URL(source).origin!==new URL(trusted).origin)return null;
  const data=JSON.parse(raw);
  if(data.type!=='bizim-widget'||data.version!==1)return null;
  if(data.clear)return {name:'Ortak evimiz',hunger:0,joy:0,energy:0,streak:0,streakStatus:'Başlamak için oyunu aç',updatedLabel:'Oturum kapalı',observedAt:0,feedReadyAt:0,ready:false};
  if(!data.summary||typeof data.summary.name!=='string'||!Number.isFinite(data.summary.observedAt))return null;
  const p=data.summary;
  return {name:p.name.slice(0,24),catId:typeof p.catId==='string'&&/^(misket|cat_[a-z_]{1,40})$/.test(p.catId)?p.catId:'misket',hunger:score(p.hunger),joy:score(p.joy),energy:score(p.energy),streak:Math.max(0,Math.min(10000,Number(p.streak)||0)),streakStatus:typeof p.streakStatus==='string'?p.streakStatus.slice(0,80):'',updatedLabel:`Son bilgi: ${new Date(p.observedAt).toLocaleString('tr-TR',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}`,observedAt:p.observedAt,feedReadyAt:Number.isFinite(p.feedReadyAt)?p.feedReadyAt:0,ready:true};
 }catch{return null;}
}
export function widgetTimeline(props:CatWidgetProps){
 return Array.from({length:25},(_,i)=>{
  const at=Date.now()+i*900000,hours=Math.max(0,at-props.observedAt)/3600000;
  const changedDay=Math.floor((at+10800000)/86400000)!==Math.floor((props.observedAt+10800000)/86400000);
  return {date:new Date(at),props:{...props,hunger:Math.max(0,Math.round(props.hunger-hours*4)),joy:Math.max(0,Math.round(props.joy-hours*2)),energy:Math.max(0,Math.round(props.energy-hours*3)),streakStatus:changedDay?'Yeni gün · Oyunu aç':props.streakStatus}};
 });
}
