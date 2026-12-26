import type { Test } from './schema.ts'

type Point = { label: string; n: number; test: Test }
type Series = { caption: string; points: Point[] }

// A category axis avoids implying equal numerical steps (aperture, ISO, CCT).
// A curve never crosses a change of source, batch, camera, optic or mode.
export function sweeps(tests: Test[]) {
  const groups = new Map<string, Map<string, Series>>()
  for (const t of tests) {
    const m = /^(F|T)(\d+(?:\.\d+)?)$/i.exec(t.label)
    const k = /^(\d+(?:\.\d+)?)\s*(K|%|m)$/.exec(t.label)
    const iso = /^(?:.*·\s*)?ISO\s+(\d+)$/i.exec(t.label)
    if (!m && !k && !iso) continue
    const axis = m
      ? m[1].toUpperCase() + ' 值'
      : k
        ? k[2] === 'K'
          ? '设定色温'
          : k[2] === 'm'
            ? '距离'
            : '亮度'
        : 'ISO'
    const value = Number(m?.[2] ?? k?.[1] ?? iso?.[1])
    const label = iso ? 'ISO ' + iso[1] : t.label
    const conditions = Object.entries(t.conditions ?? {})
      .filter(([key]) => !(m && key === '快门') && !(iso && key === 'ISO'))
      .sort(([a], [b]) => a.localeCompare(b))
    const name = conditions.map(([key, v]) => key + ' ' + v).join(' · ')
    const fingerprint = JSON.stringify([conditions, t.runKey, iso ? t.label.split('ISO')[0] : ''])
    if (!groups.has(axis)) groups.set(axis, new Map())
    const series = groups.get(axis)!
    if (!series.has(fingerprint)) series.set(fingerprint, { caption: name || '实测', points: [] })
    const line = series.get(fingerprint)!
    line.points.push({ n: value, label, test: t })
  }
  return [...groups].flatMap(([axis, lines]) => {
    const list = [...lines.values()].filter(
      (line) =>
        line.points.length >= 3 && new Set(line.points.map((p) => p.n)).size === line.points.length,
    )
    if (!list.length) return []
    for (const line of list) line.points.sort((a, b) => a.n - b.n)
    const ticks = [...new Map(list.flatMap((s) => s.points).map((p) => [p.n, p.label])).entries()].sort(
      (a, b) => a[0] - b[0],
    )
    return [{ axis, list, ticks }]
  })
}
