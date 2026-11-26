process.env.TZ='Europe/Istanbul';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveWidgetState as resolve,buildTimeline,bandFor,formatStreak,streakDay,needsAt} from '../src/widgets/engine/resolver.ts';
import {spriteFor,compactFrame,BASE_SPRITE} from '../src/widgets/engine/assets.ts';
import {WIDGET_CONFIG as C,GAME_DECAY_PER_HOUR,DECOR_DRAWABLES,POSE_SPRITES,SPRITE_FALLBACK} from '../src/widgets/engine/config.ts';
import {buildWidgetProps,toWidgetInput,visitOnOpen,parseWidgetMessage} from '../src/lib/widgetData.ts';
import {calculateNeed} from '../../src/domain.js';
import {existsSync,readdirSync} from 'node:fs';

const H=3600000,DAY=86400000;
// 26 Nov 2026, Istanbul local time (UTC+3).
const at=(h,m=0,days=0)=>Date.UTC(2026,10,26,h-3,m)+days*DAY;
const NOON=at(12);
// Widget semantics in, game semantics stored: hunger = need (100 - fullness), sleep = need (100 - energy).
function input({hunger=30,joy=60,sleep=30,streak=5,best,done=false,ready=true,observedAt=NOON,visit=observedAt,...rest}={}){
 return {ready:true,catId:'misket',name:'Misket',observedAt,fullness:100-hunger,joy,energy:100-sleep,
  streak:{current:streak,best:best??streak,ready,todayDone:done,day:streakDay(observedAt),previous:rest.previous||0},
  lastVisitAt:visit,...rest};
}
const r=(opts={},when)=>resolve(input(opts),when??opts.observedAt??NOON);

test('game decay constants mirror src/domain.js',()=>{
 for(const need of ['hunger','joy','energy'])assert.equal(100-calculateNeed({[need]:100,updatedAt:0},need,H),GAME_DECAY_PER_HOUR[need]);
});

test('widget converts game values: Açlık/Uyku are needs, Mutluluk stays joy',()=>{
 const m=r({hunger:25,joy:70,sleep:40});
 assert.deepEqual(m.stats.map(s=>[s.label,s.value]),[['Açlık',25],['Mutluluk',70],['Uyku',40]]);
 assert.deepEqual(needsAt(input({hunger:20,joy:50,sleep:20}),NOON+2*H),{hunger:28,joy:46,sleep:26});
});

test('S01–S08 daily streak states and messages',()=>{
 assert.equal(r({streak:0,best:0}).streak.state,'S01');
 assert.equal(r({streak:0,best:0}).message,'İlk serimizi başlatalım!');
 assert.equal(r({streak:0,best:0}).streak.flame,'wv2_flame_0');
 assert.equal(r({streak:4,joy:60}).streak.state,'S02');
 assert.equal(r({streak:4,joy:60}).message,'Bugünkü serimiz hazır!');
 const done=r({streak:4,done:true,joy:60});
 assert.equal(done.streak.state,'S03');assert.equal(done.streak.check,true);assert.equal(done.streak.alpha,1);
 assert.ok(r({streak:4}).streak.alpha<1,'pending flame is dimmer');
 assert.equal(r({streak:4,observedAt:at(18,30)}).streak.state,'S04');
 assert.equal(r({streak:4,observedAt:at(18,30)}).streak.ring,'wv2_ring_warn');
 assert.equal(r({streak:4,observedAt:at(21,30)}).streak.state,'S05');
 assert.equal(r({streak:4,observedAt:at(21,30)}).message,'Seri için son birkaç saat!');
 const urgent=r({streak:4,observedAt:at(23,20)});
 assert.equal(urgent.streak.state,'S06');assert.equal(urgent.message,'Bugünkü seri bitmek üzere.');assert.equal(urgent.streak.deadlineAt,at(24));
 const broken=r({streak:0,best:9,previous:9,joy:60});
 assert.equal(broken.streak.state,'S07');assert.equal(broken.streak.flame,'wv2_flame_out');assert.equal(broken.streak.count,0);
 assert.equal(broken.streak.previous,9);assert.equal(broken.message,'Yeniden başlayalım mı?');
 const milestone=r({streak:7,best:7,done:true});
 assert.equal(milestone.streak.state,'S08');assert.ok(milestone.props.some(p=>p.id==='confetti'));
 assert.equal(milestone.message,'7 gün! Birlikte başardık!');
 assert.equal(r({streak:7,best:20,done:true}).streak.state,'S03','milestone celebrates only the first time');
 assert.equal(r({streak:8,best:8,done:true}).streak.state,'S03');
 assert.equal(r({streak:0,best:0,ready:false}).streak.state,'S01','no partner yet → start state, no warnings');
});

