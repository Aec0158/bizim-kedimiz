import {test,expect} from '@playwright/test'
const oldRelease='7c209b6aee2e5cdb5593f689200440cbaaebc999'
test('eski sabitlenmiş giriş ve worker adresleri güncel sürüme yükselir; ortak oda bağlantısı korunur',async({page,request})=>{
 const [current,old,worker,currentWorker]=await Promise.all([request.get('/index.html'),request.get(`/app-${oldRelease}.html`),request.get(`/sw-${oldRelease}.js`),request.get('/sw.js')]);expect(await old.text()).toBe(await current.text());expect(await worker.text()).toBe(await currentWorker.text());expect(worker.headers()['content-type']).toContain('javascript')
 await page.goto(`/app-${oldRelease}.html?room=ABC123TEST`);await expect.poll(()=>page.evaluate(()=>navigator.serviceWorker.controller?.scriptURL||'')).toMatch(/\/sw\.js$/);await page.waitForURL(url=>url.pathname.startsWith('/app-')&&!url.pathname.includes(oldRelease));expect(new URL(page.url()).searchParams.get('room')).toBe('ABC123TEST');expect(new URL(page.url()).searchParams.get('release')).toMatch(/^build-/)
})

test('önceden yüklenmiş eski worker güncellenince eski ekran kapanır; yerel ve oturum verisi silinmez',async({page,request})=>{
 const {writeFile}=await import('node:fs/promises'),file=`.playwright-dist/sw-${oldRelease}.js`,current=await (await request.get('/sw.js')).text()
 const legacy=`self.addEventListener('install',()=>self.skipWaiting());self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));self.addEventListener('fetch',e=>{if(e.request.mode==='navigate'&&new URL(e.request.url).pathname==='/app-${oldRelease}.html')e.respondWith(Promise.resolve(new Response('<!doctype html><h1>Eski ekran</h1>',{headers:{'Content-Type':'text/html'}})))})`
 await writeFile(file,legacy)
 try{
  await page.goto('/cat-icon.svg');await page.evaluate(async release=>{localStorage.setItem('migration-fixture','keep-room-data');sessionStorage.setItem('migration-fixture','keep-session');await navigator.serviceWorker.register(`/sw-${release}.js`,{updateViaCache:'none'})},oldRelease)
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true)
  await page.goto(`/app-${oldRelease}.html?room=ABC123TEST`);await expect(page.getByRole('heading',{name:'Eski ekran'})).toBeVisible()
  await writeFile(file,current);await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();await r.update()})
  await page.waitForURL(url=>url.pathname.startsWith('/app-')&&!url.pathname.includes(oldRelease));expect(new URL(page.url()).searchParams.get('room')).toBe('ABC123TEST')
  expect(await page.evaluate(()=>[localStorage.getItem('migration-fixture'),sessionStorage.getItem('migration-fixture')])).toEqual(['keep-room-data','keep-session'])
 }finally{await writeFile(file,current)}
})
