import { z } from 'zod'

export const categories = { camera: '相机与电影机', lens: '镜头', light: '灯光', phone: '手机' }
export type Category = keyof typeof categories

const text = z.string().trim().min(1)
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const time = z.number().int().nonnegative()
const bvid = z.string().regex(/^BV[A-Za-z0-9]{10}$/)
const authorOrigin = z.enum(['video', 'description', 'pinned'])
const replyId = z.string().regex(/^[1-9][0-9]{0,23}$/)
export const originLabels = { video: '作者说明', description: '原片简介', pinned: '作者置顶评论' }
const measurement = z
  .strictObject({
    at: time,
    measuredOn: z.iso.date().optional(),
    label: text,
    conditions: z.record(text, text).optional(),
    values: z.record(slug, z.number().finite()),
    roiMetric: z.enum(['MTF50P', 'MTF20P']).optional(),
    roiUnit: z.enum(['LW/PH', '图示值', '%Ctr-Cor']).optional(),
    roi: z
      .array(z.number().min(0).max(50000).nullable())
      .length(60)
      .refine((p) => p.some((v) => v !== null))
      .optional(),
    note: text.optional(),
    noteAt: time.optional(),
    noteOrigin: authorOrigin.optional(),
    rpid: replyId.optional(),
    original: z.strictObject({ bvid, at: time }).optional(),
    kind: z.enum(['chart', 'voice', 'subtitle', 'description', 'pinned']).default('chart'),
  })
  .refine(
    (m) => m.roiUnit !== '%Ctr-Cor' || m.roi?.every((n) => n === null || n <= 100),
    '色差面积读数应在 0 到 100 之间',
  )
  .refine(
    (m) => !m.roiMetric || (!!m.roi && (m.roiUnit ?? 'LW/PH') === 'LW/PH'),
    '峰值分辨率图须有 LW/PH 测点',
  )
  .refine((m) => m.roi || !m.roiUnit, '分布图单位需要对应测点')
  .refine((m) => m.noteAt === undefined || Boolean(m.note), '备注时间应当附有说明')
  .refine((m) => !m.noteOrigin || Boolean(m.note), '说明出处应当附有原作者说明')
  .refine(
    (m) => (m.noteOrigin === 'pinned' || m.kind === 'pinned') === Boolean(m.rpid),
    '作者置顶评论须附 B 站评论 ID，其他出处请留空',
  )
  .refine((m) => m.roi || Object.keys(m.values).length > 0, '测量至少需要一个有效读数')
const clip = z
  .strictObject({ at: time, text, origin: authorOrigin.optional(), rpid: replyId.optional() })
  .refine((m) => (m.origin === 'pinned') === Boolean(m.rpid), '作者置顶评论须附评论 ID')
const equipment = z.strictObject({
  id: slug,
  brand: text,
  model: text,
  category: z.enum(['camera', 'lens', 'light', 'phone']),
  batch: z.number().int().positive().default(1),
  measuredOn: z.iso.date().optional(),
  batchName: text.optional(),
  reprint: z.boolean().optional(),
  type: text,
  aliases: z.array(text).optional(),
  cover: time.optional(),
  summary: text.optional(),
  summaryAt: z.array(time).min(1).optional(),
  measurements: z.array(measurement).min(1),
  notes: z.array(clip).default([]),
})
export const videoSchema = z
  .strictObject({
    bvid,
    title: text,
    date: z.iso.date(),
    duration: z.number().positive(),
    category: z.enum(['camera', 'lens', 'light', 'phone']),
    devices: z.array(equipment),
    collaboration: z.strictObject({ uploader: text, start: time, end: time }).optional(),
    excluded: text.optional(),
    excludedAt: time.optional(),
  })
  .superRefine((v, ctx) => {
    const error = (message: string) => ctx.addIssue({ code: 'custom', message })
    if (Boolean(v.excluded) !== (v.devices.length === 0))
      error('Only videos without data need an exclusion reason')
    if (v.excludedAt !== undefined && (!v.excluded || v.excludedAt >= v.duration))
      error('Invalid exclusion timestamp')
    const part = v.collaboration
    if (part && (part.start >= part.end || part.end > v.duration))
      error('联合投稿的测试段落超出原片范围')
    function checkTime(t?: number) {
      if (t === undefined) return
      if (t >= v.duration) error('Time outside video: ' + t)
      if (part && (t < part.start || t >= part.end)) error('时间码超出家硕负责的测试段落')
    }
    checkTime(v.excludedAt)
    const ids = new Set<string>()
    for (const d of v.devices) {
      if (ids.has(d.id + ':' + d.batch)) error('Duplicate device in video: ' + d.id)
      ids.add(d.id + ':' + d.batch)
      if (Boolean(d.summary) !== Boolean(d.summaryAt))
        error(d.model + ' 的作者说明和对应的原片秒数必须同时填写')
      for (const t of [
        d.cover,
        ...(d.summaryAt ?? []),
        ...d.measurements.flatMap((x) => [x.at, x.noteAt]),
        ...d.notes.map((x) => x.at),
      ]) {
        checkTime(t)
      }
    }
  })
export type Video = z.infer<typeof videoSchema>
export type Device = z.infer<typeof equipment>
export type Measurement = z.infer<typeof measurement>
export type Test = Measurement & {
  originalSource?: Video
  source: Video
  date: string
  runKey: string
  batch: number
  batchName?: string
  reprint?: boolean
}
export type Run = Omit<Device, 'measurements' | 'notes'> & {
  source: Video
  key: string
  date: string
  tests: Test[]
  remarks: (z.infer<typeof clip> & { source: Video })[]
}
export type Item = Run & { runs: Run[] }
