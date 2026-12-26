import { test, expect } from '@playwright/test'
for (const width of [1440, 1024, 768, 390, 320]) {
  test('layout ' + width, async ({ page }, testInfo) => {
    const errors: string[] = []
    page.on('pageerror', (err) => errors.push(err.message))
    await page.setViewportSize({ width, height: width > 700 ? 960 : 844 })
    for (const route of ['', 'device/nisi-t1-prime-50', 'videos', 'entry']) {
      await page.goto('/#/' + route)
      await expect(page.locator('h1').first()).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      await expect(page.locator('img').first()).toBeVisible()
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      )
      expect(overflow, route).toBe(false)
      if (process.env.CAPTURE)
        await page.screenshot({
          path: testInfo.outputPath((route.split('/')[0] || 'home') + '.png'),
          fullPage: route === 'device/nisi-t1-prime-50',
        })
    }
    expect(errors).toEqual([])
  })
}

test('multiple source history badges and text-only listings fit in compact and grid views', async ({
  page,
}, testInfo) => {
  await page.goto('/')
  await expect(
    page.locator('.card').filter({ hasText: 'Nikon ZR' }).locator('.history-tag'),
  ).toBeVisible()
  await page.getByRole('button', { name: '灯光', exact: true }).click()
  for (const width of [1420, 390]) {
    await page.setViewportSize({ width, height: 850 })
    const thumb = page.locator('.card .empty-photo').first()
    await thumb.scrollIntoViewIfNeeded()
    await expect(thumb).toBeVisible()
    await expect(thumb.locator('span')).toBeVisible()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBeTruthy()
    if (process.env.CAPTURE)
      await page.screenshot({ path: testInfo.outputPath('lights-' + width + '.png') })
    await page.getByLabel('列表视图').click()
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    ).toBeTruthy()
    await page.getByLabel('网格视图').click()
  }
})
