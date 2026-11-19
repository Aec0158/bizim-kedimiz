import test from 'node:test'
import assert from 'node:assert/strict'
import {speechFor,speechDuration,speechDay,readWelcomeDay,rememberWelcome,WELCOME,WELCOME_KEY} from '../src/catSpeech.js'

const now=Date.UTC(2026,10,19,9)
function memory(){const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v))}}

test('room-switch chatter never becomes a speech bubble',()=>{
 for(const text of ['Yeni odaya geçiyoruz…','Birlikte diğer odaya geçelim…','Düzen değişti. Yolumu yeniden bulayım.',''])assert.equal(speechFor(text,{now}),'')
})

test('the welcome line is shown once a day',()=>{
 const storage=memory()
 assert.equal(speechFor(WELCOME,{now,welcomeDay:readWelcomeDay(storage)}),WELCOME)
 rememberWelcome(storage,now)
 assert.equal(storage.getItem(WELCOME_KEY),speechDay(now))
 assert.equal(speechFor(WELCOME,{now:now+3600000,welcomeDay:readWelcomeDay(storage)}),'')
 assert.equal(speechFor(WELCOME,{now:now+86400000,welcomeDay:readWelcomeDay(storage)}),WELCOME)
})

test('other lines wait until the room switch is over',()=>{
 assert.equal(speechFor('Birlikte oyun zamanı!',{now,traveling:true}),'')
 assert.equal(speechFor('Birlikte oyun zamanı!',{now}),'Birlikte oyun zamanı!')
})

test('speech hides quickly but leaves time to read',()=>{
 assert.ok(speechDuration('Mırr…')>=2600)
 assert.ok(speechDuration('Mırr… Biraz daha yanında kalayım.')<=4200)
 assert.ok(speechDuration('Mırr… Biraz daha yanında kalayım.')>speechDuration('Mırr…'))
})

test('storage failures do not break speech',()=>{
 const broken={getItem(){throw new Error('blocked')},setItem(){throw new Error('blocked')}}
 assert.equal(readWelcomeDay(broken),'');assert.doesNotThrow(()=>rememberWelcome(broken,now))
})
