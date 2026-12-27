// Build an offline human-review aid. No media, absolute paths, credentials or HTML from the source are embedded.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
const read = (f) => JSON.parse(readFileSync(f, 'utf8').replace(/^\uFEFF/, ''))
const track = /^(?:whisper|clip-\d+-\d+|screen(?:-full|-line\d+)?(?:-italic)?(?:-\d+-\d+)?)\.json$/

function transcripts(dir, v) {
  const all = []
  const lo = v.collaboration?.start ?? 0,
    hi = v.collaboration?.end ?? v.duration
  for (const name of readdirSync(dir)
    .filter((f) => track.test(f))
    .sort()) {
    const data = read(join(dir, name))
    assert.equal(data.bvid, v.bvid, '字幕索引来自其他 BV 号 ' + name)
    assert(Array.isArray(data.segments), '字幕索引缺少 segments ' + name)
    const cues = []
    for (const { start, end, text } of data.segments) {
      assert(
        Number.isFinite(start) &&
          Number.isFinite(end) &&
          start >= 0 &&
          start < end &&
          end <= v.duration + 0.01 &&
          typeof text === 'string',
        '字幕时间或文字有误 ' + name,
      )
      if (start >= lo && end <= hi + 0.001) cues.push([start, end, text])
    }
    all.push({ name: name.slice(0, -5), kind: name.startsWith('screen') ? 'screen' : 'speech', cues })
  }
  return all
}
function candidates(v, metrics) {
  const list = []
  for (const d of v.devices) {
    const device = [d.brand, d.model, '#' + d.batch].join(' · ')
    function addNote(row, field, value, at, origin = 'video') {
      if (!value) return
      list.push({
        label: device + ' · ' + (field === '@note' ? '读数说明' : '器材说明') + ' · ' + value,
        origin,
        entry: {
          device: d.id,
          batch: d.batch,
          row,
          field,
          at,
          kind: origin === 'video' ? 'subtitle' : origin,
          value,
        },
      })
    }
    for (const [row, note] of d.notes.entries())
      addNote(row, '@deviceNote', note.text, note.at, note.origin)
    for (const [row, r] of d.measurements.entries()) {
      addNote(row, '@note', r.note, r.noteAt, r.noteOrigin)
      if (!['subtitle', 'pinned', 'description'].includes(r.kind)) continue
      const add = (field, value, name) => {
        if (value === null) return
        list.push({
          label: [
            d.brand,
            d.model,
            '#' + d.batch,
            r.label,
            ...Object.entries(r.conditions ?? {}).map(([k, t]) => k + ' ' + t),
            name,
          ].join(' · '),
          entry: { device: d.id, batch: d.batch, row, field, at: r.at, kind: r.kind, value },
        })
      }
      for (const [k, n] of Object.entries(r.values))
        add(k, n, metrics[k].name + ' ' + n + ' ' + metrics[k].unit)
      for (const [i, n] of (r.roi ?? []).entries())
        add('roi.' + (i + 1), n, '测点 ' + (i + 1) + ' = ' + n + ' ' + (r.roiUnit ?? 'LW/PH'))
      add('@label', r.label, '工况名')
      for (const [k, t] of Object.entries(r.conditions ?? {}))
        add('@condition.' + k, t, '测试条件 · ' + k)
    }
  }
  return list
}
export function writeWorksheet(dir, meta, v, template, record, metrics) {
  for (const k of ['bvid', 'revision', 'mode'])
    assert.equal(record[k], template[k], '核对清单版本不匹配，请先归档并重建清单')
  assert.equal(record.evidence.length, template.evidence.length, '核对清单条数不匹配')
  for (const [i, e] of template.evidence.entries()) {
    const saved = record.evidence[i]
    for (const k of ['at', 'origin', 'link', 'subjects'])
      assert.deepEqual(saved[k], e[k], '清单中的来源与候选不一致')
    assert.equal(typeof saved.checked, 'boolean', '核对标志无效')
  }
  const payload = {
    source: {
      title: v.title,
      date: v.date,
      duration: v.duration,
      uid: meta.uid,
      part: v.collaboration,
      description: meta.description || '',
      pin: meta.pin?.status ?? 'unchecked',
      pinText:
        meta.pin?.status === 'author' && String(meta.pin.uid) === '228311343' ? meta.pin.text : '',
    },
    tracks: transcripts(dir, v),
    choices: candidates(v, metrics),
    record,
  }
  const serialized = JSON.stringify(payload)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
  const src = readFileSync(new URL('../assets/worksheet.html', import.meta.url), 'utf8')
  const path = join(dir, 'worksheet.html')
  writeFileSync(
    path,
    src.replace('__WORKSHEET__', () => serialized),
    { flag: 'wx' },
  )
  console.log('已生成离线核对页', path, '，未写回清单。请逐组人工回看。')
}
