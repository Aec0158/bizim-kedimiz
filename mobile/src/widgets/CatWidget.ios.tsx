import {HStack, Image, Text, VStack, ZStack} from '@expo/ui/swift-ui';
import {aspectRatio, background, containerBackground, cornerRadius, font, foregroundStyle, frame, lineLimit, padding, resizable, widgetURL} from '@expo/ui/swift-ui/modifiers';
import {createWidget} from 'expo-widgets';
import type {CatWidgetProps} from './types';

const layout = (props: CatWidgetProps) => {
 'widget';
 const score = (value: number) => props.ready ? `%${value}` : '—';
 const metrics = [
  ['🍗', 'Açlık', props.hunger, '#FFD080'],
  ['♥', 'Mutluluk', props.joy, '#FFA9BD'],
  ['☾', 'Uyku', props.energy, '#CDBAFF'],
 ] as const;
 return <HStack spacing={10} modifiers={[frame({maxWidth: Infinity, maxHeight: Infinity}), containerBackground('#39254A', 'widget'), widgetURL('bizimkedimiz:///')]}>
  <ZStack alignment="topTrailing" modifiers={[frame({width: 62, height: 64})]}>
   <Text modifiers={[font({size: 38}), frame({width: 62, height: 64, alignment: 'bottomLeading'})]}>🔥</Text>
   <Text modifiers={[font({size: 15, weight: 'bold'}), foregroundStyle('#492A25'), padding({horizontal: 7, vertical: 3}), background('#FFD080'), cornerRadius(12)]}>{props.streak ?? 0}</Text>
  </ZStack>
  <VStack alignment="leading" spacing={7} modifiers={[padding({all: 9}), background('#51385F'), cornerRadius(15)]}>
   {metrics.map(([icon, label, value, color]) => <HStack key={label} spacing={4}>
    <Text modifiers={[frame({width: 17}), font({size: 13, weight: 'bold'}), foregroundStyle(color)]}>{icon}</Text>
    <Text modifiers={[frame({width: 47, alignment: 'leading'}), font({size: 11, weight: 'semibold'}), foregroundStyle('#FBEFFB')]}>{label}</Text>
    <Text modifiers={[frame({width: 37, alignment: 'trailing'}), lineLimit(1), font({size: 12, weight: 'bold'}), foregroundStyle(color)]}>{score(value)}</Text>
   </HStack>)}
  </VStack>
  <ZStack modifiers={[frame({width: 78, height: 108}), background('#68487B'), cornerRadius(19)]}>
   {props.portraitUri
    ? <Image uiImage={props.portraitUri} modifiers={[resizable(), aspectRatio({contentMode: 'fit'}), frame({width: 78, height: 98})]}/>
    : <Text modifiers={[font({size: 39})]}>🐱</Text>}
  </ZStack>
 </HStack>;
};

export default createWidget<CatWidgetProps>('BizimKedimizWidget', layout, {
 name: 'Misket', hunger: 0, joy: 0, energy: 0, streak: 0, streakStatus: '', updatedLabel: '', observedAt: 0, feedReadyAt: 0, ready: false,
});
