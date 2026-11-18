import {overlapBlock} from './stacking.js'
export const LIVE_GAMES = {xox:'Pati XOX',tower:'Ortak Kule',yarn:'Yumak Yarışı'}
export const INVITE_MS=120000, RACE_MS=20000
export const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]]
export const serverNow=(offset=0,local=Date.now())=>local+offset
export function pendingInvite(sessions,uid,handled,now){return Object.entries(sessions||{}).find(([id,v])=>v.guest===uid&&!v.startedAt&&!v.closed&&!(handled?.has?.(id))&&now<v.createdAt+INVITE_MS)}
export function yarnPosition(seed,slot){let n=((seed+slot*2654435761)>>>0);n=Math.imul(n^(n>>>16),2246822507)>>>0;return {x:15+n%70,y:15+(n>>>8)%65}}
export function replay(s,now=Date.now()){
 const moves=Object.entries(s.moves||{}).sort((a,b)=>+a[0]-+b[0]).map(([,v])=>v)
 const board=Array(9).fill(null),scores={[s.host]:0,[s.guest]:0}
 let block={x:30,width:40},winner=null
 for(const m of moves){if(s.kind==='xox')board[m.cell]=m.uid;if(s.kind==='tower')block={x:m.left,width:m.width};scores[m.uid]=(scores[m.uid]||0)+1}
 if(s.kind==='xox')winner=lines.map(l=>l.every(i=>board[i]&&board[i]===board[l[0]])?board[l[0]]:null).find(Boolean)||null
 const ended=!!s.closed || !!winner || (s.kind==='xox'&&moves.length===9)||(s.kind==='tower'&&(block.width===0||moves.length===20))||(s.kind==='yarn'&&s.startedAt&&now>=s.startedAt+RACE_MS)
 return {moves,board,scores,block,winner,ended,turn:moves.length%2?s.guest:s.host,status:ended?'bitti':s.startedAt?'oynanıyor':'bekleniyor',expired:!s.startedAt&&now>=s.createdAt+INVITE_MS}
}
export function nextMove(s,uid,input,now){
 const r=replay(s,now);if(r.ended||!s.startedAt||now<s.startedAt||![s.host,s.guest].includes(uid))return null
 if(s.kind==='yarn'){const slot=Math.floor((now-s.startedAt)/500);return slot>=0&&slot<40&&!s.moves?.[slot]?{key:String(slot),value:{uid,at:now}}:null}
 if(r.turn!==uid)return null
 const key=String(r.moves.length)
 if(s.kind==='xox'){if(!Number.isInteger(input)||input<0||input>8||r.board[input])return null;const board=[...r.board];board[input]=uid;return {key,value:{uid,at:now,cell:input,ended:lines.some(l=>l.every(i=>board[i]===uid))||r.moves.length===8}}}
 if(!Number.isInteger(input)||input<0||input>100)return null
 const b=overlapBlock(r.block,input,0);return {key,value:{uid,at:now,x:input,left:b.x,width:b.width,ended:b.width===0||r.moves.length===19}}
}
