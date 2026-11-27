// Run while `pnpm dev --host 127.0.0.1 --port 4180` is serving the project.
import {chromium} from '@playwright/test'
import {mkdir,writeFile} from 'node:fs/promises'
const browser=await chromium.launch({headless:true})
try{const page=await browser.newPage();await page.goto(process.env.CATALOG_DEV_URL||'http://127.0.0.1:4180/');const entries=await page.evaluate(async()=>{const {thumbnail}=await import('/src/illustratedSceneRenderer.js');const {PRODUCTS,productColor}=await import('/src/roomCatalog.js');return PRODUCTS.filter(p=>p.id!=='painting'&&!p.sprite).map(p=>({id:p.id,data:thumbnail(p.id,productColor(p.id)).split(',')[1]}))});await mkdir('public/catalog-illustrated',{recursive:true});for(const entry of entries)await writeFile(`public/catalog-illustrated/${entry.id}.webp`,Buffer.from(entry.data,'base64'));console.log(`Exported ${entries.length} original illustrated catalog previews.`)}finally{await browser.close()}
