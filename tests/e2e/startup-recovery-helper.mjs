import {expect} from '@playwright/test'
// An origin-checked controllable renderer: the real engine suite separately tests WASM.
export async function controlledEngine(page){
 await page.route('**/godot/launcher-*.html',route=>route.fulfill({contentType:'text/html',body:`<script>
 const send=action=>parent.postMessage({type:'bizim-3d',action,room:'home'},location.origin);
 window.start=()=>{send('ready');window.started=true};window.draw=()=>send('sceneReady');
 addEventListener('message',e=>{if(e.data?.type==='bizim-visibility'&&!e.data.paused&&window.drawn)send('resumed')});
 </script>`}))
}
export async function frameAction(page,action){await page.getByTitle('Bizim Kedimiz 3D ev').evaluate((el,action)=>el.contentWindow[action](),action)}
export async function loadingHome(page){
 await expect(page.locator('.home-local-preview')).toHaveCount(0)
 await expect(page.getByText('Evimiz hazırlanıyor…',{exact:true})).toHaveCount(0)
 await expect(page.locator('.home-loading [role=progressbar]')).toBeVisible()
 await expect(page.getByTitle('Bizim Kedimiz 3D ev')).toBeHidden()
}
