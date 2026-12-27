import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import {
  byMetric,
  catalog,
  combine,
  csv,
  selectRun,
  sourceURL,
  readingSource,
  readingURL,
  pinAt,
  timestamp,
  validate,
  valueCount,
  metricIds,
  highlights,
  searchItem,
  searchVideo,
} from '../src/library.ts'
import { metrics, formatValue } from '../src/metrics.ts'
import { blank, extractVideo, measurement, sourceSecond } from '../src/components/entryHelpers.ts'
import { type Video } from '../src/schema.ts'
const root = 'data/videos/'
const all = combine(
  readdirSync(root)
    .filter((x) => x.endsWith('.json'))
    .map((p) => JSON.parse(readFileSync(root + p, 'utf8'))),
)
const items = catalog(all)
test('entry times resolve to whole seconds on the selected Bilibili upload only', () => {
  const bv = 'BV1cj411x7hK'
  for (const [s, n] of [
    ['0', 0],
    ['08:33', 513],
    ['8：33', 513],
    ['01:03:05', 3785],
    ['63:05', 3785],
    ['https://m.bilibili.com/video/' + bv + '?p=1&t=513#reply1234', 513],
  ] as const) {
    assert.equal(sourceSecond(s, bv), n)
  }
  const link = 'https://www.bilibili.com/video/' + bv + '/'
  for (const value of [
    '',
    '1.2',
    '-1',
    '+2',
    '01:2',
    '10:60',
    '1:60:00',
    '1:04:03:02',
    '0xA',
    '1e3',
    link,
    link + '?t=1.5',
    link + '?p=2&t=50',
    link + '?t=2&t=3',
    'https://example.org/video/' + bv + '?t=513',
  ]) {
    assert.throws(() => sourceSecond(value, bv))
  }
  assert.throws(() => sourceSecond(link + '?t=513', 'BV1Az4y1773t'), /BV/)
  assert.deepEqual(extractVideo(link + '?t=513'), { bvid: bv, at: '513' })
  const line = {
    ...blank('camera'),
    label: '5.4K 17:9',
    metric: 'readout',
    at: '08:33',
    raw: '28.25',
    note: 'Premista',
    noteAt: link + '?t=512',
  }
  const r = measurement(line, bv)
  assert.equal(r.at, 513)
  assert.equal(r.noteAt, 512)
  assert.equal(measurement({ ...line, noteAt: '' }, bv).noteAt, 513)
  assert.throws(
    () => measurement({ ...line, noteAt: link.replace(bv, 'BV1Az4y1773t') + '?t=513' }, bv),
    /BV/,
  )
})
test('third-stop entry preserves exact fractions, signs and source decimals', () => {
  const get = (raw: string, metric = 'pullplus') =>
    measurement({ ...blank('camera'), at: '07:59', label: '高光', metric, raw }, 'BV1cj411x7hK').values[
      metric
    ]
  for (const s of ['8 2/3', '+8 2/3', '8又2/3', '8 又 2/3', '8⅔', '8 ⅔']) assert.equal(get(s), 26 / 3)
  assert.equal(get('−1/3', 'pullminus'), -1 / 3)
  assert.equal(get('−8⅓', 'pullminus'), -25 / 3)
  assert.equal(get('1/3', 'snr1'), 1 / 3)
  assert.equal(get('+8.667'), 8.667)
  assert.equal(get('−0.000306', 'smia'), -0.000306)
  for (const s of ['3/3', '8 2/4', '8/0', '82/3', '8 2/3EV', '0xA', 'Infinity', '1.1.2'])
    assert.throws(() => get(s))
  assert.throws(() => get('8 2/3', 'readout'))
})
test('exact third-stops retain the source fraction without converting nearby decimals or other units', () => {
  assert.equal(formatValue(1 / 3, 'EV'), '1/3')
  assert.equal(formatValue(-7 / 3, '档'), '−2 1/3')
  assert.equal(formatValue(8.667, 'EV'), '8.667')
  assert.equal(formatValue(1 / 3, 's'), '0.3333333')
  const v = all.find((v) => v.bvid === 'BV1Bp4y1m7wy')!
  const x = v.devices.find((d) => d.id === 'red-v-raptor-x')!.measurements.find((m) => m.at === 479)!
  assert.equal(formatValue(x.values.pullplus, metrics.pullplus.unit), '8 2/3')
  assert.equal(x.kind, 'subtitle')
  assert.equal(sourceURL(v, x.at), 'https://www.bilibili.com/video/BV1Bp4y1m7wy/?t=479')
})
test('peak wavelength keeps the two approximate tube readings distinct from the Omnibar result', () => {
  const v = all.find((v) => v.bvid === 'BV1sf5g6CEcY')!
  const tubes = v.devices.flatMap((d) =>
    d.measurements
      .filter((x) => x.values.wave != null || x.values.waveapprox != null)
      .map((x) => [d.id, x.label, x.kind, x.at, x.values]),
  )
  assert.deepEqual(tubes, [
    ['arri-omnibar', '3200 K', 'subtitle', 548, { wave: 633 }],
    ['astera-titan-tube', '3200 K', 'subtitle', 552, { waveapprox: 640 }],
    ['aputure-infinibar', '3200 K', 'subtitle', 552, { waveapprox: 640 }],
  ])
  assert.equal(metrics.waveapprox.unit, 'nm')
  assert.match(metrics.waveapprox.short, /约/)
})
test('V-RAPTOR XE separates low-light delivery, highlight range and shadow criteria', () => {
  const v = all.find((v) => v.bvid === 'BV1CNKD6YEJu')!
  const rows = v.devices.find((d) => d.id === 'red-v-raptor-xe')!.measurements
  const shadow = rows.filter((r) => r.values.pullminus != null)
  assert.deepEqual(
    shadow.map((r) => [r.at, r.noteAt, r.values.pullminus, r.conditions?.['拉回表现']]),
    [
      [615, 617, -4, '足够纯净'],
      [619, 626, -6, '细节可辨'],
    ],
  )
  const iso = rows.filter((r) => r.values.usableiso != null)
  assert.deepEqual(
    iso.map((r) => [r.at, r.noteAt, r.values.usableiso, r.conditions?.['交付']]),
    [
      [640, 639, 3200, undefined],
      [644, 646, 6400, '4K'],
    ],
  )
  const highlights = rows.find((r) => r.at === 669)!
  assert.equal(highlights.conditions?.['ISO'], '1600、3200')
  assert.deepEqual(highlights.values, { highlightmin: 6, highlightmax: 7 })
  assert.equal(highlights.noteAt, 673)
})
test('FX30 709 reports with equal SNR readings retain separate charts and post-processing', () => {
  const v = all.find((v) => v.bvid === 'BV1PG411L7Je')!
  const rows = v.devices.find((d) => d.id === 'sony-fx30')!.measurements
  assert.deepEqual(
    rows
      .filter((r) => [141, 162, 168].includes(r.at))
      .map(({ at, conditions: c, values: m }) => [
        at,
        c?.['计算基准'],
        c?.['后期处理'],
        m.snr1,
        m.snr2,
        m.slope,
        m.drhigh,
      ]),
    [
      [141, '709', undefined, 12.6, 11.7, 13.4, 8.12],
      [162, '709', 'LUT 还原', 12.6, 11.7, 13, 8.22],
      [168, '709', '手动还原', 12.8, 11.5, 15.3, 8.39],
    ],
  )
})
test('motion charts retain the credited test segment, distinct frame rates and separate samples', () => {
  const v = all.find((v) => v.bvid === 'BV1PG411L7Je')!
  const tests = v.devices.flatMap((d) =>
    d.measurements
      .filter((m) => m.values.readout != null)
      .map((m) => [d.id, m.at, m.conditions?.['帧率'], m.values.readout, m.noteAt]),
  )
  assert.deepEqual(tests, [
    ['sony-fx30', 719, '25p', 15.11, 629],
    ['sony-fx30', 722, '50p', 14.44, 629],
    ['sony-fx30', 726, '100p', 7.97, 629],
    ['sony-fx3', 638, '25p', 8.8, 629],
    ['sony-fx3', 642, '100p', 7.8, 629],
    ['canon-c70', 697, '25p', 15.6, 629],
    ['canon-c70', 699, '100p', 7.7, 629],
    ['sony-a6600', 661, '25p', 38.4, 629],
    ['sony-a7-iv', 766, '25p', 26.8, undefined],
  ])
})
test('Orbiter light engine measurements stay separate from input power and retain their own temperatures', () => {
  const src = all.find((v) => v.bvid === 'BV1dK411671P')!
  const lamp = src.devices.find((d) => d.id === 'arri-orbiter')!
  const readings = lamp.measurements.filter((m) => m.values.enginepower != null)
  assert.deepEqual(
    readings.map((m) => [m.at, m.values]),
    [
      [134, { enginepower: 329, ledtemp: 34 }],
      [135, { enginepower: 329, boardtemp: 40 }],
      [136, { enginepower: 330, optictemp: 25 }],
      [137, { enginepower: 331, optictemp: 25 }],
      [138, { enginepower: 331, cputemp: 50 }],
    ],
  )
  assert.ok(readings.every((m) => m.conditions?.['面板提示'] === '直流输入电压低'))
  assert.equal(readings[0].noteAt, 136)
})
test('adjacent dynamic range charts stay distinct when noise reduction is unstated', () => {
  for (const [bv, at, expected] of [
    ['BV1cj411x7hK', 731, [14.5, 13.3, 16.3, 6.11, 11.8]],
    ['BV17u4y1Z75L', 318, [15.2, 13.5, 16.7, 7.49, 11.3]],
    ['BV1L64y1V7sE', 184, [15.4, 14.3, 16.7, 9.98, 12.7]],
  ] as const) {
    const v = all.find((v) => v.bvid === bv)!
    const test = v.devices
      .flatMap((d) => d.measurements)
      .find((m) => m.at === at && m.values.snr2 != null)!
    assert.deepEqual(
      ['snr1', 'snr2', 'slope', 'drhigh', 'drmedhigh'].map((key) => test.values[key]),
      expected,
    )
    assert.equal(test.conditions?.['降噪'], undefined)
  }
})
test('eSFR footer readings preserve signs, separate samples, and share the correct aperture frame', () => {
  const select = (id: string, metric: string) =>
    byMetric(
      items.find((r) => r.id === id)!,
      metric,
    )
  const t = select('nisi-t1-prime-50', 'asymx')
  assert.deepEqual(
    t.map((r) => [r.label, r.at, r.values.asymx, r.values.asymy]),
    [
      ['T1', 624, -11.3, -2.2],
      ['T1.4', 629, -11.5, -5.9],
      ['T2', 634, -9, -8.1],
      ['T2.8', 639, -11.5, -3.8],
      ['T4', 644, -11.1, -1.3],
      ['T5.6', 649, -10.6, 0.7],
    ],
  )
  assert.equal(
    select('dallmeyer-septac-silver', 'asymy').find((r) => r.label === 'F4')!.values.asymy,
    6540.4,
  )
  assert.deepEqual(
    select('canon-r6-iii', 'asymx').map((t) => [t.at, t.values.mtf50, t.values.asymx, t.values.asymy]),
    [
      [1034, 1601, -0.8, -0.1],
      [1034, 776.7, -0.2, -0.6],
    ],
  )
  const a = items.find((i) => i.id === 'viltrox-evo-35')!
  assert.deepEqual(
    a.runs.flatMap((r) =>
      byMetric(r, 'asymx')
        .filter((t) => t.label === 'F1.8')
        .map((t) => [t.at, t.values.asymx]),
    ),
    [
      [167, -2.1],
      [397, -8.7],
    ],
  )
  assert.equal(select('atlas-mercury-36', 'asymx').length, 0)
})
test('XT52 inverse-square predictions are source notes only, outside the lux series', () => {
  const run = selectRun(
    items.find((d) => d.id === 'aputure-storm-xt52')!,
    'BV1ND7bzXEyM-1',
  )
  const probes = byMetric(run, 'lux').filter((t) => t.at === 1268 && t.label === '20 m')
  assert.equal(probes.length, 2)
  for (const [attachment, value, expected, at] of [
    ['Parallel Beam 70', 9300, 7750, 1264],
    ['菲涅尔', 3940, 4110, 1267],
  ] as const) {
    const r = probes.find((r) => r.conditions?.附件 === attachment)!
    assert.deepEqual(r.values, { lux: value })
    assert.ok(r.note?.includes(String(expected)))
    assert.equal(r.noteAt, at)
  }
})
test('STORM CS32 optical simulations keep the metered CCT and the target separate', () => {
  const cs = selectRun(
    items.find((d) => d.id === 'aputure-storm-cs32')!,
    'BV1Pvba66E5G-1',
  )
  const results = byMetric(cs, 'ciex')
  assert.equal(results.length, 2)
  for (const r of results) {
    assert.equal(r.at, 550)
    assert.equal(r.conditions?.['SSI 参照'], 'T')
  }
  assert.deepEqual(results.find((t) => t.label.includes('xy'))?.values, {
    cct: 2983,
    duv: -0.0016,
    ciex: 0.4359,
    ciey: 0.3998,
    ssi: 94,
  })
  assert.deepEqual(results.find((t) => t.label.includes('3200'))?.values, {
    cct: 3180,
    duv: -0.0011,
    ciex: 0.4232,
    ciey: 0.3962,
    ssi: 92,
  })
})
test('crop mode, repeat ISO trials and alternate NRAW quality remain distinct', () => {
  const get = (id: string, bvid: string) =>
    selectRun(
      items.find((d) => d.id === id)!,
      bvid + '-1',
    )
  const sony = byMetric(get('sony-a7-v', 'BV1o8qpBDEro'), 'readout')
  for (const [at, format, v] of [
    [64, '全画幅', 14.51],
    [704, 'S35', 13.95],
  ] as const) {
    const t = sony.find((t) => t.at === at && t.conditions?.画幅 === format)!
    assert.equal(t.conditions?.帧率, '25p')
    assert.equal(t.values.readout, v)
  }
  const canon = byMetric(get('canon-r6-iii', 'BV1ceUdBEEre'), 'snr2')
  for (const [sec, s1, s2] of [
    [74, 11.6, 10.3],
    [885, 11.7, 10.4],
  ]) {
    const t = canon.find((t) => t.at === sec && t.conditions?.ISO === '800')!
    assert.equal(t.values.snr1, s1)
    assert.equal(t.values.snr2, s2)
  }
  const nikon = byMetric(get('nikon-z8', 'BV1Pj411Q7Q4'), 'slope').find(
    (t) => t.conditions?.视频品质 === '标准品质',
  )!
  assert.equal(nikon.at, 581)
  assert.deepEqual(nikon.values, { snr1: 12.9, snr2: 10.4, slope: 14.4, drhigh: 3.83, drmedhigh: 8.12 })
})
test('α9 III four-ROI means remain separate from the chosen central point at each ISO', () => {
  const sony = selectRun(
    items.find((d) => d.id === 'sony-a9-iii')!,
    'BV1Lb4y1N7Lt-1',
  )
  for (const [at, iso, m50, m20, region, chart] of [
    [548, '2000', 1581, 2125, [1591, 1582, 1587, 1565], 1591],
    [552, '5000', 1564, 2120, [1554, 1571, 1575, 1557], 1575],
    [558, '6400', 1564, 2097, [1554, 1566, 1558, 1578], 1578],
  ] as const) {
    const t = byMetric(sony, 'mtf50').find((t) => t.at === at)!
    assert.equal(t.conditions?.ISO ?? t.conditions?.['基准 ISO'], iso)
    assert.deepEqual(t.values, { mtf50: m50, mtf20res: m20, caarea: 0 })
    assert.deepEqual(
      t.roi?.filter((v) => v != null),
      region,
    )
    assert.deepEqual(t.roi?.slice(28, 32), region)
    const point = byMetric(sony, 'esfrcenterraw').find(
      (t) => (t.conditions?.ISO ?? t.conditions?.['基准 ISO']) === iso,
    )!
    assert.equal(point.at, 562)
    assert.equal(point.values.esfrcenterraw, chart)
  }
})
test('short inserts retain lens distortion, resolution maps and the unexpanded EI reading', () => {
  function read(id: string, key: string, second: number) {
    return selectRun(
      items.find((d) => d.id === id)!,
      key + '-1',
    ).tests.find((t) => t.at === second)!
  }
  const lens = (id: string) => read(id, 'BV11ysBzPEo6', 498)
  assert.deepEqual(lens('viltrox-evo-85').values, {
    smia: 0.705,
    dist3: -0.01208,
    dist51: -0.03239,
    dist52: 0.0176,
    atan: -0.0195,
  })
  assert.deepEqual(lens('viltrox-af-85-ii-fe').values, {
    smia: 1.61,
    dist3: -0.02375,
    dist51: -0.03598,
    dist52: 0.0102,
    atan: -0.0276,
  })
  for (const [t, focus, point] of [
    [1289, '70 mm', 2563],
    [1304, '200 mm', 2417],
  ] as const) {
    const d = read('sony-fe-70-200-f4-macro-g-ii', 'BV1Az4y1773t', t)
    assert.equal(d.roi?.[31], point)
    assert.equal(d.conditions?.焦距, focus)
    if (t === 1304) assert.equal(d.values.mtf50, undefined)
  }
  const z8 = read('nikon-z8', 'BV1Pj411Q7Q4', 558)
  assert.equal(z8.roi?.[28], 1948)
  assert.equal(z8.values.mtf20res, 2838)
  const rig = read('dji-ronin-4d-8k', 'BV1L64y1V7sE', 204)
  assert.equal(rig.conditions?.EI, '800')
  assert.equal(rig.conditions?.拓展动态范围, '关')
  assert.deepEqual(rig.values, { snr2: 12.5, snr1: 13.6, slope: 15.1, drhigh: 8.66, drmedhigh: 11 })
})
test('the two iPhone modules were measured again in the author pin, separately from 1×', () => {
  const phone = items.find((i) => i.id === 'apple-iphone-15-pro-max')!
  const id = 'BV1HM411X7sE'
  const { source, tests } = selectRun(phone, id + '-2')
  const reply = '205906918368'
  const url = 'https://www.bilibili.com/video/BV1HM411X7sE/?t=617#reply' + reply
  assert.deepEqual(
    tests.map((t) => [t.label, t.values.snrpeakiso, readingURL(t)]),
    [
      ['超广角模组', 800, url],
      ['长焦模组', 800, url],
    ],
  )
  assert.equal(pinAt(source, 617), reply)
  assert.equal(pinAt(tests, 617), reply)
  assert.equal(pinAt(tests, 135), undefined)
  assert.equal(pinAt([...tests, { ...tests[0], kind: 'chart' }], 617), undefined)
  assert.equal(pinAt([...tests, { ...tests[0], rpid: '112' }], 617), undefined)
  assert.equal(
    selectRun(phone, id + '-1').tests.some((t) => 'snrpeakiso' in t.values),
    false,
  )
  assert.equal(phone.tests.filter((t) => 'snrpeakiso' in t.values).length, 2)
  assert.ok(phone.tests.some((t) => t.label.includes('1×') && t.values.snr2 === 14.8))
  assert.equal(csv([selectRun(phone, id + '-2')]).split(url).length - 1, 6)
  const list = filterClips(sourceClips(source), '超广角 ISO800 置顶')
  assert.equal(list.length, 1)
  assert.equal(list[0].entries.length, 1)
  assert.equal(list[0].at, 617)
})
test('Z6III high frame rate charts retain channel, seconds and sixty raw points per rate', () => {
  const d = selectRun(
    items.find((d) => d.id === 'nikon-z6-iii')!,
    'BV1SE421N7Kt-1',
  )
  assert.deepEqual(
    d.tests
      .filter((t) => t.roi)
      .map((t) => [
        t.at,
        t.conditions?.帧率,
        t.conditions?.通道,
        t.roiUnit,
        t.roi!.filter((x) => x !== null).length,
        t.roi!.slice(28, 32),
      ]),
    [
      [904, '240p', 'L', '图示值', 60, [541, 672, 678, 537]],
      [907, '100p', 'Y', '图示值', 60, [613, 835, 851, 598]],
      [910, '50p', 'Y', '图示值', 60, [618, 835, 837, 599]],
    ],
  )
  const r = selectRun(
    items.find((d) => d.id === 'canon-r6-ii')!,
    'BV1TT411m7uE-1',
  )
  const test = r.tests.find((t) => t.at === 456)!
  assert.equal(test.conditions?.计算基准, '709')
  assert.equal(test.values.snr2, 10.5)
  assert.equal(test.values.slope, 13.4)
})
test('source notes accept only Bilibili ID anchors and retain the video position in all exports', () => {
  const d = items.find((i) => i.id === 'canon-c400')!
  const run = selectRun(d, 'BV1gb421p7kA-1')
  const t = run.tests.find((t) => t.at === 540)!
  assert.equal(t.noteOrigin, 'pinned')
  assert.equal(readingURL(t), 'https://www.bilibili.com/video/BV1gb421p7kA/?t=540')
  assert.equal(readingSource(t).reply, undefined)
  const pinAsSource = { ...t, kind: 'pinned' as const }
  assert.equal(
    readingURL(pinAsSource),
    'https://www.bilibili.com/video/BV1gb421p7kA/?t=540#reply226755476576',
  )
  assert.match(csv([{ ...run, tests: [pinAsSource] }]), /t=540#reply226755476576/)
  assert.equal(
    sourceURL(t.source, t.noteAt!, t.rpid),
    'https://www.bilibili.com/video/BV1gb421p7kA/?t=514#reply226755476576',
  )
  assert.match(csv([run]), /t=540.*反射式测光.*作者置顶评论.*t=514.*t=514#reply226755476576/)
  const clone = structuredClone(t.source)
  const row = clone.devices[0].measurements.find((m) => m.at === 540)!
  for (const value of [undefined, '', '-3', 'https://example.org', '0123', '1#?t=3']) {
    row.rpid = value
    assert.throws(() => validate(clone))
  }
  assert.throws(() => sourceURL(t.source, t.at, '1&extra'))
  delete row.rpid
  row.noteOrigin = 'description'
  assert.equal(
    validate(clone).devices[0].measurements.find((x) => x.at === 540)?.noteOrigin,
    'description',
  )
})
test('the production inventory has no private review text or lesson-only entries', () => {
  assert.ok(all.every((v) => v.devices.length > 0 && !v.excluded))
  assert.ok(Object.values(metrics).every((m) => !('detail' in m)))
  for (const v of all) {
    for (const d of v.devices) {
      if (d.summary) assert.ok(d.summaryAt?.length)
      for (const m of d.measurements) if (m.note) assert.ok(Number.isInteger(m.noteAt))
      const publicText = [
        d.batchName,
        d.summary,
        ...d.notes.map((n) => n.text),
        ...d.measurements.flatMap((t) => [t.label, ...Object.values(t.conditions ?? {}), t.note]),
      ].join('\n')
      assert.doesNotMatch(
        publicText,
        /勘误|口误|误标|标错|存疑|核对文件|未作为|暂不参与|无法确认|与文件名不符|不作交集|更正图|按原图保留|未将.+录入|可能有误/,
      )
    }
  }
})
test('the Sidus dimming test keeps raw channel bounds separate from percentage or lux', () => {
  const item = items.find((i) => i.id === 'aputure-600c-pro-ii')!
  const t = byMetric(item, 'fineonsetmin')[0]
  assert.equal(t.source.bvid, 'BV17GH5emEAG')
  assert.deepEqual(t.values, { fineonsetmin: 20, fineonsetmax: 30 })
  assert.equal(t.at, 833)
  assert.equal(t.noteAt, 837)
  assert.equal(t.conditions?.['通道'], 'INT Fine')
  assert.equal(metrics.fineonsetmin.unit, '')
  assert.ok(byMetric(item, 'reflector').length)
  assert.match(csv([item]), /INT Fine.*"20".*t=833.*t=837/)
})
test('display calibration, camera performance and incomplete chart rows stay distinct', () => {
  const phone = items.find((d) => d.id === 'apple-iphone-15-pro-max')!
  const run = selectRun(phone, 'BV1mH4y167cY-1')
  assert.equal(valueCount(run), 235)
  assert.equal(byMetric(run, 'snr2').length, 0)
  assert.ok(byMetric(phone, 'snr2').length)
  assert.deepEqual(
    byMetric(phone, 'displayrec').map((t) => [t.at, t.values.displayrec]),
    [
      [306, 105.651],
      [345, 98.5159],
    ],
  )
  assert.equal(byMetric(run, 'displayx').length, 40)
  assert.equal(byMetric(run, 'displayy').length, 30)
  assert.equal(byMetric(phone, 'deavglt')[0].kind, 'voice')
  assert.match(csv([run]), /平均 ΔE 2000 严格上限.*t=360/)
})
const fixture = (
  id: string,
  day: string,
  values: Record<string, number>,
  at = 30,
  batch = 1,
  conditions: Record<string, string> = { ISO: '800', fps: '25' },
) =>
  validate({
    bvid: 'BV' + id.padEnd(10, '1'),
    title: 'test',
    category: 'camera',
    date: day,
    duration: 100,
    devices: [
      {
        id: 'test',
        model: 'MODEL',
        brand: 'ABC',
        category: 'camera',
        type: 'Camera',
        summary: 'example',
        summaryAt: [at],
        batch,
        measurements: [{ at, label: '4K', conditions, values }],
      },
    ],
  })
test('all source timestamps and assets are valid', () => {
  assert.ok(items.length >= 4)
  assert.equal(new Set(items.map((r) => r.category)).size, 4)
  for (const d of items) {
    assert.ok(valueCount(d) > 0)
    if (metricIds(d).length) assert.ok(highlights(d).length > 0)
    else {
      assert.ok(
        resolutionMaps(d.tests).some((row) => row.points.some(Boolean)),
        d.id,
      )
      assert.deepEqual(highlights(d), [])
    }
    for (const r of d.runs) {
      if (r.cover !== undefined)
        assert.ok(existsSync('public/stills/' + d.id + '-' + r.source.bvid + '.webp'))
      for (const t of [...r.tests, ...r.remarks]) {
        const url = new URL(sourceURL(t.source, t.at))
        assert.equal(url.hostname, 'www.bilibili.com')
        assert.equal(url.pathname, '/video/' + t.source.bvid + '/')
        assert.equal(url.search, '?t=' + t.at)
        assert.ok(t.at >= 0 && t.at < t.source.duration)
      }
      for (const k of metricIds(r)) assert.ok(metrics[k].name)
    }
  }
})
test('per-field latest retains provenance, zero and distinct modes', () => {
  const old = fixture('old', '2025-01-01', { snr1: 14, snr2: 12 }, 17)
  const next = fixture('new', '2026-01-01', { snr2: 0 }, 72, 1, { fps: '25', ISO: '800' })
  const other = fixture('other', '2026-03-01', { snr1: 12 }, 31, 1, { ISO: '6400', fps: '25' })
  const d = catalog(combine([old, other, next]))[0]
  assert.equal(d.runs.length, 3)
  const s1 = byMetric(d, 'snr1')
  assert.deepEqual(
    s1.map((t) => t.values.snr1),
    [12, 14],
  )
  assert.equal(s1[1].source.bvid, old.bvid)
  assert.equal(s1[1].date, '2025-01-01')
  assert.equal(s1[1].at, 17)
  assert.deepEqual(
    byMetric(d, 'snr2').map((t) => t.values.snr2),
    [0],
  )
  assert.equal(byMetric(d, 'snr2')[0].source.bvid, next.bvid)
  assert.equal(byMetric(selectRun(d, next.bvid + '-1'), 'snr1').length, 0)
  assert.equal(byMetric(selectRun(d, old.bvid + '-1'), 'snr2')[0].values.snr2, 12)
  assert.match(csv([d]), /old1111111\/\?t=17/)
  assert.match(csv([d]), /new1111111\/\?t=72/)
})
test('same video may contain multiple samples, ties ordered by batch', () => {
  const a = fixture('same', '2026-01-01', { snr2: 10, snr1: 12 })
  const b = fixture('same', '2026-01-01', { snr2: 11 }, 35, 2)
  const d = catalog(combine([b, a]))[0]
  assert.equal(d.runs.length, 2)
  assert.equal(byMetric(d, 'snr2')[0].values.snr2, 11)
  assert.equal(byMetric(d, 'snr1')[0].values.snr1, 12)
  assert.throws(() => combine([a, a]))
})
test('use the measurement date when known, otherwise publication', () => {
  const a = fixture('a', '2025-03-01', { snr2: 10 })
  const b = fixture('b', '2026-01-01', { snr2: 11 })
  b.devices[0].measuredOn = '2024-01-01'
  assert.equal(catalog([a, b])[0].tests[0].values.snr2, 10)
})
test('bad seconds, unregistered units and duplicate fields are refused', () => {
  for (const at of [NaN, -1, 1.5, 100, 101])
    assert.throws(() => fixture('bad', '2025-01-01', { snr2: 12 }, at))
  assert.throws(() => fixture('bad', '2025-01-01', { other: 12 }))
  assert.throws(() => fixture('bad', '2025-01-01', { snr2: NaN }))
  assert.equal(timestamp(538), '08:58')
})
test('known frame readings use distinct timestamps', () => {
  const d = items.find((i) => i.id === 'sigma-fp2')!
  const v = all.find((v) => v.bvid === 'BV1UcUCz3EMc') as Video
  const r = selectRun(d, v.bvid + '-1')
  assert.equal(byMetric(r, 'readout')[0].values.readout, 11.36)
  assert.deepEqual(
    byMetric(r, 'snr2').map((t) => [t.values.snr2, t.at]),
    [
      [12.6, 325],
      [12.5, 325],
      [11.1, 406],
    ],
  )
  const map = items.find((i) => i.id === 'nisi-t1-prime-50')!
  assert.equal(map.tests.filter((t) => t.roi).length, 6)
  assert.equal(map.tests[0].roi?.[28], 1420)
})

import { sweeps } from '../src/sweep.ts'
import { measurementsByCondition } from '../src/library.ts'
test('table coalesces compatible fields and retains the source of each cell', () => {
  const aa = fixture('first', '2025-01-01', { snr2: 12, snr1: 14 }, 21)
  const bb = fixture('next', '2026-01-01', { snr2: 13 }, 65)
  const d = catalog(combine([aa, bb]))[0]
  const rows = measurementsByCondition(d.tests, ['snr1', 'snr2'])
  assert.equal(rows.length, 1)
  assert.equal(rows[0].fields.snr1.at, 21)
  assert.equal(rows[0].fields.snr2.at, 65)
  assert.equal(rows[0].fields.snr2.source.bvid, bb.bvid)
})
test('curve points are ordered and separated by accessory, mode and batch', () => {
  const d = items.find((i) => i.id === 'arri-omnibar')!
  const ss = sweeps(byMetric(d, 'lux'))
  assert.equal(ss.length, 1)
  assert.equal(ss[0].list.length, 5)
  for (const line of ss[0].list) {
    assert.equal(new Set(line.points.map((p) => p.test.conditions?.['附件'])).size, 1)
    assert.equal(line.points.at(-1)!.n, 20000)
  }
  const lens = sweeps(
    byMetric(
      items.find((i) => i.id === 'nisi-t1-prime-50')!,
      'mtf50',
    ),
  )
  assert.deepEqual(
    lens[0].ticks.map((x) => x[0]),
    [1, 1.4, 2, 2.8, 4, 5.6],
  )
})

test('find items and videos by aliases, conditions and measurement name', () => {
  const v = all.find((v) => v.bvid === 'BV1C31LBFEn4')!
  const d = items.find((i) => i.id === 'aputure-storm-xt52')!
  for (const q of ['PB70 XT52', '平行光 光流板 5m', 'parallel-beam70 反射照度', '爱图仕 80m']) {
    assert.ok(searchItem(d, q))
    assert.ok(searchVideo(v, q))
  }
  assert.equal(searchItem(d, '从未测量的型号'), false)
  assert.equal(searchVideo(v, '未出现过的指标'), false)
  const oppo = items.find((d) => d.id === 'oppo-find-x10-pro-max')!
  assert.ok(searchItem(oppo, 'o-log2 3x SNR2'))
})

import {
  mapComparisons,
  resolutionMaps,
  parseRegion,
  regionDirections,
  regionReading,
  mapLabels,
} from '../src/regions.ts'
test('each sparse resolution reading inherits independently and exports its own source', () => {
  const old = fixture('oldMap', '2025-03-02', { mtf50: 1500 }, 10)
  old.devices[0].measurements[0].roi = Array(60).fill(1083)
  const next = fixture('newMap', '2026-04-02', { mtf50: 1460 }, 15)
  const t = next.devices[0].measurements[0]
  t.values = {}
  t.roi = parseRegion('29=0 31=2050')
  const d = catalog(combine([next, old]))[0]
  assert.equal(valueCount(d), 61)
  assert.equal(valueCount(d.runs[0]), 2)
  const map = resolutionMaps(d.tests)[0]
  assert.equal(map.points[28]?.value, 0)
  assert.equal(map.points[28]?.test.at, 15)
  assert.equal(map.points[29]?.value, 1083)
  assert.equal(map.points[29]?.test.at, 10)
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => regionReading(map, 7, i)?.value),
    [0, 1083, 2050, 1083],
  )
  const subset = resolutionMaps(d.runs[0].tests)
  assert.deepEqual(regionDirections(subset, 'left'), { enabled: [true, false, true, false], current: 0 })
  assert.equal(regionDirections(subset, 'right').current, 2)
  assert.equal(regionDirections(subset, 'wrong').current, 0)
  assert.equal(regionReading(subset[0], 7, 1), null)
  const rows = csv([d]).split('\r\n')
  assert.equal(rows.length, 62)
  assert.equal(rows.filter((r) => r.includes('newMap')).length, 2)
  assert.throws(() => parseRegion('61=1234'))
  assert.throws(() => parseRegion('1=0 1=25'))
  assert.throws(() => parseRegion('1 2 3'))
  assert.throws(() => validate({ ...next, devices: [{ ...next.devices[0], measurements: [t, t] }] }))
  assert.throws(() =>
    validate({ ...next, devices: [{ ...next.devices[0], measurements: [{ ...t, roi: undefined }] }] }),
  )
})

