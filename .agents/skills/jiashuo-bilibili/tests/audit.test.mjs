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
  return { dir, data, meta, ok, fails, template, form }
}
function sheet(dir) {
  const html = readFileSync(join(dir, 'worksheet.html'), 'utf8')
  const payload = JSON.parse(
    html.match(/<script id="source-data" type="application\/json">([\s\S]*?)<\/script>/)[1],
  )
  return { html, payload }
}
test('离线工作页只带匹配的字幕和待核字段，不覆盖原稿或自动勾选', (t) => {
  const { dir, meta, form, ok, fails, template } = fresh(t)
  const hostile = '</script><script>unexpected()</script>$&'
  meta.description = hostile
  meta.video = join(dir, 'full.mp4')
  meta.pin = { status: 'other', text: '不应展示的置顶' }
  const r = template()
  const track = { bvid: gfx, segments: [{ start: 512.5, end: 513.6, text: '28.25' }] }
  save(join(dir, 'screen-500000-520000.json'), track)
  save(join(dir, 'tokens.json'), { secret: '不属于本期的数据' })
  const flags = ['--existing', '--worksheet']
  fails(/--template/, ...flags, '--template')
  ok(...flags)
  const { html, payload } = sheet(dir)
  assert.ok(!html.includes(hostile) && !html.includes(dir))
  assert.doesNotMatch(html, /不应展示的置顶|不属于本期的数据/)
  assert.equal(payload.source.description, hostile)
  assert.deepEqual(
    payload.tracks.map((s) => [s.kind, s.cues]),
    [['screen', [[512.5, 513.6, '28.25']]]],
  )
  assert.ok(
    payload.choices.some(({ entry: x }) => x.kind === 'subtitle' && x.value === 28.25 && x.at === 513),
  )
  assert.deepEqual(payload.record, r)
  assert.ok(payload.record.evidence.every((e) => !e.checked))
  assert.deepEqual(file(form), r)
  fails(/EEXIST/, ...flags)
  assert.equal(sheet(dir).html, html)
  meta.description = '改了来源'
  fails(/清单版本/, ...flags)
})
test('识别文件混入其他 BV 号或时间越界时不生成工作页', (t) => {
  const { dir, fails, template, data } = fresh(t)
  template()
  const path = join(dir, 'whisper.json')
  const flags = ['--existing', '--worksheet']
  save(path, { bvid: 'BV1HM411X7sE', segments: [] })
  fails(/其他 BV/, ...flags)
  save(path, { bvid: gfx, segments: [{ start: 0, end: data.duration + 10, text: '无效时间' }] })
  fails(/字幕时间/, ...flags)
})
test('置顶复测是实测出处，不默认视为勘误', (t) => {
  const { dir, meta, template, ok } = fresh(t, 'BV1HM411X7sE')
  meta.pin = { status: 'author', uid, rpid: '205906918368', text: '两个模组均在 ISO 800 获得最高信噪比' }
  const r = template()
  const entry = r.evidence.find((e) => e.origin === 'pinned')
  assert.ok(entry.link.endsWith('?t=617#reply205906918368'))
  assert.equal(entry.subjects.filter((s) => s.includes('snrpeakiso=800')).length, 2)
  ok('--worksheet', '--existing')
  const { payload } = sheet(dir)
  assert.equal(payload.source.pinText, meta.pin.text)
  assert.deepEqual(payload.record.corrections, [])
  assert.equal(payload.record.correctionStatus, 'pending')
})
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
test('作者书面勘误可只更新工况名或测试条件，不能改动读数', (t) => {
  const { template, dir, ok, fails, form } = fresh(t)
  const r = template()
  ok('--existing', '--worksheet')
  const { choices } = sheet(dir).payload
  const selected = choices
    .map((x) => x.entry)
    .filter((c) => c.at === 513 && c.field.startsWith('@') && c.row === 1)
  assert.ok(selected.some((c) => c.field === '@condition.画幅' && c.value === 'Premista'))
  assert.ok(selected.some((c) => c.field === '@label' && c.value === '5.4K 17:9'))
  const ledger = {
    ...r,
    checks: Object.fromEntries(Object.keys(r.checks).map((k) => [k, true])),
    evidence: r.evidence.map((x) => ({ ...x, checked: true })),
    correctionStatus: 'present',
    corrections: selected,
  }
  save(form, ledger)
  ok('--existing')
  for (const c of selected.filter((x) => x.field.startsWith('@condition.') || x.field === '@label')) {
    save(form, { ...ledger, corrections: [{ ...c, value: '其他工况' }] })
    fails(/工况勘误未落实/, '--existing')
  }
})
test('S5 II 字幕更正说明与作者置顶各用自己的片段，与图表秒数分离', (t) => {
  const { meta, data, template, dir, ok, fails, form } = fresh(t, 'BV1TT411m7uE')
  meta.pin = { status: 'author', uid, rpid: '147089486496', text: '1080P像素合并的可能性更大一点。' }
  const r = template()
  save(join(dir, 'screen-full-415000-419000.json'), {
    bvid: data.bvid,
    segments: [{ start: 416, end: 417, text: '刊误' }],
  })
  ok('--existing', '--worksheet')
  const { choices, tracks } = sheet(dir).payload
  assert.equal(tracks[0].kind, 'screen')
  assert.equal(tracks[0].cues[0][2], '刊误')
  const corrected = choices.find((c) => c.entry.at === 416 && c.entry.field === '@note')
  const pinned = choices.find((c) => c.entry.at === 418 && c.entry.field === '@deviceNote')
  assert.equal(corrected.origin, 'video')
  assert.equal(corrected.entry.kind, 'subtitle')
  assert.match(corrected.entry.value, /4K 使用超采样/)
  assert.equal(pinned.entry.kind, 'pinned')
  assert.match(pinned.entry.value, /更可能采用像素合并/)
  const ledger = {
    ...r,
    checks: Object.fromEntries(Object.keys(r.checks).map((k) => [k, true])),
    evidence: r.evidence.map((x) => ({ ...x, checked: true })),
    correctionStatus: 'present',
    corrections: [corrected.entry, pinned.entry],
  }
  save(form, ledger)
  ok('--existing')
  for (const [c, change] of [
    [corrected.entry, { value: '不是超采样' }],
    [corrected.entry, { at: 404 }],
    [pinned.entry, { kind: 'subtitle' }],
    [pinned.entry, { value: '确定采用像素合并' }],
  ]) {
    save(form, { ...ledger, corrections: [{ ...c, ...change }] })
    fails(/说明勘误/, '--existing')
  }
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
  const { data, meta, fails, template, dir, ok } = fresh(t, 'BV1Ri4y16722')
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
  const segments = [
    [30, 31, '其他作者'],
    [49, 51, '跨入'],
    [50, 53, '负责片段'],
    [654, 658, '跨出'],
    [657, 660, '他人测量'],
  ].map(([start, end, text]) => ({ start, end, text }))
  save(join(dir, 'whisper.json'), { bvid: data.bvid, segments })
  ok('--worksheet', '--existing')
  assert.deepEqual(sheet(dir).payload.tracks[0].cues, [[50, 53, '负责片段']])
  assert.ok(
    report.evidence.every((e) => e.at >= data.collaboration.start && e.at < data.collaboration.end),
  )
})
