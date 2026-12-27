import { test, expect } from '@playwright/test'
test('direct lens sample comparison shares both grids, point and direction without replacing my tray', async ({
  page,
  context,
}, info) => {
  test.setTimeout(90000)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.setViewportSize({ width: 360, height: 840 })
  await page.addInitScript(() =>
    localStorage.setItem('qc-compare', JSON.stringify(['sony-fx3', 'sigma-fp2'])),
  )
  await page.goto('/#/device/viltrox-evo-35')
  await page.getByRole('link', { name: '对比批次', exact: true }).click()
  const cols = page.locator('.map-compare .cell')
  await expect(cols).toHaveCount(2)
  await expect(cols.first().locator('h4')).toContainText('样本 A')
  await expect(cols.last().locator('h4')).toContainText('样本 B')
  await expect(cols.first().locator('.region-details a').first()).toContainText('3247')
  await expect(cols.last().locator('.region-details a').first()).toContainText('1713')
  await expect(cols.first().locator('.region-details a').first()).toHaveAttribute(
    'href',
    /BV1sJdhBKEmX\/\?t=167$/,
  )
  await expect(cols.last().locator('.region-details a').first()).toHaveAttribute(
    'href',
    /BV1sJdhBKEmX\/\?t=397$/,
  )
  await page.getByRole('button', { name: '画面分布', exact: true }).click()
  await cols.first().locator('.map-grid button').first().click()
  await page.locator('.map-compare .directions').getByRole('button', { name: '左' }).click()
  await page.getByRole('button', { name: '复制对比链接' }).click()
  const url = await page.evaluate(() => navigator.clipboard.readText())
  await page.goto('/#/compare')
  await expect(page.locator('.compare-top')).toContainText('SIGMA FP2')
  await page.goto(url)
  await page.reload()
  await expect(page.getByRole('button', { name: '画面分布', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await expect(cols.first().locator('.map-grid button').first()).toHaveText('1883')
  await expect(cols.last().locator('.map-grid button').first()).toHaveText('1987')
  await expect(cols.last().locator('.map-grid button').first()).toHaveAttribute('aria-pressed', 'true')
  await expect(cols.last().locator('h4 a')).toHaveAttribute(
    'href',
    /#\/device\/viltrox-evo-35\/BV1sJdhBKEmX-1$/,
  )
  if (process.env.CAPTURE)
    await page.locator('.map-compare').screenshot({ path: info.outputPath('ab-mobile.png') })
  await page.setViewportSize({ width: 320, height: 840 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  await page.goto('/#/compare?history=viltrox-evo-35&run0=BV1234567890-4')
  await expect(page.getByRole('status')).toContainText('找不到链接中的器材或批次')
  await expect(cols).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('qc-compare'))).toBe('["sony-fx3","sigma-fp2"]')
})
test('compare links resolve by model, batch and measurement conditions after leaving and reopening', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/#/compare?items=sigma-fp2,nikon-zr')
  const first = page.locator('.compare-row').first().locator('.cell').first()
  await first.locator('select').selectOption({ index: 2 })
  const href = await first.locator('.value').getAttribute('href')
  expect(href).toMatch(/t=406$/)
  await page.getByRole('button', { name: '复制对比链接' }).click()
  const url = await page.evaluate(() => navigator.clipboard.readText())
  await page.goto('/#/videos')
  await page.goto(url)
  await expect(first.locator('.value')).toHaveAttribute('href', href!)
  await page.getByRole('button', { name: '移出对比 SIGMA FP2' }).click()
  await expect(page.locator('.compare-top select')).toHaveCount(1)
  await page.reload()
  await expect(page.locator('.compare-top select')).toHaveCount(1)
  expect(await page.evaluate(() => localStorage.getItem('qc-compare'))).toBeNull()
})
