// Genera los PNG de la PWA desde public/icon.svg. Usa el Chrome instalado: node tools/icons.mjs
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
const svg = await readFile('public/icon.svg', 'utf8')
const browser = await chromium.launch({ channel: 'chrome' })
for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`)
  await page.screenshot({ path: `public/${name}.png` })
  await page.close()
}
await browser.close()
