import {chromium} from '@playwright/test'
import {mkdir,writeFile} from 'node:fs/promises'
import {createServer} from 'vite'

// Optional arguments are catalog product IDs. Imported models use their first rendered orientation.
const ids=process.argv.slice(2)
const devUrl=process.env.CATALOG_DEV_URL
const server=devUrl?null:await createServer({server:{host:'127.0.0.1',port:0}})
let browser
try{
 await server?.listen()
 browser=await chromium.launch({headless:true})
 const page=await browser.newPage()
 await page.goto(devUrl||`http://127.0.0.1:${server.httpServer.address().port}/`)
 const entries=await page.evaluate(async ids=>{
  const {thumbnail}=await import('/src/illustratedSceneRenderer.js')
  const {PRODUCTS,productColor}=await import('/src/roomCatalog.js')
  const products=PRODUCTS.filter(p=>p.id!=='painting'&&(ids.length?ids.includes(p.id):!p.sprite))
  return Promise.all(products.map(async p=>{
   const image=new Image()
   image.src=p.sprite||thumbnail(p.id,productColor(p.id))
   await image.decode()
   const size=p.sprite?image.naturalHeight/2:image.naturalWidth
   const source=document.createElement('canvas')
   source.width=source.height=size
   const ctx=source.getContext('2d',{willReadFrequently:true})
   ctx.drawImage(image,0,0,size,size,0,0,size,size)
   const pixels=ctx.getImageData(0,0,size,size).data
   let left=size,top=size,right=0,bottom=0
   for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    if(pixels[(y*size+x)*4+3]<12)continue
    left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y)
   }
   if(right<=left||bottom<=top)throw new Error(`Önizleme boş: ${p.id}`)
   const w=right-left+1,h=bottom-top+1
   const preview=document.createElement('canvas')
   preview.width=preview.height=192
   const scale=Math.min(166/w,160/h)
   const paint=preview.getContext('2d')
   paint.imageSmoothingQuality='high'
   paint.drawImage(source,left,top,w,h,(192-w*scale)/2,(192-h*scale)/2,w*scale,h*scale)
   return {id:p.id,data:preview.toDataURL('image/webp',.93).split(',')[1]}
  }))
 },ids)
 await mkdir('public/catalog-illustrated',{recursive:true})
 for(const {id,data} of entries)await writeFile(`public/catalog-illustrated/${id}.webp`,Buffer.from(data,'base64'))
 console.log(`Exported ${entries.length} fitted catalog previews.`)
}finally{
 await browser?.close()
 await server?.close()
}