import { historyPair } from '../src/library.ts'
import { comparisonView, comparisonHref, columnLabel, historyHref } from '../src/compareView.ts'
test('separate Viltrox A and B samples retain 60 points each and merge per field', () => {
  const item = items.find((i) => i.id === 'viltrox-evo-35')!
  const params = new URLSearchParams(historyHref(item).split('?')[1])
  const { runs, linked, invalid } = comparisonView(params, items, [])
  assert.ok(linked && !invalid)
  assert.deepEqual(
    runs.map((r) => r.batchName),
    ['样本 A', '样本 B'],
  )
  assert.deepEqual(
    runs.map((r) => r.tests[0].roi?.length),
    [60, 60],
  )
  assert.deepEqual(
    runs.map((r) => r.tests[0].roi?.[28]),
    [3247, 1713],
  )
  assert.deepEqual(
    byMetric(item, 'mtf50').map((t) => t.values.mtf50),
    [2384, 2484, 3206, 3285],
  )
  assert.equal(byMetric(item, 'mtf20res')[0].at, 397)
  assert.equal(byMetric(item, 'mtf20res')[0].values.mtf20res, 4312)
  assert.ok(columnLabel(runs, 1).endsWith('样本 B'))
  assert.equal(comparisonHref(params, runs), historyHref(item))
})
test('a missing or foreign comparison never substitutes unrelated saved equipment', () => {
  for (const query of [
    'items=missing',
    'items=sony-fx3,sony-fx3',
    'history=no-such-model',
    'items=sony-fx3&run0=BV1sJdhBKEmX-2',
  ]) {
    const selection = comparisonView(new URLSearchParams(query), items, items.slice(0, 3))
    assert.ok(selection.invalid)
    assert.ok(selection.entries.length < 3)
  }
})
test('repeat appearances of a source chart retain both seconds without becoming new tests', () => {
  for (const [id, copy, source, at, original, n] of [
    ['sony-fx30', 'BV1Az4y1773t', 'BV1PG411L7Je', 280, 90, 1],
    ['aputure-storm-xt52', 'BV1C31LBFEn4', 'BV1ND7bzXEyM', 210, 676, 12],
    ['godox-mg1200bi', 'BV1C31LBFEn4', 'BV1SZpqeMEez', 218, 898, 5],
    ['aputure-storm-1200x', 'BV1yz6YBKEZg', 'BV18eznYUEyg', 102, 650, 1],
  ] as const) {
    const d = items.find((i) => i.id === id)!
    const repeated = d.runs.find((r) => r.source.bvid === copy && r.reprint)!
    assert.equal(repeated.tests.length, n)
    assert.ok(
      repeated.tests.every(
        (t) => t.at === at && t.original?.bvid === source && t.original.at === original,
      ),
    )
    assert.ok(!d.tests.some((t) => t.original))
  }
})
test('Pocket 4P high and medium-high values keep the same chart and setting', () => {
  const d = items.find((i) => i.id === 'dji-pocket-4p')!
  assert.equal(byMetric(d, 'drhigh').length, 27)
  const t = byMetric(d, 'drmedhigh').find((x) => x.label === 'ISO 1600' && x.at === 246)!
  assert.deepEqual(
    [t.values.drhigh, t.values.drmedhigh, t.values.snr2, t.values.snr1],
    [11.2, 13.2, 16.5, 17.4],
  )
})
test('same video samples are distinct and latest values retain the later citation', () => {
  const device = items.find((i) => i.id === 'xiaomi-14-ultra')!
  const pair = historyPair(device)
  assert.deepEqual(
    pair.map((r) => r.batchName),
    ['品控复测 · 新样机', '品控复测 · 旧样机'],
  )
  const standard = byMetric(device, 'center').find(
    (t) => t.label === '1× · 默认模式' && t.conditions?.['照度'] === '1000 lx',
  )!
  assert.equal(standard.values.center, 2577.2)
  assert.equal(standard.at, 211)
  assert.equal(standard.runKey, 'BV1jE421G7dj-2')
  assert.equal(byMetric(pair[1], 'center')[0].values.center, 1726)
  assert.equal(byMetric(device, 'snr2').find((t) => t.source.bvid === 'BV1ZkrdBxEen')?.at, 287)
  assert.equal(device.remarks.filter((r) => r.source.bvid === 'BV1jE421G7dj' && r.at === 437).length, 1)
})

