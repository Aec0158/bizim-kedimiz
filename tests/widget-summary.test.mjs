import {test} from 'node:test'
import assert from 'node:assert/strict'
import {widgetSummary} from '../src/widgetSummary.js'
import {widgetScreen,listenWidgetOpen} from '../src/widgetLinks.js'
import {streakDay} from '../src/partnerStreak.js'
const now=Date.UTC(2026,10,25,18),day=86400000
const care=(offset,actorUid,action='pet')=>({id:`${offset}-${actorUid}-${action}`,actorUid,action,at:now-offset*day})
const room=careLog=>({members:{ownerUid:'a',partnerUid:'b'},profiles:{a:{name:'A'},b:{name:'B'}},careLog,pet:{hunger:60,joy:70,energy:50,updatedAt:now,actions:{sleep:now+1800000}}})
test('widget summary adds streak, rest and last-care facts without account data',()=>{
 const data=room([care(2,'a'),care(2,'b'),care(1,'a'),care(1,'b'),care(0,'a','feed')])
 const s=widgetSummary(data,now)
 assert.equal(s.streak,2);assert.equal(s.streakBest,2);assert.equal(s.streakDone,false);assert.equal(s.streakReady,true)
 assert.equal(s.streakDay,streakDay(now));assert.equal(s.streakPeopleDone,1)
 assert.deepEqual(s.streakWeek,[0,0,0,0,2,2,1])
 assert.equal(s.restUntil,0,'sleep cooldown is not a sleeping cat');assert.equal(widgetSummary(data,now,now+16000).restUntil,now+16000);assert.equal(s.lastFedAt,now);assert.equal(s.lastCareAt,now);assert.equal(s.lastRestAt,0)
 assert.equal(s.hunger,60,'game semantics are kept; the widget converts')
 assert.ok(!JSON.stringify(s).match(/"a"|"b"|room|uid|email/i))
 assert.ok(JSON.stringify({type:'bizim-widget',version:1,summary:s}).length<4096)
})
test('a broken streak reports the previous run length for the details view only',()=>{
 const data=room([care(5,'a'),care(5,'b'),care(4,'a'),care(4,'b'),care(3,'a'),care(3,'b')])
 const s=widgetSummary(data,now)
 assert.equal(s.streak,0);assert.equal(s.streakBest,3);assert.equal(s.streakPrevious,3)
})
test('widget taps map to screens and never to care actions',()=>{
 assert.deepEqual(widgetScreen('hunger'),{section:'room',room:'feed'})
 assert.deepEqual(widgetScreen('sleep'),{section:'room',room:'sleep'})
 assert.equal(widgetScreen('streak').today,true)
 assert.deepEqual(widgetScreen('care'),{section:'care',room:'home'})
 assert.equal(widgetScreen('feed'),null)
 const events=[],listeners={}
 globalThis.window={__bizimWidgetTarget:'cat',addEventListener:(n,f)=>{listeners[n]=f},removeEventListener:n=>{delete listeners[n]}}
 const stop=listenWidgetOpen(s=>events.push(s))
 listeners['bizim-widget-open']({detail:'joy'});listeners['bizim-widget-open']({detail:'unknown'})
 assert.equal(events.length,2);assert.equal(globalThis.window.__bizimWidgetTarget,null)
 stop();assert.equal(listeners['bizim-widget-open'],undefined)
 delete globalThis.window
})