test('flame tiers at every boundary (just below / at)',()=>{
 const tiers=[[0,0],[1,1],[2,1],[3,2],[6,2],[7,3],[13,3],[14,4],[29,4],[30,5],[59,5],[60,6],[99,6],[100,7],[199,7],[200,8],[364,8],[365,9],[1200,9]];
 for(const [count,tier] of tiers){const m=r({streak:count,best:Math.max(count,1),done:true});assert.equal(m.streak.tier,count===0?0:tier,`streak ${count}`);}
 assert.equal(r({streak:250,done:true}).streak.crown,true);
});

test('long streak never makes the cat happy (K08) and a broken streak keeps a happy cat (K09)',()=>{
 const k08=r({streak:120,done:true,joy:15});
 assert.equal(k08.streak.tier,7);assert.ok(['sad','wantsAttention','withdrawn'].includes(k08.pose.id));
 const k09=r({streak:0,best:12,joy:95,hunger:10,sleep:10});
 assert.equal(k09.streak.state,'S07');assert.equal(k09.message,'Yeniden başlayalım mı?');assert.equal(k09.streak.flame,'wv2_flame_out');assert.equal(k09.pose.id,'energetic');
});

test('A01–A07 absence of THIS player',()=>{
 const away=h=>r({joy:60,hunger:10,sleep:10,visit:NOON-h*H});
 assert.equal(away(0.5).message!=='',true);
 assert.equal(away(0.5).scenario.absence,'A0');
 assert.equal(away(3).scenario.absence,'A1');
 assert.equal(away(8).scenario.absence,'A6');
 assert.equal(away(13).pose.id,'curious');assert.equal(away(13).scenario.absence,'A01');assert.equal(away(13).message,'Biraz vakit geçirelim mi?');
 assert.equal(away(30).pose.id,'missYou');assert.equal(away(30).message,'Seni özledim.');
 assert.deepEqual(away(50).props.map(p=>p.id).sort(),['toy_ball','toy_mouse']);assert.equal(away(50).message,'Seni bekliyorum.');
 assert.equal(away(80).pose.id,'hurt');assert.equal(away(80).background.desaturate,true);
 assert.equal(away(130).pose.id,'blanketWrapped');assert.ok(away(130).props.some(p=>p.id==='blanket'));
 assert.equal(away(200).pose.id,'waitingInBed');assert.equal(away(200).message,'Geri dönmek ister misin?');
 assert.equal(away(400).message,'Her zaman buradayım.');
 // A07: welcome after a long absence; needs are NOT reset.
 const back=resolve({...input({joy:40,hunger:30,sleep:20,visit:NOON}),returnedAt:NOON,returnGapHours:100},NOON+H);
 assert.equal(back.pose.id,'welcoming');assert.equal(back.message,'Tekrar görüşmek güzel!');assert.equal(back.stats[1].value,38);
 const later=resolve({...input({joy:40,visit:NOON}),returnedAt:NOON,returnGapHours:100},NOON+4*H);
 assert.equal(later.scenario.welcome,undefined,'welcome is temporary');
 const reopened=resolve({...input({joy:40,visit:NOON+20*H}),returnedAt:NOON,returnGapHours:100},NOON+21*H);
 assert.equal(reopened.scenario.welcome,undefined,'reopening the app does not extend the welcome forever');
});

