import { test, expect } from '@playwright/test'
test('filter, search, switch batches, verify sources, compare and export', async ({ page }) => {
  await page.goto('/')
  const hero = page.locator('.hero')
  await expect(hero.locator('h1')).toHaveText('SIGMA FP2')
  await expect(hero.locator('.readout').first()).toHaveAttribute(
    'href',
    'https://www.bilibili.com/video/BV1UcUCz3EMc/?t=325',
  )
  await page.getByLabel('下一条精选').click()
  await expect(hero.locator('h1')).toContainText('NiSi')
  await page.getByRole('button', { name: '镜头', exact: true }).click()
  await expect(page.locator('.card h3').filter({ hasText: 'SIGMA FP2' })).toHaveCount(0)
  await page.getByRole('button', { name: '筛选器材' }).click()
  await page.getByRole('combobox', { name: '品牌', exact: true }).selectOption('NiSi')
  await page.getByRole('button', { name: /显示 .* 款/ }).click()
  await page.locator('.card h3 a').filter({ hasText: 'NiSi T1 Prime 50mm' }).first().click()
  await page.locator('.map').getByRole('button', { name: 'T2', exact: true }).click()
  await expect(page.locator('.region-cross a').first()).toHaveAttribute('href', /\?t=634$/)
  await page.getByRole('button', { name: '收藏', exact: true }).click()
  await page.getByRole('link', { name: '我的收藏' }).click()
  await expect(page.locator('.card')).toHaveCount(1)
  await page.keyboard.press('/')
  await page.locator('dialog input').fill('fp2')
  await page.locator('dialog .picker-list button').first().click()
  await expect(page.locator('h1')).toHaveText('SIGMA FP2')
  await page.getByLabel('数据表', { exact: true }).click()
  await expect(page.locator('table td a').first()).toHaveAttribute('href', /\?t=325$/)
  await page.locator('.detail-intro .button').click()
  await page.locator('nav a[href="#/compare"]').click()
  await page.getByRole('button', { name: '添加器材', exact: true }).click()
  await page.locator('dialog input').fill('nikon zr')
  await page.locator('dialog .picker-list button').first().click()
  await expect(page.locator('.compare-row').first().locator('.cell')).toHaveCount(2)
  const selector = page.locator('.compare-row').first().locator('.cell select').first()
  await selector.selectOption({ index: 2 })
  await expect(page.locator('.cell .value').first()).toHaveAttribute('href', /t=406$/)
  const ev = page.waitForEvent('download')
  await page.getByText('导出批次').click()
  expect((await ev).suggestedFilename()).toBe('comparison.csv')
})
test('add partial retest locally, latest and historical times remain independent', async ({ page }) => {
  await page.goto('/#/entry')
  await page.locator('select').nth(1).selectOption('sigma-fp2')
  await page.locator('input[list=bv]').fill('BV1234567890')
  await page.locator('input[name=title]').fill('测试示例')
  await page.locator('input[name=published]').fill('2099-01-01')
  await page.locator('input[name=duration]').fill('90')
  await page.locator('fieldset select').first().selectOption('0')
  await page.locator('fieldset input[type=number]').first().fill('10.7')
  await page.locator('fieldset input[type=number]').last().fill('17')
  await page.locator('textarea').fill('演示')
  await page.getByText('检查并预览').click()
  await page.getByText('保存到本机').click()
  await page.getByText('查看器材 →').click()
  await page.reload()
  await expect(page.locator('.plot-value').first()).toHaveAttribute('href', /BV1234567890\/\?t=17$/)
  await page.getByRole('button', { name: 'SNR = 1', exact: true }).click()
  await expect(page.locator('.plot-value').first()).toHaveAttribute('href', /BV1UcUCz3EMc\/\?t=325$/)
  await page.locator('.report-tools select').selectOption('BV1234567890-1')
  await expect(page.locator('.plot-value')).toHaveCount(1)
  await page.locator('.report-tools select').selectOption('BV1UcUCz3EMc-1')
  await expect(page.locator('.plot-value')).toHaveCount(3)
})