test('review-only notes stay out of the catalog and exports, and author notes retain a timestamp', () => {
  const d = items.find((i) => i.id === 'huawei-pura-70-ultra')!
  const record = d.runs.find((r) => r.source.bvid === 'BV1As421N7U1')!
  const t = byMetric(record, 'slope')[0]
  assert.deepEqual([t.values.slope, t.at, t.noteAt], [15.1, 76, undefined])
  const row = csv([record])
    .split('\r\n')
    .find((r) => r.includes('"15.1"'))!
  assert.match(row, /BV1As421N7U1\/\?t=76/)
  assert.doesNotMatch(row, /15\.5|同片横评图|有出入/)
  const observed = selectRun(
    items.find((i) => i.id === 'panasonic-s5-ii')!,
    'BV1TT411m7uE-1',
  )
  assert.match(csv([observed]), /超采样.*t=416/)
  const hd = observed.tests.filter((t) => t.at === 426 || t.at === 434)
  assert.equal(hd.length, 2)
  for (const h of hd) {
    assert.equal(h.noteAt, 418)
    assert.match(h.note!, /很可能采用像素合并/)
  }
  const hdPin = observed.remarks.find((n) => n.origin === 'pinned')!
  assert.equal(
    sourceURL(observed.source, hdPin.at, hdPin.rpid),
    'https://www.bilibili.com/video/BV1TT411m7uE/?t=418#reply147089486496',
  )
  const exposure = all
    .find((v) => v.bvid === 'BV1EA41127xY')!
    .devices.find((d) => d.id === 'dji-ronin-4d-6k')!
  const advice = exposure.notes.find((n) => n.origin === 'pinned')!
  assert.deepEqual([advice.at, advice.rpid], [576, '152727804352'])
  assert.match(advice.text, /EI 640 和 EI 4000/)
  const invalid = structuredClone(observed.source)
  const source = invalid.devices.flatMap((d) => d.measurements).find((t) => t.noteAt === 416)!
  source.noteAt = Math.ceil(invalid.duration)
  assert.throws(() => validate(invalid))
  source.noteAt = 0
  delete source.note
  assert.throws(() => validate(invalid))
})

