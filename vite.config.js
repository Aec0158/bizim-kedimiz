import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import {visualizer} from 'rollup-plugin-visualizer'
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
   const thumbnails=(await Promise.all(['catalog','catalog-illustrated'].map(async folder=>(await readdir(resolve(output,folder))).filter(name=>name.endsWith('.webp')).map(name=>'/'+folder+'/'+name)))).flat();thumbnails.push('/art/cozy-paper.webp','/fonts/BizimKedimiz.woff2','/fonts/rye/Rye-Regular.woff2')
   const gameModels=(await Promise.all(['stack','catch','memory','number'].map(async group=>(await readdir(resolve(output,'models/games',group))).filter(name=>name.endsWith('.glb')).map(name=>'/models/games/'+group+'/'+name)))).flat()
   const godot=JSON.parse(await readFile(resolve('src/godotBundle.json'),'utf8'))
   const versioned=worker.replace('const PRELOAD = []','const PRELOAD = '+JSON.stringify([...preloads,...thumbnails,...gameModels])).replace('const GODOT_PRELOAD = []','const GODOT_PRELOAD = '+JSON.stringify(godot.files.map(file=>'/godot/'+file))).replace(/const RELEASE = '[^']+'/,'const RELEASE = '+JSON.stringify(version)).replace(/const APP_ENTRY = '[^']+'/,'const APP_ENTRY = '+JSON.stringify(`/app-${appRelease}.html`))
   await writeFile(filename,versioned)
   await writeFile(resolve(output,`sw-${appRelease}.js`),versioned)
   await writeFile(resolve(output,`app-${appRelease}.html`),html)
   // Old workers pin old entry/worker URLs. Keep them as aliases of this build.
   const previous=JSON.parse(await readFile(resolve('legacy-releases.json'),'utf8'))
   for(const release of previous.filter(v=>/^[a-f0-9]{40}$/.test(v))){await writeFile(resolve(output,`sw-${release}.js`),versioned);await writeFile(resolve(output,`app-${release}.html`),html)}
   console.log(`Published versioned app: /app-${appRelease}.html`)
 }}
}
export default defineConfig({ build:{rollupOptions:{output:{manualChunks(id){if(!id.includes('node_modules'))return;if(id.includes('/three/'))return 'three';if(id.includes('/@firebase/')||id.includes('/firebase/'))return 'firebase';if(id.includes('/@phosphor-icons/'))return 'phosphor';if(/\/(react|react-dom|scheduler)\//.test(id))return 'react'}}}}, define:{__APP_RELEASE__:JSON.stringify(appRelease)}, plugins: [react(),versionWorker(),...(process.env.PERF_REPORT?[visualizer({filename:process.env.PERF_REPORT,gzipSize:true,brotliSize:true})]:[])] })
