import type { ReportView } from '../reportView'
import { type CSSProperties } from 'react'
import { Grid3X3 } from 'lucide-react'
import { type Run } from '../schema'
import { condition, regionId, regionUnit, timestamp } from '../library'
import { cellMean, resolutionMaps } from '../regions'
import { Source, ReadingNote } from './shared'

export function ResolutionMap({ run, view }: { run: Run; view: ReportView }) {
  const rows = resolutionMaps(run.tests)
  const index = Math.max(
    0,
    rows.findIndex((r) => regionId(r.main) === view.params.get('map')),
  )
  const cellNumber = Number(view.params.get('cell'))
  const position =
    Number.isInteger(cellNumber) && cellNumber >= 1 && cellNumber <= 15 ? cellNumber - 1 : 7
  const pick = (n: number) => view.update({ map: regionId(rows[n].main) })
  const change = (n: number) => view.update({ map: regionId(rows[index].main), cell: String(n + 1) })
  const current = rows[index] ?? rows[0]
  const unit = regionUnit(current.main)
  const pixels = (
    unit === '图示值' ? [current] : rows.filter((r) => regionUnit(r.main) === unit)
  ).flatMap((r) => r.points.flatMap((p) => (p ? [p.value] : [])))
  const min = Math.min(...pixels),
    max = Math.max(...pixels)
  const cell = (j: number) => current.points.slice(j * 4, j * 4 + 4)
  const single = current.sources.length === 1 ? current.main : undefined
  const sameLabel = rows.filter((r) => r.main.label === current.main.label).length > 1
  return (
    <section className="panel map">
      <div className="section-head">
        <h2>
          <Grid3X3 />
          画面分布
        </h2>
        {single ? (
          <Source className="origin" at={single.at} source={single.source}>
            <span>{single.date}</span>
            <b>{timestamp(single.at)} ↗</b>
          </Source>
        ) : (
          <span className="muted">按测点分别标注来源</span>
        )}
      </div>
      <p>
        每格显示上、左、右、下四个 MTF50 读数的均值（{unit}
        ，取整）。点选格子查看原始读数。缺少测点时不计算均值。
        {unit === '图示值' ? '原图未标单位，只供同图对照。' : '同单位各档共用色阶。'}
      </p>
      <div className="tabs">
        {rows.map((r, i) => (
          <button type="button" key={i} onClick={() => pick(i)} aria-pressed={i === index}>
            {r.main.label}
            {rows.some((other) => other !== r && other.main.label === r.main.label)
              ? ' · ' + (i + 1)
              : ''}
          </button>
        ))}
      </div>
      {condition(current.main) && (
        <p className="map-condition">
          {sameLabel ? current.main.label + ' · ' + (index + 1) + '　' : ''}
          {condition(current.main)}
        </p>
      )}
      <div className="map-body">
        <div className="map-grid">
          {Array.from({ length: 15 }, (_, j) => {
            const points = cell(j)
            const mean = cellMean(points)
            const v = mean ?? (points.some((p) => p) ? '部分' : '—')
            const mixed = new Set(points.flatMap((p) => (p ? [p.test.runKey] : []))).size > 1
            return (
              <button
                key={j}
                type="button"
                style={
                  {
                    '--intensity': mean === undefined ? 0 : (mean - min) / (max - min || 1),
                  } as CSSProperties
                }
                onClick={() => change(j)}
                aria-label={
                  '第' +
                  (Math.floor(j / 5) + 1) +
                  '行第' +
                  ((j % 5) + 1) +
                  '列 ' +
                  v +
                  (mixed ? ' 多批次' : '')
                }
                aria-pressed={j === position}
              >
                {v}
                {mixed && <sup>*</sup>}
              </button>
            )
          })}
        </div>
        <div className="region">
          <h3>
            {current.main.label} · 第 {Math.floor(position / 5) + 1} 行，第 {(position % 5) + 1} 列
          </h3>
          <div className={single ? 'region-cross' : 'region-details'}>
            {cell(position).map((point, j) => {
              const side = ['上', '左', '右', '下'][j]
              if (!point)
                return (
                  <span key={j} className="muted">
                    {side} —
                  </span>
                )
              const { test, value } = point
              return (
                <Source
                  key={j}
                  at={test.at}
                  source={test.source}
                  desc={test.date + ' ' + (test.batchName ?? '')}
                >
                  <small>{side}</small>
                  {value}
                  {!single && (
                    <small>
                      {test.date} · {timestamp(test.at)}
                    </small>
                  )}
                </Source>
              )
            })}
          </div>
          <small>MTF50 · {unit}</small>
        </div>
      </div>
      {current.sources
        .filter((t) => t.note)
        .map((test, i) => (
          <p key={i}>
            <ReadingNote test={test} />
          </p>
        ))}
      {new Set(current.sources.map((t) => t.runKey)).size > 1 && (
        <p className="map-condition">* 该格包含不同批次的测点。可切换至单次测试查看原始分布。</p>
      )}
    </section>
  )
}