import { indexCSV, sourceTimes, sourceClips, sourceNotes, filterClips } from '../src/library.ts'

test('episode annotations retain every sourced device and reading note on its own timeline', () => {
  for (const v of all) {
    const index = sourceNotes(v)
    const entries = index.flatMap(({ at, entries }) => entries.map((e) => ({ at, ...e })))
    const expected = v.devices.reduce(
      (n, d) =>
        n + d.notes.length + (d.summaryAt?.length ?? 0) + d.measurements.filter((r) => r.note).length,
      0,
    )
    assert.equal(entries.length, expected, v.bvid)
    for (const { at, note, row } of entries) {
      assert.equal(at, note.at)
      assert.equal(note.origin === 'pinned', Boolean(note.rpid))
      if (row) {
        assert.equal(note.text, row.note)
        assert.equal(at, row.noteAt ?? row.at)
      }
      assert.equal(pinAt([note], at), note.rpid)
      assert.doesNotThrow(() => sourceURL(v, at, note.rpid))
    }
  }
  const v = all.find((v) => v.bvid === 'BV1UcUCz3EMc')!
  const [group] = filterClips(sourceNotes(v), 'fp2 高光 六档 06:09')
  assert.equal(group.at, 369)
  assert.equal(group.entries[0].row?.at, 372)
  assert.deepEqual(filterClips(sourceNotes(v), '六档 06:12'), [])
  const s5 = all.find((v) => v.bvid === 'BV1TT411m7uE')!
  assert.ok(searchVideo(s5, '更可能采用像素合并'))
  const [pinned] = filterClips(sourceNotes(s5), '1080p 置顶 更可能 418秒')
  assert.equal(pinned.at, 418)
  assert.equal(
    pinAt(
      pinned.entries.map((e) => e.note),
      418,
    ),
    '147089486496',
  )
})

test('author summaries must travel with one or more seconds, including local imports', () => {
  const v = fixture('note', '2026-02-01', { snr1: 12 }, 0)
  const d = v.devices[0]
  for (const missing of [{ summary: undefined }, { summaryAt: undefined }])
    assert.throws(() => validate({ ...v, devices: [{ ...d, ...missing }] }), /作者说明/)
  assert.deepEqual(
    sourceNotes(validate({ ...v, devices: [{ ...d, summaryAt: [27, 0] }] })).map((s) => s.at),
    [0, 27],
  )
})

test('clip index retains all Bilibili timecodes and rows, including multiple devices on one frame', () => {
  for (const video of all) {
    const clips = sourceClips(video)
    assert.deepEqual(
      clips.map((c) => c.at),
      sourceTimes(video),
    )
    assert.equal(
      clips.flatMap((c) => c.entries).length,
      video.devices.reduce((sum, d) => sum + d.measurements.length, 0),
    )
    for (const { at, entries } of clips) {
      assert.ok(entries.every((e) => e.row.at === at))
    }
  }
})
test('clip search matches the author-corrected value, source time and conditions on the same row', () => {
  const index = sourceClips(all.find((v) => v.bvid === 'BV1cj411x7hK')!)
  for (const query of [
    '5.4k Premista 28.25',
    'GFX100 08:33',
    '传感器读出 513秒',
    '28.25ms',
    '２８．２５ ms',
  ]) {
    assert.deepEqual(
      filterClips(index, query).map((c) => c.at),
      [513],
      query,
    )
  }
  for (const query of ['08:33 28.28', '08:33 38.83', 'Premista 26.05 5.4K']) {
    assert.deepEqual(filterClips(index, query), [], query)
  }
})
test('co-authored tests keep credits and exclude other chapters', () => {
  const one = fixture('part', '2026-02-01', { snr1: 12 }, 22)
  const collaboration = { uploader: '联合作者', start: 22, end: 61 }
  const input = validate({ ...one, collaboration })
  const two = fixture('part', '2026-02-01', { readout: 12 }, 45, 2)
  for (const v of [combine([input, two])[0], combine([two, input])[0]]) {
    assert.deepEqual(sourceTimes(v), [22, 45])
    assert.ok(searchVideo(v, '联合作者'))
    assert.match(csv(catalog([v])), /联合作者/)
    assert.match(indexCSV([v]), /part111111.*\?t=22.*22 45.*00:22–01:01/)
  }
  for (const sec of [0, 21, 61, 62]) {
    assert.throws(() => combine([input, fixture('part', '2026-02-01', { snr1: 7 }, sec, 3)]))
    assert.throws(() => validate({ ...input, devices: [{ ...input.devices[0], summaryAt: [sec] }] }))
  }
  assert.throws(() => validate({ ...input, collaboration: { ...collaboration, end: 120 } }))
  assert.throws(() => combine([input, { ...two, collaboration: { ...collaboration, start: 23 } }]))
})

