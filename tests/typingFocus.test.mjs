import test from 'node:test'
import assert from 'node:assert/strict'
import {isTypingField,stolenByFrame} from '../src/typingFocus.js'
const input=(type,extra={})=>({tagName:'INPUT',isConnected:true,getAttribute:()=>type,...extra})
test('text-like fields count as typing, buttons and checkboxes do not',()=>{
 for(const type of ['email','password','text','search',null])assert.equal(isTypingField(input(type)),true,String(type))
 for(const type of ['checkbox','radio','range','submit'])assert.equal(isTypingField(input(type)),false,type)
 assert.equal(isTypingField({tagName:'TEXTAREA'}),true)
 assert.equal(isTypingField(input('email',{disabled:true})),false)
 assert.equal(isTypingField(null),false)
})
test('focus taken by a frame without a tap inside it is a steal',()=>{
 const field=input('email'),frame={tagName:'IFRAME'}
 assert.equal(stolenByFrame({field,active:frame,lastGesture:0,now:10000}),true)
 assert.equal(stolenByFrame({field,active:frame,lastGesture:9500,now:10000}),false,'the user tapped the frame')
 assert.equal(stolenByFrame({field,active:{tagName:'BUTTON'},lastGesture:0,now:10000}),false)
 assert.equal(stolenByFrame({field:{...field,isConnected:false},active:frame,lastGesture:0,now:10000}),false)
})
