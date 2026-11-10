import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFile, writeFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
const appRelease=process.env.RENDER_GIT_COMMIT || 'build-'+Date.now().toString(36)
function versionWorker() {
 let output
 return {name:'version-service-worker',apply:'build',configResolved(config){output=resolve(config.root,config.build.outDir)},async closeBundle(){
   const html=await readFile(resolve(output,'index.html'),'utf8')
   const version='build-'+createHash('sha256').update(html).digest('hex').slice(0,12)
   const filename=resolve(output,'sw.js')
   const worker=await readFile(filename,'utf8')
   const preloads=(await readdir(resolve(output,'assets'))).filter(name=>/\.(js|css)$/.test(name)).map(name=>'/assets/'+name)
   const thumbnails=(await Promise.all(['catalog','catalog-illustrated'].map(async folder=>(await readdir(resolve(output,folder))).filter(name=>name.endsWith('.webp')).map(name=>'/'+folder+'/'+name)))).flat();thumbnails.push('/art/cozy-paper.webp')
   const versioned=worker.replace('const PRELOAD = []','const PRELOAD = '+JSON.stringify([...preloads,...thumbnails])).replace(/const RELEASE = '[^']+'/,'const RELEASE = '+JSON.stringify(version)).replace(/const APP_ENTRY = '[^']+'/,'const APP_ENTRY = '+JSON.stringify(`/app-${appRelease}.html`))
   await writeFile(filename,versioned)
   await writeFile(resolve(output,`sw-${appRelease}.js`),versioned)
   await writeFile(resolve(output,`app-${appRelease}.html`),html)
   console.log(`Published versioned app: /app-${appRelease}.html`)
 }}
}
export default defineConfig({ define:{__APP_RELEASE__:JSON.stringify(appRelease)}, plugins: [react(),versionWorker()] })
