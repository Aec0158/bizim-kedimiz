import Constants,{ExecutionEnvironment} from 'expo-constants';
import {Platform} from 'react-native';
import {requireOptionalNativeModule} from 'expo';
import {parseWidgetMessage,widgetTimeline} from './widgetData';
// Expo Go has no widget extension. Loading expo-widgets there throws during module init, and
// Metro reports that as a fatal red-box even inside try/catch, so check the native module first.
export const WIDGET_AVAILABLE=Constants.executionEnvironment!==ExecutionEnvironment.StoreClient&&requireOptionalNativeModule('ExpoWidgets')!=null;
let lastSignature='',lastAt=0;
export async function syncWidget(raw:string,source:string,trusted:string){
 if(!WIDGET_AVAILABLE)return;
 const summary=parseWidgetMessage(raw,source,trusted);
 if(!summary)return;
 const signature=JSON.stringify({...summary,updatedLabel:'',observedAt:0});
 if(signature===lastSignature&&Date.now()-lastAt<30000)return;
 try{
  const {default:widget}=await import('../widgets/CatWidget');
  if(Platform.OS==='ios'&&summary.ready)widget.updateTimeline(widgetTimeline(summary));else widget.updateSnapshot(summary);
  lastSignature=signature;lastAt=Date.now();
 }catch{/* A missing widget extension must never interrupt the game. */}
}
