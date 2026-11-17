import test from 'node:test'
import assert from 'node:assert/strict'
import {recordError,readErrors} from '../src/errorLog.js'
import {unreadGifts,giftList,prepareGift} from '../src/sharedLife.js'
import {readScoreQueue} from '../src/offlineScores.js'
const storage=()=>{const entries=new Map();return {getItem:k=>entries.get(k),setItem:(k,v)=>entries.set(k,v)}}
test('error log bounds history and excludes private error text and frame URLs',()=>{const s=storage();for(let i=0;i<8;i++)recordError(new Error('private note and account'),{componentStack:'\n    at Arcade (http://localhost/?secret=private)\n    at App'},s);const records=readErrors(s);assert.equal(records.length,5);assert.equal(records[0].message,'Render error');assert.equal(records[0].stack,'Arcade → App');assert.ok(!JSON.stringify(records).includes('private'));assert.doesNotThrow(()=>recordError(null,null,{getItem(){throw Error()},setItem(){throw Error()}}))})
test('gift inbox only includes unread gifts for recipient; hugs use existing shape',()=>{const now=Date.now(),g=prepareGift({uid:'a',recipient:'b',kind:'hug',note:'Hello',now});const gifts={owner:{0:g,1:null,2:{...g,openedAt:now},3:{...g,recipient:'a'},4:{...g,kind:'unknown'}},partner:null};assert.equal(unreadGifts(gifts,'b').length,1);assert.equal(unreadGifts(gifts,'a').length,0);assert.equal(giftList(null).length,0)})
test('null offline queue entries are ignored without losing valid scores',()=>{const s=storage();s.setItem('queue',JSON.stringify([null,{game:'catch',difficulty:'easy',score:10}]));assert.equal(readScoreQueue(s,'queue').length,1)})
