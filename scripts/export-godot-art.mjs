import {chromium} from '@playwright/test'
import {mkdir,readFile,writeFile,copyFile} from 'node:fs/promises'
const source=await readFile('src/princeArt.js','utf8')
const browser=await chromium.launch({headless:true})
try{
 const page=await browser.newPage()
 const drawings=await page.evaluate(async code=>{
  const {drawPrinceArt}=await import('data:text/javascript;base64,'+btoa(unescape(encodeURIComponent(code))))
  return ['home','sleep','feed','bath','journey','garden','comet','baobab'].map(id=>({id,data:drawPrinceArt(id,1024).toDataURL('image/png').split(',')[1]}))
 },source)
 await mkdir('godot/assets/art',{recursive:true})
 for(const {id,data} of drawings)await writeFile(`godot/assets/art/prince-${id}.png`,Buffer.from(data,'base64'))
 for(const [id,file] of [['mona','mona'],['pearl','pearl'],['wave','wave']])await copyFile(`public/art/${file}.webp`,`godot/assets/art/classic-${id}.webp`)
}finally{await browser.close()}
