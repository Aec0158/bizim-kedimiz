import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {ARCADE_GAMES,LEVELS,TOWER_TUNING,COUNTDOWN_MS,COUNTDOWN_STEP_MS,catchPoints,numberPoints,memoryPoints,timeBonus,towerScore,defaultWin} from '../src/arcadeRules.js'
// Values copied from main 5699acd (src/Arcade.jsx `levels`, src/StackGame.jsx `tuning`).
// A failure here means game balance changed; update only on purpose.
test('difficulty table is unchanged: label, seconds, pairs, multiplier',()=>{
 assert.deepEqual(LEVELS,{easy:['Kolay',30,4,1],normal:['Orta',25,6,2],hard:['Zor',20,8,3]})
 assert.deepEqual(ARCADE_GAMES.map(g=>g[0]),['stack','catch','memory','number'])
 assert.deepEqual(ARCADE_GAMES.map(g=>g[2]),['Pati kulesi','Oyuncağı yakala','Pati hafızası','Pati sıralaması'])
})
test('tower speed and perfect tolerance per difficulty are unchanged',()=>{
 assert.deepEqual(TOWER_TUNING,{easy:[20,2],normal:[30,1.2],hard:[42,.6]})
})
test('points per action match the original formulas for every difficulty',()=>{
 for(const [m,c,n,p] of [[1,10,20,50],[2,20,40,100],[3,30,60,150]]){assert.equal(catchPoints(m),c);assert.equal(numberPoints(m),n);assert.equal(memoryPoints(m),p)}
})
test('finishing early adds remaining whole seconds (rounded up) times the multiplier',()=>{
 assert.equal(timeBonus(10000,0,2),20)
 assert.equal(timeBonus(10000,1,2),20)
 assert.equal(timeBonus(10000,1001,3),27)
 assert.equal(timeBonus(10000,10000,3),0)
})
test('tower score is ten per floor, capped at 100000',()=>{
 assert.equal(towerScore(0),0);assert.equal(towerScore(7),70);assert.equal(towerScore(10000),100000);assert.equal(towerScore(20000),100000)
})
test('timed-out rounds win only in catch (>= 50 x multiplier) and stack (>= 30)',()=>{
 assert.equal(defaultWin('catch',100,2),true);assert.equal(defaultWin('catch',99,2),false);assert.equal(defaultWin('catch',150,3),true)
 assert.equal(defaultWin('stack',30,1),true);assert.equal(defaultWin('stack',20,3),false)
 assert.equal(defaultWin('memory',9999,1),false);assert.equal(defaultWin('number',9999,1),false)
})
test('countdown is a purely visual 3 x 600 ms lead-in',()=>{assert.equal(COUNTDOWN_STEP_MS,600);assert.equal(COUNTDOWN_MS,1800)})
test('arcade source keeps the original randomness, timings and round sizes',()=>{
 const arcade=readFileSync(new URL('../src/Arcade.jsx',import.meta.url),'utf8'),stack=readFileSync(new URL('../src/StackGame.jsx',import.meta.url),'utf8')
 for(const snippet of ['const shuffle=a=>a.map(v=>[Math.random(),v]).sort((a,b)=>a[0]-b[0]).map(x=>x[1])','target:Math.floor(Math.random()*9)','cards:shuffle(Array.from({length:n},(_,i)=>[i,i]).flat())','numbers:shuffle(Array.from({length:n+4},(_,i)=>i+1))','target:(i+1+Math.floor(Math.random()*8))%9','r.score+catchPoints(config[3])','round.score+numberPoints(config[3])','match?memoryPoints(config[3]):0','timeBonus(round.end,now,config[3])','r=>r&&!r.finished?{...r,open:[]}:r)},1000)','duration:id===\'stack\'?Infinity:config[1]*1000','end:ready+r.duration','clock>=round.end)finish(round.score)','won=won??defaultWin(game,score,config[3])'])assert.ok(arcade.includes(snippet),snippet)
 for(const snippet of ['const tuning=TOWER_TUNING[difficulty]','onFinish(towerScore(height.current))','.slice(-100)','unit=Math.max(7,previous.width/9.8)','placeTowerBlock(previous,x,tuning[1]*(towerArena(previous.width).size/100),streak.current)','towerSpeed(tuning[0],height.current)*(arena.size/100)','Math.min((time-last)/1000,.05)'])assert.ok(stack.includes(snippet),snippet)
})
