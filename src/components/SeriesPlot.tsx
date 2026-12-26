import type { ReportView } from '../reportView'
import { useState } from 'react'
import type { Test } from '../schema'
import { condition, sourceURL, timestamp } from '../library'
import { sweeps } from '../sweep'
import { formatValue, metrics } from '../metrics'
import { ArrowUpRight } from 'lucide-react'
import { Source } from './shared'

export function SeriesPlot({ rows, metric, view }: { rows: Test[]; metric: string; view: ReportView }) {
  const all = sweeps(rows)
  const axis = Math.max(
    0,
    all.findIndex((g) => g.axis === view.params.get('axis')),
  )
  const [peek, preview] = useState<[number, number] | null>(null)
  const graph = all[axis]
  if (!graph) return null
  const { ticks, list } = graph
  const lineId = (s: (typeof list)[number]) =>
    [s.points[0].test.runKey, s.points[0].test.date, s.caption].join(' ')
  const focus = view.params.get('solo') === '1' && list.length > 1
  const active = Math.max(
    0,
    list.findIndex((s) => lineId(s) === view.params.get('line')),
  )
  const line = list[peek?.[0] ?? active] ?? list[active]
  const point =
    (peek ? line.points[peek[1]] : line.points.find((p) => p.label === view.params.get('point'))) ??
    line.points[0]
  function select(id: number, spot: number) {
    preview(null)
    view.update({ axis: graph.axis, line: lineId(list[id]), point: list[id].points[spot].label })
  }
  const value = (p: typeof point) => p.test.values[metric]
  const visible = focus ? [line] : list
  const nums = visible.flatMap((x) => x.points.map(value))
  const low = Math.min(...nums),
    high = Math.max(...nums)
  const gap = Math.max((high - low) * 0.11, Math.abs(high) * 0.001, 0.00001)
  const [min, max] = [low - gap, high + gap]
  const width = Math.max(680, 78 + ticks.length * 74)
  const x = (v: number) => 70 + (ticks.findIndex((t) => t[0] === v) * (width - 125)) / (ticks.length - 1)
  const y = (v: number) => 18 + ((max - v) * 177) / (max - min)
  const colors = ['var(--accent)', 'var(--aqua)', 'var(--violet)', 'var(--gold)', 'var(--blue)']
  const m = metrics[metric]
  const jumps = Array.from({ length: 5 }, (_, i) => low + ((high - low) * i) / 4)
  const digits = Math.min(7, Math.max(0, 1 - Math.floor(Math.log10((high - low) / 4 || 1))))
  return (
    <div className="series">
      <div className="series-head">
        <strong>
          {m.name}
          {m.unit ? ' · ' + m.unit : ''}
        </strong>
        <span>{graph.axis}按各测试点等距排列</span>
        {all.length > 1 && (
          <select
            value={axis}
            aria-label="横轴"
            onChange={(e) => {
              preview(null)
              view.update({ axis: all[+e.target.value].axis }, 'line')
            }}
          >
            {all.map(({ axis }, i) => (
              <option value={i} key={axis}>
                {axis}
              </option>
            ))}
          </select>
        )}
        {list.length > 1 && (
          <label className="check">
            <input
              type="checkbox"
              checked={focus}
              onChange={(e) => view.update({ solo: e.target.checked ? '1' : undefined })}
            />
            仅看选中曲线
          </label>
        )}
      </div>
      <div
        className="series-svg"
        onMouseLeave={() => preview(null)}
        onBlur={() => preview(null)}
        tabIndex={0}
        role="region"
        aria-label={m.name + ' · ' + graph.axis + ' 曲线'}
      >
        <svg
          width={width}
          viewBox={'0 0 ' + width + ' 244'}
          aria-label={'测量曲线，选择实测点可回看原片'}
        >
          {(high === low ? [high] : jumps).map((v, i) => (
            <g key={i}>
              <line
                x1="65"
                x2={width - 40}
                y1={y(v)}
                y2={y(v)}
                stroke="var(--line-strong)"
                strokeDasharray="3 4"
              />
              <text x="55" y={y(v) + 4} textAnchor="end">
                {formatValue(high === low ? v : Number(v.toFixed(digits)))}
              </text>
            </g>
          ))}
          {ticks.map(([n, l]) => (
            <text key={n} x={x(n)} y={221} textAnchor="middle">
              {l}
            </text>
          ))}
          {visible.map((s) => {
            const id = list.indexOf(s)
            return (
              <g key={id} stroke={colors[id % colors.length]} opacity={line === s ? 1 : 0.48}>
                <polyline
                  fill="none"
                  strokeWidth={line === s ? 2.75 : 1.6}
                  strokeLinejoin="round"
                  points={s.points.map((p) => x(p.n) + ',' + y(value(p))).join(' ')}
                />
                {s.points.map((p, j) => {
                  const hint = [
                    p.label,
                    formatValue(value(p)) + ' ' + m.unit,
                    condition(p.test),
                    p.test.date,
                    timestamp(p.test.at),
                  ].join(' · ')
                  return (
                    <a
                      key={p.n}
                      aria-label={hint}
                      href={sourceURL(p.test.source, p.test.at)}
                      rel="noopener noreferrer"
                      target="_blank"
                      onMouseEnter={() => {
                        preview([id, j])
                      }}
                      onFocus={() => {
                        preview([id, j])
                      }}
                    >
                      <title>{hint}</title>
                      <circle
                        cx={x(p.n)}
                        cy={y(value(p))}
                        r={s === line && p === point ? 6 : 4}
                        fill="var(--surface)"
                        strokeWidth={2.5}
                      />
                    </a>
                  )
                })}
              </g>
            )
          })}
        </svg>
      </div>
      <div className="series-read">
        <select
          aria-label="曲线条件"
          value={list.indexOf(line)}
          onChange={(e) => select(+e.target.value, 0)}
          style={{ borderLeft: '4px solid ' + colors[list.indexOf(line) % colors.length] }}
        >
          {list.map((s, i) => (
            <option value={i} key={i}>
              {s.caption} · {s.points[0].test.date}
            </option>
          ))}
        </select>
        <select
          aria-label="曲线测点"
          value={line.points.indexOf(point)}
          onChange={(e) => select(list.indexOf(line), +e.target.value)}
        >
          {line.points.map((p, i) => (
            <option key={i} value={i}>
              {p.label}
            </option>
          ))}
        </select>
        <Source source={point.test.source} at={point.test.at} className="series-value">
          {formatValue(value(point))} {m.unit}{' '}
          <small>
            {point.test.date}　{timestamp(point.test.at)}
          </small>{' '}
          <ArrowUpRight size={14} />
        </Source>
      </div>
      <small>连线仅展示同一批次内至少三个测点的趋势，完整读数见下方。点击测点回看原片。</small>
    </div>
  )
}
