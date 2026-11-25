import Constants,{ExecutionEnvironment} from 'expo-constants';
import {Platform} from 'react-native';
import {requireOptionalNativeModule} from 'expo';
import {File} from 'expo-file-system';
import {parseWidgetMessage,widgetTimeline} from './widgetData';
// Expo Go has no widget extension. Loading expo-widgets there throws during module init, and
// Metro reports that as a fatal red-box even inside try/catch, so check the native module first.
export const WIDGET_AVAILABLE=Constants.executionEnvironment!==ExecutionEnvironment.StoreClient
 && Constants.appOwnership!=='expo'
 && (Platform.OS==='ios'||Platform.OS==='android')
 && requireOptionalNativeModule('ExpoWidgets')!=null;
let lastSignature='',lastAt=0,revision=0;
const portraits=new Map<string,{expires:number;load:Promise<string|undefined>}>();

function portraitFor(catId:string,origin:string){
 const key=origin+'|'+catId;
 const cached=portraits.get(key);
 if(cached&&cached.expires>Date.now())return cached.load;
 const pending={expires:Infinity,load:(async()=>{
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Keep the widget package behind the native availability guard.
  const {widgetsDirectory}=require('expo-widgets') as typeof import('expo-widgets');
  if(!widgetsDirectory)return;
  const file=new File(widgetsDirectory,`head-v1-${catId}.png`);
  if(!file.exists)await File.downloadFileAsync(new URL(`/widget-cats/${catId}.png`,origin).href,file,{idempotent:true});
  return file.uri;
 })().catch(()=>undefined)};
 portraits.set(key,pending);
 void pending.load.then(uri=>{if(!uri)pending.expires=Date.now()+30000;});
 return pending.load;
}

export async function syncWidget(raw:string,source:string,trusted:string){
 if(!WIDGET_AVAILABLE)return;
 const summary=parseWidgetMessage(raw,source,trusted);
 if(!summary)return;
 const current=++revision;
 if(summary.ready&&summary.catId)summary.portraitUri=await portraitFor(summary.catId,new URL(trusted).origin);
 if(current!==revision)return;
 const signature=JSON.stringify({...summary,updatedLabel:'',observedAt:0});
 if(signature===lastSignature&&Date.now()-lastAt<30000)return;
 try{
  // Keep the platform entry points explicit and resolve them only after the Expo Go guard.
  if(Platform.OS==='ios'){
   // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro must evaluate the native entry only here.
   const {default:widget}=require('../widgets/CatWidget.ios') as typeof import('../widgets/CatWidget.ios');
   if(summary.ready)widget.updateTimeline(widgetTimeline(summary));else widget.updateSnapshot(summary);
  }else{
   // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro must evaluate the native entry only here.
   const {default:widget}=require('../widgets/CatWidget.android') as typeof import('../widgets/CatWidget.android');
   widget.updateSnapshot(summary);
  }
  lastSignature=signature;lastAt=Date.now();
 }catch{/* A missing widget extension must never interrupt the game. */}
}
