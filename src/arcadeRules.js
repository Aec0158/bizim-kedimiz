// Solo arcade rules in one plain module so unit tests can lock them.
// Changing any value here changes game balance; the tests in
// tests/arcade-rules.test.mjs fail on purpose when that happens.
export const ARCADE_GAMES=[['stack','🧱','Pati kulesi','Blokları hizala, kuleni yükselt. Süresiz!'],['catch','🧶','Oyuncağı yakala','Hareket eden oyuncağa dokun.'],['memory','🐾','Pati hafızası','Kart çiftlerini bul.'],['number','🔢','Pati sıralaması','Sayıları küçükten büyüğe seç.']]
// [label, seconds, memory pairs (numbers = pairs + 4), score multiplier]
export const LEVELS={easy:['Kolay',30,4,1],normal:['Orta',25,6,2],hard:['Zor',20,8,3]}
// Tower: [base speed, perfect-drop tolerance] per difficulty.
export const TOWER_TUNING={easy:[20,2],normal:[30,1.2],hard:[42,.6]}
// Visual 3-2-1 before a round. The round's own duration starts after it.
export const COUNTDOWN_STEP_MS=600
export const COUNTDOWN_MS=COUNTDOWN_STEP_MS*3
export const catchPoints=multiplier=>10*multiplier
export const numberPoints=multiplier=>20*multiplier
export const memoryPoints=multiplier=>50*multiplier
export const timeBonus=(end,now,multiplier)=>Math.ceil((end-now)/1000)*multiplier
export const towerScore=floors=>Math.min(100000,floors*10)
export const defaultWin=(game,score,multiplier)=>game==='catch'?score>=50*multiplier:game==='stack'?score>=30:false
