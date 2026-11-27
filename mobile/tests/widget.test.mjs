import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseWidgetMessage,widgetTimeline} from '../src/lib/widgetData.ts';
import {companionTimelines} from '../src/widgets/companionCards.ts';
import {streakDay} from '../src/widgets/engine/resolver.ts';
import {planVisitReminder,readReminderCommand,VISIT_REMINDER_ID} from '../src/lib/reminderPlan.ts';
const origin='https://bizim-kedimiz.onrender.com/',now=Date.now();
const message=JSON.stringify({type:'bizim-widget',version:1,summary:{name:'Mağrur',catId:'cat_ottoman_sultan',hunger:70,joy:80,energy:90,streak:3,streakStatus:'Bugün tamam',observedAt:now,feedReadyAt:now+900000}});
test('widget accepts only expected messages from the game origin and bounds values',()=>{
 assert.equal(parseWidgetMessage(message,'https://evil.test/',origin),null);
 assert.equal(parseWidgetMessage('{bad',origin,origin),null);
 assert.equal(parseWidgetMessage(message+' '.repeat(5000),origin,origin),null);
 assert.equal(parseWidgetMessage(message.replace('"hunger":70,',''),origin,origin),null);
 const parsed=parseWidgetMessage(message,origin,origin);
 assert.equal(parsed.name,'Mağrur');assert.equal(parsed.catId,'cat_ottoman_sultan');assert.equal(parsed.streak,3);
 assert.equal(parseWidgetMessage(message.replace('cat_ottoman_sultan','../not-an-asset'),origin,origin).catId,'misket');
 assert.equal('room' in parsed,false);assert.equal('token' in parsed,false);
 assert.equal(parseWidgetMessage('{"type":"bizim-widget","version":1,"clear":true}',origin,origin).ready,false);
});
test('iOS timeline retains the existing hourly need decay',()=>{
 const props=parseWidgetMessage(message,origin,origin),entries=widgetTimeline(props);
 assert.equal(entries.length,25);
 assert.equal(entries[4].props.hunger,66);assert.equal(entries[4].props.joy,78);assert.equal(entries[4].props.energy,87);
});

test('companion widgets distinguish partial care, completed days and a new unsynced day',()=>{
 const at=Date.UTC(2026,10,26,19,30);
 const full=JSON.parse(message);
 Object.assign(full.summary,{
  observedAt:at,streakDay:streakDay(at),streakReady:true,streakDone:false,
  streakPeopleDone:1,streakWeek:[0,0,0,1,2,2,1],hunger:40,
 });
 const summary=parseWidgetMessage(JSON.stringify(full),origin,origin);
 const cards=companionTimelines(summary,at,{attention:'attention-sprite'});
 assert.deepEqual(cards.streak[0].data,{count:'3',caption:'Son 3 saat',mood:'soon',art:'attention-sprite',flame:'wv2_flame_2'});
 assert.equal(cards.streak.at(-1).data.caption,'Oyunu aç, eşitle');
 assert.equal(cards.streak.at(-1).data.count,'3');
 assert.deepEqual(cards.care[0].data.scores,[40,80,90]);
 assert.equal(cards.care[0].data.caption,'Mama zamanı');
 assert.equal(cards.care.at(-1).data.caption,'Son tahmin · Oyunu aç');
 const [today,tomorrow]=cards.calendar.map(frame=>frame.data);
 assert.deepEqual(today.days.map(day=>day.count),[0,0,0,1,2,2,1]);
 assert.equal(today.complete,2);
 assert.equal(today.caption,'Bugün 1/2 kişi bakım yaptı');
 assert.deepEqual(tomorrow.days.map(day=>day.count),[0,0,1,2,2,1,null]);
 assert.equal(tomorrow.caption,'Güncellemek için oyunu aç');
 full.summary.streakDone=true;
 full.summary.streakWeek=[0,0,0,1,2,2,2];
 const completed=companionTimelines(parseWidgetMessage(JSON.stringify(full),origin,origin),at,{});
 assert.equal(completed.streak[0].data.mood,'done');
 assert.equal(completed.calendar[0].data.complete,3);
});

test('companion widgets clear on logout and tolerate older or invalid summaries',()=>{
 const cleared=parseWidgetMessage('{"type":"bizim-widget","version":1,"clear":true}',origin,origin);
 assert.deepEqual(companionTimelines(cleared,now,{}),{streak:[],care:[],calendar:[]});
 const full=JSON.parse(message);
 for(const week of [undefined,[0,0,0,0,0,0,3],['0',0,0,0,0,0,0],[0]]){
  Object.assign(full.summary,{streakDay:streakDay(now),streakWeek:week});
  const parsed=parseWidgetMessage(JSON.stringify(full),origin,origin);
  assert.equal(parsed.extras.streakWeek,undefined);
  assert.ok(companionTimelines(parsed,now,{}).calendar[0].data.days.every(day=>day.count===null));
 }
});

test('visit reminder plans one replaceable notification for 24 hours after the latest visit',()=>{
 const at=Date.UTC(2026,10,26,19,30);
 const first=planVisitReminder(at),revisited=planVisitReminder(at+5*3600000);
 assert.equal(first.identifier,VISIT_REMINDER_ID);
 assert.equal(revisited.identifier,first.identifier);
 assert.equal(first.at-at,24*3600000);
 assert.equal(revisited.at-first.at,5*3600000);
 assert.notEqual(planVisitReminder(at+86400000).title,first.title);
 assert.equal(readReminderCommand('bizim-visit-reminder:enable',origin+'?room=ABC',origin),'enable');
 assert.equal(readReminderCommand('bizim-visit-reminder:enable','https://evil.test/',origin),null);
 assert.equal(readReminderCommand('bizim-visit-reminder:enable',`blob:${origin}bad`,origin),null);
 assert.equal(readReminderCommand('bizim-visit-reminder:enable-now',origin,origin),null);
});
