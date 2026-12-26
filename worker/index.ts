import { DurableObject } from 'cloudflare:workers'
import { verifyOriginal, combine, validate } from '../src/library.ts'
import type { Video } from '../src/schema.ts'
import registry from '../.generated/index.json'

interface Env {
  ASSETS: Fetcher
  RECORDS: DurableObjectNamespace<SharedRecords>
  QC_ADMIN_TOKEN?: string
  QC_SHARED_READ?: string
}

const limit = 256 * 1024
const encoder = new TextEncoder()
function reply(status: number, payload: unknown) {
  return Response.json(payload, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  })
}
function enabled(env: Env) {
  return Boolean(env.QC_ADMIN_TOKEN && encoder.encode(env.QC_ADMIN_TOKEN).length >= 24)
}
function authorize(request: Request, env: Env) {
  const actual = encoder.encode(request.headers.get('authorization') ?? '')
  const expected = encoder.encode('Bearer ' + env.QC_ADMIN_TOKEN)
  return actual.byteLength === expected.byteLength && crypto.subtle.timingSafeEqual(actual, expected)
}
async function readBody(request: Request) {
  if (!request.body) return reply(400, { error: 'Missing input' })
  if (Number(request.headers.get('content-length')) > limit)
    return reply(413, { error: 'Request too large' })
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let text = '',
    size = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) {
      await reader.cancel()
      return reply(413, { error: 'Request too large' })
    }
    text += decoder.decode(value, { stream: true })
  }
  return text + decoder.decode()
}

type SourceInfo = Pick<Video, 'title' | 'date' | 'duration' | 'collaboration'> & {
  batches: [string, number][]
}
const index = registry.lookup as unknown as Record<string, SourceInfo>
const devices = registry.devices as Record<string, string[]>
function verifyBuiltIn(v: Video) {
  const known = index[v.bvid]
  if (
    known &&
    (known.title !== v.title ||
      known.date !== v.date ||
      known.duration !== v.duration ||
      JSON.stringify(known.collaboration) !== JSON.stringify(v.collaboration))
  ) {
    throw Error('Conflicting video')
  }
  if (!v.devices.length || v.devices.some((d) => d.cover !== undefined))
    throw Error('Only data additions are allowed')
  for (const d of v.devices) {
    if (known?.batches.some(([id, n]) => id === d.id && n === d.batch)) throw Error('Duplicate batch')
    if (Object.hasOwn(devices, d.id)) {
      const [brand, model, category] = devices[d.id]
      if (brand !== d.brand || model !== d.model || category !== d.category)
        throw Error('Conflicting device')
    }
  }
}

// SQLite-backed Durable Object. Perform the final conflict check and commit synchronously.
// The immutable built-in catalog is independent of this optional write path.
export class SharedRecords extends DurableObject<Env> {
  private sql: SqlStorage
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    this.sql = ctx.storage.sql
    this.sql.exec('CREATE TABLE IF NOT EXISTS batches (id INTEGER PRIMARY KEY, body TEXT NOT NULL)')
  }
  private list() {
    return this.sql
      .exec<{ body: string }>('SELECT body FROM batches ORDER BY id')
      .toArray()
      .map((r) => JSON.parse(r.body) as Video)
  }
  async fetch(request: Request) {
    if (request.method === 'GET') return reply(200, { entries: this.list(), enabled: enabled(this.env) })
    if (request.method !== 'POST' || !enabled(this.env)) return reply(405, { error: 'Read only' })
    if (!authorize(request, this.env)) return reply(401, { error: 'Unauthorized' })
    const raw = await readBody(request)
    if (raw instanceof Response) return raw
    let addition: Video
    try {
      addition = validate(JSON.parse(raw))
      verifyBuiltIn(addition)
    } catch {
      return reply(400, { error: 'Invalid or duplicate batch' })
    }
    // The notebook can refer to an earlier test. Load the packed asset only for those requests.
    const references = new Set(
      addition.devices.flatMap((d) =>
        d.measurements.flatMap((t) => (t.original ? [t.original.bvid] : [])),
      ),
    )
    let originals: Video[] = []
    if ([...references].some((bvid) => Object.hasOwn(index, bvid))) {
      const asset = await this.env.ASSETS.fetch(new URL('/' + registry.asset, request.url))
      if (!asset.ok) return reply(503, { error: 'Original data unavailable' })
      originals = (await asset.json<{ videos: Video[] }>()).videos.filter((v) => references.has(v.bvid))
    }
    try {
      const videos = combine([...originals, ...this.list(), addition])
      const byBV = new Map(videos.map((v) => [v.bvid, v]))
      for (const d of addition.devices) {
        if (
          videos.some((v) =>
            v.devices.some(
              (previous) =>
                previous.id === d.id &&
                (previous.model !== d.model ||
                  previous.brand !== d.brand ||
                  previous.category !== d.category),
            ),
          )
        )
          throw Error('Conflicting device')
        for (const t of d.measurements) {
          verifyOriginal(t, d.id, addition, t.measuredOn ?? d.measuredOn ?? addition.date, byBV)
        }
      }
    } catch {
      return reply(400, { error: 'Invalid or duplicate batch' })
    }
    this.sql.exec('INSERT INTO batches (body) VALUES (?)', JSON.stringify(addition))
    return reply(201, { ok: true })
  }
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname
    if (!path.startsWith('/api/')) return env.ASSETS.fetch(request)
    if (path !== '/api/records') return reply(404, { error: 'Not found' })
    if (request.method === 'GET' && !enabled(env) && env.QC_SHARED_READ !== '1')
      return reply(200, { entries: [], enabled: false })
    if (request.method !== 'GET') {
      if (request.method !== 'POST' || !enabled(env)) return reply(405, { error: 'Read only' })
      if (!authorize(request, env)) return reply(401, { error: 'Unauthorized' })
      if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json')
        return reply(415, { error: 'JSON required' })
    }
    return env.RECORDS.getByName('public-library').fetch(request)
  },
} satisfies ExportedHandler<Env>
