// Captures the dev widget preview for every scenario preset (dev server must be running).
// Usage: node scripts/widget-preview-shots.mjs http://127.0.0.1:5391 <outDir> [ids...]
import {chromium} from '@playwright/test'
import {mkdirSync} from 'node:fs'
import path from 'node:path'
import {SCENARIOS} from '../src/dev/widgetScenarios.js'

const [base = 'http://127.0.0.1:5391', out = 'widget-shots', ...only] = process.argv.slice(2)
mkdirSync(out, {recursive: true})
const browser = await chromium.launch()
const page = await browser.newPage({deviceScaleFactor: 2, viewport: {width: 1100, height: 800}})
const ids = only.length ? only : [...Object.keys(SCENARIOS), 'size:küçük 4x2', 'size:geniş 5x2']
for (const id of ids) {
  const [scenario, size] = id.startsWith('size:') ? ['K07', id.slice(5)] : [id, '4x2']
  await page.goto(`${base}/widget-preview.html?scenario=${encodeURIComponent(scenario)}&size=${encodeURIComponent(size)}`)
  await page.waitForSelector('[data-testid=widget]')
  await page.waitForFunction(() => [...document.images].every(i => i.complete && i.naturalWidth > 0))
  await page.waitForTimeout(150)
  const name = id.replace(/[^a-zA-Z0-9-]+/g, '_')
  await page.locator('#widget-stage').screenshot({path: path.join(out, `${name}.png`)})
}
await browser.close()
console.log(`saved ${ids.length} screenshots to ${out}`)
