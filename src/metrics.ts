import definitions from '../data/metrics.json' with { type: 'json' }
export type Metric = {
  name: string
  unit: string
  group: string
  detail: string
  short: string
  range?: number[]
}
export const metrics: Record<string, Metric> = definitions
export function formatValue(v: number) {
  return v.toLocaleString('en-US', { maximumFractionDigits: 7, useGrouping: v >= 10000 })
}
