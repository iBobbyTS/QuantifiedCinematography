// This test runs entirely on loopback. It uses temporary SQLite state and a disposable test secret.
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:net'
import { once } from 'node:events'
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { catalog, combine } from '../src/library.ts'

const load = (path) => JSON.parse(readFileSync(path, 'utf8'))
const registry = load('.generated/index.json')
const built = load('dist/' + registry.asset)
const secret = randomBytes(32).toString('hex')
const work = mkdtempSync(resolve('.generated/worker-test-'))
const configFile = work + '/wrangler.json'
const config = load('wrangler.jsonc')
delete config.build
delete config.$schema
config.main = resolve(config.main)
config.assets.directory = resolve(config.assets.directory)
const api = '/api/records'
async function serve(vars, check) {
  writeFileSync(configFile, JSON.stringify({ ...config, vars }))
  const socket = createServer()
  socket.listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = socket.address().port
  socket.close()
  await once(socket, 'close')
  const addr = 'http://127.0.0.1:' + port
  const get = (pathname, init) => fetch(addr + pathname, { signal: AbortSignal.timeout(15000), ...init })
  const proc = spawn(
    process.execPath,
    [
      'node_modules/wrangler/bin/wrangler.js',
      'dev',
      '--local',
      '--ip',
      '127.0.0.1',
      '--port',
      String(port),
      '--inspector-port',
      '0',
      '--config',
      configFile,
      '--persist-to',
      work + '/state',
      '--show-interactive-dev-session=false',
    ],
    {
      env: {
        ...process.env,
        WRANGLER_SEND_METRICS: 'false',
        CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: 'false',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  let logs = ''
  for (const stream of [proc.stdout, proc.stderr])
    stream.on('data', (chunk) => {
      logs = (logs + chunk).slice(-4000)
    })
  const stopped = once(proc, 'exit')
  try {
    const end = Date.now() + 60000
    while (true) {
      if (proc.exitCode !== null || Date.now() > end) throw Error('Unable to start workerd')
      try {
        const res = await get(api)
        if (res.status === 200) break
      } catch {}
      await delay(250)
    }
    await check(get)
  } catch (err) {
    console.error(logs.replaceAll(secret, '(test key)'))
    throw err
  } finally {
    if (proc.exitCode === null) proc.kill('SIGTERM')
    const timer = setTimeout(() => proc.kill('SIGKILL'), 8000)
    await stopped
    clearTimeout(timer)
  }
}
const post = (get, payload, token = secret, type = 'application/json') =>
  get(api, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': type },
    body: typeof payload === 'string' ? payload : JSON.stringify(payload),
  })
const sample = {
  bvid: 'BV1234567890',
  title: 'Worker fixture',
  date: '2024-01-01',
  duration: 85,
  category: 'lens',
  devices: [
    {
      id: 'qc-fixture',
      category: 'lens',
      brand: 'QC',
      model: 'Test',
      type: '定焦',
      summary: 'Worker test',
      summaryAt: [13],
      measurements: [{ at: 13, label: 'F2', values: { mtf50: 1890 } }],
    },
  ],
}
const first = built.videos.find((v) =>
  v.devices.some((d) => !d.reprint && d.measurements.some((t) => !t.original)),
)
const device = first.devices.find((d) => !d.reprint && d.measurements.some((t) => !t.original))
const row = device.measurements.find((t) => !t.original)
const quotation = {
  bvid: 'BV1122334455',
  title: 'Citation fixture',
  duration: 60,
  date: '2099-01-01',
  category: device.category,
  devices: [
    {
      id: device.id,
      brand: device.brand,
      model: device.model,
      category: device.category,
      type: device.type,
      summary: '引用校验',
      summaryAt: [24],
      measuredOn: row.measuredOn ?? device.measuredOn ?? first.date,
      reprint: true,
      measurements: [
        {
          ...row,
          note: undefined,
          noteAt: undefined,
          at: 24,
          original: { bvid: first.bvid, at: row.at },
        },
      ],
    },
  ],
}
try {
  await serve({}, async (get) => {
    const root = await get('/')
    assert.equal(root.status, 200)
    const html = await root.text()
    assert.match(html, /id="root"/)
    assert(!html.includes(first.bvid))
    const packet = await get('/' + registry.asset)
    assert.equal(packet.status, 200)
    assert.match(packet.headers.get('Content-Type'), /application\/json/)
    assert.match(packet.headers.get('Cache-Control'), /immutable/)
    assert.equal(await packet.text(), readFileSync('.generated/catalog.json', 'utf8'))
    assert.equal((await get('/api/unknown')).status, 404)
    assert.deepEqual(await (await get(api)).json(), { entries: [], enabled: false })
    assert.equal((await post(get, sample)).status, 405)
    console.log('Workers static assets, exact data package, read-only API and API routing passed')
  })
  await serve({ QC_ADMIN_TOKEN: secret }, async (get) => {
    assert.deepEqual(await (await get(api)).json(), { entries: [], enabled: true })
    assert.equal((await post(get, sample, 'bad')).status, 401)
    assert.equal((await post(get, sample, secret, 'text/plain')).status, 415)
    assert.equal((await post(get, 'A'.repeat(262145))).status, 413)
    assert.equal((await post(get, '{')).status, 400)
    assert.equal((await post(get, { ...sample, duration: 13 })).status, 400)
    const missingTime = structuredClone(sample)
    delete missingTime.devices[0].summaryAt
    assert.equal((await post(get, missingTime)).status, 400)
    const duplicate = { ...first, devices: [{ ...device, cover: undefined }] }
    assert.equal((await post(get, duplicate)).status, 400)
    const concurrent = await Promise.all([post(get, sample), post(get, sample)])
    assert.deepEqual(concurrent.map((r) => r.status).sort(), [201, 400])
    assert.equal(
      (
        await post(get, {
          ...sample,
          bvid: 'BV1234567891',
          devices: [{ ...sample.devices[0], model: 'Other' }],
        })
      ).status,
      400,
    )
    const retry = {
      ...sample,
      devices: [
        {
          ...sample.devices[0],
          batch: 2,
          measurements: [{ at: 47, label: 'F2', values: { mtf50: 1940 } }],
        },
      ],
    }
    assert.equal((await post(get, retry)).status, 201)
    const wrong = structuredClone(quotation)
    wrong.devices[0].measurements[0].original.at = Math.ceil(first.duration) + 100
    assert.equal((await post(get, wrong)).status, 400)
    assert.equal((await post(get, quotation)).status, 201)
    const chain = structuredClone(quotation)
    chain.bvid = 'BV1122334456'
    chain.devices[0].measurements[0].original = { bvid: quotation.bvid, at: 24 }
    assert.equal((await post(get, chain)).status, 400)
    console.log(
      'Authentication, size, timestamps, collisions, simultaneous inserts and cross-video references passed',
    )
  })
  await serve({ QC_SHARED_READ: '1' }, async (get) => {
    const { entries, enabled } = await (await get(api)).json()
    assert.equal(enabled, false)
    assert.equal(entries.length, 3)
    const item = catalog(combine([...built.videos, ...entries])).find((i) => i.id === 'qc-fixture')
    assert.equal(item.runs.length, 2)
    assert.equal(item.tests[0].values.mtf50, 1940)
    assert.equal(item.tests[0].at, 47)
    assert.equal((await post(get, sample)).status, 405)
    console.log('SQLite persistence, batch switching and read-only mode after restart passed')
  })
} finally {
  rmSync(work, { recursive: true, force: true })
}
