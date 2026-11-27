import Constants,{ExecutionEnvironment} from 'expo-constants';
import {AppState,Platform} from 'react-native';
import {requireOptionalNativeModule} from 'expo';
import {File,Paths} from 'expo-file-system';
import {buildWidgetProps,parseWidgetMessage,visitOnOpen,widgetTimeline,type VisitState,type WidgetSummary} from './widgetData';
import {androidSprites} from '../widgets/engine/androidSprites';
import type {Codes} from '../widgets/engine/resolver';
import {companionTimelines, type CardFrame, type CardTimeline} from '../widgets/companionCards';
// Expo Go has no widget extension. Loading expo-widgets there throws during module init, and
// Metro reports that as a fatal red-box even inside try/catch, so check the native module first.
export const WIDGET_AVAILABLE=Constants.executionEnvironment!==ExecutionEnvironment.StoreClient
 && Constants.appOwnership!=='expo'
 && (Platform.OS==='ios'||Platform.OS==='android')
 && requireOptionalNativeModule('ExpoWidgets')!=null;
let lastSignature='',lastAt=0,revision=0,lastSummary:WidgetSummary|null=null,lastOrigin='',codes:Codes={};
// Android resolves its bundled sprites by resource name. iOS retains the existing portrait cache.
async function spritesFor(catId:string,origin:string){
 if(Platform.OS==='android')return androidSprites(catId);
 try{
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Keep native code behind the availability guard.
  const {widgetsDirectory}=require('expo-widgets') as typeof import('expo-widgets');
  if(!widgetsDirectory)return {};
  const file=new File(widgetsDirectory,`head-v1-${catId}.png`);
  if(!file.exists)await File.downloadFileAsync(new URL(`/widget-cats/${catId}.png`,origin).href,file,{idempotent:true});
  return {base:file.uri};
 }catch{return {};}
}

// Per-device visit memory (this player's foreground sessions only).
const visitFile=()=>new File(Paths.document,'widget-v2-visits.json');
function readVisit():VisitState{
 try{const f=visitFile();return f.exists?JSON.parse(f.textSync()) as VisitState:{};}catch{return {};}
}
function writeVisit(state:VisitState){try{void visitFile().write(JSON.stringify(state));}catch{/* Widget memory is best-effort. */}}
let visit:VisitState={};
let tracking=false;
let awaitingVisit=true;
/** Starts foreground tracking once; app open/close also refresh the widget (event-driven). */
export function trackForeground(){
 if(tracking||!WIDGET_AVAILABLE)return;
 tracking=true;
 visit=readVisit();
 AppState.addEventListener('change',state=>{
  if(state==='active')awaitingVisit=true;
  else if(state==='background'){
   if(!awaitingVisit){visit={...visit,lastVisitAt:Date.now()};writeVisit(visit);}
   void render(true);
  }
 });
}

export async function syncWidget(raw:string,source:string,trusted:string){
 if(!WIDGET_AVAILABLE)return;
 const summary=parseWidgetMessage(raw,source,trusted);
 if(!summary)return;
 lastSummary=summary;lastOrigin=new URL(trusted).origin;
 if(summary.ready&&awaitingVisit&&AppState.currentState==='active'){
  visit=visitOnOpen(visit,Date.now());
  awaitingVisit=false;
  writeVisit(visit);
 }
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
  const now=Date.now();
  const cards=companionTimelines(summary,now,sprites);
  // Keep the platform entry points explicit and resolve them only after the Expo Go guard.
  if(Platform.OS==='ios'){
   // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro must evaluate the native entry only here.
   const {default:widget}=require('../widgets/CatWidget.ios') as typeof import('../widgets/CatWidget.ios');
   const {extras:_extras,...v1}=summary;
   if(summary.ready)widget.updateTimeline(widgetTimeline(v1));else widget.updateSnapshot(v1);
   // eslint-disable-next-line @typescript-eslint/no-require-imports -- Keep Expo Go out of the native entry.
   const {streakWidget,careWidget,calendarWidget}=require('../widgets/CareWidgets.ios') as typeof import('../widgets/CareWidgets.ios');
   updateCard(streakWidget,cards.streak);
   updateCard(careWidget,cards.care);
   updateCard(calendarWidget,cards.calendar);
  }else{
   // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro must evaluate the native entry only here.
   const {default:widget}=require('../widgets/CatWidget.android') as typeof import('../widgets/CatWidget.android');
   const built=buildWidgetProps(summary,visit,now,sprites,codes);
   codes=built.codes;
   widget.updateSnapshot(built.props);
   // eslint-disable-next-line @typescript-eslint/no-require-imports -- Keep Expo Go out of the native entry.
   const {streakWidget,careWidget,calendarWidget}=require('../widgets/CareWidgets.android') as typeof import('../widgets/CareWidgets.android');
   updateCard(streakWidget,cards.streak);
   updateCard(careWidget,cards.care);
   updateCard(calendarWidget,cards.calendar);
  }
  lastSignature=signature;lastAt=Date.now();
 }catch{/* A missing widget extension must never interrupt the game. */}
}

function updateCard<T>(widget:{
 updateTimeline(entries:{date:Date;props:CardTimeline<T>}[]):void;
 updateSnapshot(props:CardTimeline<T>):void;
},frames:CardFrame<T>[]){
 if(Platform.OS==='ios'&&frames.length){
  widget.updateTimeline(frames.map(frame=>({date:new Date(frame.at),props:{frames:[frame]}})));
 }else{
  widget.updateSnapshot({frames:[...frames].reverse()});
 }
}
