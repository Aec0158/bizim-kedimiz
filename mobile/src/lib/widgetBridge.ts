import Constants,{ExecutionEnvironment} from 'expo-constants';
import {Platform} from 'react-native';
import {parseWidgetMessage,widgetTimeline} from './widgetData';
export const WIDGET_AVAILABLE=Constants.executionEnvironment!==ExecutionEnvironment.StoreClient;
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
