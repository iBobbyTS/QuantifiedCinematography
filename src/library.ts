import { formatValue, metrics } from './metrics.ts'
import {
  videoSchema,
  categories,
  originLabels,
  type Video,
  type Item,
  type Device,
  type Run,
  type Test,
  type Measurement,
} from './schema.ts'

export const channel = 'https://space.bilibili.com/228311343/video'
export function sourceURL(v: Pick<Video, 'bvid' | 'duration'>, at: number, reply?: string) {
  if (!Number.isInteger(at) || at < 0 || at >= v.duration) throw Error('时间码超出视频范围')
  if (reply !== undefined && !/^[1-9][0-9]{0,23}$/.test(reply)) throw Error('无效的 B 站评论 ID')
  return 'https://www.bilibili.com/video/' + v.bvid + '/?t=' + at + (reply ? '#reply' + reply : '')
}
// A pinned explanation has its own timestamp. It only changes the reading link
// when the number itself came from the pinned comment.
export function readingSource(test: Test) {
  return { source: test.source, at: test.at, reply: test.kind === 'pinned' ? test.rpid : undefined }
}
export function readingURL(test: Test) {
  const { source, at, reply } = readingSource(test)
  return sourceURL(source, at, reply)
}
// A group time links to a comment only when every displayed measurement
// at that second comes from the same pin. A mixed group keeps its frame link.
type AuthorNote = Device['notes'][number]
export function pinAt(input: (Measurement | AuthorNote)[] | Video, at: number) {
  const rows = Array.isArray(input) ? input : input.devices.flatMap((d) => d.measurements)
  let reply: string | undefined
  for (const row of rows) {
    if (row.at !== at) continue
    const origin = 'kind' in row ? row.kind : row.origin
    if (origin !== 'pinned' || !row.rpid || (reply && reply !== row.rpid)) return undefined
    reply = row.rpid
  }
  return reply
}
export function timestamp(at: number) {
  return [Math.floor(at / 60), Math.floor(at % 60)].map((x) => String(x).padStart(2, '0')).join(':')
}
export function title(d: Pick<Run, 'brand' | 'model'>) {
  return d.brand + ' ' + d.model
}
export function condition(t: Measurement) {
  return Object.entries(t.conditions ?? {})
    .map(([k, v]) => k + ' ' + v)
    .join(' · ')
}
export const normalized = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/×/g, 'x')
    .replace(/[\s·/._–—=-]+/g, '')
