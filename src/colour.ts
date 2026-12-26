import { conditionId, measurementsByCondition } from './library.ts'
import type { Run, Test } from './schema.ts'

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
