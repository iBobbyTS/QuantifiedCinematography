#!/usr/bin/env node
// Run from QuantifiedCinematography with Node 24. Only --template and --worksheet create files in the work folder.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const UID = '228311343'
const read = (p) => JSON.parse(readFileSync(p, 'utf-8').replace(/^\uFEFF/, ''))
const digest = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex')
const plain = (s) => typeof s === 'string' && s.trim().length > 0
const bvPattern = /^BV[0-9a-zA-Z]{10}$/
const intro =
  'node --experimental-strip-types scripts/audit.mjs [--repo ROOT] [--template | --worksheet] [--existing | --replace] .video-work/BV…'
const splitReview =
  /[勘刊][误誤]|口[误誤]|误标|[记記算打标標写寫说說][错錯]|有误|不一致|待核对|存疑|未纳入|不作交集|无法确认|另列|暂不收录|推算值|更正前|核对文件|整理者|疑似有误|按原图保留|https?:\/\/|www\./
function checkText(s, where) {
  if (!s) return
  assert(!splitReview.test(s), where + ' 含校勘、外链或整理者用语，请移至 review/ 后复核')
}
function checkOrigin(v, at, origin, reply, meta, sourceURL) {
  const address = sourceURL(v, at, origin === 'pinned' ? reply : undefined)
  assert.equal(new URL(address).searchParams.get('t'), String(at))
  if (origin === 'description') assert(plain(meta.description), '没有可核对的原片简介')
  if (origin === 'pinned') {
    assert.equal(meta.pin?.status, 'author', '没有已核实的作者置顶评论')
    assert.equal(String(meta.pin.uid), UID, '不是家硕本人的置顶评论')
    assert(plain(meta.pin.text), '缺少作者置顶正文')
    assert.equal(meta.pin.rpid, reply, '置顶评论 ID 与本次核对不符')
  }
}
function checkMeta(meta, v) {
  assert(bvPattern.test(meta.bvid), 'BV 号无效')
  assert.equal(meta.url, 'https://www.bilibili.com/video/' + v.bvid + '/', '仅接受 B 站原片')
  for (const key of ['bvid', 'date', 'duration', 'title', 'category', 'collaboration'])
    assert.deepEqual(v[key], meta[key], '与原片不符 ' + key)
  if (String(meta.uid) !== UID) {
    assert(
      /^[1-9][0-9]*$/.test(String(meta.uid)) && meta.collaboration && meta.description.includes('家硕'),
      '未核实作者署名',
    )
    assert.equal(v.collaboration.uploader, meta.uploader)
  }
  assert(v.devices.length > 0 && !v.excluded, '方法、规格、无读数和归属不明的片目不进入 data/videos')
}

// Audit never transcribes, chooses a primary number or marks any evidence as checked.
function requiredEvidence(v, meta, sourceURL, byBV, metrics) {
  const groups = new Map()
  function add(at, origin, subject, rpid) {
    checkOrigin(v, at, origin, rpid, meta, sourceURL)
    const token = JSON.stringify([at, origin, rpid ?? ''])
    const entry = groups.get(token) ?? {
      at,
      origin,
      link: sourceURL(v, at, rpid),
      subjects: [],
      checked: false,
    }
    if (!entry.subjects.includes(subject)) entry.subjects.push(subject)
    groups.set(token, entry)
  }
  for (const d of v.devices) {
    const id = d.id + ' / ' + d.batch
    checkText(d.summary, id)
    checkText(d.batchName, id)
    if (d.summary) assert(d.summaryAt?.length, '原作者说明缺少秒数 ' + id)
    else assert(!d.summaryAt, '空说明无需说明出处 ' + id)
    for (const t of d.summaryAt ?? []) add(t, 'video', id + ' 说明 ' + d.summary)
    if (d.cover !== undefined) add(d.cover, 'cover', id + ' 封面')
    for (const n of d.notes) {
      checkText(n.text, id + ' 片段')
      add(n.at, n.origin ?? 'video', id + ' 片段 ' + n.text, n.rpid)
    }
    for (const [row, r] of d.measurements.entries()) {
      assert(!r.note || Number.isInteger(r.noteAt), '作者解释必须注明 noteAt，即使与读数同秒')
      for (const s of [r.label, r.note, ...Object.values(r.conditions ?? {})])
        checkText(s, id + ' ' + r.at)
      const how = Object.entries(r.values).map(([key, n]) =>
        (key + '=' + n + ' ' + metrics[key].unit).trimEnd(),
      )
      if (r.roi) {
        how.push(
          (r.roiUnit === '%Ctr-Cor' ? '色差面积' : (r.roiMetric ?? 'MTF50')) +
            ' ' +
            (r.roiUnit ?? 'LW/PH') +
            ' [' +
            r.roi
              .map((n, j) => (n === null ? null : j + 1 + '=' + n))
              .filter(Boolean)
              .join(', ') +
            ']',
        )
      }
      if (r.original) how.push('核对原图 ' + sourceURL(byBV.get(r.original.bvid), r.original.at))
      const caption = [
        id + ' · row ' + row,
        r.label,
        ...Object.entries(r.conditions ?? {}).map(([k, t]) => k + '=' + t),
        how.join(', '),
      ].join(' · ')
      add(r.at, r.kind, caption, r.kind === 'pinned' ? r.rpid : undefined)
      if (r.note)
        add(
          r.noteAt,
          r.noteOrigin ?? 'video',
          id + ' 原作者说明 ' + r.note,
          r.noteOrigin === 'pinned' ? r.rpid : undefined,
        )
    }
  }
  return [...groups.values()].sort((a, b) => a.at - b.at)
}