test('two players: partner care caps the absence tier; time since visit is per player',()=>{
 const neglected=resolve({...input({joy:60,hunger:10,sleep:10,visit:NOON-4*DAY})},NOON);
 assert.equal(neglected.pose.id,'hurt');
 const partnerCares=resolve({...input({joy:60,hunger:10,sleep:10,visit:NOON-4*DAY}),lastCareAt:NOON-2*H},NOON);
 assert.equal(partnerCares.pose.id,'missYou');assert.equal(partnerCares.background.desaturate,false);
 assert.equal(partnerCares.message,'Seni özledim.');
 const visit=visitOnOpen({lastVisitAt:NOON-4*DAY},NOON);
 assert.equal(visit.returnedAt,NOON);assert.ok(visit.returnGapHours>=96);
 assert.deepEqual(visitOnOpen({lastVisitAt:NOON-H},NOON),{lastVisitAt:NOON});
});

test('M01–M06 happiness bands',()=>{
 const m=joy=>r({joy,hunger:30,sleep:30});
 assert.equal(m(95).pose.id,'veryHappy');assert.ok(m(95).props.some(p=>p.id==='hearts'));assert.equal(m(95).scenario.joy,'M01');
 assert.equal(m(80).pose.id,'smiling');assert.equal(m(80).scenario.joy,'M02');
 assert.equal(m(60).pose.id,'normal');assert.equal(m(60).scenario.joy,'M03');
 assert.equal(m(40).pose.id,'pawOut');assert.equal(m(40).scenario.joy,'M04');
 assert.equal(m(20).pose.id,'wantsAttention','K05 full + unhappy asks for attention');assert.equal(m(20).message,'Biraz ilgiye ihtiyacım var.');
 assert.equal(r({joy:20,hunger:50}).pose.id,'sad');
 assert.equal(m(5).pose.id,'withdrawn');assert.ok(m(5).props.some(p=>p.id==='blanket'));assert.equal(m(5).message,'Birlikte biraz vakit geçirebiliriz.');
});

test('F01–F07 hunger (higher = hungrier)',()=>{
 const f=hunger=>r({hunger,joy:60,sleep:30});
 assert.equal(f(10).pose.id,'full');assert.equal(f(10).scenario.hunger,'F01');
 assert.equal(f(30).scenario.hunger,'F02');
 assert.ok(f(50).props.some(p=>p.id==='food_thought'));assert.equal(f(50).message,'Biraz mama iyi gider.');
 assert.equal(f(70).pose.id,'askingFood');assert.ok(f(70).props.some(p=>p.id==='bowl_empty'));assert.equal(f(70).message,'Mama zamanı!');
 assert.equal(f(85).pose.id,'pointingBowl');assert.equal(f(85).message,'Çok acıktım.');assert.equal(f(85).stats[0].critical,true);
 assert.equal(f(97).pose.id,'veryHungry');assert.equal(f(97).message,'Mama kabım boş.');assert.equal(f(97).stats[0].color,C.stats.critical.color);
 const fed=resolve({...input({hunger:30}),lastFedAt:NOON-5*60000},NOON);
 assert.equal(fed.pose.id,'eating');assert.ok(fed.props.some(p=>p.id==='bowl_full'));
 assert.notEqual(resolve({...input({hunger:30}),lastFedAt:NOON-20*60000},NOON).pose.id,'eating','F07 is temporary');
});

test('U01–U08 sleep need vs actually asleep',()=>{
 const u=sleep=>r({sleep,joy:60,hunger:30});
 assert.equal(u(10).scenario.sleep,'U01');assert.equal(u(30).scenario.sleep,'U02');
 assert.equal(u(50).pose.id,'slightlySleepy');assert.equal(u(50).message,'Biraz yoruldum.');
 assert.equal(u(70).pose.id,'yawning');assert.ok(u(70).props.some(p=>p.id==='zzz'));
 assert.equal(u(85).pose.id,'verySleepy');assert.ok(u(85).props.some(p=>p.id==='pillow'));
 assert.equal(u(97).pose.id,'dozing');assert.equal(u(97).message,'Uykuya ihtiyacım var.');
 const asleep=resolve({...input({sleep:20}),restUntil:NOON+30*60000},NOON);
 assert.equal(asleep.pose.id,'sleeping');assert.equal(asleep.message,'Misket uyuyor.');assert.equal(asleep.background.key,'sleepNavy');
 assert.equal(asleep.background.overlay,null);
 assert.equal(u(97).pose.id==='sleeping',false,'high sleep need is not sleeping');
 const woke=resolve({...input({sleep:10}),restUntil:NOON-10*60000},NOON);
 assert.equal(woke.pose.id,'stretching');assert.equal(woke.message,'Günaydın!');
});