test('numeric condition sweeps stay in the same camera mode and preserve Bilibili timestamps', () => {
  const d = items.find((i) => i.id === 'xiaomi-14-ultra')!
  const lines = sweeps(byMetric(d, 'snr2')).find((v) => v.axis === 'ISO')!.list
  const mi = lines.find((x) => x.caption.includes('Mi-Log'))!
  assert.deepEqual(
    mi.points.map((p) => p.n),
    [50, 100, 200, 400, 800],
  )
  assert.deepEqual(
    mi.points.map((p) => p.test.at),
    [1090, 1093, 1096, 1098, 1102],
  )
  const sample = mi.points[0].test
  const split = [
    { ...sample, label: 'A', conditions: { ISO: '50' } },
    { ...sample, label: 'A', conditions: { ISO: '100' } },
    { ...sample, label: 'B', conditions: { ISO: '200' } },
  ]
  assert.deepEqual(sweeps(split), [])
})

test('crossed zoom series and partial reuse of STORM charts preserve their own source and condition', () => {
  const lens = items.find((d) => d.id === 'dzofilm-x-tract')!
  const axes = sweeps(byMetric(lens, 'rescenter'))
  const t = axes.find((axis) => axis.axis === 'T 值')!
  const f = axes.find((axis) => axis.axis === '焦距')!
  assert.equal(t.list.length, 9)
  assert.equal(f.list.length, 6)
  for (const axis of [t, f]) assert.equal(axis.list.flatMap((s) => s.points).length, 54)
  const probe = f.list.find((s) => s.caption.startsWith('T16'))!
  assert.deepEqual(
    probe.points.map((p) => p.test.values.rescenter),
    [633, 651, 664, 635, 652, 640, 631, 651, 658],
  )
  const x = items.find((d) => d.id === 'aputure-storm-1200x')!
  const stitched = byMetric(x, 'dimlux').filter(
    (m) => m.label === '1%' && m.conditions?.色温 === '5600 K',
  )
  assert.deepEqual(
    stitched.map((m) => [m.values.dimlux, m.source.bvid, m.at]),
    [
      [86.8, 'BV1J9ybYvEs7', 450],
      [86.9, 'BV1SZpqeMEez', 450],
    ],
  )
  assert.equal(byMetric(x, 'bare').find((m) => m.label === '5600 K')!.values.bare, 8030)
})

test('a reused older chart in a new episode cannot supersede a newer measurement', () => {
  const current = fixture('recent', '2025-07-03', { snr2: 13 }, 5)
  const later = fixture('archive', '2026-05-03', { snr1: 14, snr2: 10 }, 55)
  const d = later.devices[0]
  d.measuredOn = '2026-04-15'
  d.measurements[0].measuredOn = '2023-10-21'
  d.measurements.push({ ...d.measurements[0], measuredOn: undefined, values: { readout: 8 }, at: 75 })
  const x = catalog(combine([later, current]))[0]
  assert.deepEqual(
    x.tests.map((t) => [t.date, t.values, t.at]),
    [
      ['2026-04-15', { readout: 8 }, 75],
      ['2025-07-03', { snr2: 13 }, 5],
      ['2023-10-21', { snr1: 14 }, 55],
    ],
  )
  assert.match(csv([x]), /2023-10-21.*实测.*55/)
  assert.match(csv([x]), /2025-07-03.*发布/)
  assert.equal(selectRun(x, later.bvid + '-1').tests[0].values.snr2, 10)
})

test('an exact copy cites both Bilibili videos and keeps the original nine-point ISO series intact', () => {
  const d = items.find((d) => d.id === 'apple-iphone-15-pro-max')!
  const series = sweeps(byMetric(d, 'snr2'))
    .find((a) => a.axis === 'ISO')!
    .list.find((l) => l.caption.includes('Protake'))!
  assert.deepEqual(
    series.points.map((p) => p.n),
    [55, 100, 200, 400, 800, 1100, 1480, 1600, 3200],
  )
  assert.deepEqual(
    series.points.map((p) => p.test.at),
    [75, 126, 128, 130, 135, 199, 204, 161, 171],
  )
  assert.ok(series.points.every((p) => p.test.source.bvid === 'BV1HM411X7sE'))
  const quote = selectRun(d, 'BV1CHmGYPE7C-1')
  const copy = byMetric(quote, 'snr2')[0]
  assert.equal(copy.originalSource?.bvid, 'BV1HM411X7sE')
  assert.match(csv([quote]), /同图引用.*BV1CHmGYPE7C\/\?t=1284.*BV1HM411X7sE\/\?t=135/)
  const last = fixture('last', '2025-03-08', { snr2: 11 }, 40)
  const old = fixture('ref', '2024-01-01', { snr2: 11 }, 5)
  const t = last.devices[0].measurements[0]
  t.measuredOn = old.date
  t.original = { bvid: old.bvid, at: 5 }
  assert.equal(catalog([last, old])[0].tests[0].source.bvid, old.bvid)
  assert.throws(() => catalog([last]))
  t.original.at = 6
  assert.throws(() => catalog([last, old]))
  t.original.at = 5
  t.values.snr2 = 12
  assert.throws(() => catalog([last, old]))
  t.values.snr2 = 11
  t.measuredOn = last.date
  assert.throws(() => catalog([last, old]))
})

