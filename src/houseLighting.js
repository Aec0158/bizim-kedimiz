const profiles={
 day:{title:'Gündüz',icon:'☀️',ambient:1.05,sun:2.2,sunColor:'#fff1d6',sky:'#fff5df',ground:'#8e8573',fill:.12,exposure:1,background:'#fff3dd',tint:.04},
 sunset:{title:'Gün batımı',icon:'🌇',ambient:.45,sun:1.3,sunColor:'#ff9a57',sky:'#ffbe8b',ground:'#694967',fill:.14,exposure:.9,background:'#b96575',tint:.26},
 night:{title:'Gece',icon:'🌙',ambient:.16,sun:.12,sunColor:'#91b4ed',sky:'#829bd5',ground:'#202b4b',fill:.18,exposure:.76,background:'#17233f',tint:.88},
}
export function lightingFor(preferences={},now=Date.now()){
 const hour=new Date(now+10800000).getUTCHours()
 const mode=profiles[preferences.lighting]?preferences.lighting:hour>=20||hour<7?'night':hour>=17?'sunset':'day'
 return {...profiles[mode],mode,lampsOn:preferences.lamps==='on'||preferences.lamps!=='off'&&mode!=='day'}
}