test('time of day is secondary and never changes needs; critical beats it',()=>{
 const overlays=[[7,'wv2_atm_morning'],[13,'wv2_atm_day'],[18,'wv2_atm_sunset'],[22,'wv2_atm_evening'],[3,'wv2_atm_night']];
 for(const [h,overlay] of overlays){const m=r({observedAt:at(h),streak:3,done:true});assert.equal(m.background.overlay,overlay,`${h}:00`);assert.equal(m.stats[0].value,30);}
 assert.equal(r({observedAt:at(13),hunger:90}).background.overlay,null);
 const k15=r({observedAt:at(0,30,1),hunger:10,sleep:10,joy:95,visit:at(0,20,1)});
 assert.equal(k15.background.overlay,'wv2_atm_night');assert.equal(k15.pose.id,'energetic','midnight but energetic (K15)');
});

test('K01–K16 combinations',()=>{
 assert.equal(r({hunger:85,joy:90,sleep:20}).scenario.combo,'K01');
 const k02=r({hunger:85,joy:20,sleep:20});assert.equal(k02.pose.id,'hungrySad');assert.equal(k02.scenario.combo,'K02');assert.ok(k02.props.some(p=>p.id==='bowl_empty'));
 const k03=r({hunger:85,joy:60,sleep:70});assert.equal(k03.pose.id,'hungrySleepy');assert.ok(k03.stats[0].emphasized&&k03.stats[2].emphasized);
 const k04=r({hunger:20,joy:85,sleep:70});assert.equal(k04.pose.id,'happySleepy');assert.ok(k04.props.some(p=>p.id==='pillow'));
 const k05=r({hunger:10,joy:20,sleep:20});assert.equal(k05.pose.id,'wantsAttention');assert.ok(!k05.props.some(p=>p.id.startsWith('bowl')));
 const k06=r({hunger:10,joy:95,sleep:10,done:true,visit:NOON-3*H});assert.equal(k06.pose.id,'energetic');assert.equal(k06.message,'Bugün harika hissediyorum!');assert.equal(k06.background.key,'mint');
 const k07=r({hunger:90,joy:15,sleep:85});
 assert.equal(k07.scenario.combo,'K07');assert.equal(k07.pose.reason,'critical-hunger');
 assert.equal(k07.message,'Çok acıktım.','only one message');assert.ok(k07.stats.every(s=>s.emphasized));
 assert.equal(r({hunger:85,joy:15,sleep:90}).pose.reason,'critical-sleep','highest critical wins');
 assert.equal(r({hunger:88,joy:60,sleep:88}).pose.reason,'critical-hunger','tie → hunger');
 const k08=r({streak:100,done:true,joy:15});assert.equal(k08.streak.tier,7);assert.notEqual(k08.pose.id,'veryHappy');
 const k10=r({hunger:20,joy:70,sleep:20,visit:NOON-75*H});assert.equal(k10.pose.id,'hurt');assert.ok(!k10.stats.some(s=>s.critical));assert.equal(k10.message,'Uzun zaman oldu.');
 const k11=r({streak:9,observedAt:at(22),hunger:92});assert.equal(k11.streak.state,'S05');assert.equal(k11.message,'Seri için son birkaç saat!');assert.equal(k11.pose.reason,'critical-hunger');
 const k12=resolve({...input({streak:120,done:true,observedAt:at(23)}),restUntil:at(23,40)},at(23));
 assert.equal(k12.streak.flame,'wv2_flame_7');assert.equal(k12.pose.id,'sleeping');assert.equal(k12.background.key,'sleepNavy');
 const k13=r({streak:365,best:400,done:true,joy:95,hunger:30,sleep:30});
 assert.equal(k13.streak.flame,'wv2_flame_9');assert.equal(k13.background.key,'anniversary');assert.ok(k13.props.some(p=>p.id==='crown'));assert.equal(k13.pose.id,'veryHappy');
 const k14=resolve({...input({hunger:92,joy:50,visit:NOON}),returnedAt:NOON,returnGapHours:200},NOON+H);
 assert.equal(k14.pose.reason,'critical-hunger');assert.equal(k14.stats[0].critical,true);assert.match(k14.message,/Tekrar görüşmek güzel!.*Çok acıktım|Mama kabım boş/);
 const k16=resolve(input({streak:6,done:true,hunger:50,observedAt:at(9)}),at(17));
 assert.equal(k16.streak.state,'S03');assert.equal(k16.stats[0].value,82);assert.equal(k16.pose.reason,'critical-hunger');assert.equal(k16.message,'Çok acıktım.');
});

