import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { combine, catalog, valueCount } from '../src/library.ts'
import { metrics } from '../src/metrics.ts'
import { z } from 'zod'

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const word = z.string().trim().min(1)
z.record(
  slug,
  z.strictObject({
    name: word,
    unit: z.string(),
    group: word,
    short: word,
    range: z
      .tuple([z.number(), z.number()])
      .refine(([lo, hi]) => lo <= hi)
      .optional(),
  }),
).parse(metrics)
const read = (file) => JSON.parse(readFileSync(new URL('../data/' + file, import.meta.url), 'utf8'))
const colour = z.string().regex(/^#[a-f0-9]{6}$/i)
z.strictObject({
  rendering: z.record(
    slug.refine((key) => Object.hasOwn(metrics, key)),
    colour,
  ),
  series: z.array(colour).min(4),
}).parse(read('colour.json'))
const files = readdirSync(new URL('../data/videos', import.meta.url))
  .filter((name) => name.endsWith('.json'))
  .sort()
const videos = combine(files.map((f) => read('videos/' + f)))
for (const v of videos) {
  if (v.excluded || !v.devices.length) throw Error('待核对的片目应放在 review/ 目录 ' + v.bvid)
  for (const device of v.devices) {
    if (device.summary && !device.summaryAt?.length) throw Error('作者说明须定位到具体秒数 ' + device.id)
  }
}
const items = catalog(videos)
if (!items.length) throw Error('器材库为空')
const featured = z
  .array(z.strictObject({ id: slug, bvid: word }))
  .min(1)
  .parse(read('featured.json'))
for (const { id, bvid } of featured) {
  const source = items.find((it) => it.id === id)?.runs.find((r) => r.source.bvid === bvid)
  if (!source) throw Error('精选器材与原片不匹配 ' + id + ' ' + bvid)
}
const packet = JSON.stringify({ videos, featured })
const dir = new URL('../.generated/', import.meta.url)
mkdirSync(dir, { recursive: true })
writeFileSync(new URL('catalog.json', dir), packet)
// Only needed on authenticated Worker writes. Keep the read path independent of storage.
const lookup = Object.fromEntries(
  videos.map((v) => [
    v.bvid,
    {
      title: v.title,
      date: v.date,
      duration: v.duration,
      collaboration: v.collaboration,
      batches: v.devices.map((d) => [d.id, d.batch]),
    },
  ]),
)
const devices = Object.fromEntries(items.map((d) => [d.id, [d.brand, d.model, d.category]]))
const asset = 'data/catalog-' + createHash('sha256').update(packet).digest('hex').slice(0, 16) + '.json'
writeFileSync(new URL('index.json', dir), JSON.stringify({ lookup, devices, asset }))
const runs = items.flatMap((i) => i.runs)
console.log(
  'Data package',
  files.length,
  'files,',
  items.length,
  'devices,',
  runs.length,
  'batches,',
  runs.reduce((sum, r) => sum + valueCount(r), 0),
  'values,',
  Math.ceil(gzipSync(packet).length / 1024),
  'KiB gzipped',
)
