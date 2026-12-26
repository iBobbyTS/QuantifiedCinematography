// Only temporary directories are written. No test can mark a real source as reviewed.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

const root = resolve(process.env.QC_REPO ?? process.cwd())
const audit = fileURLToPath(new URL('../scripts/audit.mjs', import.meta.url))
const uid = '228311343'
const file = (p) => JSON.parse(readFileSync(p, 'utf8'))
const save = (p, v) => writeFileSync(p, JSON.stringify(v))
const gfx = 'BV1cj411x7hK'
const fresh = (t, bvid = gfx) => {
  const temp = mkdtempSync(join(tmpdir(), 'qc-skill-test-'))
  t.after(() => rmSync(temp, { recursive: true, force: true }))
  const dir = join(temp, bvid)
  mkdirSync(dir)
  const data = file(join(root, 'data/videos', bvid + '.json'))
  const { title, date, duration, category, collaboration } = data
  const meta = {
    title,
    date,
    duration,
    category,
    collaboration,
    bvid,
    url: 'https://www.bilibili.com/video/' + bvid + '/',
    uid,
    description: '测试夹具',
    pin: { status: 'none' },
  }
  const start = (...flags) => {
    save(join(dir, 'source.json'), meta)
    save(join(dir, 'candidate.json'), data)
    return spawnSync(
      process.execPath,
      ['--experimental-strip-types', audit, '--repo', root, ...flags, dir],
      { encoding: 'utf8' },
    )
  }
  const ok = (...flags) => {
    const r = start(...flags)
    assert.equal(r.status, 0, r.stderr)
    return r.stdout
  }
  const fails = (message, ...flags) => {
    const r = start(...flags)
    assert.notEqual(r.status, 0)
    assert.match(r.stderr, message)
  }
  const form = join(dir, 'review.json')
  const template = (mode = '--existing') => {
    ok('--template', ...(mode ? [mode] : []))
    return file(form)
  }
  return { data, meta, ok, fails, template, form }
}
test('每类原片都生成未签核的清单，保留表内单位、秒数和读数', (t) => {
  for (const [id, sec, caption] of [
    ['BV1UcUCz3EMc', 325, 'snr2=12.6 档'],
    ['BV1yVnm6hEhz', 188, 'snr2=13 档'],
    ['BV1rDaw6ZEt6', 624, 'mtf50=1274 LW/PH'],
    ['BV1Pvba66E5G', 196, 'bare=8120 lx'],
  ]) {
    const r = fresh(t, id).template()
    assert.equal(r.correctionStatus, 'pending')
    assert.ok(r.evidence.every((e) => !e.checked))
    assert.ok(Object.values(r.checks).every((v) => !v))
    assert.ok(
      r.evidence.some(
        (e) =>
          e.at === sec &&
          e.subjects.some((s) => s.includes(caption)) &&
          e.link === 'https://www.bilibili.com/video/' + id + '/?t=' + sec,
      ),
    )
  }
})
test('未签核、模板覆盖、原片元数据改动和证据不匹配不能通过', (t) => {
  const { meta, template, form, fails } = fresh(t)
  const r = template()
  fails(/EEXIST/, '--existing', '--template')
  fails(/authorAndCredits/, '--existing')
  meta.description = '发生变化'
  fails(/来源有修改/, '--existing')
  assert.deepEqual(file(form), r)
})
test('明确勘误字幕优先，冲突的画面或口播数值必须拒绝', (t) => {
  const { template, form, fails, ok } = fresh(t)
  const r = template()
  // Synthetic checklist for this isolated fixture only.
  r.checks = Object.fromEntries(Object.keys(r.checks).map((k) => [k, true]))
  r.evidence = r.evidence.map((x) => ({ ...x, checked: true }))
  r.correctionStatus = 'present'
  r.corrections = [
    {
      device: 'fuji-gfx-100-ii',
      batch: 1,
      row: 1,
      field: 'readout',
      at: 513,
      kind: 'subtitle',
      value: 28.25,
    },
  ]
  const original = structuredClone(r)
  function changed(o) {
    save(form, { ...r, corrections: [{ ...r.corrections[0], ...o }] })
  }
  for (const value of [28.28, 38.83]) {
    changed({ value })
    fails(/勘误值未落实/, '--existing')
  }
  changed({ at: 510 })
  fails(/勘误与所用原片秒数/, '--existing')
  changed({ kind: 'chart' })
  fails(/勘误字幕/, '--existing')
  save(form, { ...r, corrections: [] })
  fails(/记录采用的作者勘误/, '--existing')
  save(form, {
    ...r,
    evidence: r.evidence.map((x, i) => (i === 0 ? { ...x, link: 'https://example.org' } : x)),
  })
  fails(/清单与候选不符/, '--existing')
  save(form, original)
  assert.match(ok('--existing'), /未写入站点/)
})
test('置顶说明需要本人、相同评论 ID 和准确跳转', (t) => {
  const { meta, template, fails } = fresh(t, 'BV1gb421p7kA')
  fails(/没有已核实/, '--existing', '--template')
  meta.pin = { status: 'author', uid: '100', rpid: '226755476576', text: '测试夹具' }
  fails(/不是家硕/, '--existing', '--template')
  meta.pin.uid = uid
  meta.pin.rpid = '12345'
  fails(/评论 ID/, '--existing', '--template')
  meta.pin.rpid = '226755476576'
  const r = template()
  assert.ok(r.evidence.some((x) => x.link.endsWith('?t=514#reply226755476576')))
})
test('不能加入无读数、站外来源和编辑疑点', (t) => {
  const { meta, data, fails } = fresh(t)
  const args = ['--replace', '--template']
  const url = meta.url
  meta.url = 'https://example.org'
  fails(/仅接受 B 站/, ...args)
  meta.url = url
  const r = data.devices[0].measurements[1]
  r.note = '整理者存疑'
  r.noteAt = 513
  fails(/校勘、外链/, ...args)
  delete r.noteAt
  fails(/必须注明 noteAt/, ...args)
  data.devices = []
  data.excluded = '无读数'
  fails(/不进入 data/, ...args)
})
test('同片追加和整期校订分开处理', (t) => {
  const { data, fails, template } = fresh(t)
  fails(/Duplicate device/, '--template')
  const r = template('--replace')
  assert.equal(r.checks.wholeEpisodeDiff, false)
  const other = fresh(t)
  other.data.devices = [
    { ...data.devices[0], batch: 99, measurements: [data.devices[0].measurements[1]] },
  ]
  const addition = other.template('')
  assert.equal(addition.mode, 'append')
  assert.ok(addition.evidence.some((e) => e.at === 513))
})
test('联合投稿不能跨出署名章节', (t) => {
  const { data, meta, fails, template } = fresh(t, 'BV1Ri4y16722')
  const record = data.devices[0].measurements[0]
  const time = record.at
  record.at = data.collaboration.end
  fails(/超出家硕/, '--template', '--replace')
  record.at = time
  meta.uid = '326837779'
  meta.uploader = data.collaboration.uploader
  fails(/未核实作者/, '--template', '--existing')
  meta.description = '00:50 @家硕_JiashuoMedia 技术测试'
  const report = template()
  assert.ok(
    report.evidence.every((e) => e.at >= data.collaboration.start && e.at < data.collaboration.end),
  )
})
