module.exports=async browser=>{
 const page=await browser.newPage()
 await page.goto('http://127.0.0.1:4193')
 await page.evaluate(async()=>{
  for(const registration of await navigator.serviceWorker.getRegistrations())await registration.unregister()
  for(const name of await caches.keys())await caches.delete(name)
  localStorage.clear();localStorage.setItem('bizim-room','PERFTEST01');localStorage.setItem('bizim-person','Ölçüm')
 })
 const cdp=await page.target().createCDPSession();await cdp.send('Network.clearBrowserCache');await cdp.detach()
 await page.close()
}
