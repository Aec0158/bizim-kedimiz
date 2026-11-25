import {Box, Column, Image, Row, Text} from '@expo/ui/jetpack-compose';
import {background, cornerRadius, fillMaxHeight, fillMaxSize, fillMaxWidth, height, padding, size, width} from '@expo/ui/jetpack-compose/modifiers';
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
 return <Box modifiers={[fillMaxSize(), background('#39254A'), cornerRadius(24)]}>
  <Box modifiers={[fillMaxSize(), padding(10, 0, 0, 0)]} contentAlignment="centerStart">
   <Box modifiers={[size(58, 66)]} contentAlignment="bottomStart">
    <Text style={{fontSize: 38}}>🔥</Text>
    <Box modifiers={[fillMaxSize()]} contentAlignment="topEnd">
     <Box modifiers={[background('#FFD080'), cornerRadius(12), padding(7, 3, 7, 3)]} contentAlignment="center">
      <Text color="#492A25" style={{fontSize: 15, fontWeight: '700'}}>{props.streak ?? 0}</Text>
     </Box>
    </Box>
   </Box>
  </Box>
  <Box modifiers={[fillMaxSize()]} contentAlignment="center">
   <Column modifiers={[width(111), background('#51385F'), cornerRadius(15), padding(7, 5, 7, 5)]}>
    {metrics.map(([icon, label, value, color]) => <Row key={label} modifiers={[fillMaxWidth(), height(28)]} verticalAlignment="center">
     <Text modifiers={[width(18)]} color={color} style={{fontSize: 12, fontWeight: '700'}}>{icon}</Text>
     <Text modifiers={[width(48)]} color="#FBEFFB" maxLines={1} style={{fontSize: 10, fontWeight: '600'}}>{label}</Text>
     <Text color={color} maxLines={1} style={{fontSize: 12, fontWeight: '700'}}>{score(value)}</Text>
    </Row>)}
   </Column>
  </Box>
  <Box modifiers={[fillMaxSize()]} contentAlignment="centerEnd">
   <Box modifiers={[width(75), fillMaxHeight(), background('#68487B'), cornerRadius(24)]} contentAlignment="centerEnd">
    {props.portraitUri
     ? <Image source={{uri: props.portraitUri}} contentScale="fit" contentDescription={props.name} modifiers={[size(75, 97)]}/>
     : <Text style={{fontSize: 37}}>🐱</Text>}
   </Box>
  </Box>
 </Box>;
};

export default createWidget<CatWidgetProps>('BizimKedimizWidget', layout, {
 name: 'Misket', hunger: 0, joy: 0, energy: 0, streak: 0, streakStatus: '', updatedLabel: '', observedAt: 0, feedReadyAt: 0, ready: false,
});
