import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
function versionWorker() {
 let output
 return {name:'version-service-worker',apply:'build',configResolved(config){output=resolve(config.root,config.build.outDir)},async closeBundle(){
   const html=await readFile(resolve(output,'index.html'),'utf8')
   const version='build-'+createHash('sha256').update(html).digest('hex').slice(0,12)
   const filename=resolve(output,'sw.js')
   const worker=await readFile(filename,'utf8')
   await writeFile(filename,worker.replace(/const RELEASE = '[^']+'/,'const RELEASE = '+JSON.stringify(version)))
 }}
}
export default defineConfig({ define:{__APP_RELEASE__:JSON.stringify(process.env.RENDER_GIT_COMMIT || 'build-'+Date.now().toString(36))}, plugins: [react(),versionWorker()] })
