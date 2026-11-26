import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseWidgetMessage,widgetTimeline} from '../src/lib/widgetData.ts';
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