// Catalog objects are rebuilt on writes. Cache their normalized terms by identity.
const terms = new WeakMap<Item | Video, string>()
function matchIndex(record: Item | Video, q: string, build: () => string[]) {
  if (!q.trim()) return true
  let target = terms.get(record)
  if (target === undefined) {
    target = [...new Set(build().map(normalized))].join(' ')
    terms.set(record, target)
  }
  return q
    .trim()
    .split(/\s+/)
    .every((word) => target.includes(normalized(word)))
}
function keywords(d: Run | Device, tests: Measurement[]) {
  const labels = new Set<string>()
  const fields = new Set<string>()
  for (const t of tests) {
    labels.add(t.label)
    if (t.kind === 'pinned' || t.kind === 'description') labels.add(originLabels[t.kind])
    if (t.roi)
      labels.add(
        regionMetric(t) +
          ' 画面分布 ' +
          regionUnit(t) +
          (t.roiUnit === '%Ctr-Cor' ? ' CA 色散 色差' : ' 分辨率'),
      )
    for (const [key, value] of Object.entries(t.conditions ?? {})) {
      labels.add(key + value)
      labels.add(value)
    }
    for (const id of Object.keys(t.values)) fields.add(id)
  }
  return [
    title(d),
    d.id,
    d.type,
    categories[d.category],
    d.batchName ?? '',
    d.reprint ? '历史汇总 引用' : '',
    ...(d.aliases ?? []),
    ...labels,
    ...[...fields].flatMap((id) => [id, metrics[id].name, metrics[id].group, metrics[id].unit]),
  ]
}
export function searchItem(d: Item, q: string) {
  return matchIndex(d, q, () =>
    d.runs.flatMap((r) => [r.source.bvid, r.source.title, ...keywords(r, r.tests)]),
  )
}
export function searchVideo(v: Video, q: string) {
  return matchIndex(v, q, () => [
    v.bvid,
    v.title,
    v.collaboration ? '联合投稿 ' + v.collaboration.uploader : '',
    ...v.devices.flatMap((d) => [
      ...keywords(d, d.measurements),
      ...authorNotes(d).flatMap(({ note }) => [note.text, originLabels[note.origin ?? 'video']]),
    ]),
  ])
}
export function still(r: Run) {
  return r.cover === undefined ? undefined : './stills/' + r.id + '-' + r.source.bvid + '.webp'
}
export function conditionId(t: Measurement) {
  return JSON.stringify([
    t.label.trim().normalize('NFKC'),
    Object.entries(t.conditions ?? {}).sort(([a], [b]) => a.localeCompare(b)),
  ])
}
export function regionUnit(t: Measurement) {
  return t.roiUnit ?? 'LW/PH'
}
export function regionMetric(t: Measurement) {
  return t.roiUnit === '%Ctr-Cor' ? '色差面积' : (t.roiMetric ?? 'MTF50')
}
// Equal units alone are insufficient, e.g. the thresholds of MTF50 and MTF50P differ.
export function mapKey(t: Measurement) {
  return 'map:' + regionMetric(t) + ' · ' + regionUnit(t)
}
export function filterIds(r: Run) {
  return [...new Set([...metricIds(r), ...r.tests.flatMap((t) => (t.roi ? [mapKey(t)] : []))])]
}
export function filterMap(r: Run, key: string) {
  return r.tests.find((t) => t.roi && mapKey(t) === key)
}
export function regionId(t: Measurement) {
  // Older shared links used just the condition for LW/PH.
  return (
    conditionId(t) +
    (t.roiMetric ? '|' + t.roiMetric : regionUnit(t) === 'LW/PH' ? '' : '|' + regionUnit(t))
  )
}
export function measurementsByCondition(rows: Test[], ids: string[]) {
  const map = new Map<string, { main: Test; fields: Record<string, Test>; notes: Map<string, Test> }>()
  for (const t of rows) {
    const keys = ids.filter((k) => Object.hasOwn(t.values, k))
    if (!keys.length) continue
    const id = conditionId(t)
    if (!map.has(id)) map.set(id, { main: t, fields: {}, notes: new Map() })
    const line = map.get(id)!
    for (const k of keys) line.fields[k] = t
    if (t.note || t.reprint || t.original || t.kind === 'pinned' || t.kind === 'description')
      line.notes.set(
        JSON.stringify([t.source.bvid, t.noteAt, t.note, t.noteOrigin, t.rpid, t.original]),
        t,
      )
  }
  return [...map.values()]
}
function groupLatest(runs: Run[]) {
  // A recent episode may quote older footage alongside its own tests.
  // Resolve dates before looking at any value, including individual grid points.
  // A verified, exact copy belongs in the quoted episode’s history, not as another measurement.
  const ordered = runs
    .flatMap((r) => r.tests)
    .filter((t) => !t.original)
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.source.date.localeCompare(a.source.date) ||
        Number(Boolean(a.reprint)) - Number(Boolean(b.reprint)) ||
        b.batch - a.batch ||
        b.runKey.localeCompare(a.runKey),
    )
  const seen = new Set<string>()
  const result: Test[] = []
  for (const test of ordered) {
    const key = conditionId(test)
    const first = (field: string) => {
      const identity = key + '|' + field
      if (seen.has(identity)) return false
      seen.add(identity)
      return true
    }
    const values = Object.fromEntries(Object.entries(test.values).filter(([k]) => first(k)))
    const points = test.roi?.map((v, j) =>
      v !== null && first('roi/' + mapKey(test) + '/' + j) ? v : null,
    )
    const roi = points?.some((v) => v !== null) ? points : undefined
    if (roi || Object.keys(values).length) result.push({ ...test, values, roi })
  }
  return result
}
export function validate(input: unknown) {
  const v = videoSchema.parse(input)
  for (const d of v.devices) {
    const seen = new Set<string>()
    for (const t of d.measurements) {
      const key = conditionId(t)
      for (const [id, value] of Object.entries(t.values)) {
        if (!Object.hasOwn(metrics, id)) throw Error('未定义的指标 ' + id)
        const range = metrics[id].range
        if (range && (value < range[0] || value > range[1])) throw Error(id + ' 数值超出范围')
        if (seen.has(key + id))
          throw Error(d.model + ' ' + t.label + ' ' + id + ' 重复，请标记不同工况或分成多个批次。')
        seen.add(key + id)
      }
      t.roi?.forEach((value, index) => {
        if (value === null) return
        const id = regionId(t) + 'roi/' + index
        if (seen.has(id)) throw Error('同一工况重复的分布图测点 ' + (index + 1))
        seen.add(id)
      })
    }
  }
  return v
}
export function combine(input: unknown[]): Video[] {
  const videos = new Map<string, Video>()
  for (const raw of input) {
    const v = validate(raw)
    const same = videos.get(v.bvid)
    if (!same) {
      videos.set(v.bvid, v)
      continue
    }
    if (same.date !== v.date || same.title !== v.title || same.duration !== v.duration)
      throw Error('同一 BV 号的视频信息应保持一致')
    if (
      same.collaboration &&
      v.collaboration &&
      JSON.stringify(same.collaboration) !== JSON.stringify(v.collaboration)
    )
      throw Error('同一 BV 号的联合投稿信息不一致')
    videos.set(
      v.bvid,
      validate({
        ...same,
        collaboration: same.collaboration ?? v.collaboration,
        excluded: undefined,
        excludedAt: undefined,
        devices: [...same.devices, ...v.devices],
      }),
    )
  }
  return [...videos.values()].sort(
    (a, b) => b.date.localeCompare(a.date) || a.bvid.localeCompare(b.bvid),
  )
}
export function verifyOriginal(
  t: Measurement,
  deviceId: string,
  source: Video,
  measuredOn: string | undefined,
  byBV: ReadonlyMap<string, Video>,
) {
  if (!t.original) return
  const { bvid, at } = t.original
  const v = byBV.get(bvid)
  if (!v || bvid === source.bvid || v.date > source.date)
    throw Error('同图引用需要指定已收录且不晚于本片的原片')
  // Resolve the date from the referenced frame. A release date is not evidence
  // that a measurement was made that day, even if the quoting video is later.
  const dates = new Set<string | undefined>()
  for (const device of v.devices) {
    if (device.id !== deviceId) continue
    for (const m of device.measurements) {
      if (m.at !== at || m.original || conditionId(m) !== conditionId(t)) continue
      const actual = m.measuredOn ?? device.measuredOn
      if (measuredOn && measuredOn !== (actual ?? v.date)) continue
      if (!Object.entries(t.values).every(([k, n]) => m.values[k] === n)) continue
      if (t.roi && (mapKey(t) !== mapKey(m) || !t.roi.every((n, j) => n === null || n === m.roi?.[j])))
        continue
      dates.add(actual)
    }
  }
  if (!dates.size)
    throw Error('同图引用与原图的秒数、器材、条件、日期或读数不一致：' + bvid + ' @ ' + at)
  if (dates.size > 1) throw Error('该秒对应多次测量，请填写原图实测日')
  return { source: v, measuredOn: [...dates][0] }
}