test('every band edge: just below / at the threshold, and hysteresis prevents flicker',()=>{
 const edges=[[C.hungerBands,'hunger'],[C.sleepBands,'sleep'],[C.joyBands,'joy']];
 for(const [bands,need] of edges){
  for(let i=1;i<bands.length;i++){
   const edge=bands[i].min;
   assert.equal(bandFor(edge-1,bands).id,bands[i-1].id,`${need} ${edge-1}`);
   assert.equal(bandFor(edge,bands).id,bands[i].id,`${need} ${edge}`);
   assert.equal(bandFor(edge,bands,bands[i-1].id).id,bands[i-1].id,`${need} ${edge} keeps previous band`);
   assert.equal(bandFor(edge+C.hysteresis+1,bands,bands[i-1].id).id,bands[i].id,`${need} leaves band beyond margin`);
  }
 }
 assert.equal(r({hunger:79}).stats[0].critical,false);assert.equal(r({hunger:80}).stats[0].critical,true);
 assert.equal(r({sleep:79}).pose.reason!=='critical-sleep',true);assert.equal(r({sleep:80}).pose.reason,'critical-sleep');
 assert.equal(r({joy:29}).pose.reason,'low-joy');assert.notEqual(r({joy:30}).pose.reason,'low-joy');
 const prev=resolve(input({hunger:62}),NOON).codes;
 assert.equal(resolve(input({hunger:59}),NOON,prev).scenario.hunger,'F04','59 after 62 stays in F04');
});

test('midnight rollover keeps the streak and opens the new day',()=>{
 const inp=input({streak:5,done:true,observedAt:at(23,30)});
 const before=resolve(inp,at(23,50));assert.equal(before.streak.state,'S03');
 const after=resolve(inp,at(0,30,1));
 assert.equal(after.streak.state,'S02');assert.equal(after.streak.count,5);assert.equal(after.streak.check,false);
 assert.equal(after.streak.deadlineAt,at(24,0,1));
 const frames=buildTimeline(inp,at(23,30));
 assert.ok(frames.some(f=>f.at===at(24)),'a frame starts exactly at the new streak day');
});

test('stale or missing data never resets the streak or goes critical',()=>{
 const notDone=input({streak:5,done:false,observedAt:at(20)});
 const nextDay=resolve(notDone,at(10,0,1));
 assert.equal(nextDay.streak.count,5);assert.notEqual(nextDay.streak.state,'S07');assert.equal(nextDay.streak.uncertain,true);
 assert.equal(nextDay.streak.ring,null,'no danger without fresh data');
 assert.equal(nextDay.stale,true);
 const missing=resolve({ready:true,catId:'misket',name:'Misket',observedAt:NOON},NOON+3*DAY);
 assert.ok(missing.stats.every(s=>s.value===null&&!s.critical&&s.text==='—'));assert.equal(missing.pose.priority>2,true);
 assert.equal(missing.streak.state,'S01');
 const longStale=resolve(input({hunger:20,observedAt:NOON}),NOON+5*DAY);
 assert.equal(longStale.stats[0].value,20+4*C.extrapolateMaxHours,'extrapolation stops at the stale horizon');
 const signedOut=resolve({ready:false,catId:'misket',name:'Misket',observedAt:0},NOON);
 assert.equal(signedOut.message,'Oyunu açınca güncellenirim.');assert.equal(signedOut.props.length,0);
});

