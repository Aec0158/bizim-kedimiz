import {Column,Text,Row} from '@expo/ui/jetpack-compose';
import {background,cornerRadius,fillMaxSize,paddingAll} from '@expo/ui/jetpack-compose/modifiers';
import {createWidget} from 'expo-widgets';
import type {CatWidgetProps} from './types';
const layout=(props:CatWidgetProps)=>{
 'widget';
 return <Column modifiers={[fillMaxSize(),background('#f7f0e8'),cornerRadius(22),paddingAll(16)]} verticalArrangement={{spacedBy:6}}>
  <Text style={{fontSize:11,fontWeight:"700"}} color="#934455">BİZİM KEDİMİZ</Text>
  <Text style={{fontSize:22,fontWeight:"700"}} color="#594536">{props.name||'Ortak evimiz'}</Text>
  <Row horizontalArrangement={{spacedBy:14}}><Text style={{fontSize:13}} color="#594536">Yemek %{props.hunger}</Text><Text style={{fontSize:13}} color="#594536">Mutluluk %{props.joy}</Text></Row>
  <Text style={{fontSize:13}} color="#594536">Enerji %{props.energy} · {props.streak} günlük seri</Text>
  <Text style={{fontSize:12}} color="#934455">{props.streakStatus||'Başlamak için oyunu aç'}</Text>
  <Text style={{fontSize:10}} color="#806a55">{props.updatedLabel||'Bilgiler oyun açılınca yenilenir.'}</Text>
 </Column>;
};
export default createWidget<CatWidgetProps>('BizimKedimizWidget',layout,{name:'Ortak evimiz',hunger:0,joy:0,energy:0,streak:0,streakStatus:'Başlamak için oyunu aç',updatedLabel:'Henüz eşitlenmedi',observedAt:0,feedReadyAt:0,ready:false});
