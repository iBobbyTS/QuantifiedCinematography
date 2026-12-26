import type { Test } from './schema.ts'
import { regionId, regionUnit } from './library.ts'

// Measurements keep their original timestamp. Each grid point can reference a different row.
export type RegionPoint = { value: number; test: Test }
type MapRow = { main: Test; points: (RegionPoint | null)[]; sources: Test[] }

export function resolutionMaps(tests: Test[]) {
  const rows = new Map<string, MapRow>()
  for (const test of tests) {
    if (!test.roi) continue
    const key = regionId(test)
    if (!rows.has(key)) rows.set(key, { main: test, points: Array(60).fill(null), sources: [] })
    const row = rows.get(key)!
    row.sources.push(test)
    test.roi.forEach((value, index) => {
      if (value !== null) row.points[index] = { value, test }
    })
  }
  return [...rows.values()]
}
export function cellMean(points: (RegionPoint | null)[]) {
  if (points.length !== 4 || points.some((p) => !p)) return undefined
  return Math.round(points.reduce((s, p) => s + p!.value, 0) / 4)
}

export function parseRegion(input: string) {
  const parts = input
    .trim()
    .replaceAll('＝', '=')
    .split(/[\s,，;；]+/)
  const result: (number | null)[] = Array(60).fill(null)
  const sparse = input.includes('=') || input.includes('＝')
  if (!sparse && parts.length !== 60) throw Error('整图须填 60 个测点。部分更新可写成 29=1420 30=1566。')
  for (const [index, raw] of parts.entries()) {
    if (!sparse && ['-', '—', '–'].includes(raw)) continue
    const match = (sparse ? /^(\d+)=(\d+(?:\.\d+)?)$/ : /^()(\d+(?:\.\d+)?)$/).exec(raw)
    if (!match) throw Error('测点格式有误，请用空格分隔数值，或使用“点序号=数值”。')
    const n = sparse ? Number(match[1]) - 1 : index
    if (n < 0 || n >= 60) throw Error('点序号须为 1 至 60。')
    if (result[n] !== null) throw Error('点序号不能重复。')
    result[n] = Number(match[2])
  }
  if (result.every((n) => n === null)) throw Error('请至少填一个有效测点。')
  return result
}

// A zoom lens can have several charts at T2.4. Name the tabs with the conditions
// that distinguish them while leaving unique aperture or mode labels alone.
export function mapLabels(rows: MapRow[]) {
  return rows.map(({ main: test }) => {
    const peers = rows.filter(({ main }) => main.label === test.label)
    if (peers.length === 1) return test.label
    const fields = new Set(peers.flatMap(({ main }) => Object.keys(main.conditions ?? {})))
    const varying: string[] = []
    for (const key of fields) {
      if (new Set(peers.map(({ main }) => main.conditions?.[key])).size < 2) continue
      const value = test.conditions?.[key]
      varying.push(key === '焦距' && value ? value : key + ' ' + (value ?? '未注明'))
    }
    if (peers.some(({ main }) => regionUnit(main) !== regionUnit(test))) varying.push(regionUnit(test))
    return [test.label, ...varying].join(' · ')
  })
}
