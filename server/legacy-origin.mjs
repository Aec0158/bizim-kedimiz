import {createServer} from 'node:http'
import {Readable} from 'node:stream'
import {pipeline} from 'node:stream/promises'
import {pathToFileURL} from 'node:url'

export const CURRENT_SITE='https://bizim-kedimiz.onrender.com'
// Serve the current public build under the old origin. Firebase session storage stays
// on that origin; credentials/cookies are never sent to the public asset upstream.
export function createLegacyServer({upstream=CURRENT_SITE,fetchImpl=fetch}={}){
 return createServer(async(req,res)=>{
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{Allow:'GET, HEAD'});res.end();return}
  if((req.url||'').length>8192){res.writeHead(414);res.end();return}
  let incoming
  try{incoming=new URL(req.url,'http://legacy.invalid')}catch{res.writeHead(400);res.end();return}
  if(incoming.pathname==='/healthz'){res.writeHead(200,{'Content-Type':'text/plain','Cache-Control':'no-store'});res.end(req.method==='HEAD'?undefined:'ok');return}
  const target=new URL(upstream),worker=/^\/sw(?:-[a-zA-Z0-9-]+)?\.js$/.test(incoming.pathname),oldEntry=/^\/app-[a-zA-Z0-9-]+\.html$/.test(incoming.pathname)
  target.pathname=worker?'/sw.js':oldEntry?'/index.html':incoming.pathname
  target.search=incoming.search
  try{
   const response=await fetchImpl(target,{method:req.method,redirect:'follow',signal:AbortSignal.timeout(15000),headers:{Accept:req.headers.accept||'*/*'}})
   const headers={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()'}
   for(const key of ['content-type','cache-control','etag','last-modified','content-security-policy','content-security-policy-report-only'])if(response.headers.has(key))headers[key]=response.headers.get(key)
   if(worker||oldEntry||incoming.pathname==='/'||incoming.pathname==='/index.html'||headers['content-type']?.includes('text/html'))headers['cache-control']='no-store'
   if(worker)headers['Service-Worker-Allowed']='/'
   res.writeHead(response.status,headers)
   if(req.method==='HEAD'||!response.body){res.end();return}
   await pipeline(Readable.fromWeb(response.body),res)
  }catch{if(!res.headersSent){res.writeHead(502,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store'});res.end('Güncel uygulamaya şu an ulaşılamıyor. Biraz sonra yeniden dene.')}else res.destroy()}
 })
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const server=createLegacyServer();server.listen(Number(process.env.PORT)||10000,'0.0.0.0')
 const close=()=>{server.close(()=>process.exit(0));server.closeIdleConnections();setTimeout(()=>process.exit(1),10000).unref()}
 process.once('SIGTERM',close);process.once('SIGINT',close)
}
