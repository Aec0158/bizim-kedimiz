// Generates only the live subtree; does not modify presence or notes rules.
import {readFileSync,writeFileSync} from 'node:fs'
const file='database.rules.json',rules=JSON.parse(readFileSync(file))
const member="auth != null && (root.child('rooms').child($roomId).child('members/ownerUid').val() == auth.uid || root.child('rooms').child($roomId).child('members/partnerUid').val() == auth.uid)"
const index="("+Array.from({length:39},(_,i)=>`$move == '${i}' ? ${i} : `).join('')+"39)"
const s="data.parent().parent()",n="newData",v=f=>`${n}.child('${f}').val()`,old=f=>`${s}.child('${f}').val()`,prev=f=>`${s}.child('moves').child('' + ($move - 1)).child('${f}').val()`
const cellOwned=cell=>`(${Array.from({length:9},(_,i)=>`(${s}.child('moves/${i}/cell').val() == ${cell} && ${s}.child('moves/${i}/uid').val() == auth.uid)`).join(' || ')})`
const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]]
const win=`(${lines.map(l=>`(${l.map(c=>`(${v('cell')} == ${c} || ${cellOwned(c)})`).join(' && ')})`).join(' || ')})`
const noDuplicate=Array.from({length:9},(_,i)=>`(${s}.child('moves/${i}/cell').val() != ${v('cell')})`).join(' && ')
const previousX=`($move == '0' ? 30 : ${prev('left')})`,previousW=`($move == '0' ? 40 : ${prev('width')})`
const left=`(${previousX} > ${v('x')} ? ${previousX} : ${v('x')})`,right=`(${previousX} + ${previousW} < ${v('x')} + ${previousW} ? ${previousX} + ${previousW} : ${v('x')} + ${previousW})`,width=`(${right} > ${left} ? ${right} - ${left} : 0)`
const turn=`(($move % 2 == 0 && ${old('host')} == auth.uid) || ($move % 2 == 1 && ${old('guest')} == auth.uid)) && ($move == '0' || (${s}.child('moves').child('' + ($move - 1)).exists() && ${prev('ended')} == false))`
const moveRule=`(${old('host')} == auth.uid || ${old('guest')} == auth.uid) && !data.exists() && newData.exists() && ${old('startedAt')} > 0 && ${old('startedAt')} <= now && !${s}.child('closed').exists() && ${v('uid')} == auth.uid && ${v('at')} == now && ((${old('kind')} == 'yarn' && $move.matches(/^(0|[1-9]|[1-3][0-9])$/) && now >= ${old('startedAt')} + $move * 500 && now < ${old('startedAt')} + ($move * 1 + 1) * 500) || (${turn} && ((${old('kind')} == 'xox' && $move.matches(/^[0-8]$/) && ${noDuplicate} && ${v('ended')} == (${win} || $move == '8')) || (${old('kind')} == 'tower' && $move.matches(/^(0|[1-9]|1[0-9])$/) && ${v('left')} == ${left} && ${v('width')} == ${width} && ${v('ended')} == (${v('width')} == 0 || $move == '19')))))`
const create=`${member} && !data.exists() && newData.hasChildren(['kind','host','guest','seed','createdAt']) && newData.child('host').val() == auth.uid && newData.child('guest').val() != auth.uid && (newData.child('guest').val() == root.child('rooms').child($roomId).child('members/ownerUid').val() || newData.child('guest').val() == root.child('rooms').child($roomId).child('members/partnerUid').val()) && !newData.child('moves').exists() && !newData.child('startedAt').exists() && !newData.child('closed').exists() && !newData.child('connections').exists() && !newData.child('reactions').exists() && newData.child('createdAt').val() == now`
const own=`${member} && ($uid == data.parent().parent().child('host').val() || $uid == data.parent().parent().child('guest').val()) && auth.uid == $uid`
rules.rules.rooms.$roomId.live={'.read':member,'.indexOn':['createdAt'],'$sessionId':{
 '.write':create,'.validate':"newData.hasChildren(['kind','host','guest','seed','createdAt'])",
 kind:{'.validate':"newData.val() == 'xox' || newData.val() == 'tower' || newData.val() == 'yarn'"},host:{'.validate':"newData.isString() && newData.val().length <= 128"},guest:{'.validate':"newData.isString() && newData.val().length <= 128"},seed:{'.validate':'newData.isNumber() && newData.val() >= 0 && newData.val() < 1000000 && newData.val() % 1 == 0'},createdAt:{'.validate':'newData.isNumber()'},
 startedAt:{'.write':`${member} && !data.exists() && newData.val() == now && auth.uid == data.parent().child('guest').val() && !data.parent().child('closed').exists() && data.parent().child('createdAt').val() > now - 120000`},
 closed:{'.write':`${member} && !data.exists() && newData.exists() && newData.child('uid').val() == auth.uid && newData.child('at').val() == now`,'.validate':"newData.hasChildren(['uid','at'])",uid:{},at:{},'$other':{'.validate':false}},
 connections:{'$uid':{'.write':own,'.validate':'newData.val() == true'}},
 reactions:{'$uid':{'.write':own+" && newData.exists() && (!data.exists() || data.child('at').val() <= now - 700)",'.validate':"newData.hasChildren(['emoji','at']) && newData.child('at').val() == now",emoji:{'.validate':"newData.val() == '😻' || newData.val() == '👏' || newData.val() == '😼'"},at:{},'$other':{'.validate':false}}},
 moves:{'$move':{'.write':`${member} && ${moveRule}`,'.validate':`newData.hasChildren(['uid','at']) && ((${old('kind')} == 'yarn' && !newData.child('cell').exists() && !newData.child('x').exists() && !newData.child('left').exists() && !newData.child('width').exists() && !newData.child('ended').exists()) || (${old('kind')} == 'xox' && newData.hasChildren(['cell','ended']) && !newData.child('x').exists() && !newData.child('left').exists() && !newData.child('width').exists()) || (${old('kind')} == 'tower' && newData.hasChildren(['x','left','width','ended']) && !newData.child('cell').exists()))`,uid:{},at:{},cell:{'.validate':'newData.isNumber() && newData.val() >= 0 && newData.val() <= 8 && newData.val() % 1 == 0'},x:{'.validate':'newData.isNumber() && newData.val() >= 0 && newData.val() <= 100 && newData.val() % 1 == 0'},left:{'.validate':'newData.isNumber() && newData.val() >= 0 && newData.val() <= 100'},width:{'.validate':'newData.isNumber() && newData.val() >= 0 && newData.val() <= 40'},ended:{'.validate':'newData.isBoolean()'},'$other':{'.validate':false}}},'$other':{'.validate':false}
}}
const moveRules=rules.rules.rooms.$roomId.live.$sessionId.moves.$move
for(const key of ['.write','.validate'])moveRules[key]=moveRules[key].replaceAll('$move - 1', index+' - 1').replaceAll('$move % 2',index+' % 2').replaceAll('$move *',index+' *')
// A verified tower ledger authorizes the same best score for both players.
const ledger="root.child('rooms').child($roomId).child('live').child(newData.child('session').val())"
const score=Array.from({length:20},(_,i)=>`(${ledger}.child('moves/${i}/width').isNumber() && ${ledger}.child('moves/${i}/width').val() > 0 ? 1 : 0)`).join(' + ')
const ended=Array.from({length:20},(_,i)=>`${ledger}.child('moves/${i}/ended').val() == true`).join(' || ')
rules.rules.rooms.$roomId.liveRecords={'.read':member,'$uid':{
 '.write':`${member} && newData.exists() && ($uid == ${ledger}.child('host').val() || $uid == ${ledger}.child('guest').val()) && ${ledger}.child('kind').val() == 'tower' && (${ended}) && newData.child('score').val() == (${score}) && (!data.exists() || newData.child('score').val() > data.child('score').val())`,
 '.validate':"newData.hasChildren(['score','session'])",score:{'.validate':'newData.isNumber() && newData.val() >= 0 && newData.val() <= 20'},session:{'.validate':'newData.isString() && newData.val().length <= 128'},'$other':{'.validate':false}
}}
if(!rules.rules.rooms.$roomId['.write'].includes("!newData.child('liveRecords').exists()"))rules.rules.rooms.$roomId['.write']+=" && !newData.child('liveRecords').exists()"
// No live data may be smuggled into the atomic room creation grant.
const room=rules.rules.rooms.$roomId
if(!room['.write'].includes("!newData.child('live').exists()"))room['.write']+=" && !newData.child('live').exists()"
writeFileSync(file,JSON.stringify(rules,null,2)+'\n')
