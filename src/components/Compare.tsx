import { ColourSamples } from './ColourSamples'
import { useState } from 'react'
import {
  Plus,
  X,
  ArrowLeft,
  Info,
  ArrowUpRight,
  Download,
  Columns2,
  GitCompareArrows,
} from 'lucide-react'
import {
  historyPair,
  conditionId,
  byMetric,
  metricIds,
  title,
  searchItem,
  selectRun,
  condition,
  timestamp,
  csv,
} from '../library'
import { metrics, formatValue } from '../metrics'
import { categories, type Item, type Run, type Test } from '../schema'
import {
  ReadingNote,
  Photo,
  Source,
  RunPicker,
  Modal,
  SearchField,
  download,
  type Selection,
} from './shared'

export function CompareTray({
  items,
  selection,
  clear,
}: {
  items: Item[]
  selection: Selection
  clear: () => void
}) {
  if (!items.length) return null
  return (
    <aside className="tray" aria-label="待对比器材">
      <strong>
        <Columns2 size={17} />
        对比 <small>{items.length}/4</small>
      </strong>
      <div>
        {items.map((d) => (
          <button key={d.id} aria-label={'移出对比 ' + title(d)} onClick={() => selection.toggle(d.id)}>
            <Photo item={d} />
            <span>{d.model}</span>
            <X size={13} />
          </button>
        ))}
      </div>
      <button className="link" onClick={clear}>
        清空
      </button>
      <a className="button primary" href="#/compare">
        {items.length < 2 ? '添加器材' : '开始对比'}
        <ArrowUpRight size={16} />
      </a>
    </aside>
  )
}
export function Picker({
  items,
  label,
  onChoose,
  close,
  exclude = [],
}: {
  items: Item[]
  label: string
  onChoose: (d: Item) => void
  close: () => void
  exclude?: string[]
}) {
  const [q, set] = useState('')
  const results = items.filter((d) => !exclude.includes(d.id) && searchItem(d, q))
  return (
    <Modal label={label} close={close}>
      <SearchField focus value={q} set={set} />
      <div className="picker-list">
        {results.map((d) => (
          <button
            key={d.id}
            onClick={() => {
              onChoose(d)
              close()
            }}
          >
            <Photo item={d} />
            <span>
              {title(d)}
              <small>
                {categories[d.category]} · {d.runs.length} 组记录
              </small>
            </span>
            <ArrowUpRight size={17} />
          </button>
        ))}
        {!results.length && <p className="muted">没有其他匹配的器材</p>}
      </div>
    </Modal>
  )
}
function CompareRows({ runs, all }: { runs: Run[]; all: boolean }) {
  const [settings, set] = useState<Record<string, number>>({})
  const ids = [...new Set(runs.flatMap(metricIds))]
  const same = ids.filter((k) => runs.every((r) => byMetric(r, k).length))
  const available = all ? ids : same
  const [group, setGroup] = useState('')
  const groups = [...new Set(available.map((k) => metrics[k].group))]
  const active = groups.includes(group) ? group : ''
  const keys = available.filter((k) => !active || metrics[k].group === active)
  if (!keys.length)
    return (
      <div className="empty">
        <Info />
        <h3>当前批次没有共同指标</h3>
        <p>选择「全部指标」查看各自的实测，或更换器材与批次。</p>
      </div>
    )
  return (
    <div className="compare-rows">
      {groups.length > 1 && (
        <div className="group-tabs" aria-label="对比指标分类">
          {['', ...groups].map((g) => (
            <button key={g} type="button" aria-pressed={active === g} onClick={() => setGroup(g)}>
              {g || '全部分类'}
            </button>
          ))}
        </div>
      )}
      {keys.some((k) => k === 'hue' || k === 'sat') && <ColourSamples runs={runs} all={all} />}
      {keys.map((id) => {
        const m = metrics[id]
        const tests = runs.map((r) => byMetric(r, id))
        const matched = tests[0]
          .map(conditionId)
          .find((c) => tests.every((rows) => rows.some((t) => conditionId(t) === c)))
        const options = tests.map((choices, i) => {
          const r = runs[i]
          const key = id + ':' + r.id + ':' + r.key + ':' + i
          const common = matched ? choices.findIndex((t) => conditionId(t) === matched) : 0
          return { key, choices, index: settings[key] ?? common }
        })
        const lookup = (opt: (typeof options)[number]): Test | undefined =>
          opt.choices[opt.index] ?? opt.choices[0]
        const max = Math.max(0.00001, ...options.map((o) => Math.abs(lookup(o)?.values[id] ?? 0)))
        return (
          <section className="compare-row" key={id}>
            <h3>
              {m.group} <span>/</span> {m.name} <small>{m.unit}</small>
            </h3>
            <div className="compare-grid">
              {options.map((o, i) => {
                const t = lookup(o)
                if (!t)
                  return (
                    <div className="missing" key={i}>
                      该批次未测
                    </div>
                  )
                const v = t.values[id]
                return (
                  <div className="cell" key={o.key}>
                    <small>{title(runs[i])}</small>
                    <Source source={t.source} at={t.at} className="value">
                      {formatValue(v)} <small>{m.unit}</small>
                    </Source>
                    <div className="track">
                      <span style={{ width: (100 * Math.abs(v)) / max + '%' }} />
                    </div>
                    <select
                      value={o.index}
                      aria-label={title(runs[i]) + ' ' + m.name + ' 条件'}
                      onChange={(e) => set({ ...settings, [o.key]: Number(e.target.value) })}
                    >
                      {o.choices.map((x, j) => (
                        <option key={j} value={j}>
                          {x.label} {condition(x)}
                        </option>
                      ))}
                    </select>
                    <p>
                      {condition(t)}
                      <ReadingNote test={t} />
                    </p>
                    <Source source={t.source} at={t.at}>
                      {t.date} · {timestamp(t.at)} <ArrowUpRight size={13} />
                    </Source>
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
export function Compare({
  items,
  chosen,
  selection,
  clear,
}: {
  items: Item[]
  chosen: Item[]
  selection: Selection
  clear: () => void
}) {
  const [adding, add] = useState(false)
  const [history, showHistory] = useState(false)
  const [all, setAll] = useState(false)
  const [versions, set] = useState<Record<string, string>>({})
  const pair = history && chosen[0]?.runs.length > 1
  const entries = pair ? [chosen[0], chosen[0]] : chosen
  const key = (d: Item, i: number) => (pair ? d.id + '-' + i : d.id)
  const defaults = pair ? historyPair(chosen[0]) : []
  const runs = entries.map((d, i) => selectRun(d, versions[key(d, i)] ?? (pair ? defaults[i].key : '')))
  return (
    <>
      <div className="crumbs">
        <a href="#/">
          <ArrowLeft size={16} />
          器材库
        </a>
      </div>
      <div className="section-head">
        <h1>数据对比</h1>
        <div className="actions">
          {chosen.length > 0 && (
            <>
              <button
                className="link"
                onClick={() => {
                  showHistory(false)
                  clear()
                }}
              >
                清空
              </button>
              <button
                className="button"
                title="导出所选批次的全部数据"
                onClick={() => download('comparison.csv', csv(runs))}
              >
                <Download size={16} />
                导出批次
              </button>
            </>
          )}
        </div>
      </div>
      <p className="subtitle">选择最多四款器材。每项可独立切换拍摄条件，单击读数回看测试。</p>
      {chosen[0]?.runs.length > 1 && (
        <div className="tabs compare-switch">
          <button aria-pressed={!pair} onClick={() => showHistory(false)}>
            器材对比
          </button>
          <button aria-pressed={pair} onClick={() => showHistory(true)}>
            {title(chosen[0])} · 历史对比
          </button>
        </div>
      )}
      {pair && (
        <p className="report-explain">
          历史对比优先选择近期有相同工况和指标的两组记录。可分别切换批次，核对各行的测试条件。
        </p>
      )}
      <div className="compare-top">
        {entries.map((d, i) => (
          <div key={key(d, i)}>
            <Photo item={d} />
            <div>
              <a href={'#/device/' + d.id}>{title(d)}</a>
              <RunPicker
                item={d}
                value={runs[i] === d ? '' : runs[i].key}
                onChange={(s) => set({ ...versions, [key(d, i)]: s })}
              />
            </div>
            {!pair && (
              <button
                aria-label={'移出对比 ' + title(d)}
                className="icon"
                onClick={() => {
                  showHistory(false)
                  selection.toggle(d.id)
                }}
              >
                <X />
              </button>
            )}
          </div>
        ))}
        {!pair && entries.length < 4 && (
          <button onClick={() => add(true)}>
            <Plus />
            添加器材
          </button>
        )}
      </div>
      {entries.length >= 2 ? (
        <>
          <div className="between">
            <p className="hint">
              <Info size={16} />
              条形长度代表读数绝对值。不同模式、机身与测试距离会影响可比性。
            </p>
            <div className="tabs">
              <button aria-pressed={!all} onClick={() => setAll(false)}>
                共同指标
              </button>
              <button aria-pressed={all} onClick={() => setAll(true)}>
                全部指标
              </button>
            </div>
          </div>
          <CompareRows
            key={runs.map((r) => r.id + r.key + ('runs' in r ? 'default' : '')).join('/')}
            runs={runs}
            all={all}
          />
        </>
      ) : (
        <div className="empty">
          <GitCompareArrows size={30} />
          <h3>{entries.length ? '再选择一款器材' : '选择要对比的器材'}</h3>
          <p>同类器材的共同指标更便于对照。</p>
        </div>
      )}
      {adding && (
        <Picker
          label="添加对比器材"
          exclude={selection.selected}
          items={[...items].sort(
            (a, b) =>
              Number(b.category === chosen[0]?.category) - Number(a.category === chosen[0]?.category),
          )}
          onChoose={(d) => selection.toggle(d.id)}
          close={() => add(false)}
        />
      )}
    </>
  )
}
