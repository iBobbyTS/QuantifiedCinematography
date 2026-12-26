import { conditionId, measurementsByCondition } from './library.ts'
import type { Run, Test } from './schema.ts'
import palette from '../data/colour.json' with { type: 'json' }

export const series = palette.series
export const rendering: Record<string, string> = palette.rendering
export const criKeys = Object.keys(rendering)
export const isCri = (key: string) => Object.hasOwn(rendering, key)

// Exactly the same identity as the field-by-field latest view. An omitted
// colour sample may be backed by a different video than the other samples.
export function renderingProfiles(runs: Run[], allowed: string[], chosen?: Test[]) {
  const keys = criKeys.filter((k) => allowed.includes(k))
  const selected = chosen && new Set(chosen.map(conditionId))
  const choices = runs.map((run) =>
    measurementsByCondition(run.tests, keys)
      .filter((row) => !selected || selected.has(conditionId(row.main)))
      .map((row) => ({ ...row, key: conditionId(row.main) })),
  )
  const present = choices.filter((x) => x.length)
  const counts = new Map<string, number>()
  for (const row of present[0] ?? []) {
    const same = present.map((opts) => opts.find((v) => v.key === row.key))
    if (same.every(Boolean))
      counts.set(row.key, keys.filter((k) => same.every((x) => x?.fields[k])).length)
  }
  // Pick a common condition with the most shared readings. Don't align by
  // colour temperature alone if other settings (e.g. dimmer) differ.
  const shared = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0]
  return {
    keys,
    choices,
    defaults: choices.map(
      (opts) =>
        opts.find((v) => v.key === shared) ??
        [...opts].sort((a, b) => Object.keys(b.fields).length - Object.keys(a.fields).length)[0],
    ),
  }
}

export function xyReadings(runs: Run[], all: boolean, chosen?: Test[]) {
  const filter = chosen && new Set(chosen.map(conditionId))
  const pairs = runs.map((run, index) =>
    measurementsByCondition(run.tests, ['ciex', 'ciey'])
      .filter(({ main }) => !filter || filter.has(conditionId(main)))
      .map(({ main, fields }) => {
        const tx: Test | undefined = fields.ciex
        const ty: Test | undefined = fields.ciey
        const x = tx?.values.ciex
        const y = ty?.values.ciey
        const split = !!tx && !!ty && (tx.runKey !== ty.runKey || tx.date !== ty.date)
        const point = x === undefined || y === undefined ? undefined : { x, y }
        return { main, key: conditionId(main), index, tx, ty, point, split }
      }),
  )
  return pairs.flatMap((set) =>
    set.filter(({ key }) => all || pairs.every((opts) => opts.some((x) => x.key === key))),
  )
}

export type XYReading = ReturnType<typeof xyReadings>[number]

// A triangle only connects the three primaries measured together. Keeping
// readings from different batches visible must not invent a measured gamut.
export function rgbSets(points: XYReading[]) {
  const sets = new Map<string, Map<string, XYReading>>()
  for (const p of points) {
    if (!p.point || p.split) continue
    const sample = /^RGB 单色 · ([红绿蓝])$/.exec(p.main.label)?.[1]
    if (!sample) continue
    const key = JSON.stringify([
      p.index,
      p.main.runKey,
      p.main.date,
      conditionId({ ...p.main, label: '' }),
    ])
    if (!sets.has(key)) sets.set(key, new Map())
    sets.get(key)!.set(sample, p)
  }
  return [...sets.values()].filter((set) => set.size === 3).map((set) => [...set.values()])
}

export type ColourReading = { hue?: Test; sat?: Test }
export function colourSamples(runs: Run[], includePartial: boolean, chosen?: Test[]) {
  const rows = new Map<
    string,
    { hue: number; sat: number; source: Test; cells: (ColourReading | undefined)[] }
  >()
  const filter = chosen && new Set(chosen.map(conditionId))
  runs.forEach((run, index) => {
    for (const { main, fields } of measurementsByCondition(run.tests, ['hue', 'sat'])) {
      const id = conditionId(main)
      if (filter && !filter.has(id)) continue
      const m = /^H(\d+(?:\.\d+)?)\s+S(\d+(?:\.\d+)?)$/i.exec(main.label)
      if (!m || Number(m[1]) > 360 || Number(m[2]) > 100) continue
      if (!rows.has(id))
        rows.set(id, {
          hue: Number(m[1]),
          sat: Number(m[2]),
          source: main,
          cells: Array(runs.length).fill(undefined),
        })
      rows.get(id)!.cells[index] = { hue: fields.hue, sat: fields.sat }
    }
  })
  return [...rows.values()]
    .filter((row) => includePartial || row.cells.every(Boolean))
    .sort((a, b) => a.hue - b.hue || a.sat - b.sat)
}
// A constant display value makes saturation easier to compare. HSI and HSV
// are different colour models. The chips are a key to the numbers only.
export function swatch(hue?: number, sat?: number) {
  if (hue === undefined || sat === undefined) return undefined
  const v = 0.94
  const l = v * (1 - sat / 200)
  const s = (v - l) / Math.min(l, 1 - l)
  return 'hsl(' + hue + ' ' + 100 * s + '% ' + 100 * l + '%)'
}
