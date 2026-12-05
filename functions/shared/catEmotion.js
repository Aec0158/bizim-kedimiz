import {calculateNeed} from './domain.js'

const DEFINITIONS={
 sleeping:{emoji:'💤',label:'Derin bir uykuda'},
 sleepy:{emoji:'😴',label:'Biraz uykulu'},
 hungry:{emoji:'🥣',label:'Karnı acıkmış'},
 bored:{emoji:'🧶',label:'Oyun arıyor'},
 affectionate:{emoji:'❤️',label:'Sevgi dolu'},
 playful:{emoji:'🐾',label:'Oyun havasında'},
 curious:{emoji:'👀',label:'Meraklı'},
 irritated:{emoji:'😾',label:'Biraz sabırsız'},
 happy:{emoji:'✨',label:'Çok mutlu'},
 relaxed:{emoji:'☁️',label:'Huzurlu'},
}

export function catEmotion(pet={},now=Date.now(),mode='idle'){
 const hunger=calculateNeed(pet,'hunger',now),joy=calculateNeed(pet,'joy',now),energy=calculateNeed(pet,'energy',now)
 let id='relaxed'
 if(mode==='sleep')id='sleeping'
 else if(['angry','irritated'].includes(mode)||hunger<=12&&energy<=18)id='irritated'
 else if(['pet','attention'].includes(mode))id='affectionate'
 else if(['play','excited','seekToy','seekScratch','scratch'].includes(mode))id='playful'
 else if(['curious','seekCurious'].includes(mode))id='curious'
 else if(energy<=24)id='sleepy'
 else if(hunger<=28)id='hungry'
 else if(joy<=30)id='bored'
 else if(joy>=76)id='happy'
 return {id,...DEFINITIONS[id],needs:{hunger,joy,energy}}
}

export function thoughtFor(emotion){return DEFINITIONS[emotion]?.emoji||''}
export const emotionLabel=id=>DEFINITIONS[id]?.label||DEFINITIONS.relaxed.label