export function catalog(videos: Video[]): Item[] {
  const perId = new Map<string, Run[]>()
  const byBV = new Map(videos.map((v) => [v.bvid, v]))
  for (const source of videos) {
    for (const { measurements, notes, ...device } of source.devices) {
      const key = source.bvid + '-' + device.batch
      const date = device.measuredOn ?? source.date
      const tests = measurements.map((t) => {
        const original = verifyOriginal(t, device.id, source, t.measuredOn ?? device.measuredOn, byBV)
        const measuredOn = original ? original.measuredOn : (t.measuredOn ?? device.measuredOn)
        return {
          ...t,
          source,
          date: measuredOn ?? original?.source.date ?? date,
          originalSource: original?.source,
          measuredOn,
          batch: device.batch,
          reprint: device.reprint,
          runKey: key,
          batchName: device.batchName,
        }
      })
      const remarks = notes.map((n) => ({ ...n, source }))
      const list = perId.get(device.id) ?? []
      if (list.length && (list[0].category !== device.category || title(list[0]) !== title(device)))
        throw Error('同一器材 ID 对应不同型号或类别：' + device.id)
      list.push({ ...device, key, date, source, tests, remarks })
      perId.set(device.id, list)
    }
  }
  return [...perId.values()]
    .map((runs) => {
      runs.sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          b.source.date.localeCompare(a.source.date) ||
          Number(Boolean(a.reprint)) - Number(Boolean(b.reprint)) ||
          b.batch - a.batch ||
          b.key.localeCompare(a.key),
      )
      // A compilation should not change the review photo, summary or the date on the card.
      // The field-level view still includes readings and dates from all eligible sources.
      const current = runs.find((r) => !r.reprint) ?? runs[0]
      return {
        ...current,
        aliases: [...new Set(runs.flatMap((r) => r.aliases ?? []))],
        tests: groupLatest(runs),
        remarks: [
          ...new Map(
            runs
              .flatMap((r) => r.remarks)
              .map((x) => [JSON.stringify([x.source.bvid, x.at, x.text, x.origin, x.rpid]), x]),
          ).values(),
        ],
        runs,
      }
    })
    .sort(
      (a, b) => Number(Boolean(a.reprint)) - Number(Boolean(b.reprint)) || b.date.localeCompare(a.date),
    )
}
// Each pair is considered by recency. Prefer two runs with at least one
// measurement in exactly the same conditions, then a common metric.
export function historyPair(item: Item): Run[] {
  const candidates = item.runs.map((run) => {
    const metrics = new Set<string>()
    const fields = new Set<string>()
    for (const t of run.tests) {
      if (t.original) continue
      const ids = Object.keys(t.values)
      if (t.roi && regionUnit(t) !== '图示值') ids.push(mapKey(t))
      for (const id of ids) {
        metrics.add(id)
        fields.add(conditionId(t) + '|' + id)
      }
    }
    return { run, metrics, fields }
  })
  let fallback: Run[] | undefined
  for (let i = 0; i < candidates.length; i++) {
    const a = candidates[i]
    for (const b of candidates.slice(i + 1)) {
      const pair = [a.run, b.run]
      if ([...b.fields].some((field) => a.fields.has(field))) return pair
      if (!fallback && [...b.metrics].some((id) => a.metrics.has(id))) fallback = pair
    }
  }
  return fallback ?? item.runs.slice(0, 2)
}
export function metricIds(r: Run) {
  return [...new Set(r.tests.flatMap((t) => Object.keys(t.values)))]
}
export function byMetric(r: Run, id: string) {
  return r.tests.filter((t) => Object.hasOwn(t.values, id))
}
export function selectRun(item: Item, runKey?: string): Run {
  return item.runs.find((r) => r.key === runKey) ?? item
}
export function valueCount(r: Run) {
  return r.tests.reduce(
    (n, t) => n + Object.keys(t.values).length + (t.roi?.filter((n) => n !== null).length ?? 0),
    0,
  )
}
export function runLabel(r: Run) {
  return [
    r.date,
    r.batchName ?? (r.batch > 1 ? '第 ' + r.batch + ' 组' : ''),
    r.measuredOn ? '实测' : r.reprint ? '汇总发布' : '发布',
  ]
    .filter(Boolean)
    .join(' · ')
}
export function highlights(r: Run) {
  const priorities = [
    'snr2',
    'readout',
    'mtf50',
    'center',
    'rescenter',
    'bare',
    'lux',
    'ssi',
    'reflector',
    'mtf30',
    'ra',
    'slope',
  ]
  const ids = metricIds(r)
  const fields = [...new Set([...priorities.filter((k) => ids.includes(k)), ...ids])].sort((a, b) => {
    const latest = (k: string) => byMetric(r, k)[0].date
    return latest(b).localeCompare(latest(a))
  })
  return fields.slice(0, 2).map((id) => {
    const candidates = byMetric(r, id)
    const test =
      candidates.find((t) => t.date === candidates[0].date && ['5600 K', '5500 K'].includes(t.label)) ??
      candidates[0]
    return { id, test }
  })
}
export function csv(data: Run[]) {
  const lines: (number | string)[][] = [
    [
      '型号',
      '器材 ID',
      '类别',
      '日期',
      '日期类型',
      '批次',
      '批次名',
      '记录类型',
      '工况',
      '参数',
      '指标',
      '值',
      '单位',
      '出处',
      'BV',
      '时间（秒）',
      '原片链接',
      '作者说明',
      '说明位置',
      '补充出处',
      '作者置顶评论',
      '同图首发片段',
      'B 站发布者',
    ],
  ]
  for (const r of data)
    for (const t of r.tests) {
      function add(name: string, n: number, unit: string) {
        const d = t.source.devices.find(
          (d) => d.id === r.id && t.runKey === t.source.bvid + '-' + d.batch,
        )!
        lines.push([
          title(r),
          r.id,
          categories[r.category],
          t.date,
          t.measuredOn ? '实测' : t.reprint ? '汇总发布' : '发布',
          d.batch,
          d.batchName ?? '',
          t.original ? '同图引用' : d.reprint ? '历史汇总' : '实测或对照',
          t.label,
          condition(t),
          name,
          n,
          unit,
          t.kind,
          t.source.bvid,
          t.at,
          readingURL(t),
          t.note ?? '',
          t.note ? originLabels[t.noteOrigin ?? 'video'] : '',
          t.note
            ? sourceURL(t.source, t.noteAt ?? t.at, t.noteOrigin === 'pinned' ? t.rpid : undefined)
            : '',
          t.rpid
            ? sourceURL(t.source, t.noteOrigin === 'pinned' ? (t.noteAt ?? t.at) : t.at, t.rpid)
            : '',
          t.original && t.originalSource ? sourceURL(t.originalSource, t.original.at) : '',
          t.source.collaboration?.uploader ?? '家硕_JiashuoMedia',
        ])
      }
      for (const [id, n] of Object.entries(t.values)) add(metrics[id].name, n, metrics[id].unit)
      t.roi?.forEach(
        (n, j) =>
          n !== null &&
          add(
            regionMetric(t) +
              ' 第' +
              (Math.floor(j / 20) + 1) +
              '行' +
              ((Math.floor(j / 4) % 5) + 1) +
              '列 ' +
              ['上', '左', '右', '下'][j % 4],
            n,
            regionUnit(t),
          ),
      )
    }
  return toCSV(lines)
}
export function sourceTimes(v: Video) {
  return [...new Set(v.devices.flatMap((d) => d.measurements.map((t) => t.at)))].sort((a, b) => a - b)
}
// Keep episode order within a frame. A compilation, for example, can show many
// cameras at one second. Filter individual rows so terms cannot cross devices.
export function sourceClips(video: Video) {
  const index = new Map<number, { device: Device; row: Measurement; words: string }[]>()
  for (const device of video.devices) {
    for (const row of device.measurements) {
      const labels = [
        ...keywords(device, [row]),
        timestamp(row.at),
        row.at + 's',
        row.at + '秒',
        ...Object.entries(row.values).flatMap(([id, n]) => [
          metrics[id].short,
          n + metrics[id].unit,
          formatValue(n, metrics[id].unit) + metrics[id].unit,
          ...(metrics[id].unit === 'ISO' ? ['ISO' + n] : []),
        ]),
      ]
      const words = labels.map(clipTerm).join(' ')
      if (!index.has(row.at)) index.set(row.at, [])
      index.get(row.at)!.push({ device, row, words })
    }
  }
  return [...index].sort(([a], [b]) => a - b).map(([at, entries]) => ({ at, entries }))
}
// The explanation can be in another part of the episode, or in a pinned
// reply. Its text and link must stay separate from the measurement itself.
function authorNotes(device: Device) {
  const list: { note: AuthorNote; row?: Measurement }[] = device.notes.map((note) => ({ note }))
  if (device.summary)
    for (const at of device.summaryAt ?? []) list.push({ note: { at, text: device.summary } })
  for (const row of device.measurements) {
    if (!row.note) continue
    list.push({
      note: {
        at: row.noteAt ?? row.at,
        text: row.note,
        origin: row.noteOrigin,
        rpid: row.noteOrigin === 'pinned' ? row.rpid : undefined,
      },
      row,
    })
  }
  return list
}
export function sourceNotes(video: Video) {
  const index = new Map<
    number,
    { device: Device; row?: Measurement; note: AuthorNote; words: string }[]
  >()
  for (const device of video.devices) {
    for (const { note, row } of authorNotes(device)) {
      const { at } = note
      const words = [
        ...keywords(device, row ? [row] : []),
        note.text,
        originLabels[note.origin ?? 'video'],
        timestamp(at),
        at + 's',
        at + '秒',
      ]
        .map(clipTerm)
        .join(' ')
      if (!index.has(at)) index.set(at, [])
      index.get(at)!.push({ device, row, note, words })
    }
  }
  return [...index].sort(([a], [b]) => a - b).map(([at, entries]) => ({ at, entries }))
}
function clipTerm(text: string) {
  // Preserve decimal points, times and exposure signs. Model names still
  // accept full-width forms, mixed case, spacing and the multiplication sign.
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[×]/g, 'x')
    .replace(/[–—−]/g, '-')
    .replace(/[\s·_]/g, '')
}
export function filterClips<T extends { words: string }>(
  clips: { at: number; entries: T[] }[],
  query: string,
) {
  const terms = query.trim().split(/\s+/).map(clipTerm).filter(Boolean)
  if (!terms.length) return clips
  return clips
    .map(({ at, entries }) => ({
      at,
      entries: entries.filter(({ words }) => terms.every((t) => words.includes(t))),
    }))
    .filter((group) => group.entries.length)
}
export function indexCSV(videos: Video[]) {
  return toCSV([
    ['类别', '发布日期', '标题', 'BV', 'B 站发布者', '器材', '首个片段', '实测秒数', '联合投稿测试段落'],
    ...videos
      .filter((v) => v.devices.length)
      .map((v) => {
        const times = sourceTimes(v)
        const p = v.collaboration
        return [
          categories[v.category],
          v.date,
          v.title,
          v.bvid,
          p?.uploader ?? '家硕_JiashuoMedia',
          [...new Set(v.devices.map((d) => title(d)))].join('、'),
          sourceURL(v, times[0], pinAt(v, times[0])),
          times.join(' '),
          p ? timestamp(p.start) + '–' + timestamp(p.end) : '',
        ]
      }),
  ])
}
function toCSV(lines: (number | string)[][]) {
  return (
    '\ufeff' +
    lines
      .map((row) =>
        row
          .map((value) => {
            let s = String(value)
            if (typeof value === 'string' && /^\s*[=+@-]/.test(s)) s = "'" + s
            return '"' + s.replaceAll('"', '""') + '"'
          })
          .join(','),
      )
      .join('\r\n')
  )
}
