// Personal appearance is deliberately independent of shared room data.
export const themes = [
 {id:'pamuk',name:'Pamuk',bg:'#f8f1ea',text:'#5b4537',muted:'#725a4b',accent:'#c46a74',ink:'#94434e',card:'#fffaf6',outside:'#ead6c6',pattern:'paw',care:['#b64f65','#a66c25','#497b5d','#7960a5']},
 {id:'bahce',name:'Bahçe',bg:'#eef3e6',text:'#284634',muted:'#496450',accent:'#5f9472',ink:'#386447',card:'#fcfff8',outside:'#d1dfbd',pattern:'leaf',care:['#b55770','#a16c2a','#4c7e60','#79669d']},
 {id:'gece',name:'Gece Masalı',bg:'#1e2440',text:'#e9e4f7',muted:'#c6c1d9',accent:'#f6d77a',ink:'#f6d77a',card:'#2c3459',outside:'#242d4c',pattern:'star',care:['#c86f8c','#c58738','#4f8f78','#6f63b8']},
 {id:'seftali',name:'Şeftali Gün Batımı',bg:'#ffe2c7',stops:['#ffe2c7','#ffc9b5','#f6b0b7'],text:'#58362d',muted:'#634035',accent:'#e0704f',ink:'#933e29',card:'#fff6ef',outside:'#efb49e',pattern:'sun',care:['#b84e65','#a76822','#477961','#795b9b']},
 {id:'lavanta',name:'Lavanta Bulut',bg:'#f1edfa',text:'#49375d',muted:'#685578',accent:'#8a6fd1',ink:'#7051b2',card:'#fdfaff',outside:'#ded5ed',pattern:'cloud',care:['#af5379','#a06b30','#4e7b70','#8062b5']},
]
export const legacyThemes={rose:'pamuk',sage:'bahce',blue:'lavanta'}
export function normalizeTheme(id){return themes.some(t=>t.id===id)?id:(Object.hasOwn(legacyThemes,id)?legacyThemes[id]:'pamuk')}
export function readTheme(){try{return normalizeTheme(localStorage.getItem('bizim-theme'))}catch{return 'pamuk'}}
export function patternFor(theme){
 const shapes={paw:'<ellipse cx="22" cy="28" rx="7" ry="6"/><circle cx="13" cy="19" r="3"/><circle cx="20" cy="15" r="3"/><circle cx="28" cy="17" r="3"/><circle cx="32" cy="24" r="3"/>',leaf:'<path d="M12 34Q8 12 35 10Q37 33 12 34ZM12 34L29 17"/>',star:'<path d="m22 10 2 8 8 2-8 2-2 8-2-8-8-2 8-2Z"/><circle cx="45" cy="43" r="1.5"/>',cloud:'<path d="M10 30Q3 20 14 18Q15 5 27 14Q39 10 39 23Q49 31 36 32H14Z"/>',sun:'<circle cx="24" cy="24" r="9"/>'}
 return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="76" height="76" viewBox="0 0 60 60"><g fill="${theme.accent}" opacity=".09">${shapes[theme.pattern]}</g></svg>`)}")`
}
export function themeVariables(t){return {'--page':t.bg,'--page-gradient':t.stops?`linear-gradient(180deg,${t.stops.join(',')})`:'linear-gradient(transparent,transparent)','--pattern':patternFor(t),'--text':t.text,'--muted':t.muted,'--accent':t.accent,'--accent-ink':t.ink,'--card':t.card,'--soft':t.id==='gece'?'#343e65':t.bg,'--line':t.id==='gece'?'#566083':'#d8cdd0','--on-accent':t.id==='gece'?t.bg:'#ffffff','--strong':t.id==='gece'?t.accent:t.ink,'--outside':t.outside,'--radius':t.id==='seftali'?'22px':'16px','--shadow':t.id==='lavanta'?'0 4px 0 #e3dcf5':'0 8px 28px #00000008',...Object.fromEntries(['pet','feed','play','sleep'].map((key,i)=>[`--care-${key}`,t.care[i]]))}}
export function applyTheme(id){const t=themes.find(t=>t.id===normalizeTheme(id));document.documentElement.dataset.theme=t.id;for(const [key,value] of Object.entries(themeVariables(t)))document.documentElement.style.setProperty(key,value);try{localStorage.setItem('bizim-theme',t.id)}catch{}return t}
// A legacy default is not an explicit custom exterior. Never write this resolved color to Firebase.
export function themedExterior(background,id){return !background||background==='#e8cbb0'?themes.find(t=>t.id===normalizeTheme(id)).outside:background}
