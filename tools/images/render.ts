// Renders the link-preview picture and the home-screen icon into public/.
// The home-screen icon is square: iOS rounds the corners itself.
//   npx tsx tools/images/render.ts
import { copyFileSync, readFileSync } from 'node:fs'
import { chromium } from '@playwright/test'

const here = new URL('.', import.meta.url)
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
await page.setContent(readFileSync(new URL('social.html', here), 'utf8'))
await page.screenshot({ path: 'public/social.png' })
await page.setViewportSize({ width: 180, height: 180 })
const svg = readFileSync(new URL('icon.svg', here), 'utf8')
await page.setContent(
  `<body style="margin:0">${svg.replace('<svg ', '<svg width="180" height="180" ').replace('rx="14"', 'rx="0"')}</body>`,
)
await page.screenshot({ path: 'public/apple-touch-icon.png' })
copyFileSync(new URL('icon.svg', here), 'public/icon.svg')
await browser.close()