test('CSV has one matching header per field for every batch, including charts and quotes', () => {
  const input = items.flatMap((d) => d.runs)
  const data = csv(input)
    .slice(1)
    .split('\r\n')
    .map((line) => line.slice(1, -1).split('","'))
  const header = data.shift()!
  assert.equal(header.length, new Set(header).size)
  assert.equal(
    data.length,
    input.reduce((sum, r) => sum + valueCount(r), 0),
  )
  for (const row of data) {
    assert.equal(row.length, header.length)
    const at = (key: string) => row[header.indexOf(key)]
    const link = 'https://www.bilibili.com/video/' + at('BV') + '/?t=' + at('时间（秒）')
    if (at('出处') === 'pinned') {
      assert.equal(at('原片链接'), at('作者置顶评论'))
      assert.equal(at('原片链接').split('#')[0], link)
      assert.match(at('原片链接'), /#reply[1-9]\d*$/)
    } else assert.equal(at('原片链接'), link)
    assert.ok(Number.isFinite(Number(at('值'))))
    assert.ok(at('指标') && at('工况') && at('记录类型') && at('B 站发布者'))
    if (at('记录类型') === '同图引用') assert.match(at('同图首发片段'), /\/video\/BV\w{10}\/\?t=\d+$/)
  }
})

test('Mavic frames, readout times and partial chart remain distinct in the combined view', () => {
  const item = items.find((x) => x.id === 'dji-mavic-4-pro')!
  const run = selectRun(item, 'BV1BcEFztEsS-1')
  const curves = sweeps(byMetric(run, 'snr2')).find((a) => a.axis === 'ISO')!
  assert.equal(curves.list.length, 5)
  assert.ok(curves.list.every((s) => s.points.length === 8))
  const result = curves.list.find((s) => s.caption.includes('100p'))!.points[5]
  assert.equal(result.n, 2000)
  assert.equal(result.test.values.snr2, 9.9)
  assert.equal(result.test.at, 594)
  assert.equal(result.test.note, undefined)
  assert.deepEqual(
    byMetric(run, 'readout')
      .map((t) => t.values.readout)
      .sort((a, b) => a - b),
    [10.99, 15.91, 17.66, 18.08, 20.81, 30.3, 30.3],
  )
  const maps = resolutionMaps(item.tests).filter((r) => r.main.source.bvid === 'BV1BcEFztEsS')
  assert.equal(maps.length, 6)
  assert.equal(maps.flatMap((r) => r.points).filter(Boolean).length, 358)
  assert.ok(byMetric(item, 'reslpph').some((t) => t.at === 482))
  assert.equal(byMetric(item, 'rescenter').find((t) => t.label === 'F2.8')?.values.rescenter, 1767)
})

test('lighting charts retain zero, gaps and both independent source frames', () => {
  const x = items.find((d) => d.id === 'aputure-infinibar-pb6')!
  const lamp = selectRun(x, 'BV18D4y1u7iW-1')
  const lux = byMetric(lamp, 'dimlux')
  assert.equal(lux.find((t) => t.label === '0.1%')?.values.dimlux, 0)
  assert.deepEqual(
    lux.filter((t) => t.label === '1%').map((t) => [t.at, t.values.dimlux, t.note]),
    [
      [510, 3.3, undefined],
      [518, 3.3, undefined],
    ],
  )
  assert.ok(!byMetric(lamp, 'cct').some((t) => t.label === '1%'))
  assert.equal(byMetric(lamp, 'duv').filter((t) => t.values.duv === 0).length, 5)
  for (const row of byMetric(lamp, 'ra')) {
    const sum = Array.from({ length: 8 }, (_, j) => row.values['r' + (j + 1)]).reduce((a, b) => a + b)
    assert.ok(Math.abs(sum / 8 - row.values.ra) < 0.101)
  }
})

import { reportView } from '../src/reportView.ts'
test('report filters use round-trippable names and reset only when changing metric groups', () => {
  let url = '#/device/one'
  const view = () =>
    reportView(url, (s) => {
      url = s
    })
  view().update({
    metric: 'snr2',
    'f.镜头': '1×',
    'f.编码': 'H.265 / 4:2:2',
    line: '1/60 s',
    point: 'ISO 400',
    map: 'T2.8',
    cell: '7',
  })
  assert.equal(view().params.get('f.编码'), 'H.265 / 4:2:2')
  view().update({ 'f.镜头': '2.5×' }, 'plot')
  assert.equal(view().params.get('f.镜头'), '2.5×')
  assert.equal(view().params.get('point'), null)
  view().update({ metric: 'readout' }, 'filters')
  assert.equal(view().params.get('f.镜头'), null)
  assert.equal(view().params.get('map'), 'T2.8')
  assert.equal(view().params.get('cell'), '7')
})

import { colourSamples, swatch, renderingProfiles, criKeys, xyReadings, rgbSets } from '../src/colour.ts'
test('rendering profiles prefer the shared setting and keep each timecode', () => {
  const lamps = ['aputure-mt-pro', 'astera-titan-tube'].map((k) => items.find((v) => v.id === k)!)
  const profile = renderingProfiles(lamps, criKeys)
  assert.equal(profile.keys.length, 16)
  assert.deepEqual(
    profile.defaults.map((row) => [row.main.label, row.fields.r9.values.r9, row.fields.r9.at]),
    [
      ['5600 K', 83.8, 1062],
      ['5600 K', 94.9, 1087],
    ],
  )
  const selected = byMetric(lamps[0], 'ra').filter((t) => t.label === '2500 K')
  assert.deepEqual(
    renderingProfiles([lamps[0]], criKeys, selected).choices[0].map((r) => r.main.label),
    ['2500 K'],
  )
})
test('missing CRI and chromaticity fields can come from distinct tests', () => {
  const [lamp] = catalog([
    fixture('old', '2022-01-01', { ra: 90, r9: 87, r12: -3, ciex: 0.65, ciey: 0.3 }, 13),
    fixture('new', '2023-02-01', { r9: 0, ciex: 0.61 }, 27),
  ])
  const row = renderingProfiles([lamp], criKeys).defaults[0]
  assert.equal(row.fields.ra.at, 13)
  assert.equal(row.fields.r9.at, 27)
  assert.equal(row.fields.r9.values.r9, 0)
  assert.equal(row.fields.r12.values.r12, -3)
  const [p] = xyReadings([lamp], true)
  assert.deepEqual(p.point, { x: 0.61, y: 0.3 })
  assert.ok(p.split)
  assert.equal(p.tx?.at, 27)
  assert.equal(p.ty?.at, 13)
  const partial = xyReadings([selectRun(lamp, 'BVnew1111111-1')], true)
  assert.equal(partial[0].point, undefined)
})
test('only connect a set of three RGB primaries from the same run and conditions', () => {
  const lamps = ['amaran-t2c', 'godox-tl60'].map((k) => items.find((v) => v.id === k)!)
  const points = xyReadings(lamps, false)
  assert.equal(points.length, 6)
  assert.equal(rgbSets(points).length, 2)
  assert.deepEqual(points[0].point, { x: 0.6639, y: 0.2924 })
  assert.equal(points[0].main.at, 1369)
  assert.equal(points[3].main.at, 1364)
  assert.equal(rgbSets(points.slice(1)).length, 1)
  assert.equal(rgbSets(points.map((p, i) => (i === 0 ? { ...p, split: true } : p))).length, 1)
  assert.equal(
    rgbSets(points.map((p, i) => (i === 1 ? { ...p, main: { ...p.main, runKey: 'another' } } : p)))
      .length,
    1,
  )
  assert.equal(
    rgbSets(
      points.map((p, i) => (i === 2 ? { ...p, main: { ...p.main, conditions: { power: '5' } } } : p)),
    ).length,
    1,
  )
})
test('HSI colour targets keep distinct fixtures, readings and second links', () => {
  const lamps = ['arri-orbiter', 'prolycht-675fs', 'aputure-600c-pro'].map((id) =>
    items.find((x) => x.id === id)!,
  )
  const samples = colourSamples(lamps, false)
  assert.equal(samples.length, 6)
  assert.deepEqual(
    samples[1].cells.map((c) => [c?.hue?.values.hue, c?.sat?.values.sat, c?.sat?.at]),
    [
      [33, 23, 1246],
      [31, 28, 1246],
      [48, 52, 1246],
    ],
  )
  assert.equal(swatch(20, undefined), undefined)
  assert.ok(swatch(0, 0))
  const arr = selectRun(lamps[0], 'BV1dK411671P-1')
  assert.equal(byMetric(arr, 'dimlux').find((x) => x.conditions?.调光 === '指数')!.values.dimlux, 0)
  assert.equal(byMetric(arr, 'r12').find((t) => t.label === '5600 K')!.at, 802)
  assert.equal(byMetric(arr, 'tm30rf').length, 7)
  const old = byMetric(selectRun(lamps[1], 'BV1dx4y1U77K-1'), 'lux').find(
    (t) => t.label === '5600 K' && t.at === 319,
  )!
  assert.equal(old.original?.at, 166)
  assert.equal(old.date, '2022-11-22')
  assert.equal(old.values.lux, 74800)
  assert.equal(byMetric(lamps[1], 'lux').filter((t) => t.original).length, 0)
})

test('Canon C80 has two base-ISO sweeps, three threshold types and a direct spoken source', () => {
  const run = selectRun(
    items.find((d) => d.id === 'canon-c80')!,
    'BV15rxMeMENJ-1',
  )
  const base = sweeps(byMetric(run, 'snr2')).find((x) => x.axis === '基准 ISO')!
  assert.deepEqual(
    base.list.map((l) => l.points.map((p) => p.test.values.snr2)),
    [
      [12.1, 11.1, 9.68],
      [13.6, 12.6, 11.5],
    ],
  )
  const t = byMetric(run, 'slope')[0]
  assert.equal(sourceURL(t.source, t.at), 'https://www.bilibili.com/video/BV15rxMeMENJ/?t=650')
  assert.equal(t.values.slope, 16.5)
  const esfr = items.filter((d) => d.runs.some((r) => r.source.bvid === 'BV1dZ421a7or'))
  assert.equal(esfr.length, 9)
  assert.ok(esfr.every((d) => byMetric(selectRun(d, 'BV1dZ421a7or-1'), 'esfredgeraw').length === 6))
  assert.equal(metrics.esfrcenterraw.unit, '图示值')
})

test('unscaled chart points have independent histories, labels, units and source links', () => {
  const old = fixture('oldMap', '2025-03-02', { mtf50: 1100 }, 10)
  old.devices[0].measurements[0].roi = Array(60).fill(1000)
  const next = fixture('newMap', '2026-04-02', { mtf50: 1200 }, 15)
  const t = next.devices[0].measurements[0]
  t.values = {}
  t.roi = parseRegion('29=1050')
  t.roiUnit = '图示值'
  const d = catalog(combine([next, old]))[0]
  const maps = resolutionMaps(d.tests)
  assert.equal(maps.length, 2)
  assert.equal(maps[0].points[28]?.value, 1050)
  assert.equal(maps[0].points[29], null)
  assert.equal(maps[1].points[28]?.value, 1000)
  assert.equal(valueCount(d), 62)
  assert.match(csv([d]), /1050.*图示值.*newMap/)
  const c400 = items.find((i) => i.id === 'canon-c400')!
  const grid = resolutionMaps(c400.tests).find((r) => r.main.source.bvid === 'BV1gb421p7kA')!
  assert.equal(grid.points.filter(Boolean).length, 56)
  assert.equal(grid.main.at, 740)
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => regionReading(grid, 7, i)?.value),
    [1152, 1147, 1141, 1112],
  )
  assert.equal(regionReading(grid, 2, 1), null)
  assert.equal(searchItem(c400, 'MTF50 图示值'), true)
  assert.throws(() =>
    validate({
      ...next,
      devices: [{ ...next.devices[0], measurements: [{ ...t, roi: undefined, values: { asymx: 2 } }] }],
    }),
  )
})

test('PAVO active T stop, partial maps and conflicting original charts remain independently traceable', () => {
  const lens = items.find((d) => d.id === 'dzofilm-pavo-28')!
  const bar = byMetric(lens, 'rescenter').find((t) => t.label === 'T11')!
  const map = resolutionMaps(lens.tests).find((r) => r.main.label === 'T11')!
  assert.equal(bar.values.rescenter, 981)
  assert.equal(bar.at, 370)
  assert.equal(bar.note, undefined)
  assert.equal(map.points[31]?.value, 891)
  assert.equal(map.points[31]?.test.at, 366)
  assert.equal(map.points[8], null)
  assert.ok([0, 1, 2, 3].some((i) => regionReading(map, 0, i) === null))
  assert.equal(byMetric(lens, 'rescenter').length, 7)
})

test('zoom maps identify the focal length instead of assigning an ordinal', () => {
  const x = items.find((d) => d.id === 'canon-flex-zoom-20-50')!
  const y = items.find((d) => d.id === 'canon-flex-zoom-45-135')!
  const labels = mapLabels(resolutionMaps(x.tests))
  assert.equal(new Set(labels).size, labels.length)
  assert.ok(labels.includes('T2.4 · 20 mm'))
  assert.ok(labels.includes('T2.4 · 35 mm'))
  assert.ok(labels.includes('T4'))
  assert.equal(byMetric(x, 'rescenter').length, 28)
  assert.equal(byMetric(y, 'rescenter').length, 35)
  const shot = byMetric(x, 'rescenter').find(
    (t) => t.conditions?.['焦距'] === '24 mm' && t.label === 'T2.8',
  )!
  assert.equal(shot.values.rescenter, 1903)
  assert.equal(shot.at, 313)
})

