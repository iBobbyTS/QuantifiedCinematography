import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import {
  byMetric,
  catalog,
  combine,
  csv,
  selectRun,
  sourceURL,
  timestamp,
  validate,
  valueCount,
  metricIds,
  highlights,
} from '../src/library.ts'
import { metrics } from '../src/metrics.ts'
import { type Video } from '../src/schema.ts'
const root = 'src/data/videos/'
const all = combine(
  readdirSync(root)
    .filter((x) => x.endsWith('.json'))
    .map((p) => JSON.parse(readFileSync(root + p, 'utf8'))),
)
const items = catalog(all)
const fixture = (
  id: string,
  day: string,
  values: Record<string, number>,
  at = 30,
  batch = 1,
  conditions: Record<string, string> = { ISO: '800', fps: '25' },
) =>
  validate({
    bvid: 'BV' + id.padEnd(10, '1'),
    title: 'test',
    category: 'camera',
    date: day,
    duration: 100,
    devices: [
      {
        id: 'test',
        model: 'MODEL',
        brand: 'ABC',
        category: 'camera',
        type: 'Camera',
        summary: 'example',
        batch,
        measurements: [{ at, label: '4K', conditions, values }],
      },
    ],
  })
test('all source timestamps and assets are valid', () => {
  assert.ok(items.length >= 4)
  assert.equal(new Set(items.map((r) => r.category)).size, 4)
  for (const d of items) {
    assert.ok(valueCount(d) > 0)
    assert.ok(highlights(d).length > 0)
    for (const r of d.runs) {
      if (r.cover !== undefined)
        assert.ok(existsSync('public/stills/' + d.id + '-' + r.source.bvid + '.webp'))
      for (const t of [...r.tests, ...r.remarks]) {
        const url = new URL(sourceURL(t.source, t.at))
        assert.equal(url.hostname, 'www.bilibili.com')
        assert.equal(url.pathname, '/video/' + t.source.bvid + '/')
        assert.equal(url.search, '?t=' + t.at)
        assert.ok(t.at >= 0 && t.at < t.source.duration)
      }
      for (const k of metricIds(r)) assert.ok(metrics[k].name)
    }
  }
})
test('per-field latest retains provenance, zero and distinct modes', () => {
  const old = fixture('old', '2025-01-01', { snr1: 14, snr2: 12 }, 17)
  const next = fixture('new', '2026-01-01', { snr2: 0 }, 72, 1, { fps: '25', ISO: '800' })
  const other = fixture('other', '2026-03-01', { snr1: 12 }, 31, 1, { ISO: '6400', fps: '25' })
  const d = catalog(combine([old, other, next]))[0]
  assert.equal(d.runs.length, 3)
  const s1 = byMetric(d, 'snr1')
  assert.deepEqual(
    s1.map((t) => t.values.snr1),
    [12, 14],
  )
  assert.equal(s1[1].source.bvid, old.bvid)
  assert.equal(s1[1].date, '2025-01-01')
  assert.equal(s1[1].at, 17)
  assert.deepEqual(
    byMetric(d, 'snr2').map((t) => t.values.snr2),
    [0],
  )
  assert.equal(byMetric(d, 'snr2')[0].source.bvid, next.bvid)
  assert.equal(byMetric(selectRun(d, next.bvid + '-1'), 'snr1').length, 0)
  assert.equal(byMetric(selectRun(d, old.bvid + '-1'), 'snr2')[0].values.snr2, 12)
  assert.match(csv([d]), /old1111111\/\?t=17/)
  assert.match(csv([d]), /new1111111\/\?t=72/)
})
test('same video may contain multiple samples, ties ordered by batch', () => {
  const a = fixture('same', '2026-01-01', { snr2: 10, snr1: 12 })
  const b = fixture('same', '2026-01-01', { snr2: 11 }, 35, 2)
  const d = catalog(combine([b, a]))[0]
  assert.equal(d.runs.length, 2)
  assert.equal(byMetric(d, 'snr2')[0].values.snr2, 11)
  assert.equal(byMetric(d, 'snr1')[0].values.snr1, 12)
  assert.throws(() => combine([a, a]))
})
test('use the measurement date when known, otherwise publication', () => {
  const a = fixture('a', '2025-03-01', { snr2: 10 })
  const b = fixture('b', '2026-01-01', { snr2: 11 })
  b.devices[0].measuredOn = '2024-01-01'
  assert.equal(catalog([a, b])[0].tests[0].values.snr2, 10)
})
test('bad seconds, unregistered units and duplicate fields are refused', () => {
  for (const at of [NaN, -1, 1.5, 100, 101])
    assert.throws(() => fixture('bad', '2025-01-01', { snr2: 12 }, at))
  assert.throws(() => fixture('bad', '2025-01-01', { other: 12 }))
  assert.throws(() => fixture('bad', '2025-01-01', { snr2: NaN }))
  assert.equal(timestamp(538), '08:58')
})
test('known frame readings use distinct timestamps', () => {
  const d = items.find((i) => i.id === 'sigma-fp2')!
  const v = all.find((v) => v.bvid === 'BV1UcUCz3EMc') as Video
  const r = selectRun(d, v.bvid + '-1')
  assert.equal(byMetric(r, 'readout')[0].values.readout, 11.36)
  assert.deepEqual(
    byMetric(r, 'snr2').map((t) => [t.values.snr2, t.at]),
    [
      [12.6, 325],
      [12.5, 325],
      [11.1, 406],
    ],
  )
  const map = items.find((i) => i.id === 'nisi-t1-prime-50')!
  assert.equal(map.tests.filter((t) => t.roi).length, 6)
  assert.equal(map.tests[0].roi?.[28], 1420)
})

import { sweeps } from '../src/sweep.ts'
import { measurementsByCondition } from '../src/library.ts'
test('table coalesces compatible fields and retains the source of each cell', () => {
  const aa = fixture('first', '2025-01-01', { snr2: 12, snr1: 14 }, 21)
  const bb = fixture('next', '2026-01-01', { snr2: 13 }, 65)
  const d = catalog(combine([aa, bb]))[0]
  const rows = measurementsByCondition(d.tests, ['snr1', 'snr2'])
  assert.equal(rows.length, 1)
  assert.equal(rows[0].fields.snr1.at, 21)
  assert.equal(rows[0].fields.snr2.at, 65)
  assert.equal(rows[0].fields.snr2.source.bvid, bb.bvid)
})
test('curve points are ordered and separated by accessory, mode and batch', () => {
  const d = items.find((i) => i.id === 'arri-omnibar')!
  const ss = sweeps(byMetric(d, 'lux'))
  assert.equal(ss.length, 1)
  assert.equal(ss[0].list.length, 5)
  for (const line of ss[0].list) {
    assert.equal(new Set(line.points.map((p) => p.test.conditions?.['附件'])).size, 1)
    assert.equal(line.points.at(-1)!.n, 20000)
  }
  const lens = sweeps(
    byMetric(
      items.find((i) => i.id === 'nisi-t1-prime-50')!,
      'mtf50',
    ),
  )
  assert.deepEqual(
    lens[0].ticks.map((x) => x[0]),
    [1, 1.4, 2, 2.8, 4, 5.6],
  )
})