function checkCorrection(v, c) {
  const d = v.devices.find((d) => d.id === c.device && d.batch === c.batch)
  assert(d, '勘误未对应到具体器材及批次')
  assert(Number.isSafeInteger(c.row) && c.row >= 0, '勘误必须对应原片中的一行')
  const deviceNote = c.field === '@deviceNote'
  if (c.field === '@note' || deviceNote) {
    const target = deviceNote ? d.notes[c.row] : d.measurements[c.row]
    assert(target && plain(c.value), '勘误未对应到说明')
    const origin = deviceNote ? target.origin : target.noteOrigin
    assert.equal(c.kind, !origin || origin === 'video' ? 'subtitle' : origin, '说明勘误与作者来源不符')
    assert.equal(c.at, deviceNote ? target.at : target.noteAt, '说明勘误与所用原片秒数不符')
    assert.equal(c.value, deviceNote ? target.text : target.note, '说明勘误未落实到生产候选')
    return
  }
  const r = d.measurements[c.row]
  assert(r, '勘误未对应到读数行')
  assert.equal(r.at, c.at, '勘误与所用原片秒数不符')
  assert(
    ['subtitle', 'description', 'pinned'].includes(c.kind) && r.kind === c.kind,
    '勘误字幕采用 subtitle，其他作者书面勘误据实填写',
  )
  if (c.field === '@label' || (plain(c.field) && c.field.startsWith('@condition.'))) {
    const key = c.field.slice('@condition.'.length)
    assert(plain(c.value), '工况勘误缺少文本')
    assert.equal(
      c.value,
      c.field === '@label' ? r.label : r.conditions?.[key],
      '工况勘误未落实到生产候选',
    )
    return
  }
  assert(plain(c.field) && Number.isFinite(c.value), '勘误缺少字段或数值')
  const point = /^roi\.([1-9]|[1-5][0-9]|60)$/.exec(c.field)
  const n = point ? r.roi?.[Number(point[1]) - 1] : r.values[c.field]
  assert.equal(n, c.value, '勘误值未落实到生产候选 ' + c.device + ' ' + c.field)
}