test('Ronin 4D readout retains expansion setting and frame rate', () => {
  const r = items.find((d) => d.id === 'dji-ronin-4d-8k')!
  const set = byMetric(r, 'readout').filter((t) => t.source.bvid === 'BV1L64y1V7sE')
  for (const [res, fps, mode, n, t] of [
    ['8K', '25p', '开', 33.55, 613],
    ['8K', '25p', '关', 17.53, 655],
    ['4K', '25p', '开', 33.51, 635],
    ['4K', '120p', '关', 8.53, 673],
  ] as const) {
    const x = set.find(
      (x) =>
        x.label === res && x.conditions?.['拓展动态范围'] === mode && x.conditions?.['帧率'] === fps,
    )!
    assert.equal(x.values.readout, n)
    assert.equal(x.at, t)
  }
})
test('BURANO shows in-camera and post noise reduction independently, with sources on every point', () => {
  const run = selectRun(
    items.find((r) => r.id === 'sony-cinealta-b')!,
    'BV1p34y1K78x-1',
  )
  const axes = sweeps(byMetric(run, 'snr2'))
  const camera = axes.find((x) => x.axis === '机内降噪')!
  assert.deepEqual(
    camera.ticks.map((t) => t[1]),
    ['关', '低', '中', '高'],
  )
  assert.deepEqual(
    camera.list.map((l) => l.points.map((p) => p.test.at)),
    [
      [792, 838, 834, 831],
      [910, 910, 910],
    ],
  )
  assert.deepEqual(
    camera.list[0].points.map((p) => p.test.values.snr2),
    [12.4, 12.4, 12.9, 13.1],
  )
  const post = axes.find((x) => x.axis === '后期降噪数值')!
  assert.deepEqual(
    post.list.map((l) => l.points.map((p) => p.test.values.snr2)),
    [[12.4, 14.3, 14.9]],
  )
})
test('Laowa charts reused in the X-TRACT episode reference their originals without becoming fresh tests', () => {
  for (const [id, sec, count] of [
    ['laowa-24-t14-periprobe', 377, 55],
    ['laowa-24-t8-pro2be', 380, 60],
  ] as const) {
    const d = items.find((i) => i.id === id)!
    const cited = selectRun(d, 'BV1nNoxYREai-1')
    assert.ok(cited.tests.every((t) => t.originalSource?.bvid === 'BV1oh4y1C7rA'))
    const grid = cited.tests.find((t) => t.roi)!
    assert.equal(grid.original?.at, sec)
    assert.equal(grid.roi!.filter((n) => n !== null).length, count)
    assert.equal(grid.date, '2023-07-21')
    const bar = byMetric(cited, 'rescenter')[0]
    assert.equal(bar.date, '2023-07-23')
    assert.equal(bar.measuredOn, undefined)
    assert.equal(cited.date, '2025-03-26')
    assert.ok(selectRun(d, 'latest').tests.every((t) => t.source.bvid === 'BV1oh4y1C7rA'))
  }
})
test('ATHENA keeps both centre charts and separates local and whole-frame CA', () => {
  const d = items.find((i) => i.id === 'nisi-athena-50')!
  const r = selectRun(d, 'BV14k4y1g7dn-1')
  assert.deepEqual(
    byMetric(r, 'rescenter')
      .filter((t) => t.label === 'T5.6')
      .map((t) => t.values.rescenter)
      .sort(),
    [1787, 1803],
  )
  assert.equal(byMetric(r, 'caarea')[0].values.caarea, 0.038)
  assert.equal(byMetric(r, 'caareapx')[0].values.caareapx, 0.167)
  assert.equal(byMetric(r, 'cabgx')[0].at, 560)
})
test('GFX100 II follows the author correction subtitles, with a single public reading', () => {
  const d = items.find((i) => i.id === 'fuji-gfx-100-ii')!
  const readout = byMetric(selectRun(d, 'BV1cj411x7hK-1'), 'readout')
  assert.deepEqual(
    readout.map((t) => [t.at, t.values.readout]),
    [
      [510, 26.05],
      [513, 28.25],
      [519, 27.95],
      [531, 31.92],
      [563, 14.93],
      [576, 26.47],
    ],
  )
  assert.ok(readout.every((t) => t.kind === 'subtitle' && !t.note))
  const data = csv([selectRun(d, 'BV1cj411x7hK-1')])
  assert.match(data, /28\.25.*BV1cj411x7hK\/\?t=513/)
  assert.doesNotMatch(data, /28\.28|38\.83/)
})
test('correction captions have field-level attribution even when the instrument shows other measurements', () => {
  const lamp = selectRun(
    items.find((i) => i.id === 'aputure-mt-pro')!,
    'BV1nG41157dA-1',
  )
  const ssi = byMetric(lamp, 'ssi').find((t) => t.at === 1112)!
  const duv = byMetric(lamp, 'duv').find((t) => t.at === 1112)!
  assert.deepEqual([ssi.values.ssi, ssi.kind], [73, 'subtitle'])
  assert.deepEqual([duv.values.duv, duv.kind], [0.0008, 'chart'])
  const z9 = selectRun(
    items.find((i) => i.id === 'nikon-z9')!,
    'BV1Pj411Q7Q4-1',
  )
  const corrected = byMetric(z9, 'clipplus').find((t) => t.at === 338)!
  assert.deepEqual(
    [corrected.conditions?.['感光度'], corrected.kind, corrected.values.clipplus],
    ['Lo 2', 'subtitle', 5],
  )
  const z8 = selectRun(
    items.find((i) => i.id === 'nikon-z8')!,
    'BV1Pj411Q7Q4-1',
  )
  assert.deepEqual(
    [z9, z8].map((r) => byMetric(r, 'pullshown').find((t) => t.at === 360)?.values.pullshown),
    [4, 2],
  )
})
test('a process video can include an identifiable measured comparison', () => {
  const pair = ['dji-ronin-4d-6k', 'sony-fx3'].map((id) =>
    selectRun(
      items.find((i) => i.id === id)!,
      'BV1Qh4y1x7JH-1',
    ),
  )
  assert.deepEqual(
    pair.map((r) => byMetric(r, 'readout').map((t) => [t.at, t.values.readout])),
    [[[674, 19.6]], [[674, 8.8]]],
  )
})
test('readout comparisons retain each frame rate and mode, including chart-only figures', () => {
  const fast = selectRun(
    items.find((d) => d.id === 'dji-pocket-4p')!,
    'BV17GJg6CE6N-1',
  )
  const slowMotion = byMetric(fast, 'readout').filter((t) => t.conditions?.['模式'] === '慢动作')
  assert.deepEqual(
    slowMotion.map((t) => [t.conditions?.['镜头'], t.label, t.values.readout, t.at]),
    [
      ['1×', '100p', 7.11, 633],
      ['1×', '240p', 3.26, 633],
      ['3×', '100p', 5.76, 633],
      ['3×', '200p', 4.06, 633],
    ],
  )
  assert.deepEqual(
    byMetric(fast, 'pullplus').map((t) => [t.conditions?.['模式'], t.at, t.values.pullplus]),
    [
      ['D-Log 2', 398, 9],
      ['D-Log', 413, 7],
      ['D-Log', 520, 5],
    ],
  )
  const aerial = selectRun(
    items.find((d) => d.id === 'dji-inspire-3')!,
    'BV1kX4y117Ac-1',
  )
  assert.deepEqual(
    byMetric(aerial, 'readout').map((t) => [t.conditions?.['帧率'], t.at, t.values.readout]),
    [
      ['25p', 1749, 33.48],
      ['50p', 1767, 17.46],
    ],
  )
  const fx5 = selectRun(
    items.find((d) => d.id === 'sony-fx5')!,
    'BV1F4g66VERt-1',
  )
  const z8 = selectRun(
    items.find((d) => d.id === 'nikon-z8')!,
    'BV1Pj411Q7Q4-1',
  )
  assert.deepEqual(
    byMetric(z8, 'thermalmins').map((t) => [t.at, t.conditions?.['帧率'], t.kind, t.values.thermalmins]),
    [
      [895, '25p', 'subtitle', 20],
      [895, '50p', 'subtitle', 16],
    ],
  )
  assert.deepEqual(
    byMetric(fx5, 'underlow').map((t) => [t.at, t.values.underlow, t.values.underhigh]),
    [
      [1181, -4, -3],
      [1189, -6, -5],
    ],
  )
})

import { durationLabel } from '../src/metrics.ts'
test('duration labels preserve raw seconds and the stated reporting interval', () => {
  const d = items.find((i) => i.id === 'sony-zv-e1')!
  const thermal = byMetric(selectRun(d, 'BV1Wj411c7nG-1'), 'thermalstop')
  assert.equal(thermal.length, 8)
  const interval = thermal.find((t) => t.values.thermalstop === 8100)!
  assert.equal(interval.values.thermalalarm, undefined)
  assert.deepEqual([interval.values.thermalalarmmin, interval.values.thermalalarmmax], [5040, 5100])
  assert.equal(interval.at, 292)
  assert.equal(interval.conditions?.['室温（表头）'], '25 °C')
  assert.equal(interval.note, undefined)
  assert.equal(durationLabel('s', 3390), '56 分 30 秒')
  assert.equal(durationLabel('s', 8100), '135 分钟')
  for (const n of [59.5, 62.3, 0, -1, NaN]) assert.equal(durationLabel('s', n), '')
  assert.equal(durationLabel('ms', 8100), '')
})
test('new ZV-E1 summer runs retain the older tests without counting quoted charts twice', () => {
  const d = items.find((i) => i.id === 'sony-zv-e1')!
  const run = selectRun(d, 'BV1ta4y1c72a-1')
  const thermal = byMetric(selectRun(d, 'latest'), 'thermalstop')
  assert.equal(thermal.length, 10)
  assert.equal(thermal.filter((t) => t.source.bvid === 'BV1Wj411c7nG').length, 8)
  assert.deepEqual(
    thermal
      .filter((t) => t.source.bvid === 'BV1ta4y1c72a')
      .map((t) => [t.at, t.values.thermalalarm, t.values.thermalstop])
      .sort(([a], [b]) => a - b),
    [
      [241, 1000, 1031],
      [297, 2100, 2304],
    ],
  )
  assert.equal(byMetric(run, 'thermalstop').filter((t) => t.original).length, 8)
  assert.equal(thermal.find((t) => t.values.thermalstop === 8100)?.at, 292)
  assert.equal(byMetric(d, 'autocleanlimit')[0].at, 414)
})
test('a lens tested within a camera review keeps separate aperture and zoom series', () => {
  const d = items.find((i) => i.id === 'sony-fe-70-200-f4-macro-g-ii')!
  assert.equal(d.category, 'lens')
  const curves = sweeps(byMetric(d, 'rescenter'))
  assert.deepEqual(
    curves.find((x) => x.axis === 'F 值')?.list[0].points.map((p) => p.test.values.rescenter),
    [2563, 2645, 1972, 1506],
  )
  assert.deepEqual(
    curves.find((x) => x.axis === '焦距')?.list[0].points.map((p) => p.test.at),
    [1291, 1299, 1299, 1299],
  )
})
test('a later review citing the same chart does not create an extra measurement', () => {
  for (const [id, quote, at, original, sec, day] of [
    ['sony-fx3', 'BV1Pj411Q7Q4', 201, 'BV1kX4y117Ac', 1374, '2023-05-08'],
    ['sony-fx3', 'BV1Lb4y1N7Lt', 420, 'BV1Az4y1773t', 292, '2023-07-01'],
    ['sony-fx6', 'BV1gb421p7kA', 282, 'BV1EA41127xY', 276, '2023-02-02'],
    ['sony-fx6', 'BV1gb421p7kA', 290, 'BV1EA41127xY', 284, '2023-02-02'],
    ['sony-fx6', 'BV1kX4y117Ac', 1376, 'BV1EA41127xY', 276, '2023-02-02'],
    ['arri-alexa-mini', 'BV1Bp4y1m7wy', 395, 'BV17u4y1Z75L', 340, '2023-05-29'],
    ['nikon-z8', 'BV19KWkzQEq1', 74, 'BV1Pj411Q7Q4', 193, '2023-06-16'],
  ] as const) {
    const d = items.find((i) => i.id === id)!
    const found = selectRun(d, quote + '-1').tests.find((t) => t.at === at)!
    assert.equal(found.originalSource?.bvid, original)
    assert.equal(found.original?.at, sec)
    assert.equal(found.measuredOn, day)
    assert.ok(!d.tests.some((t) => t.source.bvid === quote && t.at === at))
  }
})
test('spatial chromatic aberration and MTF50 retain their own units, precision and point sources', () => {
  const lens = items.find((i) => i.id === 'sony-fe-20-70-f4-g')!
  const source = selectRun(lens, 'BV12h411G7o5-1')
  const rows = resolutionMaps(source.tests)
  assert.equal(rows.length, 9)
  const ca = rows.filter((r) => r.main.roiUnit === '%Ctr-Cor')
  assert.deepEqual(
    ca.map((r) => r.main.at),
    [705, 711, 717, 723, 729],
  )
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => regionReading(ca[0], 0, i)?.value),
    [0.00774, 0.0279, 0.0152, 0.014],
  )
  assert.equal(ca[0].points[28], null)
  assert.equal(rows.find((r) => r.main.at === 194)?.points[28]?.value, 2860)
  assert.match(csv([source]), /色差面积 第1行1列 上.*0.00774.*%Ctr-Cor.*t=705/)
  assert.equal(searchItem(lens, 'CA 色差'), true)
  assert.equal(byMetric(source, 'center').length, 20)
  assert.equal(byMetric(source, 'edge').length, 20)
})
test('new local colour points can replace one field without affecting resolution at the same position', () => {
  const a = fixture('A', '2025-01-01', { mtf50: 1768 }),
    b = fixture('B', '2025-03-01', { mtf50: 1600 }),
    c = fixture('C', '2026-04-03', { mtf50: 1650 })
  b.devices[0].measurements[0].values = {}
  c.devices[0].measurements[0].values = {}
  const p = a.devices[0].measurements[0]
  p.roi = Array(60).fill(1768)
  const q = b.devices[0].measurements[0]
  q.roi = Array(60).fill(0.025)
  q.roiUnit = '%Ctr-Cor'
  const r = c.devices[0].measurements[0]
  r.roi = parseRegion('1=0')
  r.roiUnit = '%Ctr-Cor'
  const d = catalog(combine([c, b, a]))[0]
  const rows = resolutionMaps(d.tests)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].points[0]?.value, 0)
  assert.equal(rows[0].points[1]?.value, 0.025)
  assert.equal(rows[1].points[0]?.value, 1768)
  assert.equal(rows[0].points[1]?.test.source.bvid, b.bvid)
  r.roi[0] = 1000
  assert.throws(() => validate(c))
})

