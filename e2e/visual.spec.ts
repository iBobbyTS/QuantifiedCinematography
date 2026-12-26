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
