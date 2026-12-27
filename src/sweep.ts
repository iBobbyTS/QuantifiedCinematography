import type { Test } from './schema.ts'

export type Point = { label: string; n: number; test: Test }
export type Series = { caption: string; fixed: string; points: Point[] }
export const plotColors = ['var(--accent)', 'var(--aqua)', 'var(--violet)', 'var(--gold)', 'var(--blue)']
export const lineId = (s: Series) =>
  [s.points[0].test.runKey, s.points[0].test.date, s.caption].join(' ')

// A category axis avoids implying equal numerical steps (aperture, ISO, CCT).
// A curve never crosses a change of source, batch, camera, optic or mode.
export function sweeps(tests: Test[]) {
  const groups = new Map<string, Map<string, Series>>()
  for (const t of tests) {
    const m = /^(F|T)(\d+(?:\.\d+)?)$/i.exec(t.label)
    const k = /^(\d+(?:\.\d+)?)\s*(K|%|m)$/.exec(t.label)
    const iso = /^(?:.*·\s*)?ISO\s+(\d+)$/i.exec(t.label)
    function add(axis: string, n: number, label: string, fixed: string, omit: string[]) {
      if (!Number.isFinite(n)) return
      const conditions = Object.entries(t.conditions ?? {})
        .filter(([key]) => !omit.includes(key))
        .sort(([a], [b]) => a.localeCompare(b))
      const name = [fixed, ...conditions.map(([key, v]) => key + ' ' + v)].filter(Boolean).join(' · ')
      const fingerprint = JSON.stringify([conditions, t.runKey, t.date, fixed])
      if (!groups.has(axis)) groups.set(axis, new Map())
      const series = groups.get(axis)!
      if (!series.has(fingerprint))
        series.set(fingerprint, {
          caption: name || '实测',
          fixed: JSON.stringify([fixed, conditions]),
          points: [],
        })
      series.get(fingerprint)!.points.push({ n, label, test: t })
    }
    if (m) add(m[1].toUpperCase() + ' 值', Number(m[2]), t.label, '', ['快门'])
    if (k) {
      // On a reference-light sweep the instrument assigns a file ID to each
      // temperature. Preserve it on the point, keep the reference lamp fixed.
      // Never omit an actual specimen, mode or tested-device identifier.
      const omit = k[2] === 'K' && t.conditions?.['参照'] ? ['参照样本'] : []
      add(k[2] === 'K' ? '设定色温' : k[2] === 'm' ? '距离' : '亮度', Number(k[1]), t.label, '', omit)
    }
    if (iso)
      add('ISO', Number(iso[1]), 'ISO ' + iso[1], t.label.split(/ISO/i)[0].replace(/\s*·\s*$/, ''), [
        'ISO',
      ])
    // A series can also vary a single numeric condition, with a fixed capture mode as its label.
    for (const [field, raw] of Object.entries(t.conditions ?? {})) {
      const v = raw.normalize('NFKC').trim()
      const aperture = /^([FT])\s*(\d+(?:\.\d+)?)$/i.exec(v)
      if (!m && (field === '光圈' || field === '光孔') && aperture) {
        const prefix = aperture[1].toUpperCase()
        add(prefix + ' 值', Number(aperture[2]), prefix + aperture[2], t.label, [field])
      }
      if (field === '帧率' && /^\d+(?:\.\d+)?p$/i.test(v))
        add('帧率', Number(v.slice(0, -1)), v, t.label, [field])
      const sensitivity = /^(?:ISO\s*)?(\d+)$/i.exec(v)
      if (!iso && (field === 'ISO' || field === '基准 ISO' || field === 'EI') && sensitivity)
        add(field, Number(sensitivity[1]), field + ' ' + sensitivity[1], t.label, [field])
      if (field === '机内降噪' || field === '降噪' || field === '后期降噪') {
        // Ordinal labels and numeric levels have different meanings. Keep separate axes
        // and never connect two modes with different fixed settings or analysis dates.
        const order = ['关', '低', '中', '高'].indexOf(v)
        if (order >= 0) add(field, order, v, t.label, [field])
        const level = v.replace('−', '-')
        if (/^[+-]?\d+(?:\.\d+)?$/.test(level)) {
          add(field + '数值', Number(level), v, t.label, [field])
        } else if (field === '后期降噪' && v === '无') {
          add(field + '数值', 0, v, t.label, [field])
        }
      }
      const where = /^(\d+(?:\.\d+)?)\s*(lx|mm|m|K|%)$/.exec(v)
      if (!where) continue
      const axes: Record<string, string> = {
        照度: 'lx',
        焦距: 'mm',
        距离: 'm',
        设定色温: 'K',
        亮度: '%',
      }
      if (axes[field] !== where[2] || k?.[2] === where[2]) continue
      add(field, Number(where[1]), where[1] + (where[2] === '%' ? '' : ' ') + where[2], t.label, [field])
    }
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
