module.exports=async browser=>{
 const page=await browser.newPage()
 for(const old of await browser.pages())if(old!==page)await old.close()
 // Seed the origin without booting an app/SW that could race cache cleanup.
 await page.goto('http://127.0.0.1:4193/cat-icon.svg')
 await page.evaluate(async()=>{
  for(const registration of await navigator.serviceWorker.getRegistrations())await registration.unregister()
  for(const name of await caches.keys())await caches.delete(name)
  localStorage.clear();localStorage.setItem('bizim-room','PERFTEST01');localStorage.setItem('bizim-person','Ölçüm')
 })
 const cdp=await page.target().createCDPSession();await cdp.send('Network.clearBrowserCache');await cdp.detach()
 await page.close()
}