function verifyLedger(tpl, record, v, meta) {
  assert.equal(record.bvid, v.bvid)
  assert.equal(record.mode, tpl.mode, '核对清单模式不一致')
  assert.equal(record.revision, tpl.revision, '待入库内容或来源有修改。保留旧底稿并重建清单，复核变更项')
  for (const k of Object.keys(tpl.checks)) assert.equal(record.checks?.[k], true, '尚未完成 ' + k)
  const status = meta.pin?.status ?? 'unchecked'
  assert(['author', 'none', 'other', 'unchecked', 'unavailable'].includes(status), '未知置顶状态')
  if (['unchecked', 'unavailable'].includes(status)) {
    assert(plain(record.pinUnavailable), '若无法读取置顶，写明尝试及限制，不得当作没有置顶')
    console.warn('置顶未核实，本次仅校验能从原片和简介确认的记录。')
  }
  assert(
    Array.isArray(record.evidence) && record.evidence.length === tpl.evidence.length,
    '核对清单条数不符',
  )
  for (let i = 0; i < tpl.evidence.length; i++) {
    const expected = tpl.evidence[i],
      got = record.evidence[i]
    for (const k of ['at', 'origin', 'link', 'subjects'])
      assert.deepEqual(got[k], expected[k], '清单与候选不符 ' + k)
    assert.equal(got.checked, true, '请核对 ' + expected.link + ' ' + expected.origin)
  }
  assert(Array.isArray(record.corrections), '勘误清单缺失')
  if (record.correctionStatus === 'present') assert(record.corrections.length, '请记录采用的作者勘误')
  else
    assert(
      record.correctionStatus === 'none' && !record.corrections.length,
      '请检查成片勘误并更新 correctionStatus',
    )
  for (const c of record.corrections) checkCorrection(v, c)
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      template: { type: 'boolean' },
      worksheet: { type: 'boolean' },
      repo: { type: 'string' },
      existing: { type: 'boolean' },
      replace: { type: 'boolean' },
      help: { type: 'boolean' },
    },
  })
  if (values.help) {
    console.log(intro)
    return
  }
  assert.equal(positionals.length, 1, intro)
  assert(!(values.existing && values.replace), intro)
  assert(!(values.worksheet && values.template), intro)
  const dir = resolve(positionals[0]),
    root = resolve(values.repo ?? process.cwd())
  assert(
    existsSync(join(root, 'src/library.ts')) && existsSync(join(root, 'data/videos')),
    '请从 QuantifiedCinematography 根目录运行，或用 --repo 指定它',
  )
  const { catalog, combine, validate, sourceURL, valueCount } = await import(
    pathToFileURL(join(root, 'src/library.ts')).href
  )
  const meta = read(join(dir, 'source.json'))
  const v = validate(read(join(dir, 'candidate.json')))
  assert.equal(basename(dir), v.bvid, '每个工作目录以 BV 号命名')
  checkMeta(meta, v)
  const folder = join(root, 'data/videos')
  const files = readdirSync(folder)
    .filter((n) => n.endsWith('.json'))
    .sort()
  const episodes = files.map((f) => read(join(folder, f)))
  const library = combine(episodes)
  const old = library.find((item) => item.bvid === v.bvid)
  if (values.existing) {
    // Compare with an already published whole episode without appending a duplicate.
    assert(old, '复查模式仅用于已入库原片')
    assert.deepEqual(v, old, '复查模式要求与入库记录完全一致')
  }
  if (values.replace) {
    assert(
      old && episodes.filter((e) => e.bvid === v.bvid).length === 1,
      '整片校订仅用于已收录且仅对应一份数据文件的原片',
    )
    for (const prev of old.devices) {
      assert(
        v.devices.some((d) => d.id === prev.id && d.batch === prev.batch),
        '校订意外遗漏批次 ' + prev.id + ' / ' + prev.batch,
      )
    }
  }
  const combined = values.existing
    ? library
    : combine([...library.filter((item) => !values.replace || item !== old), v])
  const gear = catalog(combined)
  const tests = gear
    .flatMap((d) => d.runs)
    .filter(
      (t) => t.source.bvid === v.bvid && v.devices.some((d) => d.id === t.id && d.batch === t.batch),
    )
  assert.equal(tests.length, v.devices.length, '批次校验失败')
  const evidence = requiredEvidence(
    v,
    meta,
    sourceURL,
    new Map(combined.map((item) => [item.bvid, item])),
    read(join(root, 'data/metrics.json')),
  )
  const mode = values.existing ? 'existing' : values.replace ? 'replace' : 'append'
  const template = {
    bvid: v.bvid,
    mode,
    revision: digest([mode, v, meta.uid, meta.description, meta.pin, meta.aid, old]),
    checks: {
      authorAndCredits: false,
      descriptionRead: false,
      pinStatusReviewed: false,
      concreteMeasurementsOnly: false,
      unitsAndConditions: false,
      noEditorialText: false,
      sourceFramesAndAudio: false,
      retestsAndReprints: false,
      ...(values.replace ? { wholeEpisodeDiff: false } : {}),
    },
    pinUnavailable: '',
    correctionStatus: 'pending',
    corrections: [],
    evidence,
  }
  const path = join(dir, 'review.json')
  if (values.template) {
    writeFileSync(path, JSON.stringify(template, null, 2) + '\n', { flag: 'wx' })
    console.log('待核对', path, evidence.length, '个出处组。不会自动标记已核对。')
    return
  }
  if (values.worksheet) {
    const { writeWorksheet } = await import('./worksheet.mjs')
    writeWorksheet(dir, meta, v, template, read(path), read(join(root, 'data/metrics.json')))
    return
  }
  verifyLedger(template, read(path), v, meta)
  console.log(
    v.bvid,
    v.devices.length,
    '组',
    tests.reduce((n, r) => n + valueCount(r), 0),
    '个读数',
    evidence.length,
    '个出处组。结构、合并和校勘清单通过，未写入站点。',
  )
}
main().catch((e) => {
  console.error('校验失败', String(e.message).slice(0, 1300))
  process.exitCode = 1
})
