import { test, expect } from '@playwright/test'

test('CRI readings, source links and single-light condition survive share and reload', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1280, height: 880 })
  await page.goto('/#/device/aputure-mt-pro?metric=r9')
  const panel = page.getByRole('region', { name: '显色指数一览' })
  const labels = panel.locator('.sample')
  await expect(labels).toHaveCount(16)
  const red = panel.locator('.current')
  await expect(red).toContainText('83.8')
  await expect(red).toHaveAttribute('href', /\?t=1062$/)
  if (process.env.CAPTURE) await panel.screenshot({ path: info.outputPath('cri-desktop.png') })
  const picker = panel.getByRole('combobox')
  await picker.selectOption({ label: '2500 K' })
  await expect(page).toHaveURL(/cri=/)
  const link = await red.getAttribute('href')
  expect(link).not.toMatch(/\?t=1062$/)
  await page.setViewportSize({ width: 320, height: 800 })
  await page.reload()
  await expect(picker.locator('option:checked')).toContainText('2500 K')
  await expect(red).toHaveAttribute('href', link!)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  if (process.env.CAPTURE) await panel.screenshot({ path: info.outputPath('cri-mobile.png') })
  await page.getByRole('button', { name: '数据表', exact: true }).click()
  await expect(panel).toHaveCount(0)
  await page.getByRole('button', { name: '条形图', exact: true }).click()
  await expect(red).toHaveAttribute('href', link!)
})
test('CRI comparison aligns common settings and signals diverging conditions', async ({
  page,
}, info) => {
  await page.addInitScript(() =>
    localStorage.setItem('qc-compare', JSON.stringify(['aputure-mt-pro', 'astera-titan-tube'])),
  )
  await page.goto('/#/compare')
  const panel = page.getByRole('region', { name: '显色指数一览' })
  const red = panel.locator('.sample').filter({ hasText: /R9/ })
  await expect(red).toHaveCount(2)
  for (const [index, value] of ['83.8', '94.9'].entries()) {
    await expect(red.nth(index)).toContainText(value)
    await expect(red.nth(index)).toHaveAttribute('href', new RegExp('t=' + [1062, 1087][index] + '$'))
  }
  await expect(panel.getByText('工况不同')).toHaveCount(0)
  if (process.env.CAPTURE) await panel.screenshot({ path: info.outputPath('cri-compare.png') })
  await panel.locator('select').first().selectOption({ label: '2500 K' })
  await expect(panel.getByText('工况不同')).toBeVisible()
  await page.getByRole('checkbox', { name: '逐项选择显色指数的对比工况' }).check()
  await expect(page.getByRole('heading', { name: /CRI R9/ })).toBeVisible()
})
test('xy points expose each coordinate and the contributing Bilibili frame on narrow screens', async ({
  page,
}, info) => {
  await page.addInitScript(() =>
    localStorage.setItem('qc-compare', JSON.stringify(['amaran-t2c', 'godox-tl60'])),
  )
  await page.goto('/#/compare')
  await page.getByRole('button', { name: '色光还原', exact: true }).click()
  const panel = page.getByRole('region', { name: 'CIE 1931 xy 色度坐标' })
  const rows = panel.locator('.xy-row')
  await expect(rows).toHaveCount(6)
  await expect(panel.locator('polygon')).toHaveCount(2)
  await expect(panel.locator('circle.dot')).toHaveCount(6)
  await expect(rows.first()).toContainText('0.6639')
  await expect(rows.first()).toContainText('0.2924')
  await expect(rows.nth(3)).toContainText('0.6916')
  await rows.nth(3).locator('a').first().focus()
  await expect(panel.locator('.guides')).toHaveCount(1)
  for (const a of await rows.nth(3).locator('a').all())
    await expect(a).toHaveAttribute('href', /\?t=1364$/)
  if (process.env.CAPTURE) await panel.screenshot({ path: info.outputPath('xy-pair.png') })
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(panel).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
  await page.goto('/#/device/amaran-t2c?metric=ciey')
  await expect(rows).toHaveCount(3)
  await expect(panel.locator('.dot')).toHaveCount(3)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  if (process.env.CAPTURE) await panel.screenshot({ path: info.outputPath('xy-mobile.png') })
})
