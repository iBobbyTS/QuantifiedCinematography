import { parseRegion } from '../regions.ts'
import { metrics } from '../metrics.ts'
import type { Category, Measurement } from '../schema.ts'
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
export function acceptsStops(metric: string) {
  return ['EV', '档'].includes(metrics[metric]?.unit)
}
function numericValue(text: string, metric: string) {
  const input = text.trim().replace(/^−/, '-')
  if (acceptsStops(metric)) {
    const fraction = /^([+-]?)(?:(\d+)(?:\s+|\s*又\s*))?([12])\s*\/\s*3$/.exec(
      input.replace(/([⅓⅔])$/, (d) => ' ' + (d === '⅓' ? '1' : '2') + '/3').replace(/^([+-]?)\s+/, '$1'),
    )
    if (fraction) {
      const thirds = Number(fraction[2] ?? 0) * 3 + Number(fraction[3])
      if (Number.isSafeInteger(thirds)) return ((fraction[1] === '-' ? -1 : 1) * thirds) / 3
    }
  }
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(input) || !Number.isFinite(Number(input)))
    throw Error(acceptsStops(metric) ? '实测值请填数字或三分之一档，如 8 2/3。' : '实测值请填写数字。')
  return Number(input)
}
export function sourceSecond(input: string, bvid: string) {
  let value = input.trim()
  if (value.includes('://')) {
    const parsed = extractVideo(value)
    if (parsed.at === undefined) throw Error('请粘贴含 t 秒数的 B 站原片链接。')
    if (parsed.bvid !== bvid) throw Error('来源链接和本批次原片的 BV 号不一致。')
    value = parsed.at
  }
  const clock = value.replaceAll('：', ':')
  if (!/^\d+(?::[0-5]\d){0,2}$/.test(clock))
    throw Error('来源位置请填整数秒、分:秒、时:分:秒，或含时间的 B 站链接。')
  const result = clock.split(':').reduce((acc, s) => acc * 60 + Number(s), 0)
  if (!Number.isSafeInteger(result)) throw Error('时间码超出视频范围。')
  return result
}
export function measurement(l: Line, bvid: string): Measurement {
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
    at: sourceSecond(l.at, bvid),
    measuredOn: l.measuredOn || undefined,
    label: l.label.trim(),
    values: isMap(l.metric) ? {} : { [l.metric]: numericValue(l.raw, l.metric) },
    roiMetric: l.metric === 'roi-50p' ? 'MTF50P' : l.metric === 'roi-20p' ? 'MTF20P' : undefined,
    roiUnit: isMap(l.metric) && l.metric !== 'roi' ? mapTypes[l.metric] : undefined,
    roi: isMap(l.metric) ? parseRegion(l.raw) : undefined,
    note: l.note.trim() || undefined,
    noteAt: l.note.trim() ? sourceSecond(l.noteAt.trim() || l.at, bvid) : undefined,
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
      url.searchParams.getAll('p').some((p) => p !== '1') ||
      url.searchParams.getAll('t').length > 1 ||
      !['www.bilibili.com', 'm.bilibili.com', 'bilibili.com'].includes(url.hostname)
    )
      return { bvid: value }
    const second = url.searchParams.get('t') ?? ''
    return { bvid: match[1], at: /^\d+$/.test(second) ? second : undefined }
  } catch {
    return { bvid: value }
  }
}