test('map comparison finds the common mode and separates optical units', () => {
  const older = items.find((i) => i.id === 'sony-a6300')!
  const newer = items.find((i) => i.id === 'sony-a6700')!
  const [comp] = mapComparisons([older, newer], false)
  assert.equal(comp.unit, 'LW/PH')
  assert.deepEqual(
    comp.choices.map((choices, i) => choices[comp.defaults[i]].main.at),
    [578, 586],
  )
  const lens = items.find((i) => i.id === 'sony-fe-20-70-f4-g')!
  assert.deepEqual(
    mapComparisons([lens, older], false).map((c) => c.unit),
    ['LW/PH'],
  )
  assert.deepEqual(
    mapComparisons([lens, older], true).map((c) => c.unit),
    ['LW/PH', '%Ctr-Cor'],
  )
  assert.equal(
    mapComparisons(
      [{ ...older, tests: older.tests.map((t) => ({ ...t, roiUnit: '图示值' })) }, newer],
      false,
    ).length,
    0,
  )
})

test('MTF50P, MTF20P and MTF50 stay separate even at the same position, time and unit', () => {
  const v = fixture('A', '2026-02-04', { mtf50: 1242 })
  const m = v.devices[0].measurements[0]
  m.roi = Array(60).fill(1546)
  v.devices[0].measurements.push(
    { ...m, values: {}, roiMetric: 'MTF50P', roi: parseRegion('29=1182 30=1047') },
    { ...m, values: {}, roiMetric: 'MTF20P', roi: parseRegion('29=2074') },
  )
  const item = catalog(combine([v]))[0]
  assert.deepEqual(
    resolutionMaps(item.tests).map((r) => r.points[28]?.value),
    [1546, 1182, 2074],
  )
  assert.deepEqual(
    mapComparisons([item, item], false).map((m) => m.metric),
    ['MTF50', 'MTF50P', 'MTF20P'],
  )
  assert.match(csv([item]), /MTF20P 第2行3列 上.*2074.*LW\/PH/)
  v.devices[0].measurements[1].roiUnit = '图示值'
  assert.throws(() => validate(v), /LW\/PH/)
})

import { curveChoices, alignCurves } from '../src/compareCurves.ts'
import { lineId } from '../src/sweep.ts'
test('NOVA 9° has an independent bare-light curve with eight numeric CCT settings and LOW', () => {
  const lamps = ['aputure-nova-ii-2x1', 'aputure-nova-9-2x1'].map((id) =>
    items.find((d) => d.id === id)!,
  )
  const { axes } = curveChoices(lamps, ['bare'])[0]
  const match = alignCurves(axes[0], new URLSearchParams('tick=5600'))
  assert.equal(match.different, false)
  assert.equal(match.current[1], '5600 K')
  assert.equal(match.ticks.length, 8)
  assert.deepEqual(
    match.at(5600).map((p) => [p!.test.values.bare, p!.test.at]),
    [
      [27800, 170],
      [54800, 846],
    ],
  )
  assert.equal(byMetric(lamps[1], 'bare').find((t) => t.label === 'LOW')!.values.bare, 28900)
  assert.ok(!lamps[0].tests.some((t) => t.conditions?.['附件'] === '9°'))
})
test('lens comparisons preserve original aperture settings and do not infer the missing F1.8 value', () => {
  const lenses = ['viltrox-evo-85', 'viltrox-af-85-ii-fe'].map((id) => items.find((d) => d.id === id)!)
  assert.deepEqual(curveChoices([lenses[0]], ['mtf50']), [])
  const axis = curveChoices(lenses, ['mtf50'])[0].axes[0]
  const chart = alignCurves(axis, new URLSearchParams('tick=missing'))
  assert.equal(chart.current[0], 2)
  assert.equal(chart.at(1.8)[0], undefined)
  assert.equal(chart.at(1.8)[1]!.test.values.mtf50, 1631)
  assert.deepEqual(
    chart.at(2.8).map((p) => p!.test.values.mtf50),
    [3190, 2210],
  )
  assert.equal(chart.at(2.8)[1]!.test.at, 202)
  const other = {
    ...lenses[1],
    tests: lenses[1].tests.map((t) => ({ ...t, label: 'T' + t.label.slice(1) })),
  }
  assert.deepEqual(curveChoices([lenses[0], other], ['mtf50']), [])
})
test('TLMF keeps the target, reference instrument samples and selected reference lights distinct', () => {
  const tubes = ['godox-tl60', 'amaran-t2c'].map((id) => items.find((d) => d.id === id)!)
  const [axis] = curveChoices(tubes, ['tlmf'])[0].axes
  const c = alignCurves(axis, new URLSearchParams('tick=3200'))
  const sample = c
    .at(3200)
    .map((p) => [p!.test.values.tlmf, p!.test.at, p!.test.conditions?.['参照样本']])
  assert.deepEqual(sample, [
    [12, 1130, 'FS300-03'],
    [42, 1130, 'FS300-06'],
  ])
  assert.deepEqual(
    c.ticks.map(([n]) => n),
    [2800, 3200, 4300, 4800, 5600],
  )
  const target = axis.choices[1].find((s) => s.caption.includes('S60'))!
  const second = alignCurves(axis, new URLSearchParams({ 'series.1': lineId(target) }))
  assert.ok(second.different)
  assert.deepEqual(
    second.at(4300).map((p) => p!.test.values.tlmf),
    [20, 50],
  )
})
test('camera failures and successful recovery have separate source readings', () => {
  const cam = items.find((d) => d.id === 'bmd-ursa-cine-17k')!
  const off = byMetric(cam, 'pullfail')[0],
    on = byMetric(cam, 'pullplus')[0]
  assert.equal(on.values.pullplus, 6)
  assert.equal(off.values.pullfail, 6)
  assert.equal(off.conditions?.['高光恢复'], '关')
  assert.equal(on.conditions?.['高光恢复'], '开')
  assert.equal(off.at, 647)
  assert.equal(on.at, 634)
})

test('curve matching looks for a shared point and a shared condition together before falling back', () => {
  const lamp = items.find((d) => d.id === 'aputure-nova-ii-2x1')!
  const make = (a: string, b: string) => ({
    ...lamp,
    tests: [a, b].flatMap((mode, i) =>
      byMetric(lamp, 'bare')
        .filter((t) => /^\d+ K$/.test(t.label))
        .slice(i * 3, i * 3 + 3)
        .map((t) => ({ ...t, conditions: { 模式: mode } })),
    ),
  })
  const [left, right] = [make('A', 'B'), make('C', 'B')]
  right.tests.push(...make('C', 'A').tests.slice(3))
  const choice = curveChoices([left, right], ['bare'])[0].axes[0]
  const chart = alignCurves(choice, new URLSearchParams())
  assert.equal(chart.different, false)
  assert.ok(chart.selected.every((s) => s.caption === '模式 B'))
  assert.ok(chart.at(chart.current[0]).every(Boolean))
})
test('Find X7 Ultra and 14 Ultra keep the same author note with the correct 10 lx section', () => {
  const source = all.find((s) => s.bvid === 'BV161421R7Wo')!
  assert.equal(source.devices.length, 2)
  for (const device of source.devices) {
    const note = device.notes?.find((n) => n.origin === 'pinned')!
    assert.equal(
      sourceURL(source, note.at, note.rpid),
      'https://www.bilibili.com/video/BV161421R7Wo/?t=744#reply218359773504',
    )
    assert.match(note.text, /约 F11.*约 F12.*不考虑工艺损耗与转换效率/)
  }
})
test('named comparator ARRI M40 keeps the two chart positions without borrowing an angle or CRI numbers', () => {
  const m40 = items.find((i) => i.id === 'arri-m40')!
  const lux = byMetric(m40, 'reflector')[0],
    ssi = byMetric(m40, 'ssi')[0]
  assert.equal(lux.values.reflector, 101000)
  assert.equal(ssi.values.ssi, 86)
  assert.equal(lux.label, '5600 K')
  assert.deepEqual(lux.conditions, { 距离: '3 m' })
  assert.equal(readingURL(lux), 'https://www.bilibili.com/video/BV1Pvba66E5G/?t=209')
  assert.equal(readingURL(ssi), 'https://www.bilibili.com/video/BV1Pvba66E5G/?t=454')
  assert.deepEqual(byMetric(m40, 'r12'), [])
  const lamp = items.find((i) => i.id === 'aputure-storm-cs32')!
  assert.ok(!byMetric(lamp, 'r12').some((t) => t.label === 'LED 98 °C'))
})
test('author tolerances remain comments, separate from the three Duv series', () => {
  const v = all.find((v) => v.bvid === 'BV1dK411671P')!
  assert.equal(v.devices.length, 3)
  for (const lamp of v.devices) {
    const note = lamp.notes.find((note) => note.origin === 'pinned')!
    assert.equal(
      sourceURL(v, note.at, note.rpid),
      'https://www.bilibili.com/video/BV1dK411671P/?t=925#reply141431349984',
    )
    assert.match(note.text, /±0\.006.*±0\.003.*±0\.005.*±0\.0016/)
    assert.ok(!lamp.measurements.some((r) => r.at === 925))
  }
  const orbiter = v.devices.find((d) => d.id === 'arri-orbiter')!
  const value = orbiter.measurements.find((t) => t.label === '5600 K' && t.values.duv != null)!
  assert.deepEqual([value.at, value.values.duv], [118, 0.0024])
})
test('SIGMA BF links a displayed charge level and keeps the rough shot count as a separate observation', () => {
  const bf = items.find((d) => d.id === 'sigma-bf')!
  const [level] = byMetric(bf, 'chargelevel')
  assert.deepEqual(level.values, { chargelevel: 59 })
  assert.deepEqual(level.conditions, {
    充电方式: 'USB Type-C',
    起始电量: '约 3%–4%',
    已充时间: '不到 1 小时',
  })
  assert.equal(readingURL(level), 'https://www.bilibili.com/video/BV1NCjEz9ETW/?t=451')
  assert.equal(level.noteAt, 448)
  assert.ok(
    all
      .find((v) => v.bvid === 'BV1NCjEz9ETW')!
      .devices[0].notes.some((n) => n.at === 432 && n.text.includes('约两千张')),
  )
})
test('Fujifilm 4-point reports scope both measured values and visible zeros to the tested region', () => {
  const run = selectRun(
    items.find((i) => i.id === 'fuji-gfx-100-ii')!,
    'BV1cj411x7hK-1',
  )
  const reports = byMetric(run, 'caarea')
  assert.deepEqual(
    reports.map((t) => t.at).sort((a, b) => a - b),
    [633, 640, 770, 773],
  )
  for (const r of reports) {
    assert.equal(r.conditions?.['测试区域'], '中心四点')
    assert.equal(r.values.caarea, 0)
    assert.equal(r.roi?.filter((n) => n !== null).length, 4)
  }
})
