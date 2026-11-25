import {chromiumArgs} from './chromium-options.mjs'
import {test,expect} from '@playwright/test'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {homedir} from 'node:os'
import {themes} from '../../src/themes.js'
test.use({viewport:{width:412,height:915},hasTouch:true,launchOptions:{args:chromiumArgs('--enable-unsafe-swiftshader')}})
// A fresh context per theme also releases the Godot WASM heap between captures.
for(const t of themes)test(`${t.id}: welcome, home, care, games and more`,async({page})=>{
 test.setTimeout(90000)
 mkdirSync('test-results',{recursive:true})
 const errors=[];page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>localStorage.setItem('bizim-experience',JSON.stringify({lighting:'day',motion:false,quality:'economy'})))
 await page.goto('/');await page.waitForURL(/app-/)
 await page.getByRole('button',{name:t.name,exact:true}).click()
 await expect(page.locator('html')).toHaveAttribute('data-theme',t.id)
 await page.reload();await expect(page.locator('html')).toHaveAttribute('data-theme',t.id)
 async function capture(screen){if(screen!=='giris')expect(await page.locator('.mobile-dock button').evaluateAll(buttons=>buttons.every(button=>{const r=button.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth}))).toBe(true);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.screenshot({path:`test-results/tema-${t.id}-${screen}.png`,fullPage:true,animations:'disabled'})}
 await capture('giris')
 await page.getByLabel('Sana nasıl seslenelim?').fill('Ahmet')
 await page.getByRole('button',{name:'Ortak oda oluştur',exact:true}).click()
 await expect(page.locator('.house-webgl')).toHaveAttribute('data-renderer','godot-3d',{timeout:60000})
 await capture('evimiz')
 await page.getByRole('navigation',{name:'Kedim bölümleri'}).getByRole('button',{name:'Bakım',exact:true}).click()
 await capture('bakim')
 const dock=label=>page.locator('.mobile-dock button').filter({hasText:label}).click()
 await dock('Oyunlar');await capture('oyunlar')
 await dock('Biz');await capture('biz')
 await dock('Mağaza');await capture('magaza')
 await dock('Diğer');await capture('diger')
 const room=await page.evaluate(()=>localStorage.getItem('bizim-room'))
 await page.locator('.menu-row').filter({hasText:'Tema/Görünüm'}).click()
 await page.getByRole('button',{name:themes[(themes.indexOf(t)+1)%themes.length].name,exact:true}).click()
 expect(await page.evaluate(()=>localStorage.getItem('bizim-room'))).toBe(room)
 await page.getByRole('button',{name:t.name,exact:true}).click()
 await page.getByRole('button',{name:'Profil menüsünü aç'}).click();await expect(page.locator('.profile-popover')).toBeVisible();await page.keyboard.press('Escape');await expect(page.locator('.profile-popover')).toHaveCount(0)
 expect(errors).toEqual([])
})
test('contact sheet of five themes',async({page})=>{
 const output=`${homedir()}/Masaüstü/assets/temalar`;mkdirSync(output,{recursive:true})
 await page.setViewportSize({width:2060,height:1050})
 const html=`<!doctype html><html lang="tr"><meta charset="utf-8"><style>body{margin:0;background:#f8f1ea;font-family:Arial;color:#5b4537}header{padding:24px;font-size:28px;font-weight:bold}main{display:flex}figure{margin:0;width:412px}figcaption{padding:12px 18px;font-size:18px;font-weight:bold}img{width:412px;display:block}</style><header>Bizim Kedimiz · Beş küçük dünya</header><main>${themes.map(t=>`<figure><figcaption>${t.name}</figcaption><img src="data:image/png;base64,${readFileSync(`test-results/tema-${t.id}-evimiz.png`).toString('base64')}"></figure>`).join('')}</main></html>`
 writeFileSync(`${output}/kontak.html`,html);await page.setContent(html);await page.screenshot({path:`${output}/kontak.png`,fullPage:true})
})
