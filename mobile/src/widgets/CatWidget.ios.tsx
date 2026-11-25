import {Text,VStack,HStack} from '@expo/ui/swift-ui';
import {containerBackground,font,foregroundStyle,padding,widgetURL} from '@expo/ui/swift-ui/modifiers';
import {createWidget} from 'expo-widgets';
import type {CatWidgetProps} from './types';
const layout=(props:CatWidgetProps)=>{
 'widget';
 return <VStack alignment="leading" spacing={7} modifiers={[containerBackground('#f7f0e8','widget'),padding({all:14}),widgetURL('bizimkedimiz:///')]}>
  <Text modifiers={[font({size:12,weight:'semibold'}),foregroundStyle('#934455')]}>BİZİM KEDİMİZ</Text>
  <Text modifiers={[font({size:22,weight:'bold'}),foregroundStyle('#594536')]}>{props.name||'Ortak evimiz'}</Text>
  <HStack spacing={14}><Text>Yemek %{props.hunger}</Text><Text>Mutluluk %{props.joy}</Text></HStack>
  <Text modifiers={[font({size:14}),foregroundStyle('#594536')]}>Enerji %{props.energy} · {props.streak} günlük seri</Text>
  <Text modifiers={[font({size:12}),foregroundStyle('#934455')]}>{props.streakStatus||'Başlamak için oyunu aç'}</Text>
  <Text modifiers={[font({size:10}),foregroundStyle('#806a55')]}>{props.updatedLabel||'Bilgiler oyun açılınca yenilenir.'}</Text>
 </VStack>;
};
export default createWidget<CatWidgetProps>('BizimKedimizWidget',layout,{name:'Ortak evimiz',hunger:0,joy:0,energy:0,streak:0,streakStatus:'Başlamak için oyunu aç',updatedLabel:'Henüz eşitlenmedi',observedAt:0,feedReadyAt:0,ready:false});
