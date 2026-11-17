import {test} from 'node:test'
import assert from 'node:assert/strict'
import {splitMedia,CHUNK_SIZE,MEDIA_LIMIT,presenceLabel,unreadCount} from '../src/chatModel.js'
test('media chunks round trip at boundary; oversized payload rejected',()=>{const value='a'.repeat(CHUNK_SIZE+1);assert.deepEqual(splitMedia(value).map(s=>s.length),[CHUNK_SIZE,1]);assert.equal(splitMedia(value).join(''),value);assert.throws(()=>splitMedia('a'.repeat(MEDIA_LIMIT+1)));assert.throws(()=>splitMedia(''))})
test('only incoming messages after read cursor count',()=>assert.equal(unreadCount([{senderUid:'me',at:4},{senderUid:'you',at:2},{senderUid:'you',at:3}],'me',2),1))
test('presence labels online and elapsed offline status',()=>{assert.equal(presenceLabel({online:true}),'Çevrimiçi');assert.equal(presenceLabel({online:false,lastSeen:1000},301000),'Son görülme 5 dk önce')})