test('filter a lighting sweep and retain its timecoded values on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 })
  await page.goto('/#/device/arri-omnibar')
  await page.getByRole('combobox', { name: '附件', exact: true }).selectOption('弧形附件')
  await expect(page.locator('.plots .plot')).toHaveCount(9)
  await page.getByLabel('曲线测点', { exact: true }).selectOption({ label: '5500 K' })
  await expect(page.locator('.series-read .source')).toContainText('903')
  await expect(page.locator('.series-read .source')).toHaveAttribute('href', /t=172$/)
  await page.getByRole('button', { name: '数据表', exact: true }).click()
  await expect(page.locator('.table-source').first()).toHaveAttribute('href', /t=172$/)
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBeTruthy()
})
test('restores a validated local backup and rejects its duplicate', async ({ page }) => {
  await page.goto('/#/entry')
  await page.getByText('从 JSON 恢复本机记录').click()
  const v = {
    bvid: 'BV1234567876',
    title: '测试',
    duration: 100,
    date: '2024-01-01',
    category: 'lens',
    devices: [
      {
        id: 'import-lens',
        brand: 'Test',
        model: 'Lens',
        type: 'prime',
        category: 'lens',
        summary: 'Sample',
        summaryAt: [9],
        measurements: [{ at: 7, label: 'F2', values: { mtf50: 2000 } }],
      },
    ],
  }
  const backup = {
    name: 'file.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify([v])),
  }
  await page.getByLabel('选择备份').setInputFiles(backup)
  await page.getByText('导入 1 条记录').click()
  await expect(page.locator('.backup [role=status]')).toContainText('保存到本机')
  await page.getByLabel('选择备份').setInputFiles(backup)
  await expect(page.locator('.backup [role=status]')).toContainText('未能导入')
  await page.goto('/#/device/import-lens')
  await page.reload()
  await expect(page.locator('.plot-value')).toHaveAttribute('href', /BV1234567876\/\?t=7$/)
  await expect(page.locator('.author-summary a')).toHaveAttribute('href', /BV1234567876\/\?t=9$/)
})

test('ZR keeps the autofocus reference and firmware 2.0 report independently traceable', async ({
  page,
}) => {
  await page.goto('/#/device/nikon-zr')
  const chooser = page.getByLabel('Nikon ZR 测试批次')
  const focus = page.getByRole('button', { name: '自动对焦', exact: true })
  const value = page.locator('.plot-value').first()
  await expect(chooser).toHaveValue('')
  await expect(value).toHaveAttribute('href', /BV1D9ySzsEUg\/\?t=158$/)
  await focus.click()
  await expect(value).toHaveAttribute('href', /BV1CNKD6YEJu\/\?t=1022$/)
  await expect(page.locator('.plots .origin').first()).toContainText('2026-06-29')
  await chooser.selectOption('BV1D9ySzsEUg-1')
  await expect(focus).toHaveCount(0)
  await chooser.selectOption('BV1CNKD6YEJu-1')
  await expect(value).toContainText('0.2')
  await expect(value).toHaveAttribute('href', /BV1CNKD6YEJu\/\?t=1022$/)
  await expect(page.getByRole('button', { name: '动态范围', exact: true })).toHaveCount(0)
})

