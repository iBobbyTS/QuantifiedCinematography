import { test, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

test('offline review distinguishes transcription from corrected subtitle and rejects stale progress', async ({
  page,
}, info) => {
  const bv = 'BV1cj411x7hK'
  const dir = info.outputPath(bv)
  mkdirSync(dir, { recursive: true })
  const write = (name: string, value: unknown) =>
    writeFileSync(join(dir, name + '.json'), JSON.stringify(value))
  const candidate = JSON.parse(readFileSync(join('data/videos', bv + '.json'), 'utf8'))
  const { title, date, category, duration } = candidate
  write('source', {
    bvid: bv,
    title,
    date,
    category,
    duration,
    url: 'https://www.bilibili.com/video/' + bv + '/',
    uid: '228311343',
    description: '测试夹具',
    pin: { status: 'none' },
  })
  write('candidate', candidate)
  for (const [name, text] of [
    ['clip-504000-525000', '38.83'],
    ['screen-504000-525000', '28.25（勘误）'],
  ])
    write(name, { bvid: bv, segments: [{ start: 512, end: 514, text }] })
  write('screen-full-512000-515000', {
    bvid: bv,
    segments: [
      { start: 512, end: 513, text: '5.4K 17:9' },
      { start: 513, end: 514, text: '28.28 ms' },
      { start: 513, end: 514, text: '28.25 毫秒（勘误）' },
      { start: 514, end: 515, text: '其他行' },
    ],
  })
  for (const flag of ['--template', '--worksheet'])
    execFileSync(process.execPath, [
      '--experimental-strip-types',
      '.agents/skills/jiashuo-bilibili/scripts/audit.mjs',
      '--existing',
      flag,
      dir,
    ])
  const html = readFileSync(join(dir, 'worksheet.html'), 'utf8')
  const requests: string[] = []
  page.on('request', (r) => {
    if (r.url().startsWith('http')) requests.push(r.url())
  })
  await page.setViewportSize({ width: 320, height: 744 })
  await page.setContent(html)
  await page.locator('#query').fill('28.25')
  await page.locator('#list button').first().click()
  await expect(page.locator('#marker')).toHaveText('08:33')
  await expect(page.locator('#link')).toHaveAttribute(
    'href',
    'https://www.bilibili.com/video/BV1cj411x7hK/?t=513',
  )
  await expect(page.locator('#speech')).toContainText('38.83')
  await expect(page.locator('#screen')).toContainText('28.25')
  await expect(page.locator('#screen .frame')).toHaveCount(3)
  await expect(page.locator('#screen .frame[open]')).toHaveCount(1)
  await expect(page.locator('#screen .frame[open] summary')).toHaveText('08:33 · 2 处文字 · 更正提示')
  await expect(page.locator('#screen .frame[open] section')).toContainText('28.28 ms')
  await expect(page.locator('#screen .frame[open] p.focus')).toHaveText('28.25 毫秒（勘误）')
  await expect(page.locator('#rows')).toContainText('28.25')
  await expect(page.locator('#correction')).toHaveValue('pending')
  await expect(page.locator('#done')).not.toBeChecked()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await page.locator('#correctList input').first().check()
  await expect(page.locator('#correction')).toHaveValue('present')
  const downloading = page.waitForEvent('download')
  await page.locator('#save').click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe('review.json')
  const ledger = JSON.parse(readFileSync(await download.path(), 'utf8'))
  expect(ledger.evidence.filter((e: { checked: boolean }) => e.checked)).toHaveLength(0)
  expect(ledger.corrections).toEqual([
    {
      device: 'fuji-gfx-100-ii',
      batch: 1,
      row: 1,
      field: 'readout',
      at: 513,
      kind: 'subtitle',
      value: 28.25,
    },
  ])
  expect(JSON.parse(readFileSync(join(dir, 'review.json'), 'utf8')).correctionStatus).toBe('pending')
  await page.reload()
  await page.setViewportSize({ width: 1260, height: 866 })
  await page.setContent(html)
  const load = (r: unknown) =>
    page.locator('#pick').setInputFiles({
      name: 'review.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(r)),
    })
  for (const wrong of [
    { ...ledger, revision: 'old' },
    { ...ledger, bvid: 'BV1HM411X7sE' },
    { ...ledger, corrections: [{ ...ledger.corrections[0], value: 28.28 }] },
  ]) {
    await load(wrong)
    await expect(page.locator('#state')).toContainText('不符')
    await expect(page.locator('#correction')).toHaveValue('pending')
  }
  await load(ledger)
  await expect(page.locator('#state')).toContainText('已载入')
  await expect(page.locator('#correction')).toHaveValue('present')
  await page.locator('#selected button').first().click()
  await expect(page.locator('#marker')).toHaveText('08:33')
  await expect(page.locator('#done')).not.toBeChecked()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(1260)
  expect(requests).toEqual([])
  if (process.env.CAPTURE)
    await page.screenshot({ path: info.outputPath('worksheet.png'), fullPage: true })
})
