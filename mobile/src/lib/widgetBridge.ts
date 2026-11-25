import Constants,{ExecutionEnvironment} from 'expo-constants';
import {AppState,Platform} from 'react-native';
import {requireOptionalNativeModule} from 'expo';
import {File,Paths} from 'expo-file-system';
import {buildWidgetProps,parseWidgetMessage,visitOnOpen,widgetTimeline,type VisitState,type WidgetSummary} from './widgetData';
import {POSE_SPRITES} from '../widgets/engine/config';
import type {Codes} from '../widgets/engine/resolver';
// Expo Go has no widget extension. Loading expo-widgets there throws during module init, and
// Metro reports that as a fatal red-box even inside try/catch, so check the native module first.
export const WIDGET_AVAILABLE=Constants.executionEnvironment!==ExecutionEnvironment.StoreClient
 && Constants.appOwnership!=='expo'
 && (Platform.OS==='ios'||Platform.OS==='android')
 && requireOptionalNativeModule('ExpoWidgets')!=null;
let lastSignature='',lastAt=0,revision=0,lastSummary:WidgetSummary|null=null,lastOrigin='',codes:Codes={};
const assets=new Map<string,{expires:number;load:Promise<Record<string,string>>}>();

// WidgetAssetManager (device side): downloads the selected cat's pre-rendered pose sprites once and
// caches them in the shared widget directory. A missing pose falls back (engine/assets.ts) to another
// pose or the base portrait of the SAME cat; nothing is generated at runtime.
function spritesFor(catId:string,origin:string){
 const key=origin+'|'+catId;
 const cached=assets.get(key);
 if(cached&&cached.expires>Date.now())return cached.load;
 const pending={expires:Infinity,load:(async()=>{
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Keep the widget package behind the native availability guard.
  const {widgetsDirectory}=require('expo-widgets') as typeof import('expo-widgets');
  const out:Record<string,string>={};
  if(!widgetsDirectory)return out;
  const fetchOnce=async(name:string,path:string)=>{
   const file=new File(widgetsDirectory,name);
   if(!file.exists)await File.downloadFileAsync(new URL(path,origin).href,file,{idempotent:true});
   return file.uri;
  };
  const base=await fetchOnce(`head-v1-${catId}.png`,`/widget-cats/${catId}.png`).catch(()=>undefined);
  if(base)out.base=base;
  const poses=await Promise.all(POSE_SPRITES.map(id=>fetchOnce(`pose-v2-${catId}-${id}.webp`,`/widget-cats/poses/${catId}/${id}.webp`).then(uri=>[id,uri] as const).catch(()=>null)));
  for(const pose of poses)if(pose)out[pose[0]]=pose[1];
  return out;
 })().catch(()=>({}) as Record<string,string>)};
 assets.set(key,pending);
 void pending.load.then(found=>{if(Object.keys(found).length<POSE_SPRITES.length+1)pending.expires=Date.now()+600000;});
 return pending.load;
}

// Per-device visit memory (this player's foreground sessions only).
const visitFile=()=>new File(Paths.document,'widget-v2-visits.json');
function readVisit():VisitState{
 try{const f=visitFile();return f.exists?JSON.parse(f.textSync()) as VisitState:{};}catch{return {};}
}
function writeVisit(state:VisitState){try{void visitFile().write(JSON.stringify(state));}catch{/* Widget memory is best-effort. */}}
let visit:VisitState={};
let tracking=false;
/** Starts foreground tracking once; app open/close also refresh the widget (event-driven). */
export function trackForeground(){
 if(tracking||!WIDGET_AVAILABLE)return;
 tracking=true;
 visit=visitOnOpen(readVisit(),Date.now());writeVisit(visit);
 AppState.addEventListener('change',state=>{
  if(state==='active'){visit=visitOnOpen(visit,Date.now());writeVisit(visit);}
  else if(state==='background'){visit={...visit,lastVisitAt:Date.now()};writeVisit(visit);void render(true);}
 });
}

export async function syncWidget(raw:string,source:string,trusted:string){
 if(!WIDGET_AVAILABLE)return;
 const summary=parseWidgetMessage(raw,source,trusted);
 if(!summary)return;
 lastSummary=summary;lastOrigin=new URL(trusted).origin;
 if(summary.ready)visit={...visit,lastVisitAt:Date.now()};
 await render(false);
}

async function render(force:boolean){
 const summary=lastSummary;
 if(!summary)return;
 const current=++revision;
 const sprites=summary.ready&&summary.catId?await spritesFor(summary.catId,lastOrigin):{};
 if(current!==revision)return;
 if(sprites.base)summary.portraitUri=sprites.base;
 // Needs decay slowly, so the summary (minus timestamps) only changes on real events or threshold steps.
 const signature=JSON.stringify({...summary,updatedLabel:'',observedAt:0,feedReadyAt:0,sprites:Object.keys(sprites).length,returned:visit.returnedAt});
 if(!force&&signature===lastSignature&&Date.now()-lastAt<1800000)return;
 try{
  // Keep the platform entry points explicit and resolve them only after the Expo Go guard.
  if(Platform.OS==='ios'){
   // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro must evaluate the native entry only here.
   const {default:widget}=require('../widgets/CatWidget.ios') as typeof import('../widgets/CatWidget.ios');
   const {extras:_extras,...v1}=summary;
   if(summary.ready)widget.updateTimeline(widgetTimeline(v1));else widget.updateSnapshot(v1);
  }else{
   // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro must evaluate the native entry only here.
   const {default:widget}=require('../widgets/CatWidget.android') as typeof import('../widgets/CatWidget.android');
   const built=buildWidgetProps(summary,visit,Date.now(),sprites,codes);
   codes=built.codes;
   widget.updateSnapshot(built.props);
  }
  lastSignature=signature;lastAt=Date.now();
 }catch{/* A missing widget extension must never interrupt the game. */}
}