test('edit individual lens resolution points and open mixed sources', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/#/entry')
  await page.locator('select').first().selectOption('lens')
  await page.locator('select').nth(1).selectOption('nisi-t1-prime-50')
  await page.locator('input[list=bv]').fill('BV1234567812')
  await page.locator('input[name=title]').fill('补测示例')
  await page.locator('input[name=published]').fill('2099-01-01')
  await page.locator('input[name=duration]').fill('95')
  await page.locator('fieldset select').first().selectOption('0')
  await page.locator('fieldset select').nth(1).selectOption('roi')
  await page.locator('fieldset textarea').fill('29=2450')
  await page.locator('fieldset input[type=number]').last().fill('46')
  await page.locator('textarea[name=summary]').fill('单点更新')
  await page.getByText('检查并预览').click()
  await page.getByText('保存到本机').click()
  await page.getByText('查看器材 →').click()
  await expect(page.locator('.region-details a')).toHaveCount(4)
  await expect(page.locator('.region-details a').first()).toHaveAttribute(
    'href',
    /BV1234567812\/\?t=46$/,
  )
  await expect(page.locator('.region-details a').nth(1)).toHaveAttribute(
    'href',
    /BV1rDaw6ZEt6\/\?t=624$/,
  )
  await expect(page.locator('.map-grid sup')).toHaveCount(1)
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBeTruthy()
  await page.locator('.report-tools select').selectOption('BV1234567812-1')
  await expect(page.locator('.region-cross a')).toHaveCount(1)
  await expect(page.locator('.map-grid button[aria-pressed="true"]')).toHaveText('2450')
  await expect(page.locator('.directions button').nth(1)).toBeDisabled()
})
test('the correction episode links to both samples and the two can be compared directly', async ({
  page,
}) => {
  await page.goto('/#/videos')
  await page.getByPlaceholder('标题、型号、条件、说明或 BV 号').fill('BV1jE421G7dj')
  const chips = page.locator('.device-links a').filter({ hasText: '14 Ultra' })
  await expect(chips).toHaveCount(2)
  await expect(chips.first()).toContainText('新样机')
  await expect(chips.last()).toContainText('旧样机')
  await chips.last().click()
  await expect(page.getByLabel('Xiaomi 14 Ultra 测试批次')).toHaveValue('BV1jE421G7dj-1')
  await page.getByRole('button', { name: '加入对比 Xiaomi 14 Ultra' }).click()
  await page.locator('.tray a').click()
  await page.getByRole('button', { name: /历史对比/ }).click()
  const picks = page.locator('.compare-top select')
  await expect(picks.first()).toHaveValue('BV1jE421G7dj-2')
  await expect(picks.last()).toHaveValue('BV1jE421G7dj-1')
  const first = page.locator('.compare-row').filter({ hasText: '中心 MTF50' }).locator('.cell .value')
  await expect(first.first()).toContainText('2577.2')
  await expect(first.first()).toHaveAttribute('href', /BV1jE421G7dj\/\?t=211$/)
  await expect(first.last()).toContainText('1726')
  await expect(first.last()).toHaveAttribute('href', /BV1jE421G7dj\/\?t=194$/)
})
test('working notes are absent in bars and tables and corrected figures link to the actual frame', async ({
  page,
}) => {
  await page.goto('/#/device/huawei-pura-70-ultra/BV1As421N7U1-1')
  const section = page.locator('.report-data')
  await section.getByRole('button', { name: /Slope/i }).click()
  const chart = section.locator('.plot').filter({ hasText: '15.1' })
  await expect(chart.locator('a.plot-value')).toHaveAttribute('href', /BV1As421N7U1\/\?t=76$/)
  await expect(section).not.toContainText('15.5')
  await section.getByRole('button', { name: '数据表' }).click()
  await expect(section).not.toContainText('15.5')
  await page.goto('/#/device/fuji-gfx-100-ii?metric=readout')
  const fx = section.locator('.plot').filter({ hasText: 'Premista' })
  await expect(fx).toContainText('28.25')
  await expect(fx.locator('a.plot-value')).toHaveAttribute('href', /BV1cj411x7hK\/\?t=513$/)
  await expect(page.locator('main')).not.toContainText('28.28')
  await section.getByRole('button', { name: '数据表' }).click()
  await expect(section.locator('td a').filter({ hasText: '28.25' })).toHaveAttribute(
    'href',
    /BV1cj411x7hK\/\?t=513$/,
  )
})

