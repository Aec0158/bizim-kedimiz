import {createServer} from 'node:http'
import {gzipSync} from 'node:zlib'

// Throttle at the server boundary, including SW installs and iframe downloads.
// CDP throttling on the main target alone misses service-worker fetches.
export async function networkProxy(){
 let rate=Infinity,latency=0,bytes=0,resources={}
 const pending=[]
 const timer=setInterval(()=>{
  let budget=Number.isFinite(rate)?rate/50:Infinity
  while(budget>0&&pending.length){const item=pending.shift();if(item.res.destroyed)continue;const size=Math.min(item.data.length-item.offset,budget,65536);item.res.write(item.data.subarray(item.offset,item.offset+size));item.offset+=size;bytes+=size;resources[item.path]??={requests:0,bytes:0};resources[item.path].bytes+=size;budget-=size;if(item.offset===item.data.length)item.res.end();else pending.push(item)}
 },20)
 const server=createServer(async(req,res)=>{
  try{
   const response=await fetch('http://127.0.0.1:4194'+req.url),type=response.headers.get('content-type')||'application/octet-stream'
   let data=Buffer.from(await response.arrayBuffer())
   const compressed=/javascript|json|text|wasm|svg|octet-stream/.test(type)&&/gzip/.test(req.headers['accept-encoding']||'')
   if(compressed)data=gzipSync(data)
   res.writeHead(response.status,{'content-type':type,'content-length':data.length,...(compressed?{'content-encoding':'gzip'}:{}),'cache-control':/\/assets\/|\/godot\//.test(req.url)?'public, max-age=31536000, immutable':'no-cache'})
   resources[req.url]??={requests:0,bytes:0};resources[req.url].requests++;setTimeout(()=>pending.push({res,data,offset:0,path:req.url}),latency)
  }catch{res.writeHead(502);res.end()}
 })
 try{await new Promise((ok,fail)=>{server.once('error',fail);server.listen(4193,'127.0.0.1',ok)})}catch(error){clearInterval(timer);server.close();throw error}
 return {set(profile){rate=profile?profile.kbps*1000/8:Infinity;latency=profile?.latency||0},reset(){bytes=0;resources={}},get bytes(){return bytes},get resources(){return resources},close(){clearInterval(timer);server.closeAllConnections();server.close()}}
}
