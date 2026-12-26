import { SeriesPlot } from './SeriesPlot'
import { useState, type CSSProperties } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronRight,
  Download,
  ChartNoAxesColumn,
  Table2,
  History,
  Grid3X3,
  Link2,
  Bookmark,
  Check,
  Info,
} from 'lucide-react'
import { type Item, type Run, type Test, categories } from '../schema'
import {
  title,
  metricIds,
  condition,
  measurementsByCondition,
  selectRun,
  runLabel,
  valueCount,
  csv,
  sourceURL,
  timestamp,
} from '../library'
import { metrics, formatValue } from '../metrics'
import { Source, Photo, CompareButton, RunPicker, VideoLine, download, type Selection } from './shared'

function Origin({ test }: { test: Test }) {
  return (
    <Source className="origin" at={test.at} source={test.source}>
      <span>{test.date}</span>
      <b>
        {timestamp(test.at)}
        <ArrowUpRight size={14} />
      </b>
    </Source>
  )
}
function Label({ test }: { test: Test }) {
  return (
    <div className="row-label">
      <strong>{test.label}</strong>
      {test.conditions && <small>{condition(test)}</small>}
      {test.note && <small className="attention">{test.note}</small>}
      {test.kind !== 'chart' && <small>{test.kind === 'voice' ? '原片口播' : '画面字幕'}</small>}
    </div>
  )
}
function Bars({ rows, metric }: { rows: Test[]; metric: string }) {
  const m = metrics[metric]
  const vals = rows.map((t) => t.values[metric])
  const low = Math.min(0, ...vals)
  const high = Math.max(...vals, 0)
  const span = high - low || 1
  return (
    <div className="plots">
      {rows.map((t, i) => {
        const n = vals[i]
        const style = {
          left: (100 * (Math.min(n, 0) - low)) / span + '%',
          width: (100 * Math.abs(n)) / span + '%',
        }
        return (
          <div className="plot" key={i}>
            <Label test={t} />
            <div className="track" aria-hidden="true">
              <span style={style} />
              {low < 0 && <i style={{ left: (100 * -low) / span + '%' }} />}
            </div>
            <Source className="plot-value" at={t.at} source={t.source} desc={m.name + ' ' + t.label}>
              {formatValue(n)} <small>{m.unit}</small>
            </Source>
            <Origin test={t} />
          </div>
        )
      })}
    </div>
  )
}
function DataTable({ run, ids }: { run: Run; ids: string[] }) {
  const rows = measurementsByCondition(run.tests, ids)
  return (
    <div className="scroll" tabIndex={0} role="region" aria-label="测量值表格">
      <table>
        <thead>
          <tr>
            <th>条件</th>
            {ids.map((id) => (
              <th key={id}>
                {metrics[id].name} <small>{metrics[id].unit}</small>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ main, notes, fields }, i) => (
            <tr key={i}>
              <th scope="row">
                <div className="row-label">
                  <strong>{main.label}</strong>
                  {main.conditions && <small>{condition(main)}</small>}
                  {[...notes].map((note) => (
                    <small className="attention" key={note}>
                      {note}
                    </small>
                  ))}
                </div>
              </th>
              {ids.map((id) => {
                const t = fields[id]
                if (!t)
                  return (
                    <td key={id} className="muted">
                      —
                    </td>
                  )
                return (
                  <td key={id}>
                    <Source
                      className="table-source"
                      source={t.source}
                      at={t.at}
                      desc={metrics[id].name + ' ' + t.label}
                    >
                      <strong>{formatValue(t.values[id])}</strong>
                      <small>{t.date}</small>
                      <span>
                        {t.kind === 'voice' ? '口播 ' : t.kind === 'subtitle' ? '字幕 ' : ''}
                        {timestamp(t.at)}
                        <ArrowUpRight size={12} />
                      </span>
                    </Source>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
function ResolutionMap({ run }: { run: Run }) {
  const rows = run.tests.filter((t) => t.roi)
  const [index, pick] = useState(0)
  const [position, change] = useState(7)
  const current = rows[index] ?? rows[0]
  const pixels = rows.flatMap((t) => t.roi!)
  const min = Math.min(...pixels),
    max = Math.max(...pixels)
  const cell = (j: number) => current.roi!.slice(j * 4, j * 4 + 4)
  const avg = (j: number) => Math.round(cell(j).reduce((s, n) => s + n, 0) / 4)
  return (
    <section className="panel map">
      <div className="section-head">
        <h2>
          <Grid3X3 />
          画面分布
        </h2>
        <Origin test={current} />
      </div>
      <p>
        每格显示该位置上、左、右、下四处 MTF50
        的算术平均值（LW/PH，取整）。点选格子查看原始读数。各档共用色阶。
      </p>
      <div className="tabs">
        {rows.map((r, i) => (
          <button type="button" key={i} onClick={() => pick(i)} aria-pressed={i === index}>
            {r.label}
          </button>
        ))}
      </div>
      <div className="map-body">
        <div className="map-grid">
          {Array.from({ length: 15 }, (_, j) => {
            const v = avg(j)
            return (
              <button
                key={j}
                type="button"
                style={{ '--intensity': (v - min) / (max - min || 1) } as CSSProperties}
                onClick={() => change(j)}
                aria-label={'第' + (Math.floor(j / 5) + 1) + '行第' + ((j % 5) + 1) + '列 ' + v}
                aria-pressed={j === position}
              >
                {v}
              </button>
            )
          })}
        </div>
        <div className="region">
          <h3>
            {current.label} · 第 {Math.floor(position / 5) + 1} 行，第 {(position % 5) + 1} 列
          </h3>
          <div className="region-cross">
            {cell(position).map((n, j) => (
              <Source key={j} at={current.at} source={current.source}>
                <small>{['上', '左', '右', '下'][j]}</small>
                {n}
              </Source>
            ))}
          </div>
          <small>MTF50 · LW/PH</small>
        </div>
      </div>
    </section>
  )
}
function Results({
  run,
  metric,
  keys,
  table,
}: {
  run: Run
  metric: string
  keys: string[]
  table: boolean
}) {
  const ids = table ? keys : [metric]
  const source = run.tests.filter((t) => ids.some((k) => Object.hasOwn(t.values, k)))
  const [filter, set] = useState<Record<string, string>>({})
  const names = [...new Set(source.flatMap((t) => Object.keys(t.conditions ?? {})))]
  const options = names
    .map((name) => ({
      name,
      values: [
        ...new Set(source.map((t) => t.conditions?.[name]).filter((s): s is string => s !== undefined)),
      ],
    }))
    .filter((f) => f.values.length > 1)
  const rows = source.filter((t) =>
    Object.entries(filter).every(([k, v]) => !v || t.conditions?.[k] === v),
  )
  const shown = keys.filter((k) => rows.some((t) => Object.hasOwn(t.values, k)))
  const enabled = Object.values(filter).some(Boolean)
  return (
    <>
      {options.length > 0 && (
        <div className="data-filters">
          {options.map(({ name, values }) => (
            <label key={name}>
              {name}
              <select
                value={filter[name] ?? ''}
                onChange={(e) => set({ ...filter, [name]: e.target.value })}
              >
                <option value="">全部</option>
                {values.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          ))}
          {enabled && (
            <button className="link" onClick={() => set({})}>
              清除条件
            </button>
          )}
        </div>
      )}
      {!rows.length ? (
        <p className="muted">没有符合这些条件的测量。请调整筛选条件。</p>
      ) : table ? (
        <DataTable run={{ ...run, tests: rows }} ids={shown} />
      ) : (
        <>
          <SeriesPlot key={JSON.stringify(filter)} rows={rows} metric={metric} />
          <Bars rows={rows} metric={metric} />
        </>
      )}
    </>
  )
}
function ReportData({ run }: { run: Run }) {
  const ids = metricIds(run)
  const groups = [...new Set(ids.map((k) => metrics[k].group))]
  const [chosen, change] = useState(ids[0])
  const [table, showTable] = useState(false)
  const metric = ids.includes(chosen) ? chosen : ids[0]
  const m = metrics[metric]
  const keys = ids.filter((k) => metrics[k].group === m.group)
  return (
    <>
      <section className="panel report-data">
        <div className="section-head">
          <h2>测量结果</h2>
          <div className="switch">
            <button
              type="button"
              aria-label="条形图"
              aria-pressed={!table}
              onClick={() => showTable(false)}
            >
              <ChartNoAxesColumn />
            </button>
            <button
              type="button"
              aria-label="数据表"
              aria-pressed={table}
              onClick={() => showTable(true)}
            >
              <Table2 />
            </button>
          </div>
        </div>
        <div className="group-tabs">
          {groups.map((g) => (
            <button
              key={g}
              type="button"
              aria-pressed={m.group === g}
              onClick={() => change(ids.find((k) => metrics[k].group === g)!)}
            >
              {g}
            </button>
          ))}
        </div>
        {!table && keys.length > 1 && (
          <div className="tabs">
            {keys.map((k) => (
              <button type="button" aria-pressed={k === metric} key={k} onClick={() => change(k)}>
                {metrics[k].name}
              </button>
            ))}
          </div>
        )}
        {!table && (
          <div className="definition">
            <Info size={15} />
            <span>{m.detail}</span>
          </div>
        )}
        <Results run={run} keys={keys} metric={metric} table={table} key={table ? m.group : metric} />
      </section>
      {run.tests.some((t) => t.roi) && <ResolutionMap run={run} />}
    </>
  )
}
export function Report({
  item,
  runKey,
  selection,
  saved,
  mark,
}: {
  item: Item
  runKey: string
  selection: Selection
  saved: boolean
  mark: () => void
}) {
  const run = selectRun(item, runKey)
  const [copied, setCopied] = useState(false)
  const [expanded, expand] = useState(false)
  const [copyError, fail] = useState(false)
  const go = (s: string) => {
    location.hash = '/device/' + item.id + (s ? '/' + s : '')
  }
  const sources = run === item ? item.runs : [run]
  const primary = run === item ? item.runs[0] : run
  const times = primary.summaryAt ?? [...new Set(primary.tests.map((t) => t.at))]
  const cover = run.cover !== undefined ? run : (item.runs.find((x) => x.cover !== undefined) ?? run)
  async function share() {
    try {
      await navigator.clipboard.writeText(location.href)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      fail(true)
    }
  }
  return (
    <>
      <div className="crumbs">
        <a href="#/">
          <ArrowLeft size={16} />
          器材库
        </a>
        <ChevronRight size={14} />
        {categories[item.category]}
      </div>
      <header className="detail-top">
        <div className="detail-photo">
          <Photo item={cover} lazy={false} />
          {cover.cover !== undefined && (
            <Source source={cover.source} at={cover.cover} className="image-link" />
          )}
        </div>
        <div className="detail-intro">
          <div className="eyebrow">
            <span className="signal" />
            {item.type}
            <i />
            {item.runs.length} 次测试
          </div>
          <h1>{title(item)}</h1>
          <p>{run.summary}</p>
          <div className="citations">
            <span>摘要来源</span>
            {times.slice(0, expanded ? undefined : 6).map((t) => (
              <Source key={t} at={t} source={run.source} />
            ))}
            {times.length > 6 && (
              <button className="link" onClick={() => expand(!expanded)} aria-expanded={expanded}>
                {expanded ? '收起' : '其余 ' + (times.length - 6) + ' 段'}
              </button>
            )}
          </div>
          <div className="actions">
            <CompareButton item={item} selection={selection} />
            <button
              className="icon border"
              aria-label={saved ? '取消收藏' : '收藏'}
              aria-pressed={saved}
              onClick={mark}
            >
              <Bookmark fill={saved ? 'currentColor' : 'none'} />
            </button>
            <button
              type="button"
              className="icon border"
              aria-label="复制页面链接"
              title="复制页面链接"
              onClick={share}
            >
              {copied ? <Check /> : <Link2 />}
            </button>
            {copied && <small role="status">已复制</small>}
          </div>
          {copyError && (
            <input
              readOnly
              value={location.href}
              onFocus={(e) => e.target.select()}
              aria-label="复制此链接"
            />
          )}
        </div>
      </header>
      <div id="results" className="report-tools">
        <div>
          <History size={17} />
          <RunPicker item={item} value={run === item ? '' : run.key} onChange={go} />
          <span className="muted">{valueCount(run)} 个读数</span>
        </div>
        <button
          className="button"
          onClick={() =>
            download(run.id + '-' + (run === item ? 'latest' : run.key) + '.csv', csv([run]))
          }
        >
          <Download size={16} />
          导出 CSV
        </button>
      </div>
      <p className="report-explain">
        {run === item
          ? '各指标按测试条件分别取最新值。新一轮未测的项目沿用历史记录，读数旁标明日期和原片时间。'
          : '仅显示选中批次的测量结果。'}{' '}
        未标明实测日期时使用发布日期。
      </p>
      <ReportData key={item.id + runKey} run={run} />
      <div className="supplement">
        {run.remarks.length > 0 && (
          <section className="panel">
            <h2>测试备注</h2>
            {run.remarks.map((n, i) => (
              <div key={i} className="note">
                <Source source={n.source} at={n.at} />
                <p>{n.text}</p>
              </div>
            ))}
          </section>
        )}
        <section className="panel">
          <h2>测试记录与原片</h2>
          {sources.map((r) => (
            <div key={r.key} className="record">
              <div>
                <a href={sourceURL(r.source, r.tests[0].at)} target="_blank" rel="noreferrer">
                  {runLabel(r)}
                </a>
                <button className="link" onClick={() => go(run === item ? r.key : '')}>
                  {run === item ? '查看本次' : '返回逐项最新'}
                </button>
              </div>
              <VideoLine v={r.source} at={r.tests[0].at} />
            </div>
          ))}
        </section>
      </div>
    </>
  )
}