test('the author pin accompanies its measured value without replacing the frame link', async ({
  page,
}) => {
  await page.goto('/#/device/canon-c400/BV1gb421p7kA-1?metric=highlight')
  const note = page.locator('.report-data .author-note').filter({ hasText: '作者置顶评论' })
  await expect(note).toContainText('反射式测光')
  await expect(note.locator('a')).toHaveAttribute('href', /\?t=514#reply226755476576$/)
  await expect(page.locator('.plot-value').first()).toHaveAttribute('href', /\?t=540$/)
  await page.getByRole('button', { name: '数据表', exact: true }).click()
  await expect(note.locator('a')).toHaveAttribute('href', /\?t=514#reply226755476576$/)
})
test('export filtered Bilibili source list with its earliest data time', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto('/#/videos')
  await page.locator('.source-filters input').fill('BV1UcUCz3EMc')
  await expect(page.locator('.video-list article')).toHaveCount(1)
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出片单' }).click()
  const result = await pending
  const file = await result.createReadStream()
  const chunks: Buffer[] = []
  for await (const part of file) chunks.push(part)
  const data = Buffer.concat(chunks).toString('utf8')
  expect(data.split('\r\n')).toHaveLength(2)
  expect(data).toMatch(/www\.bilibili\.com\/video\/BV1UcUCz3EMc\/\?t=254/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('switch the probe lens chart between T stops and focal lengths', async ({ page }) => {
  await page.goto('/#/device/dzofilm-x-tract')
  const axis = page.getByLabel('横轴', { exact: true })
  await expect(page.locator('.series-svg a')).toHaveCount(54)
  await axis.selectOption({ label: '焦距' })
  await page.getByLabel('曲线条件', { exact: true }).selectOption({ index: 2 })
  await page.getByLabel('仅看选中曲线').check()
  await expect(page.locator('.series-svg a')).toHaveCount(9)
  const spot = page.getByLabel('曲线测点', { exact: true })
  await spot.selectOption({ label: '24 mm' })
  const reading = page.locator('.series-read .source')
  await expect(reading).toHaveText(/640 LW\/PH/)
  await expect(reading).toHaveAttribute('href', /BV1nNoxYREai\/\?t=62$/)
  await spot.selectOption({ label: '21 mm' })
  await expect(reading).toHaveText(/664 LW\/PH/)
  await expect(reading).toHaveAttribute('href', /BV1nNoxYREai\/\?t=208$/)
  await axis.selectOption({ label: 'T 值' })
  await expect(page.locator('.series-svg a')).toHaveCount(6)
})

test('past measurements shown in a compilation stay accessible separately from a new review', async ({
  page,
}) => {
  await page.goto('/#/videos')
  const p = page.locator('article').filter({ hasText: 'H.265 终于翻身' })
  await p.locator('.review-refs summary').click()
  await p.locator('.review-refs a').filter({ hasText: 'ALEXA 35' }).click()
  const first = page.locator('.plot-value').first()
  await expect(first).toHaveAttribute('href', /BV1D9ySzsEUg\/\?t=18$/)
  await expect(page.locator('.plots .author-note').first()).toContainText('历史汇总')
  await page.goto('/#/device/nikon-zr')
  await page.getByLabel('Nikon ZR 测试批次').selectOption('BV1D9ySzsEUg-2')
  await expect(first).toHaveAttribute('href', /BV1D9ySzsEUg\/\?t=21$/)
  await page.getByLabel('Nikon ZR 测试批次').selectOption('BV19KWkzQEq1-1')
  await expect(first).toHaveAttribute('href', /BV19KWkzQEq1\/\?t=66$/)
})

test('reposted iPhone chart and original episode have separate links in bars and table', async ({
  page,
}) => {
  await page.goto('/#/device/apple-iphone-15-pro-max/BV1CHmGYPE7C-1')
  const ref = page.locator('a[href*="BV1HM411X7sE/?t=135"]').filter({ hasText: '原图' })
  await expect(ref.first()).toBeVisible()
  await expect(page.locator('.plot-value').first()).toHaveAttribute('href', /BV1CHmGYPE7C\/\?t=1284$/)
  await page.getByRole('button', { name: '数据表' }).click()
  await expect(ref.first()).toBeVisible()
  await expect(page.locator('.table-source').first()).toHaveAttribute('href', /BV1CHmGYPE7C\/\?t=1284$/)
})

test('copied report URL opens a precise series point, filters and table across reloads', async ({
  page,
  context,
}) => {
  test.setTimeout(90000)
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.goto('/#/device/dji-mavic-4-pro/BV1BcEFztEsS-1?metric=snr2')
  const lens = page.locator('.data-filters').getByRole('combobox', { name: '镜头' })
  const fps = page.locator('.data-filters').getByRole('combobox', { name: '帧率' })
  await lens.selectOption('1×')
  await fps.selectOption('100p')
  await page.getByLabel('曲线测点', { exact: true }).selectOption({ label: 'ISO 2000' })
  const result = page.locator('.series-value')
  await expect(result).toContainText('9.9')
  await expect(result).toHaveAttribute('href', /BV1BcEFztEsS\/\?t=594$/)
  await page.getByRole('button', { name: '复制页面链接' }).click()
  const link = await page.evaluate(() => navigator.clipboard.readText())
  expect(link).toBe(page.url())
  await page.goto('/#/videos')
  await page.goto(link)
  await expect(lens).toHaveValue('1×')
  await expect(fps).toHaveValue('100p')
  await expect(result).toContainText('9.9')
  await expect(page.locator('.plot')).toHaveCount(8)
  await page.getByRole('button', { name: '数据表', exact: true }).click()
  await page.reload()
  await expect(page.locator('tbody tr')).toHaveCount(8)
  await expect(page.locator('tbody tr').nth(5)).toContainText('9.9')
  await page.getByRole('button', { name: '清除条件' }).click()
  expect(page.url()).not.toContain('f.')
  await page.goBack()
  await expect(page).toHaveURL(/#\/videos$/)
})

test('grid link identifies the condition and exact cell, and ignores unsupported fields', async ({
  page,
}) => {
  await page.goto('/#/device/dji-mavic-4-pro?metric=nonexistent&f.bad=bad&cell=0&map=bad')
  await expect(page.locator('h1')).toContainText('DJI Mavic 4 Pro')
  const map = page.locator('.map')
  await map.getByRole('button', { name: '1× · 4K 慢动作', exact: true }).click()
  await map.getByRole('button', { name: /第1行第5列/ }).click()
  await expect(map.locator('.region-cross a')).toHaveCount(3)
  await page.reload()
  await expect(map.locator('.region h3')).toContainText('第 1 行，第 5 列')
  await expect(map.locator('.region-cross a').first()).toContainText('863')
  await expect(map.locator('.region-cross a').first()).toHaveAttribute('href', /t=1186$/)
})
test('HSI comparisons align six samples and cite independent values on a small screen', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.addInitScript(() =>
    localStorage.setItem(
      'qc-compare',
      JSON.stringify(['arri-orbiter', 'prolycht-675fs', 'aputure-600c-pro']),
    ),
  )
  await page.goto('/#/compare')
  await page.getByRole('button', { name: '色光还原', exact: true }).click()
  const swatches = page.getByRole('region', { name: '色光样本对照' })
  await expect(swatches.locator('tbody tr')).toHaveCount(6)
  const line = swatches.locator('tbody tr').nth(1)
  for (const [i, h] of ['H33', 'H31', 'H48'].entries()) {
    const link = line.getByRole('link', { name: new RegExp('^' + h + ' B 站原片') })
    await expect(link).toHaveAttribute('href', 'https://www.bilibili.com/video/BV1dK411671P/?t=1246')
    expect(await link.evaluate((e) => e.closest('td')?.cellIndex)).toBe(i + 1)
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  if (process.env.CAPTURE) {
    await page.setViewportSize({ width: 1220, height: 920 })
    await swatches.screenshot({ path: testInfo.outputPath('colour.png') })
  }
  await page.setViewportSize({ width: 320, height: 765 })
  await page.goto('/#/device/arri-orbiter?metric=hue')
  await expect(swatches.locator('tbody tr')).toHaveCount(6)
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  if (process.env.CAPTURE) await swatches.screenshot({ path: testInfo.outputPath('sample.png') })
})

test('camera MTF50 chart labels unscaled values and links partial regions', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/#/device/canon-c400')
  const chart = page.locator('.map')
  await expect(chart.locator('.region')).toContainText('MTF50 · 图示值')
  await expect(chart.locator('.region-cross a')).toHaveCount(4)
  await expect(chart.locator('.region-cross a').first()).toHaveAttribute(
    'href',
    /BV1gb421p7kA\/\?t=740$/,
  )
  await chart.locator('.map-grid button').nth(2).click()
  await expect(chart.locator('.region-cross a')).toHaveCount(3)
  await expect(chart.locator('.region-cross')).toContainText('左 —')
  await page.reload()
  await expect(chart.locator('.map-grid button').nth(2)).toHaveAttribute('aria-pressed', 'true')
  await expect(chart.locator('.region-cross a')).toHaveCount(3)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})

test('mobile entry verifies the upload, source clocks and author fractions before saving', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/#/entry')
  await page.getByRole('combobox', { name: '器材', exact: true }).selectOption('red-v-raptor-x')
  await page.locator('input[list=bv]').fill('BV1Bp4y1m7wy')
  await page.getByLabel('工况名').fill('人像高光')
  await page.getByRole('combobox', { name: '指标', exact: true }).selectOption('pullplus')
  await page.getByLabel(/实测值/).fill('8⅔')
  await page.getByLabel('依据').selectOption('subtitle')
  const at = page.getByLabel('来源秒数', { exact: true })
  const preview = page.getByText('检查并预览')
  await at.fill('https://www.bilibili.com/video/BV1cj411x7hK/?t=513')
  await preview.click()
  await expect(page.locator('.entry [role=alert]')).toContainText('BV 号不一致')
  await at.fill('1:00:00')
  await preview.click()
  await expect(page.locator('.entry [role=alert]')).toContainText('超出原片范围')
  await at.fill('07：59')
  await page.getByLabel(/作者对该读数的说明/).fill('高光细节')
  await page.getByLabel(/备注对应秒数/).fill('https://www.bilibili.com/video/BV1Bp4y1m7wy/?t=479')
  await page.locator('textarea[name=summary]').fill('高光拉回')
  await page.locator('[name=summaryAt]').fill('07:58')
  await preview.click()
  const note = page.locator('.entry .note')
  await expect(note).toContainText('8 2/3')
  await expect(note.locator('a.source')).toHaveCount(2)
  for (const link of await note.locator('a.source').all())
    await expect(link).toHaveAttribute('href', 'https://www.bilibili.com/video/BV1Bp4y1m7wy/?t=479')
  await expect(page.locator('.entry p a.source')).toHaveAttribute('href', /BV1Bp4y1m7wy\/\?t=478$/)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360)
})
test('new equipment keeps pasted Bilibili seconds, rejects duplicate fields and preserves two citations', async ({
  page,
}) => {
  await page.goto('/#/entry')
  await page.locator('input[name=brand]').fill('QC')
  await page.locator('input[name=model]').fill('New camera')
  await page.locator('input[name=id]').fill('qc-new')
  await page.locator('input[name=type]').fill('电影机')
  const input = page.locator('input[list=bv]')
  await input.fill('https://example.com/video/BV1UcUCz3EMc/?t=3')
  await expect(page.getByLabel('来源秒数', { exact: true })).toHaveValue('')
  await expect(input).toHaveValue(/example\.com/)
  await input.fill('https://www.bilibili.com/video/BV1UcUCz3EMc/?t=325')
  await expect(input).toHaveValue('BV1UcUCz3EMc')
  await expect(page.locator('input[name=title]')).toHaveAttribute('readonly', '')
  await expect(page.getByLabel('来源秒数', { exact: true })).toHaveValue('325')
  await page.getByLabel('工况名').fill('4K RAW')
  await page.getByPlaceholder('ISO=800；帧率=25p').fill('ISO=800')
  await page.getByLabel(/实测值/).fill('12.4')
  await page.getByText('复制工况').click()
  const last = page.locator('fieldset').last()
  await last.getByLabel(/实测值/).fill('13.2')
  await last.getByLabel('来源秒数', { exact: true }).fill('326')
  await page.locator('textarea[name=summary]').fill('测试记录')
  await page.getByText('检查并预览').click()
  await expect(page.locator('.entry [role=alert]')).toContainText('重复')
  await last.getByLabel('指标').selectOption('snr1')
  await last.getByLabel(/实测值/).fill('13.2')
  await page.getByText('检查并预览').click()
  const links = page.locator('.entry .note .source')
  await expect(links).toHaveCount(2)
  await expect(links.nth(1)).toHaveAttribute('href', /BV1UcUCz3EMc\/\?t=326$/)
  await page.getByText('保存到本机').click()
  await page.getByText('查看器材 →').click()
  await page.reload()
  await expect(page.locator('h1')).toHaveText('QC New camera')
  await expect(page.locator('.plot-value').first()).toHaveAttribute('href', /BV1UcUCz3EMc\/\?t=325$/)
  await page.getByRole('button', { name: 'SNR = 1', exact: true }).click()
  await expect(page.locator('.plot-value').first()).toHaveAttribute('href', /BV1UcUCz3EMc\/\?t=326$/)
})

test('negative and positive distortion share the same zero on the comparison chart', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem('qc-compare', JSON.stringify(['dzofilm-pavo-32', 'dzofilm-pavo-75'])),
  )
  await page.goto('/#/compare')
  const chart = page.locator('.compare-row').filter({ hasText: 'SMIA TV 畸变' })
  const marks = chart.locator('.track span')
  await expect(marks).toHaveCount(2)
  const bars = await marks.evaluateAll((marks) =>
    marks.map((mark) => {
      const box = (mark as HTMLElement).style
      return [Number.parseFloat(box.left), Number.parseFloat(box.width)]
    }),
  )
  expect(bars[0][0]).toBe(0)
  expect(bars[0][1]).toBeCloseTo(bars[1][0], 2)
  expect(bars[1][0] + bars[1][1]).toBeCloseTo(100, 2)
  await expect(chart.locator('.track i')).toHaveCount(2)
  await expect(chart.locator('.source.value').first()).toHaveAttribute('href', /BV1dC4y197iH\/\?t=230$/)
  await expect(chart.locator('.source.value').last()).toHaveAttribute('href', /BV1dC4y197iH\/\?t=246$/)
})