test('streak ≥1000 text never overflows',()=>{
 assert.equal(formatStreak(999),'999');assert.equal(formatStreak(1000),'1.000');assert.equal(formatStreak(1234),'1.234');
 assert.equal(formatStreak(9999),'9.999');assert.equal(formatStreak(12345),'12B');
 for(const n of [0,7,99,365,1000,5000,10000,99999])assert.ok(formatStreak(n).length<=5,String(n));
 assert.equal(r({streak:1500,best:1500,done:true}).streak.text,'1.500');
});

test('asset fallback stays on the same cat and every referenced drawable exists',()=>{
 for(const pose of Object.keys(C.poses))assert.ok(POSE_SPRITES.includes(C.poses[pose]),pose);
 assert.equal(spriteFor('yawning',()=>true),'yawn');
 assert.equal(spriteFor('yawning',s=>s==='content'),'content');
 assert.equal(spriteFor('yawning',()=>false),BASE_SPRITE);
 for(const sprite of Object.keys(SPRITE_FALLBACK))assert.ok(POSE_SPRITES.includes(sprite));
 const drawables=new Set(readdirSync(new URL('../assets/widget/drawable/',import.meta.url)).map(f=>f.replace(/\.png$/,'')));
 for(const name of DECOR_DRAWABLES)assert.ok(drawables.has(name),name);
 for(const cat of ['misket','cat_galaxy','cat_ottoman_sultan'])for(const pose of POSE_SPRITES){
  const file=new URL(`../../public/widget-cats/poses/${cat}/${pose}.webp`,import.meta.url);
  if(existsSync(new URL(`../../public/widget-cats/poses/${cat}/`,import.meta.url)))assert.ok(existsSync(file),`${cat}/${pose}`);
 }
});

test('timeline frames are precomputed, deduplicated and pickable by time; props stay small',()=>{
 const origin='https://bizim-kedimiz.onrender.com/';
 const summary=parseWidgetMessage(JSON.stringify({type:'bizim-widget',version:1,summary:{name:'Misket',catId:'misket',hunger:70,joy:80,energy:60,streak:12,streakStatus:'',observedAt:NOON,feedReadyAt:0,
  streakBest:12,streakReady:true,streakDone:false,streakDay:streakDay(NOON),streakPrevious:0,restUntil:0,lastFedAt:NOON-H,lastRestAt:0,lastCareAt:NOON-H}}),origin,origin);
 const input=toWidgetInput(summary,{lastVisitAt:NOON});
 assert.equal(input.fullness,70);assert.equal(input.streak.current,12);assert.equal(input.restUntil,undefined);
 const sprites={base:'file:///b.png',normal:'file:///n.webp',hungry:'file:///h.webp',pawout:'file:///p.webp',content:'file:///c.webp',happy:'file:///hp.webp'};
 const {props}=buildWidgetProps(summary,{lastVisitAt:NOON},NOON,sprites);
 assert.equal(props.v,2);assert.ok(props.frames.length>10);
 assert.ok(props.frames.every((f,i)=>i===0||f.t>props.frames[i-1].t));
 assert.ok(props.frames.every(f=>props.sprites[f.cat]),'every frame references a known sprite of this cat');
 assert.ok(JSON.stringify(props).length<120000,`props size ${JSON.stringify(props).length}`);
 const pick=now=>props.frames.reduce((f,x)=>x.t<=now?x:f,props.frames[0]);
 assert.equal(pick(NOON).sc,'12');
 assert.ok(pick(at(22,30)).rg,'streak warning appears later without the app');
 assert.equal(compactFrame(resolve(input,NOON),()=>false).cat,BASE_SPRITE);
});

test('older web builds (count only) show the count without inventing warnings',()=>{
 const origin='https://bizim-kedimiz.onrender.com/';
 const summary=parseWidgetMessage(JSON.stringify({type:'bizim-widget',version:1,summary:{name:'Misket',catId:'misket',hunger:70,joy:80,energy:60,streak:12,streakStatus:'',observedAt:at(23),feedReadyAt:0}}),origin,origin);
 const m=resolve(toWidgetInput(summary,{}),at(23));
 assert.equal(m.streak.count,12);assert.equal(m.streak.ring,null);assert.notEqual(m.streak.state,'S07');
});
