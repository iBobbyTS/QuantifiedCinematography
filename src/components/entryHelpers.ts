import { parseRegion } from '../regions'
import type { Category, Measurement } from '../schema'
export type Line = {
  label: string
  conditions: string
  metric: string
  raw: string
  measuredOn: string
  note: string
  noteAt: string
  at: string
  kind: Measurement['kind']
  noteOrigin?: Measurement['noteOrigin']
  rpid?: string
}
const starter = { camera: 'snr2', phone: 'snr2', light: 'bare', lens: 'mtf50' }
export const blank = (category: Category): Line => ({
  label: '',
  conditions: '',
  metric: starter[category],
  raw: '',
  measuredOn: '',
  note: '',
  noteAt: '',
  at: '',
  kind: 'chart',
})
export const mapTypes = {
  roi: 'LW/PH',
  'roi-50p': 'LW/PH',
  'roi-20p': 'LW/PH',
  'roi-unscaled': '图示值',
  'roi-ca': '%Ctr-Cor',
} as const
export const isMap = (metric: string): metric is keyof typeof mapTypes => Object.hasOwn(mapTypes, metric)
export function measurement(l: Line): Measurement {
  const pairs = l.conditions
    .split(/[;；]/)
    .filter((s) => s.trim())
    .map((a) => {
      const p = a.indexOf('=')
      if (p <= 0 || !a.slice(p + 1).trim()) throw Error('测试条件需按 ISO=800；帧率=25p 填写。')
      return [a.slice(0, p).trim(), a.slice(p + 1).trim()]
    })
  const conditions = Object.fromEntries(pairs)
  if (Object.keys(conditions).length !== pairs.length) throw Error('同一读数不能重复填写相同条件名。')
  if (!l.raw.trim() || !l.at.trim()) throw Error('各项须填写读数和来源秒数。')
  return {
    at: Number(l.at),
    measuredOn: l.measuredOn || undefined,
    label: l.label.trim(),
    values: isMap(l.metric) ? {} : { [l.metric]: Number(l.raw) },
    roiMetric: l.metric === 'roi-50p' ? 'MTF50P' : l.metric === 'roi-20p' ? 'MTF20P' : undefined,
    roiUnit: isMap(l.metric) && l.metric !== 'roi' ? mapTypes[l.metric] : undefined,
    roi: isMap(l.metric) ? parseRegion(l.raw) : undefined,
    note: l.note.trim() || undefined,
    noteAt: l.note.trim() ? Number(l.noteAt.trim() || l.at) : undefined,
    noteOrigin: l.note.trim() ? l.noteOrigin : undefined,
    rpid:
      l.kind === 'pinned' || (l.note.trim() && l.noteOrigin === 'pinned') ? l.rpid?.trim() : undefined,
    conditions,
    kind: l.kind,
  }
}
export function extractVideo(input: string) {
  const value = input.trim()
  if (!value.includes('://')) return { bvid: value }
  try {
    const url = new URL(value)
    const match = /^\/video\/(BV[a-zA-Z0-9]{10})\/?$/.exec(url.pathname)
    if (
      !match ||
      !/^https?:$/.test(url.protocol) ||
      url.username ||
      url.password ||
      url.port ||
      !['www.bilibili.com', 'm.bilibili.com', 'bilibili.com'].includes(url.hostname)
    )
      return { bvid: value }
    const second = url.searchParams.get('t') ?? ''
    return { bvid: match[1], at: /^\d+$/.test(second) ? second : undefined }
  } catch {
    return { bvid: value }
  }
}
