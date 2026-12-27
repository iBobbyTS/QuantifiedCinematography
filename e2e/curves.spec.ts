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

test('a narrow shared link reveals its chosen point and pins the scale as the plot scrolls', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 700 })
  const path = '/#/compare?items=aputure-nova-ii-2x1,aputure-nova-9-2x1&trend=bare&tick=20000'
  await page.goto(path)
  const plot = page.locator('.compare-curves')
  const scroll = plot.locator('.series-svg')
  await expect(plot.locator('circle.cursor-point')).toHaveCount(2)
  const visible = () =>
    scroll.evaluate((e) => {
      const { left, right } = e.getBoundingClientRect()
      return [...e.querySelectorAll('.cursor-point')].every((c) => {
        const b = c.getBoundingClientRect()
        return b.left >= left && b.right <= right
      })
    })
  await expect.poll(visible).toBe(true)
  const axis = plot.locator('.curve-scale')
  const x = (await axis.boundingBox())!.x
  expect(await scroll.evaluate((e) => e.scrollLeft)).toBeGreaterThan(0)
  expect(
    await scroll.evaluate((e) => {
      const box = e.getBoundingClientRect()
      return [...e.querySelectorAll('text')].every((t) => {
        const a = t.getBoundingClientRect()
        return a.right <= box.left || a.left >= box.right || (a.left >= box.left && a.right <= box.right)
      })
    }),
  ).toBe(true)
  if (process.env.CAPTURE) await plot.screenshot({ path: info.outputPath('curves-scroll.png') })
  await plot.getByLabel('对比曲线测点').selectOption('2500')
  await expect.poll(visible).toBe(true)
  await expect.poll(() => scroll.evaluate((e) => e.scrollLeft)).toBe(0)
  expect((await axis.boundingBox())!.x).toBe(x)
  await plot.getByLabel('对比曲线测点').selectOption('7500')
  await page.reload()
  await expect(plot.locator('circle.cursor-point')).toHaveCount(2)
  await expect.poll(visible).toBe(true)
  const before = await scroll.evaluate((e) => e.scrollLeft)
  const el = plot.locator('.series-svg a').nth(5)
  await el.hover()
  expect(await scroll.evaluate((e) => e.scrollLeft)).toBe(before)
  await expect(page).toHaveURL(/tick=7500/)
})
test('the selected point also scrolls into view in a single report', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 730 })
  await page.goto('/#/device/nisi-t1-prime-50?metric=mtf50&point=T5.6')
  const value = page.locator('.series-value')
  await expect(value).toContainText('2608')
  await expect(value).toHaveAttribute('href', /BV1rDaw6ZEt6\/\?t=649$/)
  const viewport = page.locator('.series-svg')
  await expect.poll(() => viewport.evaluate((e) => e.scrollLeft)).toBeGreaterThan(0)
  await page.getByLabel('曲线测点', { exact: true }).selectOption({ label: 'T1' })
  await expect.poll(() => viewport.evaluate((e) => e.scrollLeft)).toBe(0)
  await expect(value).toContainText('1274')
})