test('zoom focal length persists in a shared resolution map link', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/#/device/canon-flex-zoom-20-50')
  const tab = page.locator('.map').getByRole('button', { name: 'T2.4 · 35 mm', exact: true })
  await tab.click()
  await page.reload()
  await expect(tab).toHaveAttribute('aria-pressed', 'true')
  const left = page.locator('.region-cross a').nth(1)
  await expect(left).toHaveAttribute('href', /\?t=346$/)
  await expect(left).toContainText('1558')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
})
test('noise reduction curves keep the original timestamp when changing the processing stage', async ({
  page,
}) => {
  await page.goto('/#/device/sony-cinealta-b/BV1p34y1K78x-1?metric=snr2')
  const point = page.getByLabel('曲线测点', { exact: true })
  await point.selectOption({ label: '高' })
  const value = page.locator('.series-value')
  await expect(value).toContainText('13.1')
  await expect(value).toHaveAttribute('href', /t=831$/)
  await page.getByLabel('横轴', { exact: true }).selectOption({ label: '后期降噪数值' })
  await point.selectOption({ label: '20' })
  await page.reload()
  await expect(value).toContainText('14.9')
  await expect(value).toHaveAttribute('href', /t=856$/)
})
test('thermal test shows the clock value beside seconds and leaves alarm bounds separate', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 780 })
  await page.goto('/#/device/sony-zv-e1?metric=thermalstop')
  const plot = page.locator('.plot-value').filter({ hasText: '56 分 30 秒' })
  await expect(plot).toContainText('3390')
  await expect(plot).toHaveAttribute('href', /BV1Wj411c7nG\/\?t=292$/)
  await expect(page.locator('.plot-value').filter({ hasText: '19 分钟' })).toHaveAttribute(
    'href',
    /BV1Wj411c7nG\/\?t=358$/,
  )
  await page.getByRole('button', { name: '数据表', exact: true }).click()
  const row = page.locator('.report-data tbody tr').filter({ hasText: '135 分钟' })
  await expect(row).toContainText('84 分钟')
  await expect(row).toContainText('85 分钟')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
})
test('a map-only comparison opens without requiring synthetic chart averages', async ({ page }) => {
  await page.goto('/#/device/sony-a6300')
  await expect(page.locator('.map h2')).toHaveText('画面分布')
  const points = page.locator('.map .region-cross a')
  await expect(points).toHaveCount(4)
  await expect(points.first()).toHaveAttribute('href', /BV1Az4y1773t\/\?t=578$/)
  await expect(points.nth(1)).toContainText('709')
  await expect(page.locator('.report-data')).toHaveCount(0)
})
test('switch between resolution and colour maps and retain the selected readings on mobile', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 320, height: 844 })
  await page.goto('/#/device/sony-fe-20-70-f4-g')
  const map = page.locator('.map')
  await expect(map.locator('.region-cross a').first()).toHaveAttribute('href', /BV12h411G7o5\/\?t=194$/)
  await map.getByRole('button', { name: '色差面积', exact: true }).click()
  await expect(map.locator('.region-cross a').first()).toHaveAttribute('href', /BV12h411G7o5\/\?t=705$/)
  await expect(map.locator('.region-cross a').first()).toContainText('0.00774')
  await map.getByRole('button', { name: 'F4 · 70 mm', exact: true }).click()
  await map.locator('.map-grid button').nth(11).click()
  await page.reload()
  await expect(map.locator('.region-cross a').first()).toContainText('0.0801')
  await expect(map.locator('.region-cross a').first()).toHaveAttribute('href', /BV12h411G7o5\/\?t=729$/)
  await expect(map.locator('.region')).toContainText('色差面积 · %Ctr-Cor')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  if (process.env.CAPTURE) await map.screenshot({ path: testInfo.outputPath('chromatic-320.png') })
  await map.getByRole('button', { name: 'MTF50', exact: true }).click()
  await expect(map.locator('.region-cross a').first()).toContainText('2860')
})

