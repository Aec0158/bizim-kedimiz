// What the cat "says" in the home scene. The behaviour engine reports every message it thinks;
// this decides which ones are worth a small speech bubble and for how long.
export const WELCOME='Eve hoş geldik.'
// Room-switch and path-finding chatter: the camera glide already shows what happens.
const TRANSIT=new Set(['Yeni odaya geçiyoruz…','Birlikte diğer odaya geçelim…','Düzen değişti. Yolumu yeniden bulayım.'])
export const WELCOME_KEY='bizim-welcome-day'
const MIN_MS=2600,MAX_MS=4200

export function speechDay(now=Date.now()){return new Date(now+10800000).toISOString().slice(0,10)}

export function readWelcomeDay(storage){try{return storage?.getItem(WELCOME_KEY)||''}catch{return ''}}
export function rememberWelcome(storage,now=Date.now()){try{storage?.setItem(WELCOME_KEY,speechDay(now))}catch{}}

// Returns the text to show (or '' to show nothing).
// `welcomeDay` is the day the welcome was last shown; `traveling` is true during a room switch.
export function speechFor(text,{now=Date.now(),welcomeDay='',traveling=false}={}){
 const value=String(text||'').trim()
 if(!value||TRANSIT.has(value))return ''
 if(value===WELCOME)return welcomeDay===speechDay(now)?'':value
 if(traveling)return ''
 return value
}

// Short lines leave quickly; longer ones get a little more reading time.
export function speechDuration(text){return Math.min(MAX_MS,Math.max(MIN_MS,1400+String(text||'').length*55))}
