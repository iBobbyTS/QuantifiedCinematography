import { historyPair, title, selectRun } from './library.ts'
import type { Item, Run } from './schema.ts'
import type { ReportView } from './reportView.ts'

// Direct links use the catalogue, without writing to the visitor's comparison tray.
export function comparisonView(params: URLSearchParams, items: Item[], personal: Item[]) {
  const history = params.get('history')
  const ids = history !== null ? [history] : params.get('items')?.split(',')
  const lookup = new Map(items.map((item) => [item.id, item]))
  const requested = ids ? ids.slice(0, 4).flatMap((id) => lookup.get(id) ?? []) : personal
  const chosen = [...new Set(requested)]
  const pair = history !== null
  const entries = pair && chosen.length ? [chosen[0], chosen[0]] : chosen
  const defaults = pair && chosen.length ? historyPair(chosen[0]) : []
  let invalid = !!ids && (ids.length !== chosen.length || (pair && defaults.length !== 2))
  const runs = entries.map((item, i) => {
    const key = params.get('run' + i) ?? defaults[i]?.key ?? 'latest'
    const run = selectRun(item, key)
    if (run === item && key !== 'latest') invalid = true
    return run
  })
  return { chosen, entries, runs, invalid, pair, linked: ids !== undefined }
}
export function comparisonHref(params: URLSearchParams, runs: Run[]) {
  const next = new URLSearchParams(params)
  if (next.has('history')) next.delete('items')
  else next.set('items', runs.map((r) => r.id).join(','))
  runs.forEach((r, i) => next.set('run' + i, 'runs' in r ? 'latest' : r.key))
  return '#/compare?' + next.toString()
}
export function historyHref(item: Item, focus?: Run) {
  const pair = historyPair(item)
  if (focus && focus !== item && !pair.includes(focus)) pair[1] = focus
  return comparisonHref(new URLSearchParams({ history: item.id }), pair)
}
export function columnLabel(runs: Run[], i: number) {
  const r = runs[i]
  if (!runs.some((other, index) => i !== index && other.id === r.id)) return title(r)
  const label = 'runs' in r ? '逐项最新' : r.batchName || r.date + ' · #' + r.batch
  return title(r) + ' · ' + label
}
export function runHref(r: Run) {
  return '#/device/' + r.id + ('runs' in r ? '' : '/' + r.key)
}
export function resetComparison(view: ReportView, fields: Record<string, string | undefined>) {
  const reset = Object.fromEntries(Array.from(view.params.keys(), (k) => [k, undefined]))
  view.update({ ...reset, ...fields })
}