test('compare matching positions in two MTF50 charts and open each original second', async ({
  page,
}, testInfo) => {
  await page.addInitScript(() =>
    localStorage.setItem('qc-compare', JSON.stringify(['sony-a6300', 'sony-a6700'])),
  )
  await page.goto('/#/compare')
  const maps = page.locator('.map-compare')
  const cols = maps.locator('.cell')
  await expect(cols).toHaveCount(2)
  await expect(cols.first().locator('.region-details a').first()).toHaveAttribute(
    'href',
    /BV1Az4y1773t\/\?t=578$/,
  )
  await expect(cols.last().locator('.region-details a').first()).toHaveAttribute(
    'href',
    /BV1Az4y1773t\/\?t=586$/,
  )
  await expect(cols.first().locator('.region-details a').nth(1)).toContainText('709')
  await cols.last().locator('.map-grid button').first().click()
  await expect(cols.first().locator('.region-details a').first()).toContainText('403')
  await expect(cols.last().locator('.region-details a').first()).toContainText('775')
  await expect(maps.locator('.map-grid button[aria-pressed=true]')).toHaveCount(2)
  await maps.locator('.directions').getByRole('button', { name: '左' }).click()
  await expect(cols.first().locator('.map-grid button').first()).toHaveText('666')
  await expect(cols.last().locator('.map-grid button').first()).toHaveText('689')
  await expect(page.getByText('当前批次没有共同指标')).toHaveCount(0)
  if (process.env.CAPTURE) await maps.screenshot({ path: testInfo.outputPath('map-compare.png') })
  await page.setViewportSize({ width: 320, height: 780 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
  if (process.env.CAPTURE) await maps.screenshot({ path: testInfo.outputPath('map-compare-320.png') })
})

test('filter maps by threshold, inspect an available point and append one measured position', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await page.goto('/')
  await page.getByRole('button', { name: '筛选器材' }).click()
  await page
    .getByRole('combobox', { name: '包含指标' })
    .selectOption({ label: '画面分布 · MTF20P · LW/PH' })
  await page.getByRole('button', { name: /显示 .* 款/ }).click()
  await expect(page.locator('.card h3').filter({ hasText: 'Mercury 36mm' })).toHaveCount(1)
  await expect(page.locator('.card h3').filter({ hasText: 'EPIC 35mm' })).toHaveCount(0)
  await page.locator('.card h3 a').filter({ hasText: 'Mercury 36mm' }).click()
  const map = page.locator('.map')
  await expect(map.locator('.region')).toContainText('MTF20P · LW/PH')
  await expect(map.locator('.region-cross a').nth(1)).toContainText('2630')
  await map.getByRole('button', { name: '色差面积', exact: true }).click()
  await expect(map.locator('.region-cross a').first()).toContainText('0.0729')
  await expect(map.locator('.region-cross a').first()).toHaveAttribute('href', /BV1VW4y1L77y\/\?t=290$/)
  await map.getByRole('button', { name: 'MTF50P', exact: true }).click()
  await expect(map.locator('.region-cross a').nth(1)).toContainText('1487')
  if (process.env.CAPTURE) await map.screenshot({ path: testInfo.outputPath('mercury-mobile.png') })
  await page.goto('/#/entry')
  await page.locator('select').first().selectOption('lens')
  await page.locator('select').nth(1).selectOption('atlas-mercury-36')
  await page.locator('input[list=bv]').fill('BV1234567892')
  await page.locator('input[name=title]').fill('单点补测')
  await page.locator('input[name=published]').fill('2098-01-01')
  await page.locator('input[name=duration]').fill('90')
  await page.locator('fieldset select').first().selectOption('1')
  await expect(page.locator('fieldset select').nth(1)).toHaveValue('roi-20p')
  await page.locator('fieldset textarea').fill('30=2500')
  await page.locator('fieldset input[type=number]').last().fill('34')
  await page.locator('textarea[name=summary]').fill('补测单点')
  await page.getByText('检查并预览').click()
  await page.getByText('保存到本机').click()
  await page.getByText('查看器材 →').click()
  await expect(map.locator('.region-details a').nth(1)).toHaveAttribute('href', /BV1234567892\/\?t=34$/)
  await expect(map.locator('.region-details a').first()).toHaveAttribute(
    'href',
    /BV1VW4y1L77y\/\?t=290$/,
  )
  await map.getByRole('button', { name: 'MTF50P', exact: true }).click()
  await expect(map.locator('.region-cross a').nth(1)).toContainText('1487')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy()
})

test('distribution grids show source readings and remember the exact point with its timestamp', async ({
  page,
}) => {
  await page.goto('/#/device/nisi-t1-prime-50')
  const map = page.locator('.map')
  const center = map.locator('.map-grid button').nth(7)
  await expect(center).toHaveText('1420')
  await map.locator('.directions').getByRole('button', { name: '左' }).click()
  await expect(center).toHaveText('1566')
  await expect(map.locator('.region-cross a.active-point')).toHaveAttribute(
    'href',
    /BV1rDaw6ZEt6\/?\?t=624$/,
  )
  await page.reload()
  await expect(center).toHaveText('1566')
  await map.locator('.directions').getByRole('button', { name: '右' }).click()
  await expect(center).toHaveText('1605')
  await map.locator('.directions').getByRole('button', { name: '下' }).click()
  await expect(center).toHaveText('1512')
  await expect(map).not.toContainText('1526')
})
