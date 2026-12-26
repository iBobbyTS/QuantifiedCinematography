import type { Test, Run } from './schema.ts'
import { regionId, regionUnit, conditionId, mapKey, regionMetric } from './library.ts'

// Measurements keep their original timestamp. Each grid point can reference a different row.
export type RegionPoint = { value: number; test: Test }
export type MapRow = { main: Test; points: (RegionPoint | null)[]; sources: Test[] }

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
export const sides = ['上', '左', '右', '下'] as const
export const sideKeys = ['top', 'left', 'right', 'bottom'] as const

// One index addresses the same physical point across all selected charts.
// Never fill gaps from an adjacent point, even when the other three are available.
export function regionDirections(maps: MapRow[], preferred?: string | null) {
  const enabled = sides.map((_, side) =>
    maps.some((r) => r.points.some((p, i) => i % 4 === side && p !== null)),
  )
  const selected = sideKeys.findIndex((key) => key === preferred)
  const current = enabled[selected] ? selected : Math.max(0, enabled.indexOf(true))
  return { enabled, current }
}
export function regionReading(row: MapRow, cell: number, side: number) {
  return row.points[cell * 4 + side]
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

// Unscaled charts are for illustration within one frame. They have no
// common scale, even if two sources use the same descriptive label.
export function mapComparisons(runs: Run[], all: boolean) {
  const maps = runs.map((r) => resolutionMaps(r.tests))
  const layers = new Set(maps.flatMap((rows) => rows.map((r) => mapKey(r.main))))
  return [...layers].flatMap((key) => {
    const choices = maps.map((rows) => rows.filter((r) => mapKey(r.main) === key))
    const populated = choices.filter((l) => l.length)
    const first = populated[0][0].main
    const unit = regionUnit(first)
    if (unit === '图示值') return []
    const metric = regionMetric(first)
    if (!all && populated.length !== maps.length) return []
    const common = populated[0]
      .map((r) => conditionId(r.main))
      .find((id) => populated.every((l) => l.some((r) => conditionId(r.main) === id)))
    const defaults = choices.map((l) =>
      Math.max(
        0,
        l.findIndex((r) => conditionId(r.main) === common),
      ),
    )
    return [{ key, unit, metric, choices, defaults }]
  })
}
export type MapComparison = ReturnType<typeof mapComparisons>[number]

// Prefer the centre (outer corner for chromatic aberration), but never open
// on an empty cell if other cells hold readings. Ties keep the preferred cell.
export function initialCell(maps: MapRow[], preferred: number) {
  const score = (n: number) =>
    maps.reduce((total, row) => {
      const available = row.points.slice(n * 4, n * 4 + 4).filter(Boolean).length
      return total + (available ? 100 + available : 0)
    }, 0)
  let position = preferred,
    best = score(preferred)
  if (best === maps.length * 104) return position
  for (let n = 0; n < 15; n++) {
    const value = score(n)
    if (value > best) {
      position = n
      best = value
    }
  }
  return position
}
