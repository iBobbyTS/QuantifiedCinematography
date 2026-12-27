import { test, expect } from '@playwright/test'

test('a shared lighting curve keeps both Bilibili citations at each CCT', async ({ page }, info) => {
  await page.setViewportSize({ width: 1240, height: 900 })
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/#/compare?items=aputure-nova-ii-2x1,aputure-nova-9-2x1&trend=bare&tick=5600')
  const plot = page.locator('.compare-curves')
  await expect(plot.locator('.series-svg a')).toHaveCount(16)
  const points = plot.locator('.curve-source')
  await expect(points.first()).toContainText('27,800')
  await expect(points.last()).toContainText('54,800')
  await expect(points.first()).toHaveAttribute('href', /BV15EvpBGEVK\/\?t=170$/)
  await expect(points.last()).toHaveAttribute('href', /BV15EvpBGEVK\/\?t=846$/)
  if (process.env.CAPTURE) await plot.screenshot({ path: info.outputPath('curves.png') })
  await page.getByLabel('对比曲线测点', { exact: true }).selectOption('3200')
  await expect(points.last()).toContainText('50,300')
  await expect(page).toHaveURL(/tick=3200/)
  await plot.locator('.series-svg a').first().focus()
  await expect(points.first()).toContainText('23,000')
  await expect(page).toHaveURL(/tick=3200/)
  await plot.getByRole('button', { name: '对比曲线' }).click()
  await expect(points).toHaveCount(0)
  await page.reload()
  await plot.getByRole('button', { name: '对比曲线' }).click()
  await expect(points.first()).toContainText('26,700')
  expect(errors).toEqual([])
})

test('two lenses at unequal apertures show a gap and support mobile curve selection', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 730 })
  await page.goto('/#/compare?items=viltrox-evo-85,viltrox-af-85-ii-fe&trend=mtf50&tick=1.8')
  const plot = page.locator('.compare-curves')
  await expect(plot.locator('.curve-detail').first()).toContainText('无读数')
  await expect(plot.locator('.curve-source')).toHaveCount(1)
  await expect(plot.locator('.curve-source')).toContainText('1631')
  await plot.getByLabel('对比曲线指标').selectOption('mtf20res')
  await plot.getByLabel('对比曲线测点').selectOption('2.8')
  await page.reload()
  await expect(plot.locator('.curve-source').first()).toContainText('5682')
  await expect(plot.locator('.curve-source').last()).toContainText('4132')
  await expect(plot.locator('.curve-source').last()).toHaveAttribute('href', /BV11ysBzPEo6\/\?t=202$/)
  if (process.env.CAPTURE) await plot.screenshot({ path: info.outputPath('curves-mobile.png') })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('TLMF curves retain the exact reference file and preserve independent reference selections', async ({
  page,
}) => {
  await page.goto('/#/compare?items=godox-tl60,amaran-t2c&trend=tlmf&tick=3200')
  const plot = page.locator('.compare-curves')
  await expect(plot.locator('.series-svg a')).toHaveCount(10)
  await expect(plot).toContainText('FS300-03')
  await expect(plot).toContainText('FS300-06')
  await expect(plot).toContainText('工况不同')
  await plot.locator('.curve-detail').last().getByRole('combobox').selectOption({ index: 1 })
  await page.reload()
  await expect(plot.locator('.curve-source').last()).toContainText('31')
  await expect(plot.locator('.curve-source').last()).toHaveAttribute('href', /BV18t4y1W7zQ\/\?t=1130$/)
  await expect(plot).not.toContainText('FS300-06')
  await expect(plot.locator('.curve-source').first()).toContainText('12')
})
