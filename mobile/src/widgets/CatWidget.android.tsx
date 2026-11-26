import {Box, Button, Column, Image, Row, Text} from '@expo/ui/jetpack-compose';
import {background, cornerRadius, fillMaxSize, fillMaxWidth, height, padding, size, width} from '@expo/ui/jetpack-compose/modifiers';
import {createWidget} from 'expo-widgets';
import type {CatWidgetProps} from './types';

// Dynamic widget V2 (Glance via expo-widgets). This function is serialised and evaluated by the
// widget's own Hermes runtime on every render, so it must stay self-contained: the app precomputes
// frames with the shared resolver (src/widgets/engine) and this layout only picks the frame for
// Date.now() — no per-second timers, no animation. Drawable names (wv2_*) are bundled app resources;
// cat sprites are file URIs of pre-rendered PNG/WebP poses of the selected cat.
// Taps: every region is a transparent Button whose target opens the matching screen (see
// plugins/withWidgetV2.js). The press handler returns nothing, so a tap never changes widget data.
const layout = (props: CatWidgetProps) => {
 'widget';
 const frames = props.frames || [];
 const now = Date.now();
 let f = frames[0];
 for (let i = 1; i < frames.length; i++) if (frames[i].t <= now) f = frames[i];
 const tap = (target: string) => ({target}) as object;
 if (!f) {
  return <Box modifiers={[fillMaxSize(), background('#7E62C9'), cornerRadius(26)]} contentAlignment="center">
   <Image source={{uri: 'wv2_sheen'}} contentScale="crop" modifiers={[fillMaxSize()]}/>
   <Button {...tap('cat')} modifiers={[fillMaxSize()]}>
    <Column horizontalAlignment="center">
     <Image source={{uri: 'wv2_flame_0'}} contentScale="fit" modifiers={[size(40, 44)]}/>
     <Text color="#FFFFFF" style={{fontSize: 14, fontWeight: '700'}}>{props.ready === false ? 'Başlamak için oyunu aç' : 'Bizim Kedimiz'}</Text>
    </Column>
   </Button>
  </Box>;
 }
 const sprites = props.sprites || {};
 const cat = sprites[f.cat] || sprites.base;
 const pr = f.pr || {};
 const left = f.dl ? Math.max(0, Math.ceil((f.dl - now) / 3600000)) : 99;
 const sub = left <= 1 ? '1 sa’ten az' : left <= 6 ? `${left} sa kaldı` : f.sb;
 const countSize = f.sc.length <= 2 ? 24 : f.sc.length === 3 ? 20 : f.sc.length <= 5 ? 16 : 14;
 const hoursOld = props.observedAt ? Math.floor((now - props.observedAt) / 3600000) : 0;
 const targets = ['hunger', 'joy', 'sleep'];
 return <Box modifiers={[fillMaxSize(), background(f.bg), cornerRadius(26)]}>
  <Image source={{uri: 'wv2_sheen'}} contentScale="crop" modifiers={[fillMaxSize()]}/>
  {f.ov ? <Image source={{uri: f.ov}} contentScale="crop" modifiers={[fillMaxSize()]}/> : null}
  {f.ds ? <Image source={{uri: 'wv2_desat'}} contentScale="crop" modifiers={[fillMaxSize()]}/> : null}
  <Box modifiers={[fillMaxSize(), padding(64, 4, 116, 4)]} contentAlignment="center">
   {pr.sky ? <Image source={{uri: pr.sky}} contentScale="crop" modifiers={[fillMaxSize()]}/> : null}
   <Button {...tap('cat')} modifiers={[fillMaxSize()]}>
    <Column horizontalAlignment="center">
     <Box modifiers={[fillMaxWidth(), height(106)]} contentAlignment="bottomCenter">
      {pr.top2 ? <Box modifiers={[fillMaxSize()]} contentAlignment="topStart"><Image source={{uri: pr.top2}} contentScale="fit" modifiers={[size(38, 32)]}/></Box> : null}
      {pr.top ? <Box modifiers={[fillMaxSize()]} contentAlignment="topEnd"><Image source={{uri: pr.top}} contentScale="fit" modifiers={[size(44, 36)]}/></Box> : null}
      {pr.br ? <Box modifiers={[fillMaxSize()]} contentAlignment="bottomEnd"><Image source={{uri: pr.br}} contentScale="fit" modifiers={[size(52, 36)]}/></Box> : null}
      {cat ? <Image source={{uri: cat}} contentScale="fit" contentDescription={props.name} modifiers={[fillMaxWidth(), height(104)]}/> : null}
      {pr.bl ? <Box modifiers={[fillMaxSize()]} contentAlignment="bottomStart"><Image source={{uri: pr.bl}} contentScale="fit" modifiers={[size(46, 32)]}/></Box> : null}
      {pr.over ? <Box modifiers={[fillMaxSize()]} contentAlignment="bottomCenter"><Image source={{uri: pr.over}} contentScale="fit" modifiers={[fillMaxWidth(), height(34)]}/></Box> : null}
     </Box>
     <Text color={f.ink} maxLines={2} style={{fontSize: 11, fontWeight: '700', textAlign: 'center'}}>{f.m}</Text>
    </Column>
   </Button>
  </Box>
  <Box modifiers={[fillMaxSize(), padding(8, 6, 0, 6)]} contentAlignment="centerStart">
   <Button {...tap('streak')} modifiers={[width(58)]}>
    <Column horizontalAlignment="center" modifiers={[width(58)]}>
     <Box modifiers={[size(58, 62)]} contentAlignment="center">
      {f.rg ? <Image source={{uri: f.rg}} contentScale="fit" modifiers={[size(60, 60)]}/> : null}
      <Image source={{uri: f.fl}} contentScale="fit" alpha={f.fa} modifiers={[size(50, 56)]}/>
      {f.ck ? <Box modifiers={[fillMaxSize()]} contentAlignment="bottomEnd"><Image source={{uri: 'wv2_check'}} contentScale="fit" modifiers={[size(18, 18)]}/></Box> : null}
     </Box>
     <Text color={f.ink} maxLines={1} style={{fontSize: countSize, fontWeight: '800'}}>{f.sc}</Text>
     <Text color={f.ink} maxLines={1} style={{fontSize: 9, fontWeight: '600'}}>{sub}</Text>
    </Column>
   </Button>
  </Box>
  <Box modifiers={[fillMaxSize(), padding(0, 8, 8, 8)]} contentAlignment="centerEnd">
   <Column modifiers={[width(108), background(f.pn), cornerRadius(16), padding(7, 6, 7, 6)]}>
    {f.s.map((row, i) => <Button key={targets[i]} {...tap(targets[i])} modifiers={[width(94), height(37)]}>
     <Column modifiers={[width(94), height(37), background(row[6] === 1 ? '#FFE6DF' : row[6] === 2 ? '#FFF5EA' : f.pn), cornerRadius(9), padding(3, 3, 3, 2)]}>
      <Row verticalAlignment="center" modifiers={[width(88), height(19)]}>
       <Image source={{uri: row[6] === 1 ? 'wv2_ic_alert' : row[0]}} contentScale="fit" modifiers={[size(14, 14)]}/>
       <Text color={row[6] === 1 ? '#7A1F0E' : row[6] === 2 ? '#5B3B57' : f.ink} maxLines={1} modifiers={[width(48), padding(3, 0, 0, 0)]} style={{fontSize: 9, fontWeight: '600'}}>{row[1]}</Text>
       <Text color={row[6] === 1 ? '#C0290F' : row[6] === 2 ? '#8A3F6E' : f.ink} maxLines={1} style={{fontSize: 11, fontWeight: '800'}}>{row[2]}</Text>
      </Row>
      <Box modifiers={[width(88), height(7), background(row[5]), cornerRadius(4)]} contentAlignment="centerStart">
       {row[3] > 0 ? <Box modifiers={[width(Math.max(1, Math.round(88 * row[3]))), height(7), background(row[4]), cornerRadius(4)]}/> : null}
      </Box>
     </Column>
    </Button>)}
   </Column>
  </Box>
  {f.sl || hoursOld >= 6 ? <Box modifiers={[fillMaxSize(), padding(10, 0, 0, 5)]} contentAlignment="bottomStart">
   <Text color={f.ink} style={{fontSize: 8, fontWeight: '600'}}>{`↻ ${hoursOld} sa önce`}</Text>
  </Box> : null}
 </Box>;
};

export default createWidget<CatWidgetProps>('BizimKedimizWidget', layout, {
 name: 'Misket', hunger: 0, joy: 0, energy: 0, streak: 0, streakStatus: '', updatedLabel: '', observedAt: 0, feedReadyAt: 0, ready: false, v: 2, frames: [], sprites: {},
});
