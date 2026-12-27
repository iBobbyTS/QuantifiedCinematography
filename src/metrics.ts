import definitions from '../data/metrics.json' with { type: 'json' }
export type Metric = {
  name: string
  unit: string
  group: string
  short: string
  range?: number[]
}
export const metrics: Record<string, Metric> = definitions
export function formatValue(v: number, unit = '') {
  // Preserve exact third-stop settings. A rounded decimal from another
  // chart must remain that decimal, even if it is close to a third.
  if ((unit === 'EV' || unit === '档') && !Number.isInteger(v)) {
    const thirds = Math.round(Math.abs(v) * 3)
    if (Number.isSafeInteger(thirds) && thirds / 3 === Math.abs(v)) {
      const whole = Math.floor(thirds / 3)
      return (v < 0 ? '−' : '') + (whole ? whole + ' ' : '') + (thirds % 3) + '/3'
    }
  }
  return v.toLocaleString('en-US', { maximumFractionDigits: 7, useGrouping: v >= 10000 })
}

// Preserve the numeric seconds for comparisons and exports. Source charts
// often show long recordings as minutes and seconds, even above 60 minutes.
export function durationLabel(unit: string, n: number) {
  if (unit !== 's' || !Number.isSafeInteger(n) || n < 60) return ''
  const mins = Math.floor(n / 60)
  return n % 60 ? mins + ' 分 ' + (n % 60) + ' 秒' : mins + ' 分钟'
}
