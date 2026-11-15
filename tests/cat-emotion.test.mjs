import {test} from 'node:test'
import assert from 'node:assert/strict'
import {catEmotion,emotionLabel,thoughtFor} from '../src/catEmotion.js'

const now=Date.UTC(2026,10,16,12)
const pet=(values={})=>({hunger:80,joy:80,energy:80,updatedAt:now,...values})

test('cat emotion keeps needs separate from the active animation and uses deterministic priority',()=>{
 assert.equal(catEmotion(pet(),now,'sleep').id,'sleeping')
 assert.equal(catEmotion(pet(),now,'attention').id,'affectionate')
 assert.equal(catEmotion(pet(),now,'seekScratch').id,'playful')
 assert.equal(catEmotion(pet({energy:20}),now).id,'sleepy')
 assert.equal(catEmotion(pet({hunger:22}),now).id,'hungry')
 assert.equal(catEmotion(pet({joy:20}),now).id,'bored')
 assert.equal(catEmotion(pet({hunger:10,energy:12}),now).id,'irritated')
})

test('cat emotion is read-only and supplies an accessible label with a matching thought',()=>{
 const source=pet({joy:18}),before=JSON.stringify(source),result=catEmotion(source,now)
 assert.equal(JSON.stringify(source),before)
 assert.equal(result.emoji,thoughtFor(result.id))
 assert.equal(emotionLabel(result.id),'Oyun arıyor')
 assert.deepEqual(result.needs,{hunger:80,joy:18,energy:80})
})
