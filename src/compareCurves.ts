import { byMetric } from './library.ts'
import type { Run } from './schema.ts'
import { lineId, sweeps, type Series } from './sweep.ts'

// A selected series always belongs to one run and one set of fixed conditions.
// A shared axis only aligns explicit settings. It never creates or fills a reading.
export type AxisChoice = {
  axis: string
  choices: Series[][]
  defaults: Series[]
}
export type MetricChoice = { metric: string; axes: AxisChoice[] }
function defaults(choices: Series[][]) {
  // Prefer identical fixed conditions. If none exist, start on a real point
  // shared by every column and make the differing settings visible.
  const fixed = choices.map((list) => {
    const result = new Map<string, Map<number, Series>>()
    for (const line of list) {
      const points = result.get(line.fixed) ?? new Map<number, Series>()
      result.set(line.fixed, points)
      for (const p of line.points) if (!points.has(p.n)) points.set(p.n, line)
    }
    return result
  })
  for (const [key, points] of fixed[0]) {
    for (const n of points.keys()) {
      if (fixed.every((set) => set.get(key)?.has(n))) return fixed.map((set) => set.get(key)!.get(n)!)
    }
  }
  const available = choices.map((list) => {
    const result = new Map<number, Series>()
    for (const line of list) for (const p of line.points) if (!result.has(p.n)) result.set(p.n, line)
    return result
  })
  for (const n of available[0].keys()) {
    if (available.every((points) => points.has(n))) return available.map((points) => points.get(n)!)
  }
  return []
}
export function curveChoices(runs: Run[], ids: string[]): MetricChoice[] {
  if (runs.length < 2) return []
  return ids.flatMap((metric) => {
    const sets = runs.map((run) => byMetric(run, metric))
    if (!sets.every((tests) => tests.length >= 3)) return []
    const perColumn = sets.map(sweeps)
    const axes = perColumn[0].flatMap(({ axis }) => {
      const choices = perColumn.map((group) => group.find((a) => a.axis === axis)?.list ?? [])
      if (!choices.every((list) => list.length)) return []
      const selected = defaults(choices)
      return selected.length ? [{ axis, choices, defaults: selected }] : []
    })
    return axes.length ? [{ metric, axes }] : []
  })
}
export function alignCurves(choice: AxisChoice, params: URLSearchParams) {
  const selected = choice.choices.map(
    (list, i) => list.find((s) => lineId(s) === params.get('series.' + i)) ?? choice.defaults[i],
  )
  const ticks = [
    ...new Map(selected.flatMap((s) => s.points.map((p) => [p.n, p.label] as const))).entries(),
  ].sort((a, b) => a[0] - b[0])
  const at = (n: number) => selected.map((s) => s.points.find((p) => p.n === n))
  const current =
    ticks.find(([n]) => String(n) === params.get('tick')) ??
    ticks.find(([n]) => at(n).every(Boolean)) ??
    ticks[0]
  return { selected, ticks, current, at, different: new Set(selected.map((s) => s.fixed)).size > 1 }
}
