import {expect} from '@playwright/test'

export async function openToday(page){
 const chip=page.locator('.today-chip')
 await expect(chip).toBeVisible()
 if(await chip.getAttribute('aria-expanded')!=='true')await chip.click()
 const care=page.getByRole('group',{name:'Hızlı kedi bakımı'})
 await expect(care).toBeVisible()
 return care
}

// Live suites exercise the same renderer event without depending on the cat's position.
export async function tapHouseCat(page){
 await expect(page.locator('.godot-scene')).toHaveAttribute('data-rendered-room','home',{timeout:60000})
 await page.frameLocator('.godot-scene iframe').locator('canvas').evaluate(()=>{
  parent.postMessage({type:'bizim-3d',action:'cat'},location.origin)
 })
}
