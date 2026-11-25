import Constants,{ExecutionEnvironment} from 'expo-constants';
import {Platform} from 'react-native';
import {requireOptionalNativeModule} from 'expo';
import {parseWidgetMessage,widgetTimeline} from './widgetData';
// Expo Go has no widget extension. Loading expo-widgets there throws during module init, and
// Metro reports that as a fatal red-box even inside try/catch, so check the native module first.
export const WIDGET_AVAILABLE=Constants.executionEnvironment!==ExecutionEnvironment.StoreClient
 && Constants.appOwnership!=='expo'
 && (Platform.OS==='ios'||Platform.OS==='android')
 && requireOptionalNativeModule('ExpoWidgets')!=null;
let lastSignature='',lastAt=0;
export function syncWidget(raw:string,source:string,trusted:string){
 if(!WIDGET_AVAILABLE)return;
 const summary=parseWidgetMessage(raw,source,trusted);
 if(!summary)return;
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
