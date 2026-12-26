// Optional single-process host. The built frontend also works on a static host.
import { createServer } from 'node:http'
import {
  readFileSync,
  readdirSync,
  existsSync,
  mkdirSync,
  writeFileSync,
  renameSync,
  statSync,
  createReadStream,
} from 'node:fs'
import { extname, resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { timingSafeEqual, randomUUID } from 'node:crypto'
import { combine, catalog, validate } from '../src/library.ts'

const root = fileURLToPath(new URL('../', import.meta.url))
const web = join(root, 'dist')
const builtin = join(root, 'data/videos')
const storage = resolve(process.env.QC_DATA_DIR || join(root, '.records'))
const secret = process.env.QC_ADMIN_TOKEN || ''
if (secret && Buffer.byteLength(secret) < 24) throw Error('Choose QC_ADMIN_TOKEN of at least 24 bytes')
const load = (dir) =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith('.json'))
        .sort()
        .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')))
    : []
const originals = load(builtin)
const entries = load(storage)
function verify(additions) {
  catalog(combine([...originals, ...additions]))
}
verify(entries)
if (secret) mkdirSync(storage, { recursive: true, mode: 0o700 })
if (!existsSync(join(web, 'index.html'))) throw Error('Run npm run build first')
const types = {
  '.css': 'text/css',
  '.webp': 'image/webp',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
}
const server = createServer(async (req, res) => {
  const send = (status, data) => {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    })
    res.end(JSON.stringify(data))
  }
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; object-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; base-uri 'none'; form-action 'self'",
  )
  try {
    const path = new URL(req.url, 'http://localhost').pathname
    if (path === '/api/records') {
      if (req.method === 'GET') return send(200, { entries, enabled: Boolean(secret) })
      if (req.method !== 'POST' || !secret) return send(405, { error: 'read only' })
      const provided = Buffer.from(req.headers.authorization ?? '')
      const expected = Buffer.from('Bearer ' + secret)
      if (provided.length !== expected.length || !timingSafeEqual(provided, expected))
        return send(401, { error: 'unauthorized' })
      if (req.headers['content-type']?.split(';')[0] !== 'application/json')
        return send(415, { error: 'JSON required' })
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 256 * 1024) return send(413, { error: 'request too large' })
        chunks.push(chunk)
      }
      let v
      try {
        v = validate(JSON.parse(Buffer.concat(chunks).toString('utf8')))
        if (!v.devices.length || v.devices.some((d) => d.cover !== undefined))
          return send(400, { error: 'Only data additions are allowed' })
        verify([...entries, v])
      } catch {
        return send(400, { error: 'Invalid or duplicate batch' })
      }
      // Exclusive creation and same-directory rename prevent partially written public files.
      const file = join(storage, Date.now() + '-' + randomUUID() + '.json')
      writeFileSync(file + '.tmp', JSON.stringify(v, null, 2), { flag: 'wx', mode: 0o600 })
      renameSync(file + '.tmp', file)
      entries.push(v)
      return send(201, { ok: true })
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, { error: 'read only' })
    const name = path === '/' ? 'index.html' : decodeURIComponent(path.slice(1))
    const file = resolve(web, name)
    if (
      !file.startsWith(web + '/') ||
      !Object.hasOwn(types, extname(file)) ||
      !existsSync(file) ||
      !statSync(file).isFile()
    )
      return send(404, { error: 'not found' })
    // Keep uncompressed assets available for static hosting and clients that decline gzip.
    const precompressed = /\.(js|css|json)$/.test(file) && existsSync(file + '.gz')
    if (precompressed) res.setHeader('Vary', 'Accept-Encoding')
    const gzip =
      precompressed &&
      (req.headers['accept-encoding'] ?? '').split(',').some((entry) => {
        const [coding, quality] = entry
          .trim()
          .toLowerCase()
          .split(/\s*;\s*q\s*=\s*/)
        return coding === 'gzip' && (quality === undefined || Number(quality) > 0)
      })
    if (gzip) res.setHeader('Content-Encoding', 'gzip')
    const asset = gzip ? file + '.gz' : file
    res.writeHead(200, {
      'Content-Type': types[extname(file)],
      'Content-Length': statSync(asset).size,
      'Cache-Control':
        name.startsWith('assets/') || name.startsWith('data/')
          ? 'public, max-age=31536000, immutable'
          : 'no-cache',
    })
    if (req.method === 'HEAD') return res.end()
    createReadStream(asset)
      .on('error', () => res.destroy())
      .pipe(res)
  } catch {
    if (!res.headersSent) send(500, { error: 'unable to serve request' })
    else res.destroy()
  }
})
server.listen(Number(process.env.PORT || 5173), process.env.HOST || '127.0.0.1', () =>
  console.log('QC ready on port ' + server.address().port),
)
